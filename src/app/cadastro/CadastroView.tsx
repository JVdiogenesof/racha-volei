import type { ReactNode } from "react";
import {
  ArrowRight,
  AtSign,
  Cake,
  Hand,
  Heart,
  MapPin,
  Megaphone,
  MessageCircle,
  ShieldCheck,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  User,
  UserPlus,
  Users,
  Volleyball,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { SKILL_CATEGORIES, SKILL_LABELS } from "@/lib/scoring";
import { SkillSlider } from "@/components/SkillSlider";
import { ApresentacaoCadastro } from "@/components/ApresentacaoCadastro";
import { SponsorStrip } from "@/components/SponsorStrip";
import { submitSignup } from "./actions";

type CadastroProfile = {
  birthdate: string | null;
  phone: string | null;
  instagram_handle: string | null;
  is_setter: boolean | null;
  has_vpa_shirt: boolean | null;
  wants_tournaments: boolean | null;
  player_level: string | null;
} | null;

/** Tela do cadastro (separada da busca de dados para poder ter prévia sem login). */
export function CadastroView({
  isNew,
  completingApprovedProfile,
  defaultName,
  profile,
  selfRatings,
}: {
  isNew: boolean;
  completingApprovedProfile: boolean;
  defaultName: string;
  profile: CadastroProfile;
  selfRatings: Partial<Record<string, number>>;
}) {
  return (
    <div className="relative isolate min-h-[100svh] overflow-hidden bg-[#0b0320] text-white">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(120%_55%_at_50%_0%,#3b1690_0%,#1a0846_45%,#0b0320_100%)]" />

      <div className="mx-auto max-w-xl px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6 sm:py-12">
        {/* Só para quem é novo e ainda não viu nenhuma apresentação neste aparelho. */}
        {isNew && <ApresentacaoCadastro />}

        <header className="flex flex-col items-center text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-vpa-v3.webp" alt="Vôlei Por Amor" className="h-24 w-auto drop-shadow-[0_10px_28px_rgba(124,58,237,0.55)]" />
          <p className="mt-4 text-[10px] font-black uppercase tracking-[0.32em] text-fuchsia-200/80">{completingApprovedProfile ? "Seu perfil" : "Cadastro VPA"}</p>
          <h1 className="mt-1.5 text-balance text-3xl font-black uppercase leading-[1.05] tracking-tight sm:text-4xl">
            {completingApprovedProfile ? "Complete seu perfil" : "Bem-vindo ao VPA"}
          </h1>
          <p className="mt-2 max-w-sm text-balance text-sm leading-relaxed text-white/65">
            {completingApprovedProfile
              ? "Preencha os dados que faltam para continuar usando seu acesso completo."
              : "Leva 2 minutos. Depois você já conhece o app por dentro."}
          </p>
        </header>

        {!completingApprovedProfile && (
          <ol className="mt-6 grid grid-cols-3 gap-2">
            {[
              { I: UserPlus, t: "Cadastro", d: "Agora" },
              { I: ShieldCheck, t: "Liberação", d: "A organização chama você" },
              { I: Volleyball, t: "Racha", d: "Lista e Pix pelo app" },
            ].map(({ I, t, d }, index) => (
              <li key={t} className={`rounded-2xl border px-2 py-3 text-center ${index === 0 ? "border-fuchsia-300/40 bg-fuchsia-400/15" : "border-white/10 bg-white/[0.04]"}`}>
                <span className={`mx-auto flex h-9 w-9 items-center justify-center rounded-xl ${index === 0 ? "bg-gradient-to-br from-fuchsia-400 to-violet-600" : "bg-white/10"}`}>
                  <I className="h-4.5 w-4.5" strokeWidth={2.25} />
                </span>
                <p className="mt-2 text-xs font-black">{index + 1}. {t}</p>
                <p className="mt-0.5 text-[10px] leading-tight text-white/55">{d}</p>
              </li>
            ))}
          </ol>
        )}

        <form action={submitSignup} className="mt-6 space-y-4">
          <Card icon={User} title="Sobre você">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nome completo" icon={User} className="sm:col-span-2">
                <input name="fullName" defaultValue={defaultName} required autoComplete="name" className={inputClass} />
              </Field>
              <Field label="Data de aniversário" icon={Cake}>
                <input type="date" name="birthdate" defaultValue={profile?.birthdate ?? ""} required className={`${inputClass} [color-scheme:dark]`} />
              </Field>
              <Field label="WhatsApp" icon={MessageCircle}>
                <input name="phone" type="tel" inputMode="tel" autoComplete="tel" defaultValue={profile?.phone ?? ""} required placeholder="(85) 90000-0000" className={inputClass} />
              </Field>
              <Field label="Instagram" icon={AtSign}>
                <input name="instagramHandle" defaultValue={profile?.instagram_handle ?? ""} required autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="@seuusuario" className={inputClass} />
              </Field>
              {!completingApprovedProfile && (
                <Field label="Bairro" icon={MapPin}>
                  <input name="neighborhood" required placeholder="Ex.: Aldeota" className={inputClass} />
                </Field>
              )}
            </div>
          </Card>

          {!completingApprovedProfile && (
            <Card icon={Heart} title="Como chegou até nós" hint="Ajuda a organização a acolher cada pessoa.">
              <div className="space-y-3">
                <Field label="Por onde conheceu o racha?" icon={Megaphone}>
                  <input name="howHeard" required placeholder="Instagram, amigo, na quadra..." className={inputClass} />
                </Field>
                <Field label="Quem você conhece do racha?" icon={Users}>
                  <input name="knownPeople" required placeholder="Nomes, ou “ninguém”" className={inputClass} />
                </Field>
                <fieldset>
                  <legend className="text-xs font-bold text-white/75">Quer ser membro oficial do VPA?</legend>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <Choice name="wantsOfficialMembership" value="yes" icon={Sparkles} label="Sim, quero" />
                    <Choice name="wantsOfficialMembership" value="no" icon={Heart} label="Só conhecer" />
                  </div>
                </fieldset>
              </div>
            </Card>
          )}

          <Card icon={Volleyball} title="Seu jogo">
            <div className="space-y-4">
              <fieldset>
                <legend className="text-xs font-bold text-white/75">Seu nível</legend>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  <Choice name="playerLevel" value="beginner" icon={Sparkles} label="Iniciante" defaultChecked={profile?.player_level === "beginner"} />
                  <Choice name="playerLevel" value="intermediate" icon={Zap} label="Intermediário" defaultChecked={profile?.player_level === "intermediate"} />
                  <Choice name="playerLevel" value="advanced" icon={Trophy} label="Avançado" defaultChecked={profile?.player_level === "advanced"} />
                </div>
              </fieldset>
              <fieldset>
                <legend className="text-xs font-bold text-white/75">Posição que joga</legend>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Choice name="position" value="attacker" icon={Zap} label="Atacando" defaultChecked={!profile?.is_setter} />
                  <Choice name="position" value="setter" icon={Hand} label="Levantando" defaultChecked={profile?.is_setter ?? false} />
                </div>
              </fieldset>
              <div className="grid gap-2 sm:grid-cols-2">
                <Toggle name="hasVpaShirt" icon={Shirt} label="Já tenho a camisa do VPA" defaultChecked={profile?.has_vpa_shirt ?? false} />
                <Toggle name="wantsTournaments" icon={Trophy} label="Quero torneios e amistosos" defaultChecked={profile?.wants_tournaments ?? false} />
              </div>
            </div>
          </Card>

          <Card icon={SlidersHorizontal} title="Sua autoavaliação" hint="De 0 a 5. Ajuda a montar times equilibrados.">
            <div className="space-y-3">
              {SKILL_CATEGORIES.map((category) => (
                <SkillSlider key={category} name={category} label={SKILL_LABELS[category]} defaultValue={selfRatings[category] ?? 2.5} />
              ))}
            </div>
          </Card>

          <button type="submit" className="liga-neon flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-sm font-black uppercase tracking-wide">
            {completingApprovedProfile ? "Salvar e continuar" : "Entrar no VPA"} <ArrowRight className="h-4 w-4" strokeWidth={2.75} />
          </button>
        </form>

        <SponsorStrip className="mt-10" />
      </div>
    </div>
  );
}

const inputClass =
  "w-full rounded-xl border border-white/12 bg-white/[0.06] py-3 pl-10 pr-3 text-[15px] text-white placeholder:text-white/30 transition focus:border-fuchsia-300/70 focus:bg-white/[0.09] focus:outline-none focus:ring-2 focus:ring-fuchsia-400/25";

function Card({ icon: Icon, title, hint, children }: { icon: LucideIcon; title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="rounded-[1.5rem] border border-white/10 bg-white/[0.045] p-4 shadow-[0_18px_50px_rgba(5,0,20,0.35)] backdrop-blur-xl sm:p-5">
      <div className="mb-4 flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-400/90 to-violet-600 shadow-[0_6px_18px_rgba(168,85,247,0.4)]">
          <Icon className="h-5 w-5" strokeWidth={2.25} />
        </span>
        <div>
          <h2 className="text-base font-black leading-tight">{title}</h2>
          {hint && <p className="mt-0.5 text-xs text-white/50">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

function Field({ label, icon: Icon, children, className = "" }: { label: string; icon: LucideIcon; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="text-xs font-bold text-white/75">{label}</span>
      <span className="relative mt-1.5 block">
        <Icon aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fuchsia-200/70" strokeWidth={2.25} />
        {children}
      </span>
    </label>
  );
}

function Choice({ name, value, label, icon: Icon, defaultChecked = false }: { name: string; value: string; label: string; icon: LucideIcon; defaultChecked?: boolean }) {
  return (
    <label className="relative block cursor-pointer">
      <input type="radio" name={name} value={value} required defaultChecked={defaultChecked} className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      <span className="flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.05] px-2 py-2.5 text-center text-xs font-bold text-white/80 transition peer-checked:border-fuchsia-300/80 peer-checked:bg-fuchsia-500/20 peer-checked:text-white peer-checked:shadow-[0_0_20px_rgba(217,70,239,0.3)] peer-focus-visible:ring-2 peer-focus-visible:ring-fuchsia-400/50">
        <Icon className="h-5 w-5" strokeWidth={2.25} />
        {label}
      </span>
    </label>
  );
}

function Toggle({ name, label, icon: Icon, defaultChecked = false }: { name: string; label: string; icon: LucideIcon; defaultChecked?: boolean }) {
  return (
    <label className="relative flex cursor-pointer items-center gap-3 rounded-xl border border-white/12 bg-white/[0.05] px-3 py-3 has-[:checked]:border-fuchsia-300/70 has-[:checked]:bg-fuchsia-500/15">
      <Icon className="h-4.5 w-4.5 shrink-0 text-fuchsia-200" strokeWidth={2.25} />
      <span className="flex-1 text-sm font-bold">{label}</span>
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="peer sr-only" />
      <span aria-hidden className="relative h-6 w-10 shrink-0 rounded-full bg-white/15 transition after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition peer-checked:bg-fuchsia-500 peer-checked:after:translate-x-4" />
    </label>
  );
}
