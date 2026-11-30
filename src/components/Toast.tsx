"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, CreditCard, Clock, Lock, SearchX, UsersRound, WifiOff, X } from "lucide-react";
import { describeError, type ErrorKind } from "@/lib/userError";

type ToastItem = { id: number; message: string; error?: { kind: ErrorKind; title: string } };

const ToastContext = createContext<{ showToast: (message: string) => void; showError: (message: string) => void } | null>(null);

const ERROR_ICONS: Record<ErrorKind, typeof AlertTriangle> = {
  session: Lock,
  permission: Lock,
  connection: WifiOff,
  deadline: Clock,
  spot: UsersRound,
  payment: CreditCard,
  notfound: SearchX,
  done: CheckCircle2,
  invalid: AlertTriangle,
  generic: AlertTriangle,
};

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast precisa estar dentro de um ToastProvider.");
  return ctx;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  // Um aviso por vez: o mais novo substitui o anterior.
  const [toast, setToast] = useState<ToastItem | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((item: ToastItem, duration: number) => {
    if (timer.current) clearTimeout(timer.current);
    setToast(item);
    timer.current = setTimeout(() => setToast(null), duration);
  }, []);

  const showToast = useCallback((message: string) => show({ id: Date.now() + Math.random(), message }, 2800), [show]);

  const dismiss = useCallback(() => setToast(null), []);

  // Erro: mostra o NOME do problema, o motivo e fica mais tempo na tela.
  const showError = useCallback((message: string) => {
    const info = describeError(message);
    // Mensagem mais longa fica um pouco mais, para dar tempo de ler.
    const duration = Math.min(9000, Math.max(4500, info.text.length * 70));
    show({ id: Date.now() + Math.random(), message: info.text, error: { kind: info.kind, title: info.title } }, duration);
  }, [show]);

  return (
    <ToastContext.Provider value={{ showToast, showError }}>
      {children}
      <div className="pointer-events-none fixed inset-0 z-[100] flex items-center justify-center px-6" aria-live="polite">
        {toast?.error ? (
          (() => {
            const Icon = ERROR_ICONS[toast.error.kind];
            return (
              <div
                key={toast.id}
                role="alert"
                onClick={dismiss}
                className="animate-toast-in pointer-events-auto relative flex w-full max-w-xs flex-col items-center gap-2 rounded-3xl border border-red-300/40 bg-[#3a0d1c] px-5 py-5 text-center text-white shadow-2xl shadow-black/60"
              >
                <button type="button" onClick={dismiss} aria-label="Fechar aviso" className="absolute right-2 top-2 rounded-full p-1.5 text-white/60 hover:bg-white/10 hover:text-white">
                  <X className="h-4 w-4" />
                </button>
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-red-500/25 text-red-200">
                  <Icon className="h-5 w-5" strokeWidth={2.25} />
                </span>
                <p className="text-base font-black leading-tight text-red-100">{toast.error.title}</p>
                <p className="break-words text-sm leading-snug text-white/90">{toast.message}</p>
              </div>
            );
          })()
        ) : toast ? (
          <div
            key={toast.id}
            role="status"
            onClick={dismiss}
            className="animate-toast-in pointer-events-auto flex max-w-xs flex-col items-center gap-2 rounded-3xl border border-white/15 bg-brand-navy px-5 py-4 text-center text-sm font-bold text-white shadow-2xl shadow-black/60"
          >
            <CheckCircle2 className="h-7 w-7 text-green-400" strokeWidth={2} />
            <span className="break-words">{toast.message}</span>
          </div>
        ) : null}
      </div>
    </ToastContext.Provider>
  );
}
