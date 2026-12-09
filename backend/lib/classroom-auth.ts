import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { encryptSession, decryptSession } from "@backend/lib/adaptive-session";
import { dbSelect, eq } from "@backend/lib/supabase";

export interface ClassroomUser {
  id: string;
  name: string;
  email: string;
  role: "teacher" | "student";
}

const COOKIE = "classroom_session";
// Session cookie: it disappears when the browser is closed, and the token also expires after 12 hours.
const TOKEN_LIFETIME_MS = 12 * 60 * 60 * 1000;

export const hashPassword = (p: string) => bcrypt.hash(p, 10);
export const checkPassword = (p: string, hash: string) => bcrypt.compare(p, hash);

export async function setSessionCookie(user: ClassroomUser) {
  const store = await cookies();
  store.set(COOKIE, encryptSession({ ...user, v: 2, exp: Date.now() + TOKEN_LIFETIME_MS }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    // no maxAge / expires on purpose: this is a session cookie
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(COOKIE);
}

// Returns the logged-in classroom user, verified by the server (cannot be faked from the browser).
export async function getSessionUser(): Promise<ClassroomUser | null> {
  try {
    const token = (await cookies()).get(COOKIE)?.value;
    if (!token) return null;
    const data = decryptSession<ClassroomUser & { exp: number; v?: number }>(token);
    if (data.v !== 2 || !data.exp || data.exp < Date.now()) return null; // old long-lived logins are rejected
    const rows = await dbSelect<ClassroomUser>("classroom_users", `id=${eq(data.id)}&select=id,name,email,role`);
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

// Admins are the emails listed in ADMIN_EMAILS (comma separated) in .env.local
export async function getAdminUser(): Promise<ClassroomUser | null> {
  const user = await getSessionUser();
  if (!user) return null;
  const { emailKey } = await import("@backend/lib/email-key");
  const admins = String(process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => emailKey(e))
    .filter(Boolean);
  return admins.includes(emailKey(user.email)) ? user : null;
}
