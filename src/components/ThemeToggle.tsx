"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  const [isDark, setIsDark] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setIsDark(document.documentElement.classList.contains("dark"));
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    document.documentElement.classList.toggle("dark", nextDark);
    try {
      localStorage.setItem("vt-theme", nextDark ? "dark" : "light");
    } catch {}
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "تغییر به حالت روز" : "تغییر به حالت شب"}
      title={isDark ? "حالت روز" : "حالت شب"}
      className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-torob-ink transition-all hover:border-slate-300 hover:bg-slate-50 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-torob-red dark:border-slate-700/80 dark:bg-slate-800/90 dark:text-amber-300 dark:hover:bg-slate-800"
    >
      {mounted ? (
        isDark ? (
          <Sun className="h-4 w-4" />
        ) : (
          <Moon className="h-4 w-4 text-slate-600" />
        )
      ) : (
        <Moon className="h-4 w-4 text-slate-400" />
      )}
    </button>
  );
}
