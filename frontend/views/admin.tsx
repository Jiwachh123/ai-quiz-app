"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import AdminBell, { MESSAGES_CHANGED } from "@frontend/components/AdminBell";
import { Brain, Users, GraduationCap, School, Activity, ClipboardList, Trash2, Search, Loader2, ShieldAlert, CalendarClock } from "lucide-react";

const api = async (url: string, body?: object) => {
  const res = await fetch(url, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error || "Failed"), { status: res.status });
  return data;
};

const fmt = (iso: string) => new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

export default function AdminPage() {
  const [tab, setTab] = useState<"overview" | "users" | "quizzes" | "messages">("overview");
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [stats, setStats] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [quizzes, setQuizzes] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState("");

  const loadStats = useCallback(async () => {
    try {
      setStats(await api("/api/admin?view=stats"));
      setAllowed(true);
    } catch (e: any) {
      setAllowed(false);
    }
  }, []);
  const loadUsers = useCallback(async (search = "") => setUsers((await api(`/api/admin?view=users&q=${encodeURIComponent(search)}`)).users), []);
  const loadQuizzes = useCallback(async () => setQuizzes((await api("/api/admin?view=quizzes")).quizzes), []);

  const loadMessages = useCallback(async () => setMessages((await api("/api/admin?view=messages")).messages), []);

  useEffect(() => {
    // the bell links here with ?tab=messages
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t === "messages" || t === "users" || t === "quizzes") setTab(t);
    // keep the Messages tab in step when the bell marks messages as read
    const refresh = () => { loadMessages().catch(() => {}); };
    window.addEventListener(MESSAGES_CHANGED, refresh);
    return () => window.removeEventListener(MESSAGES_CHANGED, refresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);
  useEffect(() => {
    if (!allowed) return;
    if (tab === "users") loadUsers(q);
    if (tab === "quizzes") loadQuizzes();
    if (tab === "messages") loadMessages();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, allowed]);

  const run = async (body: object, reload: () => Promise<unknown>, done: string) => {
    setMsg("");
    try {
      await api("/api/admin", body);
      await reload();
      setMsg(done);
      window.dispatchEvent(new Event(MESSAGES_CHANGED));
    } catch (e: any) {
      setMsg(e.message);
    }
  };

  if (allowed === null) return <div className="min-h-screen bg-slate-950 flex items-center justify-center"><Loader2 className="w-8 h-8 text-indigo-400 animate-spin" /></div>;

  if (!allowed) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-3">
          <ShieldAlert className="w-10 h-10 text-red-400 mx-auto" />
          <h1 className="text-xl font-bold">Not allowed</h1>
          <p className="text-sm text-slate-400">Only the admin can open this page. Log in with the admin email, then come back to /admin.</p>
          <Link href="/login" className="inline-block px-5 py-2.5 rounded-xl bg-indigo-600 text-sm font-semibold">Go to login</Link>
        </div>
      </div>
    );
  }

  const maxSignup = Math.max(1, ...(stats?.signups || []).map((s: any) => s.count));
  const cards = stats
    ? [
        ["Total users", stats.totalUsers, Users],
        ["Students", stats.students, GraduationCap],
        ["Teachers", stats.teachers, School],
        ["Practice quizzes taken", stats.practiceAttempts, Activity],
        ["Classroom quizzes", `${stats.classroomQuizzes} (${stats.openQuizzes} open)`, ClipboardList],
        ["Classroom submissions", stats.classroomSubmissions, ClipboardList],
      ]
    : [];
  const input = "px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 focus:border-indigo-500 outline-none text-sm";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <nav className="bg-slate-900/80 border-b border-slate-800 sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600"><Brain className="w-5 h-5 text-white" /></div>
            <span className="font-bold">Admin Panel</span>
          </div>
          <div className="flex gap-1 p-1 bg-slate-950 rounded-xl">
            {(["overview", "users", "quizzes", "messages"] as const).map((t) => (
              <button key={t} onClick={() => setTab(t)} className={`px-4 py-1.5 rounded-lg text-sm font-semibold capitalize ${tab === t ? "bg-indigo-600" : "text-slate-400 hover:text-white"}`}>
                {t === "quizzes" ? "Classroom quizzes" : t === "messages" ? "Messages" : t}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <AdminBell />
            <Link href="/dashboard" className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold">Main app</Link>
          </div>
        </div>
      </nav>

      <main className="max-w-6xl mx-auto px-4 py-8 space-y-6">
        {msg && <div className="px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm">{msg}</div>}

        {tab === "overview" && stats && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {cards.map(([label, value, Icon]: any) => (
                <div key={label} className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                  <Icon className="w-5 h-5 text-indigo-400 mb-2" />
                  <div className="text-2xl font-bold">{value}</div>
                  <div className="text-xs text-slate-400 mt-1">{label}</div>
                </div>
              ))}
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
              <h2 className="font-semibold mb-4">New accounts - last 14 days</h2>
              <div className="flex items-end gap-2 h-32">
                {stats.signups.map((s: any) => (
                  <div key={s.date} className="flex-1 flex flex-col items-center justify-end gap-1" title={`${s.date}: ${s.count}`}>
                    <span className="text-[10px] text-slate-400">{s.count || ""}</span>
                    <div className="w-full bg-indigo-500 rounded-t" style={{ height: `${(s.count / maxSignup) * 100}%`, minHeight: s.count ? 4 : 2, opacity: s.count ? 1 : 0.25 }} />
                    <span className="text-[10px] text-slate-500">{s.date.slice(8)}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {tab === "users" && (
          <div className="space-y-4">
            <form onSubmit={(e) => { e.preventDefault(); loadUsers(q); }} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                <input className={`${input} w-full pl-9`} placeholder="Search by name or email" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              <button className="px-4 py-2 rounded-xl bg-indigo-600 text-sm font-semibold">Search</button>
            </form>
            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-slate-400 text-left"><tr><th className="px-4 py-3">User</th><th className="px-3">Role</th><th className="px-3">Joined</th><th className="px-3">Actions</th></tr></thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id} className="border-t border-slate-800">
                      <td className="px-4 py-3">{u.name}<div className="text-xs text-slate-500">{u.email}</div></td>
                      <td className="px-3">
                        <select value={u.role} onChange={(e) => run({ action: "setRole", id: u.id, role: e.target.value }, () => loadUsers(q), "Role updated.")} className={input}>
                          <option value="student">student</option><option value="teacher">teacher</option>
                        </select>
                      </td>
                      <td className="px-3 text-slate-400">{fmt(u.created_at)}</td>
                      <td className="px-3">
                        <div className="flex gap-2">
                          <button onClick={() => { if (confirm(`Delete ${u.email} and ALL their data? This cannot be undone.`)) run({ action: "deleteUser", id: u.id }, () => loadUsers(q), "User deleted."); }} className="px-2.5 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600/40 text-red-300 text-xs flex items-center gap-1"><Trash2 className="w-3.5 h-3.5" /> Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {users.length === 0 && <tr><td colSpan={4} className="px-4 py-6 text-slate-500">No users found.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "messages" && (
          <div className="space-y-3">
            {messages.length === 0 && <p className="text-slate-500 text-sm">No messages yet.</p>}
            {messages.map((m) => (
              <div key={m.id} className={`bg-slate-900 border rounded-2xl p-5 ${m.handled ? "border-slate-800 opacity-70" : "border-indigo-500/40"}`}>
                <div className="flex flex-wrap justify-between gap-2 mb-2">
                  <div>
                    <div className="font-semibold">{m.subject}</div>
                    <div className="text-xs text-slate-400">{m.name} - <a className="text-indigo-300 hover:underline" href={`mailto:${m.email}?subject=Re: ${encodeURIComponent(m.subject)}`}>{m.email}</a> - {fmt(m.created_at)}</div>
                  </div>
                  <div className="flex gap-2 items-start">
                    <button onClick={() => run({ action: "setMessageHandled", id: m.id, handled: !m.handled }, loadMessages, m.handled ? "Marked as new." : "Marked as done.")} className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs">{m.handled ? "Mark as new" : "Mark as done"}</button>
                    <button onClick={() => { if (confirm("Delete this message?")) run({ action: "deleteMessage", id: m.id }, loadMessages, "Message deleted."); }} className="px-2.5 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600/40 text-red-300 text-xs"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
                <p className="text-sm text-slate-300 whitespace-pre-wrap">{m.message}</p>
              </div>
            ))}
          </div>
        )}

        {tab === "quizzes" && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-slate-400 text-left"><tr><th className="px-4 py-3">Quiz</th><th className="px-3">Teacher</th><th className="px-3">Deadline</th><th className="px-3">Submitted</th><th className="px-3">Actions</th></tr></thead>
              <tbody>
                {quizzes.map((z) => (
                  <tr key={z.id} className="border-t border-slate-800">
                    <td className="px-4 py-3">{z.title}<div className="text-xs text-slate-500">Code <span className="font-mono">{z.joinCode}</span> - {z.topic}</div></td>
                    <td className="px-3">{z.teacher}<div className="text-xs text-slate-500">{z.teacherEmail}</div></td>
                    <td className="px-3 text-slate-300">{fmt(z.dueAt)}<div className={`text-xs ${new Date(z.dueAt) > new Date() ? "text-emerald-400" : "text-amber-400"}`}>{new Date(z.dueAt) > new Date() ? "Open" : "Closed"}</div></td>
                    <td className="px-3">{z.submitted}/{z.students}</td>
                    <td className="px-3">
                      <div className="flex gap-2">
                        <button onClick={() => { const v = prompt("New deadline (format: 2026-12-31 18:00):", ""); if (v) run({ action: "setDeadline", id: z.id, dueAt: new Date(v.replace(" ", "T")).toISOString() }, loadQuizzes, "Deadline updated."); }} className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs flex items-center gap-1"><CalendarClock className="w-3.5 h-3.5" /> Deadline</button>
                        <button onClick={() => { if (confirm(`Delete "${z.title}" and all submissions?`)) run({ action: "deleteQuiz", id: z.id }, loadQuizzes, "Quiz deleted."); }} className="px-2.5 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600/40 text-red-300 text-xs flex items-center gap-1"><Trash2 className="w-3.5 h-3.5" /> Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
                {quizzes.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-slate-500">No classroom quizzes yet.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
