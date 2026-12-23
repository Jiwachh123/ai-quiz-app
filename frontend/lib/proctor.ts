"use client";

/**
 * Browser-side proctoring for classroom tests.
 *
 * What it watches (nothing is recorded or uploaded; the camera and microphone are only analysed live in the browser):
 *  - the student switches tab or app, minimises the window, leaves full screen, closes or reloads the page
 *  - camera or microphone is turned off or unplugged
 *  - camera is covered (black picture)
 *  - face not visible / more than one face (only in browsers that have the FaceDetector API, e.g. Chrome with it enabled)
 *  - continuous talking or loud noise
 * It also blocks copy, paste, right-click and common shortcuts. On the first suspicious event `onViolation` is called once.
 */

// ---------- asking for the camera and microphone ----------
export async function requestProctorMedia(): Promise<MediaStream> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    throw new Error(
      "This browser cannot use the camera. Open the website with https:// (or localhost) in an up-to-date Chrome, Edge, Safari or Firefox."
    );
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 320 }, height: { ideal: 240 } },
      audio: { echoCancellation: false, noiseSuppression: false },
    });
  } catch (e: any) {
    const name = e?.name || "";
    if (name === "NotAllowedError" || name === "SecurityError") {
      throw new Error("Camera and microphone permission was blocked. Allow both for this site and try again.");
    }
    if (name === "NotFoundError" || name === "OverconstrainedError") {
      throw new Error("No camera or microphone was found. Connect one and try again.");
    }
    if (name === "NotReadableError") {
      throw new Error("The camera or microphone is being used by another app. Close it and try again.");
    }
    throw new Error("Could not start the camera and microphone.");
  }
}

export interface ProctorOptions {
  stream: MediaStream;
  /** true when the page is in full screen, so leaving full screen counts as a violation */
  fullscreen: boolean;
  onViolation: (reason: string) => void;
}

// ---------- the monitor ----------
export function startProctoring({ stream, fullscreen, onViolation }: ProctorOptions): () => void {
  let done = false;
  const cleanups: Array<() => void> = [];

  const violate = (reason: string) => {
    if (done) return;
    done = true;
    onViolation(reason);
  };

  const on = (target: EventTarget, type: string, fn: (e: any) => void, opts?: AddEventListenerOptions) => {
    target.addEventListener(type, fn, opts);
    cleanups.push(() => target.removeEventListener(type, fn, opts));
  };

  // 1. leaving the test (tab, app, window, full screen, closing the page)
  on(document, "visibilitychange", () => {
    if (document.hidden) violate("Switched to another tab or app");
  });
  on(window, "pagehide", () => violate("Closed or reloaded the test page"));
  // "blur" also fires on phones for harmless things (notification shade), so only desktops use it
  const isDesktop = typeof window.matchMedia === "function" && window.matchMedia("(pointer: fine)").matches;
  if (isDesktop) on(window, "blur", () => violate("Left the test window"));
  if (fullscreen) {
    on(document, "fullscreenchange", () => {
      if (!document.fullscreenElement) violate("Exited full screen");
    });
  }

  // 2. copy / paste / right-click / shortcuts do nothing during the test
  const block = (e: Event) => e.preventDefault();
  ["copy", "cut", "paste", "contextmenu", "dragstart", "selectstart"].forEach((t) => on(document, t, block));
  on(document, "keydown", (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    const ctrl = e.ctrlKey || e.metaKey;
    if (e.key === "F12" || (ctrl && ["c", "v", "x", "u", "p", "s", "a"].includes(k)) || (ctrl && e.shiftKey && ["i", "j", "c"].includes(k))) {
      e.preventDefault();
    }
  });

  // 3. camera and microphone must stay on
  stream.getTracks().forEach((t) => on(t, "ended", () => violate("Camera or microphone was turned off")));

  // 4. watch the camera picture
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  video.play().catch(() => {});
  cleanups.push(() => {
    video.pause();
    video.srcObject = null;
  });

  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 48;
  const ctx2d = canvas.getContext("2d", { willReadFrequently: true });
  const FaceDetectorCtor = (window as any).FaceDetector;
  let detector: any = null;
  try {
    detector = FaceDetectorCtor ? new FaceDetectorCtor({ fastMode: true, maxDetectedFaces: 4 }) : null;
  } catch {
    detector = null;
  }

  let darkSeconds = 0;
  let noFaceSeconds = 0;
  let manyFacesSeconds = 0;
  let checking = false;
  const videoTimer = window.setInterval(async () => {
    if (done || checking || video.readyState < 2 || !ctx2d) return;
    checking = true;
    try {
      ctx2d.drawImage(video, 0, 0, canvas.width, canvas.height);
      const px = ctx2d.getImageData(0, 0, canvas.width, canvas.height).data;
      let sum = 0;
      for (let i = 0; i < px.length; i += 4) sum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      const brightness = sum / (px.length / 4);
      darkSeconds = brightness < 10 ? darkSeconds + 1 : 0;
      if (darkSeconds >= 6) return violate("Camera was covered or blocked");

      if (detector) {
        const faces = await detector.detect(video);
        noFaceSeconds = faces.length === 0 ? noFaceSeconds + 1 : 0;
        manyFacesSeconds = faces.length > 1 ? manyFacesSeconds + 1 : 0;
        if (noFaceSeconds >= 8) return violate("Face not visible to the camera");
        if (manyFacesSeconds >= 3) return violate("More than one person in front of the camera");
      }
    } catch {
      detector = null; // the browser's face detection stopped working: keep the other checks running
    } finally {
      checking = false;
    }
  }, 1000);
  cleanups.push(() => window.clearInterval(videoTimer));

  // 5. listen for continuous talking or loud noise
  let audioCtx: AudioContext | null = null;
  try {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (AC && stream.getAudioTracks().length) {
      audioCtx = new AC() as AudioContext;
      audioCtx.resume?.().catch(() => {});
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;
      audioCtx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      const calibration: number[] = [];
      const recent: boolean[] = [];
      let threshold = 0;
      const audioTimer = window.setInterval(() => {
        if (done) return;
        analyser.getFloatTimeDomainData(buf);
        let sq = 0;
        for (let i = 0; i < buf.length; i++) sq += buf[i] * buf[i];
        const rms = Math.sqrt(sq / buf.length);
        if (calibration.length < 12) {
          // first 3 seconds: learn how noisy the room normally is
          calibration.push(rms);
          if (calibration.length === 12) {
            const baseline = calibration.reduce((a, b) => a + b, 0) / calibration.length;
            threshold = Math.max(0.08, baseline * 3);
          }
          return;
        }
        recent.push(rms > threshold);
        if (recent.length > 20) recent.shift(); // last 5 seconds
        if (recent.filter(Boolean).length >= 15) violate("Continuous talking or loud noise detected");
      }, 250);
      cleanups.push(() => window.clearInterval(audioTimer));
    }
  } catch {
    // no audio analysis in this browser: the other checks still run
  }
  cleanups.push(() => {
    audioCtx?.close().catch(() => {});
  });

  // stop everything
  return () => {
    done = true;
    cleanups.forEach((fn) => fn());
    stream.getTracks().forEach((t) => t.stop());
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  };
}

// ---------- fair, repeatable shuffling ----------
function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A shuffled list 0..n-1. The same seed always gives the same order (a refresh keeps each student's order). */
export function seededOrder(n: number, seed: string): number[] {
  const rand = mulberry32(hashSeed(seed));
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
