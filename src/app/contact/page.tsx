"use client";

import { useState } from "react";
import Link from "next/link";
import { Brain, Mail, Send, Loader2, CheckCircle2, AlertCircle, ArrowLeft } from "lucide-react";

const TOPICS = ["General question", "Report a problem", "Classroom / teacher help", "Account help", "Suggestion"];

export default function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState(TOPICS[0]);
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState(""); // hidden spam trap
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, subject, message, website }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not send your message.");
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const input = "w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-indigo-500 outline-none text-sm";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 flex items-center justify-center">
      <div className="w-full max-w-lg">
        <Link href="/" className="text-sm text-slate-400 hover:text-white flex items-center gap-1.5 w-fit mb-5">
          <ArrowLeft className="w-4 h-4" /> Back to home
        </Link>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-7 shadow-xl">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600">
              <Brain className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-xl font-bold">Contact us</h1>
          </div>
          <p className="text-sm text-slate-400 mb-6 flex items-center gap-1.5">
            <Mail className="w-4 h-4" /> Questions, problems or ideas? Send us a message.
          </p>

          {sent ? (
            <div className="text-center py-8 space-y-3">
              <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
              <h2 className="font-bold text-lg">Message sent</h2>
              <p className="text-sm text-slate-400">Thank you! We will read it and get back to you at {email}.</p>
              <Link href="/" className="inline-block px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold">Back to home</Link>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <input className={input} placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
                <input className={input} type="email" placeholder="Your email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <select className={input} value={subject} onChange={(e) => setSubject(e.target.value)}>
                {TOPICS.map((t) => <option key={t}>{t}</option>)}
              </select>
              <textarea className={`${input} min-h-[140px]`} placeholder="Write your message (at least 10 characters)" value={message} onChange={(e) => setMessage(e.target.value)} required maxLength={3000} />
              <div className="text-right text-xs text-slate-500">{message.length}/3000</div>

              {/* hidden spam trap: people never see or fill this */}
              <input type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} className="hidden" aria-hidden="true" />

              {error && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {error}
                </div>
              )}
              <button disabled={loading} className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 font-semibold text-sm flex items-center justify-center gap-2">
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Send message
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
