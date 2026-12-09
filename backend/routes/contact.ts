import { NextResponse } from "next/server";
import { dbInsert, dbSelect, eq, isSupabaseConfigured } from "@backend/lib/supabase";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  try {
    if (!isSupabaseConfigured()) return fail("Contact form is not available right now.", 503);
    const body = await request.json();

    // hidden field that only bots fill in: pretend it worked
    if (body.website) return NextResponse.json({ ok: true });

    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const subject = String(body.subject || "").trim();
    const message = String(body.message || "").trim();

    if (name.length < 2 || name.length > 80) return fail("Please enter your name.");
    if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 120) return fail("Please enter a valid email address.");
    if (subject.length < 3 || subject.length > 120) return fail("Please enter a subject (3-120 characters).");
    if (message.length < 10 || message.length > 3000) return fail("Your message must be 10-3000 characters.");

    // simple spam limit: 3 messages per email per hour
    const since = new Date(Date.now() - 3600 * 1000).toISOString();
    const recent = await dbSelect("contact_messages", `email=${eq(email)}&created_at=gte.${encodeURIComponent(since)}&select=id`);
    if (recent.length >= 3) return fail("You have sent several messages recently. Please wait a while and try again.", 429);

    await dbInsert("contact_messages", { name, email, subject, message });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("contact error", e);
    return fail("Could not send your message. Please try again.", 500);
  }
}
