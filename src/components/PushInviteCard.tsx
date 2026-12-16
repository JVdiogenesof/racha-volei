"use client";

import { useEffect, useState } from "react";
import { BellRing, Loader2, X } from "lucide-react";
import { savePushSubscription } from "@/app/(app)/perfil/actions";
import { getCurrentPushSubscription, subscribeToPush, supportsPushNotifications } from "@/lib/pushClient";
import { actionErrorMessage } from "@/lib/userError";
import { OPEN_PWA_INSTALL_EVENT } from "./PwaInstallPrompt";
import { useToast } from "./Toast";

const SNOOZE_KEY = "vpa-push-card-dismissed-at";
const DAY = 24 * 60 * 60 * 1000;

/** activate: dá para ligar aqui; install: precisa instalar o app antes; blocked: recusou no celular. */
type Mode = "hidden" | "activate" | "install" | "blocked";

/**
 * Cartão no Início para quem ainda não recebe avisos neste celular. A janela de
 * convite (PushPermissionPrompt) só abre no app instalado; o cartão também
 * aparece no navegador, onde está a maioria de quem não ativou.
 */
export function PushInviteCard({ inList }: { inList: boolean }) {
  const [mode, setMode] = useState<Mode>("hidden");
  const [busy, setBusy] = useState(false);
  const { showToast, showError } = useToast();

  useEffect(() => {
    let cancelled = false;
    async function check(): Promise<Mode> {
      // No computador não é o lugar de cobrar isso.
      if (!window.matchMedia("(pointer: coarse)").matches) return "hidden";
      // Quem está numa lista é lembrado no dia seguinte; os outros, depois de 3 dias.
      const dismissedAt = Number(window.localStorage.getItem(SNOOZE_KEY));
      if (Date.now() - dismissedAt < (inList ? DAY : 3 * DAY)) return "hidden";
      if (!supportsPushNotifications()) return "install";
      if (Notification.permission === "denied") return "blocked";
      return (await getCurrentPushSubscription()) ? "hidden" : "activate";
    }
    check().then((next) => { if (!cancelled) setMode(next); }, () => {});
    return () => { cancelled = true; };
  }, [inList]);

  if (mode === "hidden") return null;

  function dismiss() {
    window.localStorage.setItem(SNOOZE_KEY, String(Date.now()));
    setMode("hidden");
  }

  async function activate() {
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!publicKey) return showToast("Notificações ainda não configuradas nesse ambiente.");
    setBusy(true);
    try {
      if ((await Notification.requestPermission()) !== "granted") {
        setMode(Notification.permission === "denied" ? "blocked" : "activate");
        return;
      }
      const subscription = await subscribeToPush(publicKey);
      await savePushSubscription(subscription.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } });
      setMode("hidden");
      showToast("Notificações ativadas!");
    } catch (error) {
      showError(actionErrorMessage(error, "Não foi possível ativar as notificações."));
    } finally {
      setBusy(false);
    }
  }

  const text = {
    activate: inList
      ? "Você está numa lista: ative para saber na hora se abrir vaga, sair o time ou vencer o pagamento."
      : "Saiba na hora quando a lista abrir, os times saírem e tiver recado.",
    install: "Para receber os avisos, instale o app do VPA na tela inicial do celular e abra por ele.",
    blocked: "Os avisos estão bloqueados neste celular. Libere as notificações do VPA nos ajustes do aparelho.",
  }[mode];

  return (
    <section aria-label="Ativar notificações" className="relative rounded-2xl border border-fuchsia-300/40 bg-gradient-to-br from-fuchsia-500/20 to-violet-700/25 p-3.5">
      <button type="button" onClick={dismiss} aria-label="Fechar por enquanto" className="absolute right-1.5 top-1.5 grid h-10 w-10 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white">
        <X className="h-4 w-4" />
      </button>
      <p className="flex items-center gap-2 pr-9 text-base font-black text-white">
        <BellRing className="h-5 w-5 shrink-0 text-fuchsia-200" /> Não perca sua vaga
      </p>
      <p className="mt-1 text-sm leading-relaxed text-white/80">{text}</p>
      {mode !== "blocked" && (
        <button
          type="button"
          disabled={busy}
          onClick={mode === "activate" ? activate : () => window.dispatchEvent(new Event(OPEN_PWA_INSTALL_EVENT))}
          className="mt-2.5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-black text-violet-800 disabled:opacity-60"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {mode === "activate" ? "Ativar notificações" : "Ver como instalar"}
        </button>
      )}
    </section>
  );
}
