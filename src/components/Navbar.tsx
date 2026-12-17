"use client";

import Link from "next/link";
import { Heart, Home, Link2 } from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";
import { cn } from "@/lib/cn";
import { toPersianDigits } from "@/lib/persian";

interface NavbarProps {
  favoritesCount?: number;
  showFavoritesOnly?: boolean;
  onToggleFavoritesOnly?: () => void;
  onOpenAuditor?: () => void;
}

export function Navbar({
  favoritesCount = 0,
  showFavoritesOnly = false,
  onToggleFavoritesOnly,
  onOpenAuditor,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md transition-colors dark:border-slate-800/90 dark:bg-[#0f1520]/95">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2.5 px-4 sm:px-6">
        {/* Clean Minimal Brand */}
        <Link
          href="/"
          className="group flex items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-torob-red/60"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-torob-red text-white shadow-sm transition-transform duration-200 group-hover:scale-105">
            <Home className="h-[18px] w-[18px]" strokeWidth={2.4} />
          </div>
          <span className="whitespace-nowrap text-[16px] sm:text-[17px] font-extrabold tracking-tight text-torob-ink dark:text-white">
            تُرُبِ ویلا
          </span>
        </Link>

        {/* Minimal Navigation Actions + Dark Mode Toggle */}
        <nav aria-label="منوی اصلی" className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {onOpenAuditor && (
            <button
              type="button"
              onClick={onOpenAuditor}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200 bg-white px-3 sm:px-3.5 py-2 text-xs font-bold text-torob-ink transition-colors hover:border-torob-emerald/50 hover:bg-emerald-50/50 hover:text-torob-emerald active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-torob-emerald dark:border-slate-700/80 dark:bg-slate-800/90 dark:text-slate-100 dark:hover:border-emerald-500/50 dark:hover:text-emerald-400"
            >
              <Link2 className="h-3.5 w-3.5 text-torob-emerald dark:text-emerald-400" />
              <span>بررسی لینک</span>
            </button>
          )}

          {onToggleFavoritesOnly && (
            <button
              type="button"
              onClick={onToggleFavoritesOnly}
              aria-pressed={showFavoritesOnly}
              aria-label="نشان‌شده‌ها"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 sm:px-3 py-2 text-xs font-bold transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-torob-red",
                showFavoritesOnly
                  ? "border-torob-red/40 bg-rose-50 text-torob-red dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-400"
                  : "border-slate-200 bg-white text-torob-ink hover:border-slate-300 dark:border-slate-700/80 dark:bg-slate-800/90 dark:text-slate-100 dark:hover:border-slate-600"
              )}
            >
              <Heart
                className={cn(
                  "h-3.5 w-3.5",
                  showFavoritesOnly || favoritesCount > 0
                    ? "fill-torob-red text-torob-red"
                    : "text-torob-muted dark:text-slate-400"
                )}
              />
              <span className="hidden sm:inline">نشان‌شده‌ها</span>
              {favoritesCount > 0 && (
                <span className="tabular-nums flex h-4 min-w-[16px] items-center justify-center rounded-full bg-torob-red px-1 text-[10px] font-extrabold text-white">
                  {toPersianDigits(favoritesCount)}
                </span>
              )}
            </button>
          )}

          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
