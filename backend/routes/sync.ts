import { NextResponse } from "next/server";
import { dbDelete, dbSelect, dbUpsert, eq } from "@backend/lib/supabase";
import { getSessionUser } from "@backend/lib/classroom-auth";

const KINDS = ["quiz", "attempt", "revision", "plan"];
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

// GET: everything this user has saved in the cloud
export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) return fail("Not signed in", 401);
    const rows = await dbSelect<{ kind: string; id: string; data: any }>(
      "user_items",
      `user_id=${eq(user.id)}&select=kind,id,data&limit=5000`
    );
    return NextResponse.json({ userId: user.id, items: rows });
  } catch (e) {
    console.error("sync GET", e);
    return fail("Could not load your data.", 500);
  }
}

// POST { kind, items: [...] }: save new/changed items
export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return fail("Not signed in", 401);
    const { kind, items } = await request.json();
    if (!KINDS.includes(kind) || !Array.isArray(items)) return fail("Bad request");
    if (items.length === 0) return NextResponse.json({ ok: true });
    if (items.length > 50) return fail("Too many items at once");

    const rows = items.map((raw: any) => {
      const data = { ...raw };
      // The server decides who owns the data - never trust the browser for this.
      if (kind === "quiz") data.createdBy = user.id;
      else data.userId = user.id;
      const id = kind === "plan" ? "plan" : String(data.id || "");
      return { user_id: user.id, kind, id, data, updated_at: new Date().toISOString() };
    });
    if (rows.some((r: any) => !r.id)) return fail("Item without id");

    await dbUpsert("user_items", rows, "user_id,kind,id");
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("sync POST", e);
    return fail("Could not save your data.", 500);
  }
}

// DELETE { kind, ids: [...] }
export async function DELETE(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return fail("Not signed in", 401);
    const { kind, ids } = await request.json();
    if (!KINDS.includes(kind) || !Array.isArray(ids)) return fail("Bad request");
    for (const id of ids.slice(0, 100)) {
      await dbDelete("user_items", `user_id=${eq(user.id)}&kind=${eq(kind)}&id=${eq(String(id))}`);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("sync DELETE", e);
    return fail("Could not delete.", 500);
  }
}
