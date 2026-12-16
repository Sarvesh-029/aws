"use client";

import { useEffect, useRef, useState } from "react";

interface ChatMessageItem {
  id: string;
  nickname: string;
  body: string;
  createdAt: string;
}

interface CommunityChatProps {
  room?: string;
}

const NICK_STORAGE_KEY = "chat-nick";
const POLL_INTERVAL_MS = 4000;

function formatTimeHHMM(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export default function CommunityChat({
  room = "maharashtra",
}: CommunityChatProps) {
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [nickname, setNickname] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      return (window.localStorage.getItem(NICK_STORAGE_KEY) ?? "").slice(0, 20);
    } catch {
      return "";
    }
  });
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [flaggedIds, setFlaggedIds] = useState<Record<string, boolean>>({});

  const lastCursorRef = useRef<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const handleNicknameChange = (value: string) => {
    const next = value.slice(0, 20);
    setNickname(next);
    try {
      window.localStorage.setItem(NICK_STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors
    }
  };

  useEffect(() => {
    lastCursorRef.current = null;
    const controller = new AbortController();

    const poll = async () => {
      try {
        const params = new URLSearchParams({ room });
        if (lastCursorRef.current) {
          params.set("after", lastCursorRef.current);
        }

        const res = await fetch(`/api/chat?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });

        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          if (!lastCursorRef.current && data.error) {
            setError(data.error);
          }
          return;
        }

        const data = (await res.json()) as { messages?: ChatMessageItem[] };
        const incoming = Array.isArray(data.messages) ? data.messages : [];

        if (incoming.length > 0) {
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            const merged = [...prev];
            for (const msg of incoming) {
              if (!seen.has(msg.id)) {
                seen.add(msg.id);
                merged.push(msg);
              }
            }
            return merged;
          });
          lastCursorRef.current = incoming[incoming.length - 1].createdAt;
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
      } finally {
        setLoadingInitial(false);
      }
    };

    void poll();

    const intervalId = window.setInterval(() => {
      if (document.hidden) return;
      void poll();
    }, POLL_INTERVAL_MS);

    return () => {
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [room]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSend = async () => {
    if (sending) return;
    setError(null);

    const trimmedNick = nickname.trim();
    const trimmedBody = body.trim();

    if (trimmedNick.length < 2 || trimmedNick.length > 20) {
      setError("Nickname must be between 2 and 20 characters.");
      return;
    }
    if (trimmedBody.length < 1 || trimmedBody.length > 300) {
      setError("Message must be between 1 and 300 characters.");
      return;
    }

    setSending(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          room,
          nickname: trimmedNick,
          body: trimmedBody,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        message?: ChatMessageItem;
        error?: string;
      };

      if (!res.ok) {
        setError(data.error || "Failed to send message.");
        return;
      }

      if (data.message) {
        const created = data.message;
        setMessages((prev) => {
          if (prev.some((m) => m.id === created.id)) return prev;
          return [...prev, created];
        });
        lastCursorRef.current = created.createdAt;
      }
      setBody("");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleFlag = async (id: string) => {
    if (flaggedIds[id]) return;
    setFlaggedIds((prev) => ({ ...prev, [id]: true }));
    try {
      await fetch(`/api/chat/${encodeURIComponent(id)}/flag`, {
        method: "POST",
      });
    } catch {
      // Keep UI responsive even if network fails
    }
  };

  return (
    <div className="flex flex-col h-full bg-white text-slate-900">
      {/* Top safety disclaimer banner */}
      <div className="bg-amber-50 border-b border-amber-200 px-3 py-1.5 text-[11px] leading-snug text-amber-900 shrink-0">
        Community chat is unverified. For emergencies call 112. Don&apos;t share
        phone numbers or exact home addresses.
      </div>

      {/* Scrollable message list */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-2.5">
        {loadingInitial ? (
          <p className="text-xs text-slate-500 text-center py-6">
            Loading messages...
          </p>
        ) : messages.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-6">
            No messages in the last 24 hours. Share a local update below.
          </p>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2 mb-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-bold text-slate-900 truncate">
                    {msg.nickname}
                  </span>
                  <span className="text-[11px] text-slate-500 shrink-0">
                    {formatTimeHHMM(msg.createdAt)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleFlag(msg.id)}
                  disabled={Boolean(flaggedIds[msg.id])}
                  className="text-[11px] text-slate-500 hover:text-red-600 disabled:text-slate-400 shrink-0 cursor-pointer disabled:cursor-default"
                >
                  {flaggedIds[msg.id] ? "Reported" : "Report"}
                </button>
              </div>
              <p className="text-slate-800 break-words whitespace-pre-wrap leading-relaxed">
                {msg.body}
              </p>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {/* Inline error */}
      {error && (
        <div className="px-3 py-1 bg-red-50 border-t border-red-200 text-xs text-red-600 shrink-0">
          {error}
        </div>
      )}

      {/* Bottom input row */}
      <div className="border-t border-slate-200 bg-slate-50 p-2 flex items-center gap-1.5 shrink-0">
        <input
          type="text"
          value={nickname}
          onChange={(e) => handleNicknameChange(e.target.value)}
          onKeyDown={handleKeyDown}
          maxLength={20}
          placeholder="Name"
          aria-label="Nickname"
          className="w-20 sm:w-28 shrink-0 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500"
        />
        <input
          type="text"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={handleKeyDown}
          maxLength={300}
          placeholder="Share local condition..."
          aria-label="Message"
          className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500"
        />
        <button
          type="button"
          onClick={() => void handleSend()}
          disabled={sending}
          className="shrink-0 rounded-lg bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer disabled:cursor-not-allowed"
        >
          {sending ? "..." : "Send"}
        </button>
      </div>
    </div>
  );
}
