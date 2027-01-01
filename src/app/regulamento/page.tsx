import { Logo } from "@/components/Logo";
import { RULES_UPDATED_LABEL } from "@/lib/rulesVersion";
import { RegulamentoTabs } from "@/components/RegulamentoTabs";

export const metadata = {
  title: "Regulamento | VPA Racha",
};

export default function RegulamentoPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <Logo className="mb-6" markClassName="h-14 w-14" />

      <p className="mb-1 inline-block rounded-lg bg-[#c6f432] px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.1em] text-[#1b0b47]">Regras do racha</p>
      <h1 className="mz-titulo text-[2.5rem] text-white">Regulamento</h1>
      <p className="mt-1 text-[13px] font-semibold leading-5 text-white/65">
        As regras do nosso racha, resumidas por tópico. Última atualização: {RULES_UPDATED_LABEL}.
      </p>

      <div className="mt-8">
        <RegulamentoTabs />
      </div>
    </div>
  );
}
