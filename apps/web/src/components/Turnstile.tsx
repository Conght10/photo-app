'use client';

import { useEffect, useRef } from 'react';

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading: Promise<void> | null = null;

/** Nạp script Turnstile một lần, gắn nonce của CSP (proxy.ts). */
function loadScript(nonce: string): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_SRC;
    script.async = true;
    script.nonce = nonce;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null;
      reject(new Error('turnstile load failed'));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/**
 * Widget Cloudflare Turnstile (docs/14 T1). Token dùng một lần: đổi `resetKey` để lấy token mới
 * sau mỗi lần gửi thất bại.
 */
export function Turnstile({
  siteKey,
  nonce,
  resetKey,
  label,
  onToken,
  onError,
}: {
  siteKey: string;
  nonce: string;
  resetKey: number;
  label: string;
  onToken: (token: string | null) => void;
  onError: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const callbacks = useRef({ onToken, onError });
  callbacks.current = { onToken, onError };

  useEffect(() => {
    let alive = true;
    loadScript(nonce)
      .then(() => {
        if (!alive || !box.current || !window.turnstile || widget.current) return;
        widget.current = window.turnstile.render(box.current, {
          sitekey: siteKey,
          language: 'vi',
          callback: (t: string) => callbacks.current.onToken(t),
          'expired-callback': () => callbacks.current.onToken(null),
          'error-callback': () => callbacks.current.onError(),
        });
      })
      .catch(() => callbacks.current.onError());
    return () => {
      alive = false;
      if (widget.current && window.turnstile) window.turnstile.remove(widget.current);
      widget.current = null;
    };
  }, [siteKey, nonce]);

  useEffect(() => {
    if (resetKey > 0 && widget.current && window.turnstile) {
      callbacks.current.onToken(null);
      window.turnstile.reset(widget.current);
    }
  }, [resetKey]);

  return <div ref={box} aria-label={label} className="min-h-[65px]" />;
}
