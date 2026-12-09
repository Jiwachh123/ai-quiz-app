import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { decryptSession } from "@backend/lib/adaptive-session";
import { dbInsert, dbSelect, dbUpdate, eq, isSupabaseConfigured } from "@backend/lib/supabase";
import { checkPassword, hashPassword, setSessionCookie } from "@backend/lib/classroom-auth";
import { emailKey } from "@backend/lib/email-key";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

function publicUser(row: any) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: "student" as const, // role used by the main app
    classroomRole: row.role as "teacher" | "student", // real role used by Classroom
    createdAt: row.created_at,
  };
}

async function findByEmail(email: string) {
  const rows = await dbSelect("classroom_users", `email=${eq(emailKey(email))}&select=*`);
  return rows[0] ?? null;
}

// The OTP token comes from /api/auth/send-otp; we re-check it here so nobody can create or reset an account without email proof.
function otpOk(rawEmail: string, otp: string, otpToken: string): boolean {
  try {
    const p = decryptSession<{ email: string; otp: string; expiresAt: number }>(String(otpToken));
    return Date.now() <= p.expiresAt && p.email === rawEmail.trim().toLowerCase() && p.otp === String(otp).trim();
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  try {
    if (!isSupabaseConfigured()) return fail("Database is not configured (see README).", 503);
    const body = await request.json();
    const action = body.action;
    const rawEmail = String(body.email || "");

    if (action === "google") {
      const data = decryptSession<{ email: string; name: string; exp: number; role?: string }>(String(body.token || ""));
      if (Date.now() > data.exp) return fail("Google session expired. Please try again.");
      let row = await findByEmail(data.email);
      if (!row) {
        [row] = await dbInsert("classroom_users", {
          name: (data.name || "Google Student").trim(),
          email: emailKey(data.email),
          role: data.role === "teacher" ? "teacher" : "student",
          password_hash: await hashPassword(randomBytes(24).toString("hex")), // Google users sign in with Google
        });
      }
      await setSessionCookie({ id: row.id, name: row.name, email: row.email, role: row.role });
      return NextResponse.json({ user: publicUser(row) });
    }

    if (!/^\S+@\S+\.\S+$/.test(rawEmail.trim())) return fail("Enter a valid email address.");

    if (action === "exists") {
      return NextResponse.json({ exists: Boolean(await findByEmail(rawEmail)) });
    }

    const password = String(body.password || "");

    if (action === "login") {
      const row = await findByEmail(rawEmail);
      if (!row || !(await checkPassword(password, row.password_hash))) {
        return fail("Invalid email or password. If your account was created before the cloud update, use \"Forgot password\" once or Google sign-in.", 401);
      }
      await setSessionCookie({ id: row.id, name: row.name, email: row.email, role: row.role });
      return NextResponse.json({ user: publicUser(row) });
    }

    if (action === "register" || action === "reset") {
      if (password.length < 8) return fail("Password must be at least 8 characters long.");
      if (!otpOk(rawEmail, body.otp, body.otpToken)) return fail("Email verification failed or expired. Please request a new OTP.");

      let row = await findByEmail(rawEmail);
      if (action === "register") {
        if (row) return fail("This email is already registered. Please sign in instead.", 409);
        [row] = await dbInsert("classroom_users", {
          name: String(body.name || "").trim().slice(0, 60) || "Student",
          email: emailKey(rawEmail),
          role: "student",
          password_hash: await hashPassword(password),
        });
      } else if (row) {
        [row] = await dbUpdate("classroom_users", `id=${eq(row.id)}`, { password_hash: await hashPassword(password) });
      } else {
        // Old browser-only account being moved to the cloud: email is proven by the OTP.
        [row] = await dbInsert("classroom_users", {
          name: String(body.name || "").trim().slice(0, 60) || "Student",
          email: emailKey(rawEmail),
          role: "student",
          password_hash: await hashPassword(password),
        });
      }
      await setSessionCookie({ id: row.id, name: row.name, email: row.email, role: row.role });
      return NextResponse.json({ user: publicUser(row) });
    }

    return fail("Unknown action.");
  } catch (e) {
    console.error("account error", e);
    return fail("Something went wrong. Please try again.", 500);
  }
}
