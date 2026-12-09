import Link from "next/link";
import { Brain, Target, GraduationCap, ArrowRight } from "lucide-react";

export default function GetStartedPage() {
  const cards = [
    {
      href: "/register",
      icon: Target,
      title: "Practice on my own",
      text: "Make your own AI quizzes, adaptive difficulty, revision cards, study plan and progress reports.",
      cta: "Create normal account",
    },
    {
      href: "/classroom",
      icon: GraduationCap,
      title: "Classroom",
      text: "Teachers create quizzes with deadlines and get a ranked report. Students join with a code and take them.",
      cta: "Teacher / Student sign up",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-3xl">
        <div className="flex items-center justify-center gap-3 mb-2">
          <div className="p-2.5 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600">
            <Brain className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl font-bold">How do you want to use the app?</h1>
        </div>
        <p className="text-center text-slate-400 text-sm mb-8">
          One account works for both. You can use the same email and password in either place.
        </p>

        <div className="grid md:grid-cols-2 gap-4">
          {cards.map(({ href, icon: Icon, title, text, cta }) => (
            <Link
              key={href}
              href={href}
              className="group bg-slate-900 border border-slate-800 hover:border-indigo-500 rounded-2xl p-6 transition"
            >
              <Icon className="w-8 h-8 text-indigo-400 mb-4" />
              <h2 className="font-bold text-lg mb-2">{title}</h2>
              <p className="text-sm text-slate-400 mb-5">{text}</p>
              <span className="text-sm font-semibold text-indigo-300 flex items-center gap-1.5 group-hover:gap-2.5 transition-all">
                {cta} <ArrowRight className="w-4 h-4" />
              </span>
            </Link>
          ))}
        </div>

        <p className="text-center text-xs text-slate-500 mt-6">
          Already have an account?{" "}
          <Link href="/login" className="text-indigo-300 hover:text-indigo-200">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
