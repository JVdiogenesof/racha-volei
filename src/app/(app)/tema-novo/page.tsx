import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { ThemeTestSwitch } from "./ThemeTestSwitch";
import { THEME_2027_TESTERS } from "@/lib/theme2027";


/** Teste do visual 2027 (roxo + verde-limão). Só JV; vale só neste aparelho. */
export default async function TemaNovoPage() {
  const profile = await requireProfile();
  if (!THEME_2027_TESTERS.has(profile.id)) notFound();
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-black">Visual 2027 (teste)</h1>
      <p className="text-sm text-white/70">
        Roxo com verde-limão e o fundo com brilhos da retrospectiva. Já vem ligado na sua conta; aqui você desliga ou liga de novo neste aparelho. Ligue e navegue pelo app
        normalmente para ver como fica.
      </p>
      <ThemeTestSwitch />
    </div>
  );
}
