"use client";

import { useSyncExternalStore } from "react";

const KEY = "vpa-tema";
const subscribe = (cb: () => void) => {
  window.addEventListener("vpa-tema", cb);
  return () => window.removeEventListener("vpa-tema", cb);
};
const read = () => document.documentElement.classList.contains("tema-2027");

export function ThemeTestSwitch() {
  const on = useSyncExternalStore(subscribe, read, () => false);
  function set(next: boolean) {
    try {
      if (next) localStorage.setItem(KEY, "2027");
      else localStorage.setItem(KEY, "off");
    } catch {}
    document.documentElement.classList.toggle("tema-2027", next);
    window.dispatchEvent(new Event("vpa-tema"));
  }
  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm">
        Agora: <b>{on ? "visual novo (2027)" : "visual atual"}</b>
      </div>
      <button type="button" onClick={() => set(true)} className="w-full rounded-2xl bg-fuchsia-400 py-3 font-black text-white">
        Ligar visual novo
      </button>
      <button type="button" onClick={() => set(false)} className="w-full rounded-2xl border border-white/15 py-3 font-bold">
        Voltar ao visual atual
      </button>
    </div>
  );
}
