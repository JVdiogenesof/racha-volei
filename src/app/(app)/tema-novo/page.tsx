import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { ThemeTestSwitch } from "./ThemeTestSwitch";

const TESTERS = new Set(["ea6c4b3a-a774-4ccd-a705-c14220193812", "8048d01b-6fca-4b92-afb4-22677d392d47"]);

/** Teste do visual 2027 (roxo + verde-limão). Só JV e Vidal; vale só neste aparelho. */
export default async function TemaNovoPage() {
  const profile = await requireProfile();
  if (!TESTERS.has(profile.id)) notFound();
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-black">Visual 2027 (teste)</h1>
      <p className="text-sm text-white/70">
        Roxo com verde-limão e o fundo com brilhos da retrospectiva. Só muda neste aparelho e só para você. Ligue e navegue pelo app
        normalmente para ver como fica.
      </p>
      <ThemeTestSwitch />
    </div>
  );
}
