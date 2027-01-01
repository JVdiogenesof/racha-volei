import type { Metadata } from "next";
import Link from "@/components/AppLink";
import type { ComponentType, SVGProps } from "react";
import { ArrowUpRight, Clapperboard } from "lucide-react";

export const metadata: Metadata = {
  title: "Links | Vôlei Por Amor",
  description: "Todos os acessos oficiais do Vôlei Por Amor Racha.",
};

type IconProps = SVGProps<SVGSVGElement>;

function InstagramIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <path d="M17.6 6.5h.01" strokeWidth="3" />
    </svg>
  );
}

function TikTokIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M15.7 3c.28 1.9 1.36 3.36 3.3 3.6v3.05a8 8 0 0 1-3.25-1.18v6.26a5.3 5.3 0 1 1-4.62-5.25v3.14a2.25 2.25 0 1 0 1.54 2.14V3h3.03Z" />
    </svg>
  );
}

function AppIcon({ className }: IconProps) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/logo-vpa-v3.webp" alt="" className={`${className ?? "h-full w-full"} scale-[2.1] object-contain`} />;
}

type BioLink = {
  href: string;
  label: string;
  detail: string;
  icon: ComponentType<IconProps>;
  internal?: boolean;
  color: string;
};

const links: BioLink[] = [
  { href: "/", label: "Entrar no app", detail: "Rachas, times e rankings", icon: AppIcon, internal: true, color: "mz-lima" },
  { href: "https://www.instagram.com/rachavoleiporamor/", label: "Instagram", detail: "@rachavoleiporamor", icon: InstagramIcon, color: "mz-coral" },
  { href: "https://www.tiktok.com/@rachavoleiporamor", label: "TikTok", detail: "@rachavoleiporamor", icon: TikTokIcon, color: "mz-azul" },
  { href: "https://drive.google.com/drive/folders/1NC15vjykfEVVpdKAdS0WBl7dZqTIC8xI", label: "Vídeos e momentos", detail: "Veja os lances da galera", icon: Clapperboard, color: "mz-amarelo" },
];

export default function LinksPage() {
  return (
    <main className="flex min-h-[100svh] items-center justify-center bg-[#35127d] px-4 py-8 text-white">
      <section className="w-full max-w-md">
        <div className="mz-bloco mz-escuro flex items-center gap-4 p-4">
          {/* A imagem é a logo oficial enviada pelo organizador. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-vpa-oficial-v3.jpg" alt="Logo Vôlei Por Amor Racha" className="aspect-square w-24 shrink-0 rounded-2xl object-cover" />
          <div className="min-w-0">
            <p className="inline-block rounded-lg bg-[#c6f432] px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.1em] text-[#1b0b47]">Racha VPA</p>
            <h1 className="mz-titulo mt-1 text-3xl">Vôlei por Amor</h1>
            <p className="text-xs font-semibold text-white/65">Tudo do nosso racha em um só lugar.</p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3">
          {links.map(({ href, label, detail, icon: Icon, internal, color }, index) => {
            const wide = index === 0 || index === links.length - 1;
            const content = (
              <>
                <span className="flex items-start justify-between">
                  <span className="grid h-11 w-11 place-items-center overflow-hidden rounded-2xl bg-[#1b0b47] text-white">
                    <Icon className="h-5 w-5" />
                  </span>
                  <ArrowUpRight className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <strong className="mz-titulo block text-xl">{label}</strong>
                  <span className="block break-words text-xs font-bold opacity-75">{detail}</span>
                </span>
              </>
            );
            const className = `mz-bloco ${color} ${wide ? "col-span-2" : ""} grid min-h-32 min-w-0 content-between gap-3 p-4 active:scale-[0.98]`;
            return internal ? <Link key={label} href={href} className={className}>{content}</Link> : <a key={label} href={href} target="_blank" rel="noreferrer" className={className}>{content}</a>;
          })}
        </div>

        <p className="mt-6 text-center text-[10px] font-bold uppercase tracking-[.23em] text-white/55">Uma só paixão</p>
      </section>
    </main>
  );
}
