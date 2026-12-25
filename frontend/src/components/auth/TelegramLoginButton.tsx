"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export interface TelegramWidgetUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number;
  hash: string;
}

declare global {
  interface Window {
    onKellaTelegramAuth?: (user: TelegramWidgetUser) => void;
  }
}

interface TelegramLoginButtonProps {
  onError?: (message: string) => void;
  redirectTo?: string;
}

export function TelegramLoginButton({
  onError,
  redirectTo = "/dashboard",
}: TelegramLoginButtonProps) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(false);
  const [showFallbackNote, setShowFallbackNote] = useState(false);
  const botUsername = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME?.trim();

  useEffect(() => {
    if (!botUsername || !containerRef.current) return;

    const container = containerRef.current;
    container.innerHTML = "";

    window.onKellaTelegramAuth = async (user: TelegramWidgetUser) => {
      setLoading(true);
      try {
        const res = await fetch("/api/auth/telegram", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(user),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          onError?.(data.error || "Telegram authentication failed.");
          setLoading(false);
          return;
        }
        router.push(redirectTo);
        router.refresh();
      } catch {
        onError?.("Network error verifying Telegram login.");
        setLoading(false);
      }
    };

    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-widget.js?22";
    script.async = true;
    script.setAttribute("data-telegram-login", botUsername);
    script.setAttribute("data-size", "medium");
    script.setAttribute("data-userpic", "false");
    script.setAttribute("data-radius", "20");
    script.setAttribute("data-request-access", "write");
    script.setAttribute("data-onauth", "onKellaTelegramAuth(user)");
    container.appendChild(script);

    return () => {
      delete window.onKellaTelegramAuth;
      container.innerHTML = "";
    };
  }, [botUsername, onError, redirectTo, router]);

  if (!botUsername) {
    return (
      <div className="flex flex-col gap-1">
        <button
          type="button"
          onClick={() => setShowFallbackNote((prev) => !prev)}
          aria-label="Continue with Telegram"
          className="w-full inline-flex items-center justify-center gap-1.5 sm:gap-2 py-2.5 px-2 sm:px-3 rounded-full bg-surface border border-border hover:border-primary/60 hover:bg-surface-elevated transition-colors font-label text-xs sm:text-label-sm text-on-surface whitespace-nowrap"
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="10" fill="#26A5E4" />
            <path
              fill="#FFFFFF"
              d="M16.9 7.8L15 16.7c-.1.6-.5.8-1 .5l-2.8-2.1-1.3 1.3c-.2.2-.3.3-.6.3l.2-2.8 5.2-4.7c.2-.2-.1-.3-.4-.1L8 13.1l-2.7-.9c-.6-.2-.6-.6.1-.9l10.6-4.1c.5-.2.9.1.9.6z"
            />
          </svg>
          <span>Telegram</span>
        </button>
        {showFallbackNote && (
          <p className="font-mono text-[10px] text-on-surface-muted text-center">
            Set NEXT_PUBLIC_TELEGRAM_BOT_USERNAME to enable Telegram widget.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="relative w-full overflow-hidden rounded-full">
      {/* Styled pill button matching Google & GitHub */}
      <button
        type="button"
        aria-label="Continue with Telegram"
        disabled={loading}
        className="w-full inline-flex items-center justify-center gap-1.5 sm:gap-2 py-2.5 px-2 sm:px-3 rounded-full bg-surface border border-border hover:border-primary/60 hover:bg-surface-elevated transition-colors font-label text-xs sm:text-label-sm text-on-surface disabled:opacity-60 whitespace-nowrap"
      >
        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#26A5E4" />
          <path
            fill="#FFFFFF"
            d="M16.9 7.8L15 16.7c-.1.6-.5.8-1 .5l-2.8-2.1-1.3 1.3c-.2.2-.3.3-.6.3l.2-2.8 5.2-4.7c.2-.2-.1-.3-.4-.1L8 13.1l-2.7-.9c-.6-.2-.6-.6.1-.9l10.6-4.1c.5-.2.9.1.9.6z"
          />
        </svg>
        <span>{loading ? "Verifying..." : "Telegram"}</span>
      </button>

      {/* Transparent Telegram Login Widget iframe overlaid cleanly inside the pill bounds */}
      {!loading && (
        <div
          ref={containerRef}
          className="absolute inset-0 flex items-center justify-center opacity-[0.01] scale-125 cursor-pointer"
        />
      )}
    </div>
  );
}
