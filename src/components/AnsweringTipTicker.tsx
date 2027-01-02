/**
 * Rotating Tip ticker rendered right beneath the "Thinking / Answering..." indicator
 * in both ChatView and FloatingAiAssistant. Clicking skips to the next Tip immediately.
 */

import { useEffect, useState } from "react";
import { Lightbulb } from "lucide-react";
import type { AppLanguage } from "@/src/lib/storage";
import { ANSWERING_TIPS } from "@/src/shared/agentDataEngine";

interface AnsweringTipTickerProps {
  language: AppLanguage;
  active: boolean;
  compact?: boolean;
}

export function AnsweringTipTicker({
  language,
  active,
  compact = false,
}: AnsweringTipTickerProps) {
  const isEn = language === "en";
  const [tipIndex, setTipIndex] = useState<number>(() =>
    Math.floor(Math.random() * ANSWERING_TIPS.length)
  );

  useEffect(() => {
    if (!active) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const intervalMs = prefersReduced ? 5500 : 3500;
    const timer = window.setInterval(() => {
      setTipIndex((prev) => (prev + 1) % ANSWERING_TIPS.length);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [active]);

  const currentTip = ANSWERING_TIPS[tipIndex % ANSWERING_TIPS.length];
  if (!currentTip) return null;

  return (
    <button
      type="button"
      data-testid="answering-tip-ticker"
      onClick={() => setTipIndex((prev) => (prev + 1) % ANSWERING_TIPS.length)}
      title={isEn ? "Tap for next tip" : "Nhấn để xem mẹo kế tiếp"}
      className={`mt-1.5 flex w-full items-start gap-1.5 rounded-lg border border-[#E4DCCB] bg-[#FBF8F1] text-left text-[#525B50] transition-colors hover:border-[#C6D8CB] hover:bg-[#F3EDE0] ${
        compact
          ? "min-h-[38px] px-2 py-1.5 text-[11px] leading-snug"
          : "min-h-[40px] max-w-md px-2.5 py-2 text-xs leading-relaxed"
      }`}
    >
      <Lightbulb
        className={`mt-0.5 shrink-0 text-[#B45309] ${
          compact ? "h-3 w-3" : "h-3.5 w-3.5"
        }`}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1">
        <strong className="mr-1 font-semibold text-[#1B4B2C]">
          {isEn ? "Tip:" : "Tip:"}
        </strong>
        {isEn ? currentTip.textEn : currentTip.textVi}
      </span>
    </button>
  );
}
