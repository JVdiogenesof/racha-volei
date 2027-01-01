import Link from "@/components/AppLink";
import type { ReactNode } from "react";

/** Cartão em bloco de cor chapada (estilo mosaico). `solid` é o roxo escuro, melhor para muita leitura. */
const FLAT = { violet: "bg-[#4a27a8]", gold: "bg-[#6b4700]", red: "bg-[#8c1230]" } as const;
const SOLID = { violet: "bg-[#2b1763]", gold: "bg-[#4d3500]", red: "bg-[#5c0f26]" } as const;

export function NeonCard({
  theme = "violet",
  solid = false,
  href,
  className = "",
  innerClassName = "",
  label,
  children,
}: {
  theme?: keyof typeof FLAT;
  solid?: boolean;
  /** Com `href`, o cartão inteiro vira link. */
  href?: string;
  className?: string;
  innerClassName?: string;
  label?: string;
  children: ReactNode;
}) {
  const frame = `overflow-hidden rounded-3xl ${solid ? SOLID[theme] : FLAT[theme]} ${className}`;
  if (href) {
    return (
      <Link href={href} aria-label={label} className={`${frame} block transition active:scale-[0.99]`}>
        <div className={innerClassName}>{children}</div>
      </Link>
    );
  }
  return (
    <section aria-label={label} className={frame}>
      <div className={innerClassName}>{children}</div>
    </section>
  );
}
