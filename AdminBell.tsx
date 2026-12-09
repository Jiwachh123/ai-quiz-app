"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, Check } from "lucide-react";

interface Msg {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  created_at: string;
}

export const MESSAGES_CHANGED = "admin-messages-changed";

function ago(iso: string) {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// Bell for the admin: red badge = number of unread "Contact us" messages. Click to read them right here.
export default function AdminBell() {
  const [count, setCount] = useState(0);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin?view=unread", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setCount(data.count);
      setMessages(data.messages);
    } catch {}
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 20000); // check for new messages every 20 seconds
    window.addEventListener(MESSAGES_CHANGED, load);
    return () => {
      clearInterval(timer);
      window.removeEventListener(MESSAGES_CHANGED, load);
    };
  }, [load]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const post = async (body: object) => {
    await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    await load();
    window.dispatchEvent(new Event(MESSAGES_CHANGED));
  };

  return (
    <div ref={box} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={`Messages${count ? `, ${count} unread` : ""}`}
        className="relative w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition"
      >
        <Bell className="w-4 h-4" />
        {count > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-slate-900">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <span className="font-semibold text-sm">New messages {count > 0 && `(${count})`}</span>
            {count > 0 && (
              <button onClick={() => post({ action: "markAllHandled" })} className="text-xs text-indigo-300 hover:text-indigo-200 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> Mark all read
              </button>
            )}
          </div>

          {messages.length === 0 ? (
            <p className="px-4 py-6 text-sm text-slate-400 text-center">No new messages.</p>
          ) : (
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-800">
              {messages.map((m) => (
                <div key={m.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{m.subject}</div>
                      <div className="text-xs text-slate-400 truncate">{m.name} - {m.email}</div>
                    </div>
                    <span className="text-[10px] text-slate-500 whitespace-nowrap">{ago(m.created_at)}</span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1.5 line-clamp-3 whitespace-pre-wrap">{m.message}</p>
                  <div className="flex gap-3 mt-2">
                    <a href={`mailto:${m.email}?subject=Re: ${encodeURIComponent(m.subject)}`} className="text-xs text-indigo-300 hover:text-indigo-200">Reply</a>
                    <button onClick={() => post({ action: "setMessageHandled", id: m.id, handled: true })} className="text-xs text-slate-400 hover:text-white">Mark as read</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <Link href="/admin?tab=messages" onClick={() => setOpen(false)} className="block text-center text-xs font-semibold text-indigo-300 hover:bg-slate-800 py-2.5 border-t border-slate-800">
            Open all messages
          </Link>
        </div>
      )}
    </div>
  );
}
