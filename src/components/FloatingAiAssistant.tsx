/**
 * Floating circular AI Helper button in the bottom-right corner across notebook tabs.
 * Tapping opens a compact live mini-chat drawer/popover in place sharing the active
 * conversation, local AI, Wi-Fi Google AI bridge, and quick camera shortcut.
 */

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Camera,
  GraduationCap,
  Leaf,
  Loader2,
  Maximize2,
  MessageSquareText,
  SendHorizontal,
  Wifi,
  X,
} from "lucide-react";
import { AnsweringTipTicker } from "@/src/components/AnsweringTipTicker";
import type { BridgeConnectionState } from "@/src/lib/geminiBridgeClient";
import type { AppLanguage } from "@/src/lib/storage";
import type { ChatMessage } from "@/src/shared/longan";

interface FloatingAiAssistantProps {
  language: AppLanguage;
  open: boolean;
  onToggleOpen: (next: boolean) => void;
  messages: ChatMessage[];
  isStreaming: boolean;
  bridgeState: BridgeConnectionState;
  pendingReviewCount?: number;
  hasUnread?: boolean;
  onSendMessage: (text: string) => void;
  onExpandFullChat: () => void;
  onRequestCamera: () => void;
  onOpenTrainingCenter?: () => void;
}

const QUICK_PROMPTS_VI = [
  "Dấu hiệu sớm bệnh chổi rồng?",
  "Nên tỉa cành khi nào?",
  "Cách phân biệt nhện lông nhung?",
];

const QUICK_PROMPTS_EN = [
  "Early signs of witches' broom?",
  "When should I prune shoots?",
  "How to spot gall mites?",
];

