import { UserRound } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { ActionForm } from "@/components/ActionForm";
import { updateProfileData } from "../actions";

export default async function PerfilDadosPage() {
  const profile = await requireProfile();

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader eyebrow="Meu perfil" title="Dados pessoais" description="Seus dados de contato e preferências pro racha." icon={<UserRound className="h-5 w-5" />} backHref="/perfil" backLabel="Voltar para Meu perfil" />

      <ActionForm action={updateProfileData} successMessage="Dados salvos!" className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.045] p-4">
        <div>
          <label className="block text-xs font-bold uppercase tracking-wide text-white/60">Nome completo</label>
          <input
            name="fullName"
            defaultValue={profile.full_name}
            required
            className="mt-1.5 w-full rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2.5 text-sm focus:border-fuchsia-400/60 focus:outline-none focus:ring-1 focus:ring-fuchsia-400/60"
          />
        </div>
        <div>
          <label className="block text-xs font-bold uppercase tracking-wide text-white/60">Data de aniversário</label>
          <input
            type="date"
            name="birthdate"
            defaultValue={profile.birthdate ?? ""}
            required
            className="mt-1.5 w-full rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2.5 text-sm focus:border-fuchsia-400/60 focus:outline-none focus:ring-1 focus:ring-fuchsia-400/60"
          />
        </div>
        <div>
          <label className="block text-xs font-bold uppercase tracking-wide text-white/60">Telefone</label>
          <input
            name="phone"
            defaultValue={profile.phone ?? ""}
            className="mt-1.5 w-full rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2.5 text-sm focus:border-fuchsia-400/60 focus:outline-none focus:ring-1 focus:ring-fuchsia-400/60"
          />
        </div>
        <div>
          <label className="block text-xs font-bold uppercase tracking-wide text-white/60">
            Insígnia <span className="text-white/40">(apelido divertido, opcional)</span>
          </label>
          <input
            name="nicknameBadge"
            defaultValue={profile.nickname_badge ?? ""}
            maxLength={40}
            placeholder="ex: só tenho ataque 🔥"
            className="mt-1.5 w-full rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2.5 text-sm focus:border-fuchsia-400/60 focus:outline-none focus:ring-1 focus:ring-fuchsia-400/60"
          />
          <p className="mt-1 text-xs text-white/40">Aparece do lado do seu nome na lista de jogadores.</p>
        </div>
        <div>
          <label className="block text-xs font-bold uppercase tracking-wide text-white/60">Nível</label>
          <select
            name="playerLevel"
            defaultValue={profile.player_level ?? "intermediate"}
            required
            className="mt-1.5 w-full rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2.5 text-sm focus:border-fuchsia-400/60 focus:outline-none focus:ring-1 focus:ring-fuchsia-400/60"
          >
            <option value="beginner">Iniciante</option>
            <option value="intermediate">Intermediário</option>
            <option value="advanced">Avançado</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold uppercase tracking-wide text-white/60">Posição que joga</label>
          <div className="mt-2 grid grid-cols-2 gap-2 text-sm font-semibold text-white">
            <label className="flex min-h-11 items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3">
              <input
                type="radio"
                name="position"
                value="attacker"
                defaultChecked={!profile.is_setter}
                className="h-4 w-4 border-white/15 text-purple-300 focus:ring-brand-purple"
              />
              Atacando
            </label>
            <label className="flex min-h-11 items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3">
              <input
                type="radio"
                name="position"
                value="setter"
                defaultChecked={profile.is_setter}
                className="h-4 w-4 border-white/15 text-purple-300 focus:ring-brand-purple"
              />
              Levantando
            </label>
          </div>
        </div>
        <label className="flex min-h-11 items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-sm font-semibold text-white">
          <input
            type="checkbox"
            name="hasVpaShirt"
            defaultChecked={profile.has_vpa_shirt}
            className="h-4 w-4 rounded border-white/15 text-purple-300 focus:ring-brand-purple"
          />
          Já tenho a camisa do VPA
        </label>
        <label className="flex min-h-11 items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-sm font-semibold text-white">
          <input
            type="checkbox"
            name="wantsTournaments"
            defaultChecked={profile.wants_tournaments}
            className="h-4 w-4 rounded border-white/15 text-purple-300 focus:ring-brand-purple"
          />
          Pretendo participar de torneios e amistosos
        </label>
        <button
          type="submit"
          className="min-h-11 w-full rounded-xl bg-gradient-to-r from-fuchsia-500 to-violet-600 px-4 text-sm font-black text-white shadow-[0_6px_18px_rgba(168,85,247,0.35)] active:scale-[0.99]"
        >
          Salvar dados
        </button>
      </ActionForm>
    </div>
  );
}
