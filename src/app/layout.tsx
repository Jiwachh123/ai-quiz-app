import type { Metadata } from "next";
import "@frontend/styles/globals.css";
import ThemeToggle from "@frontend/components/ThemeToggle";
import SessionGate from "@frontend/components/SessionGate";

export const metadata: Metadata = {
  title: "Adaptive Quiz Application - Smart AI-Verified Learning",
  description:
    "AI-powered Adaptive Quiz Application with multi-layer answer verification, permanent quiz history, weak-area targeting, and performance analytics.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("ai_quiz_theme")==="light")document.documentElement.classList.add("light")}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased selection:bg-indigo-500 selection:text-white">
        <SessionGate>{children}</SessionGate>
        <ThemeToggle />
      </body>
    </html>
  );
}
