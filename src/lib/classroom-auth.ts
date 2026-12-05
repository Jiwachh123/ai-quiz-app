import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { encryptSession, decryptSession } from "@/lib/adaptive-session";
import { dbSelect, eq } from "@/lib/supabase";

export interface ClassroomUser {
  id: string;
  name: string;
  email: string;
  role: "teacher" | "student";
}

const COOKIE = "classroom_session";
const MAX_AGE = 60 * 60 * 24 * 30;

export const hashPassword = (p: string) => bcrypt.hash(p, 10);
export const checkPassword = (p: string, hash: string) => bcrypt.compare(p, hash);

export async function setSessionCookie(user: ClassroomUser) {
  const store = await cookies();
  store.set(COOKIE, encryptSession({ ...user, exp: Date.now() + MAX_AGE * 1000 }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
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
    const data = decryptSession<ClassroomUser & { exp: number }>(token);
    if (!data.exp || data.exp < Date.now()) return null;
    const rows = await dbSelect<ClassroomUser>("classroom_users", `id=${eq(data.id)}&select=id,name,email,role`);
    return rows[0] ?? null;
  } catch {
    return null;
  }
}
