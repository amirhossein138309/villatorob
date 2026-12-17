"use client";

import { useEffect } from "react";
import { ShieldCheck, X } from "lucide-react";
import { UrlAuditorPanel } from "./UrlAuditorPanel";
import type { DayType } from "@/lib/types";
import type { LiveAuditResult } from "@/lib/clientEngine";

interface UrlAuditorModalProps {
  open: boolean;
  defaultGuests: number;
  defaultDayType: DayType;
  result: LiveAuditResult | null;
  onResultChange: (res: LiveAuditResult | null) => void;
  onClose: () => void;
}

export function UrlAuditorModal({
  open,
  defaultGuests,
  defaultDayType,
  result,
  onResultChange,
  onClose,
}: UrlAuditorModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="راستی‌آزمایی زنده لینک ویلا"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-5 backdrop-blur-xs"
    >
      <div className="absolute inset-0" onClick={onClose} />
      <div className="animate-modal-in relative z-10 flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#101622] dark:text-slate-100">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-torob-emerald dark:bg-emerald-950/60 dark:text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-torob-ink dark:text-white">
                لینک ویلا داری؟ واقعیتش رو ببین
              </h2>
              <p className="text-[11px] text-torob-muted dark:text-slate-400">
                لینک هر ویلا از جاباما، جاجیگا یا شب رو بذار تا قیمت واقعی و جایگزین‌های بهترش رو نشون بدیم
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="rounded-full p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-torob-ink dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 bg-torob-bg/60 dark:bg-[#0b0f17]/80">
          <UrlAuditorPanel
            defaultGuests={defaultGuests}
            defaultDayType={defaultDayType}
            result={result}
            onResultChange={onResultChange}
          />
        </div>
      </div>
    </div>
  );
}
