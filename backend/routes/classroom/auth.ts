import { NextResponse } from "next/server";
import { emailKey } from "@backend/lib/email-key";
import { dbInsert, dbSelect, eq, isSupabaseConfigured } from "@backend/lib/supabase";
import {
  checkPassword,
  clearSessionCookie,
  getSessionUser,
  hashPassword,
  setSessionCookie,
} from "@backend/lib/classroom-auth";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ user: null, configured: false });
  }
  const user = await getSessionUser();
  return NextResponse.json({ user, configured: true });
}

export async function POST(request: Request) {
  try {
    if (!isSupabaseConfigured()) return fail("Classroom database is not configured yet (see README).", 503);
    const body = await request.json();
    const action = body.action;

    if (action === "logout") {
      await clearSessionCookie();
      return NextResponse.json({ ok: true });
    }

    const email = emailKey(String(body.email || ""));
    const password = String(body.password || "");
    if (!/^\S+@\S+\.\S+$/.test(email)) return fail("Enter a valid email address.");

    if (action === "register") {
      const name = String(body.name || "").trim();
      const role = body.role === "teacher" ? "teacher" : "student";
      if (name.length < 2 || name.length > 60) return fail("Enter your name (2-60 characters).");
      if (password.length < 8) return fail("Password must be at least 8 characters.");

      const existing = await dbSelect("classroom_users", `email=${eq(email)}&select=id`);
      if (existing.length) return fail("An account with this email already exists. Please log in.", 409);

      const [row] = await dbInsert("classroom_users", {
        name,
        email,
        role,
        password_hash: await hashPassword(password),
      });
      const user = { id: row.id, name: row.name, email: row.email, role: row.role };
      await setSessionCookie(user);
      return NextResponse.json({ user });
    }

    if (action === "login") {
      const rows = await dbSelect("classroom_users", `email=${eq(email)}&select=*`);
      const row = rows[0];
      if (!row || !(await checkPassword(password, row.password_hash))) return fail("Incorrect email or password.", 401);
      const user = { id: row.id, name: row.name, email: row.email, role: row.role };
      await setSessionCookie(user);
      return NextResponse.json({ user });
    }

    return fail("Unknown action.");
  } catch (e) {
    console.error("classroom auth error", e);
    return fail("Something went wrong. Check your Supabase settings and try again.", 500);
  }
}
