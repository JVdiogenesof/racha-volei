"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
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
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((message: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2800);
  }, []);

  const dismiss = useCallback((id: number) => setToasts((prev) => prev.filter((t) => t.id !== id)), []);

  // Erro: mostra o NOME do problema, o motivo e fica mais tempo na tela.
  const showError = useCallback((message: string) => {
    const info = describeError(message);
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message: info.text, error: { kind: info.kind, title: info.title } }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 8000);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast, showError }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => {
          if (t.error) {
            const Icon = ERROR_ICONS[t.error.kind];
            return (
              <div
                key={t.id}
                role="alert"
                className="animate-toast-in pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border border-red-300/40 bg-[#3a0d1c] p-3.5 text-white shadow-xl shadow-black/40"
              >
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-500/25 text-red-200">
                  <Icon className="h-4 w-4" strokeWidth={2.25} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-black leading-tight text-red-100">{t.error.title}</p>
                  <p className="mt-0.5 text-sm leading-snug text-white/85">{t.message}</p>
                </div>
                <button type="button" onClick={() => dismiss(t.id)} aria-label="Fechar aviso" className="-m-1 shrink-0 rounded-full p-1.5 text-white/60 hover:bg-white/10 hover:text-white">
                  <X className="h-4 w-4" />
                </button>
              </div>
            );
          }
          return (
            <div
              key={t.id}
              className="animate-toast-in pointer-events-auto flex max-w-full items-center gap-2 rounded-2xl bg-brand-navy px-4 py-2.5 text-sm font-medium text-white shadow-lg"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-green-400" strokeWidth={2} />
              {t.message}
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
