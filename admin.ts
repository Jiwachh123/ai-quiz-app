import { NextResponse } from "next/server";
import { dbDelete, dbSelect, dbUpdate, eq } from "@backend/lib/supabase";
import { getAdminUser } from "@backend/lib/classroom-auth";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET(request: Request) {
  try {
    const admin = await getAdminUser();
    if (!admin) return fail("Not allowed", 403);
    const view = new URL(request.url).searchParams.get("view");

    if (view === "me") return NextResponse.json({ admin: true });

    if (view === "stats") {
      const users = await dbSelect<any>("classroom_users", "select=role,created_at&limit=10000");
      const quizzes = await dbSelect<any>("classroom_quizzes", "select=id,due_at&limit=10000");
      const subs = await dbSelect<any>("classroom_submissions", "select=id&limit=10000");
      const attempts = await dbSelect<any>("user_items", "kind=eq.attempt&select=id&limit=10000");

      const days: { date: string; count: number }[] = [];
      for (let i = 13; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000);
        const key = d.toISOString().slice(0, 10);
        days.push({ date: key, count: users.filter((u: any) => String(u.created_at).slice(0, 10) === key).length });
      }
      return NextResponse.json({
        totalUsers: users.length,
        teachers: users.filter((u: any) => u.role === "teacher").length,
        students: users.filter((u: any) => u.role === "student").length,
        practiceAttempts: attempts.length,
        classroomQuizzes: quizzes.length,
        openQuizzes: quizzes.filter((q: any) => new Date(q.due_at).getTime() > Date.now()).length,
        classroomSubmissions: subs.length,
        signups: days,
      });
    }

    if (view === "users") {
      const q = (new URL(request.url).searchParams.get("q") || "").trim().replace(/[*,()]/g, "");
      const filter = q ? `&or=(name.ilike.*${encodeURIComponent(q)}*,email.ilike.*${encodeURIComponent(q)}*)` : "";
      const users = await dbSelect<any>(
        "classroom_users",
        `select=id,name,email,role,created_at&order=created_at.desc&limit=200${filter}`
      );
      return NextResponse.json({ users });
    }

    if (view === "unread") {
      const unread = await dbSelect<any>(
        "contact_messages",
        "handled=eq.false&select=id,name,email,subject,message,created_at&order=created_at.desc&limit=100"
      );
      return NextResponse.json({ count: unread.length, messages: unread.slice(0, 6) });
    }

    if (view === "messages") {
      const messages = await dbSelect<any>(
        "contact_messages",
        "select=id,name,email,subject,message,handled,created_at&order=created_at.desc&limit=200"
      );
      return NextResponse.json({ messages });
    }

    if (view === "quizzes") {
      const quizzes = await dbSelect<any>(
        "classroom_quizzes",
        "select=id,title,topic,join_code,due_at,teacher_id,created_at&order=created_at.desc&limit=200"
      );
      const teachers = await dbSelect<any>("classroom_users", "select=id,name,email&limit=10000");
      const members = await dbSelect<any>("classroom_members", "select=quiz_id&limit=10000");
      const subs = await dbSelect<any>("classroom_submissions", "select=quiz_id&limit=10000");
      const tmap = new Map(teachers.map((t: any) => [t.id, t]));
      return NextResponse.json({
        quizzes: quizzes.map((q: any) => ({
          id: q.id,
          title: q.title,
          topic: q.topic,
          joinCode: q.join_code,
          dueAt: q.due_at,
          teacher: tmap.get(q.teacher_id)?.name ?? "Unknown",
          teacherEmail: tmap.get(q.teacher_id)?.email ?? "",
          students: members.filter((m: any) => m.quiz_id === q.id).length,
          submitted: subs.filter((s: any) => s.quiz_id === q.id).length,
        })),
      });
    }

    return fail("Unknown view");
  } catch (e) {
    console.error("admin GET", e);
    return fail("Server error", 500);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await getAdminUser();
    if (!admin) return fail("Not allowed", 403);
    const body = await request.json();

    if (body.action === "setRole") {
      if (!["teacher", "student"].includes(body.role)) return fail("Bad role");
      await dbUpdate("classroom_users", `id=${eq(String(body.id))}`, { role: body.role });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "deleteUser") {
      if (body.id === admin.id) return fail("You cannot delete your own admin account.");
      await dbDelete("classroom_users", `id=${eq(String(body.id))}`); // their data is removed too (cascade)
      return NextResponse.json({ ok: true });
    }

    if (body.action === "markAllHandled") {
      await dbUpdate("contact_messages", "handled=eq.false", { handled: true });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "setMessageHandled") {
      await dbUpdate("contact_messages", `id=${eq(String(body.id))}`, { handled: Boolean(body.handled) });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "deleteMessage") {
      await dbDelete("contact_messages", `id=${eq(String(body.id))}`);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "deleteQuiz") {
      await dbDelete("classroom_quizzes", `id=${eq(String(body.id))}`);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "setDeadline") {
      const due = new Date(body.dueAt);
      if (isNaN(due.getTime())) return fail("Bad date");
      // a new future deadline re-opens the quiz; ranks are recalculated after the new deadline
      await dbUpdate("classroom_quizzes", `id=${eq(String(body.id))}`, {
        due_at: due.toISOString(),
        finalized_at: due.getTime() > Date.now() ? null : undefined,
      });
      return NextResponse.json({ ok: true });
    }

    return fail("Unknown action");
  } catch (e) {
    console.error("admin POST", e);
    return fail("Server error", 500);
  }
}