export function FloatingAiAssistant({
  language,
  open,
  onToggleOpen,
  messages,
  isStreaming,
  bridgeState,
  pendingReviewCount = 0,
  hasUnread = false,
  onSendMessage,
  onExpandFullChat,
  onRequestCamera,
  onOpenTrainingCenter,
}: FloatingAiAssistantProps) {
  const isEn = language === "en";
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onToggleOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onToggleOpen]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      endRef.current?.scrollIntoView({ block: "end", behavior: "auto" });
      inputRef.current?.focus();
    }, 80);
    return () => window.clearTimeout(timer);
  }, [open, messages.length, isStreaming]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || isStreaming) return;
    setDraft("");
    onSendMessage(clean);
  };

  const recentMessages = messages.slice(-16);
  const quickPrompts = isEn ? QUICK_PROMPTS_EN : QUICK_PROMPTS_VI;

  return (
    <>
      {/* Floating compact chat popover / mobile sheet */}
      {open ? (
        <div
          role="dialog"
          aria-modal="false"
          aria-label={isEn ? "Quick AI Helper" : "Trợ lý hỏi đáp nhanh"}
          data-testid="floating-ai-panel"
          className="nx-card-in fixed bottom-[calc(var(--bottom-nav-h)+var(--safe-bottom)+4.5rem)] right-3 z-40 flex h-[min(460px,65dvh)] w-[min(360px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-[#DDD5C5] bg-white shadow-xl md:bottom-20 md:right-5 md:h-[490px] md:w-[372px]"
        >
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#E4DCCB] bg-[#FBF8F1] px-3 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#24613A] text-white">
                <Leaf className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-[#1F241E]">
                  {isEn ? "AI Helper" : "Trợ lý hỏi đáp"}
                </div>
                <div className="flex items-center gap-1 truncate text-[10px] text-[#525B50]">
                  {bridgeState.status === "active" ? (
                    <>
                      <Wifi className="h-3 w-3 shrink-0 text-[#24613A]" />
                      <span>
                        {isEn ? "Google AI active" : "Google AI đang bật"}
                      </span>
                    </>
                  ) : (
                    <span>
                      {isEn ? "Offline local AI" : "AI cục bộ offline"}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {onOpenTrainingCenter ? (
                <button
                  type="button"
                  onClick={() => {
                    onToggleOpen(false);
                    onOpenTrainingCenter();
                  }}
                  title={isEn ? "AI Training Center" : "Trung tâm luyện AI"}
                  aria-label={isEn ? "AI Training Center" : "Trung tâm luyện AI"}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#525B50] hover:bg-[#E7F1EA] hover:text-[#1B4B2C]"
                >
                  <GraduationCap className="h-4 w-4" />
                </button>
              ) : null}
              <button
                type="button"
                data-testid="floating-ai-expand-btn"
                onClick={() => {
                  onToggleOpen(false);
                  onExpandFullChat();
                }}
                title={isEn ? "Open full chat" : "Mở trang chat đầy đủ"}
                aria-label={isEn ? "Open full chat" : "Mở trang chat đầy đủ"}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#525B50] hover:bg-[#E7F1EA] hover:text-[#1B4B2C]"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onToggleOpen(false)}
                aria-label={isEn ? "Minimize assistant" : "Thu gọn trợ lý"}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#525B50] hover:bg-[#F3EDE0] hover:text-[#1F241E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="nx-scroll-touch min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
            {recentMessages.length === 0 ? (
              <div className="space-y-2.5 pt-2">
                <p className="text-xs leading-relaxed text-[#525B50]">
                  {isEn
                    ? "Ask quick questions about longan cultivars, care, or witches' broom right over your notebook page."
                    : "Hỏi nhanh về giống nhãn, chăm sóc hoặc dấu hiệu chổi rồng ngay trên trang sổ tay này."}
                </p>
                <div className="space-y-1.5">
                  {quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => onSendMessage(prompt)}
                      className="block w-full rounded-lg border border-[#E4DCCB] bg-[#FBF8F1] px-2.5 py-2 text-left text-xs font-medium text-[#1F241E] transition-colors hover:border-[#24613A] hover:bg-[#E7F1EA]"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              recentMessages.map((msg) => {
                const isUser = msg.role === "user";
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[86%] break-words rounded-xl px-3 py-2 text-xs leading-relaxed ${
                        isUser
                          ? "rounded-br-sm border border-[#C6D8CB] bg-[#E7F1EA] text-[#15241A]"
                          : "rounded-bl-sm border border-[#E4DCCB] bg-[#FBF8F1] text-[#1F241E]"
                      }`}
                    >
                      {msg.scanResult ? (
                        <div className="font-medium text-[#1B4B2C]">
                          {msg.scanResult.name} ({Math.round(msg.scanResult.confidence * 100)}%)
                        </div>
                      ) : msg.text ? (
                        <div className="whitespace-pre-wrap">{msg.text}</div>
                      ) : (
                        <div className="flex flex-col items-start">
                          <span className="inline-flex items-center gap-1.5 text-[#525B50]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#24613A]" />
                            <span>{isEn ? "Checking…" : "Đang trả lời…"}</span>
                          </span>
                          <AnsweringTipTicker
                            language={language}
                            active={isStreaming}
                            compact
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={endRef} />
          </div>

          {/* Composer */}
          <form
            onSubmit={handleSubmit}
            className="flex shrink-0 items-center gap-1.5 border-t border-[#E4DCCB] bg-[#FBF8F1] p-2"
          >
            <button
              type="button"
              onClick={() => {
                onToggleOpen(false);
                onRequestCamera();
              }}
              title={isEn ? "Check leaf photo" : "Chụp kiểm tra lá"}
              aria-label={isEn ? "Check leaf photo" : "Chụp kiểm tra lá"}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E4DCCB] bg-white text-[#24613A] hover:bg-[#E7F1EA]"
            >
              <Camera className="h-4 w-4" />
            </button>
            <input
              ref={inputRef}
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={isEn ? "Ask a question…" : "Nhập câu hỏi nhanh…"}
              className="min-h-[36px] min-w-0 flex-1 rounded-lg border border-[#E4DCCB] bg-white px-2.5 text-xs text-[#1F241E] placeholder:text-[#6B756A] focus:border-[#24613A] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!draft.trim() || isStreaming}
              aria-label={isEn ? "Send message" : "Gửi tin nhắn"}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#24613A] text-white transition-colors hover:bg-[#1B4B2C] disabled:opacity-45"
            >
              <SendHorizontal className="h-4 w-4" />
            </button>
          </form>
        </div>
      ) : null}

      {/* Circular Launcher Button (bottom-right above mobile tab bar) */}
      <button
        type="button"
        data-testid="floating-ai-fab"
        aria-expanded={open}
        aria-label={
          open
            ? isEn
              ? "Close AI Helper"
              : "Đóng trợ lý hỏi đáp"
            : isEn
              ? "Open AI Helper"
              : "Mở trợ lý hỏi đáp"
        }
        onClick={() => onToggleOpen(!open)}
        className="fixed bottom-[calc(var(--bottom-nav-h)+var(--safe-bottom)+0.75rem)] right-3.5 z-40 flex h-[50px] w-[50px] items-center justify-center rounded-full border border-[#1B4B2C] bg-[#24613A] text-white shadow-lg transition-transform duration-150 hover:scale-105 hover:bg-[#1B4B2C] active:scale-95 md:bottom-5 md:right-5"
      >
        {open ? (
          <X className="h-5 w-5" />
        ) : (
          <MessageSquareText className="h-5 w-5" />
        )}
        {!open && (hasUnread || pendingReviewCount > 0) ? (
          <span
            aria-label={
              pendingReviewCount > 0
                ? isEn
                  ? `${pendingReviewCount} drafts pending review`
                  : `${pendingReviewCount} bản nháp chờ duyệt`
                : isEn
                  ? "New update"
                  : "Có cập nhật mới"
            }
            className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-white bg-[#A63A2B] px-1 text-[10px] font-bold leading-none text-white tabular-nums"
          >
            {pendingReviewCount > 0 ? pendingReviewCount : ""}
          </span>
        ) : null}
      </button>
    </>
  );
}
