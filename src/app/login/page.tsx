import type { CSSProperties } from "react";
import type { Viewport } from "next";
import Image from "next/image";
import { Anton } from "next/font/google";
import Link from "@/components/AppLink";
import { GoogleLoginButton } from "@/components/GoogleLoginButton";
import { ApresentacaoLogin } from "@/components/ApresentacaoLogin";
import { LoginToque } from "@/components/LoginToque";
import { SponsorStrip } from "@/components/SponsorStrip";
import styles from "./login.module.css";

const anton = Anton({ weight: "400", subsets: ["latin"] });

export const viewport: Viewport = {
  themeColor: "#1a1038",
};

const atraso = (segundos: number) => ({ "--d": `${segundos}s` }) as CSSProperties;

export default function LoginPage() {
  return (
    <main className={`${styles.tela} relative isolate overflow-hidden bg-[#1a1038] text-white`}>
      <div aria-hidden="true" className={styles.foto}>
        <Image src="/login-galera.webp" alt="" fill preload sizes="(min-width: 64rem) 75vw, 100vh" className="object-cover" />
      </div>
      <span aria-hidden="true" className={`${styles.faixa} ${styles.roxa}`} />
      <span aria-hidden="true" className={`${styles.faixa} ${styles.limao}`} />

      <div className={styles.conteudo}>
        <Image src="/logo-vpa-v3.webp" alt="Vôlei Por Amor" width={320} height={320} loading="eager" className={`${styles.logo} object-contain drop-shadow-[0_10px_18px_rgba(10,4,34,0.6)]`} />
        <h1 className={`${anton.className} ${styles.titulo}`}>
          <span className={styles.palavra} style={atraso(0.85)}><span>Só</span></span>{" "}
          <span className={styles.palavra} style={atraso(0.97)}><span>falta</span></span>{" "}
          <span className={styles.voce}>você</span>
        </h1>
        <p className={`${styles.entra} mt-1 text-[15px] leading-relaxed text-[#ded5ff]`} style={atraso(1.35)}>
          Entre e faça parte do Vôlei Por Amor.
        </p>
        <div className={`${styles.entra} mt-4`} style={atraso(1.45)}>
          <div className={styles.botao}><GoogleLoginButton /></div>
        </div>
        <div className={styles.entra} style={atraso(1.55)}>
          <ApresentacaoLogin />
          <p className="text-balance text-center text-xs leading-relaxed text-[#c3b5ee]">
            Primeiro acesso? Seu cadastro começa logo após entrar.{" "}
            <Link href="/privacidade" className="font-semibold text-white underline decoration-white/35 underline-offset-2 hover:text-[#c6f432]">
              Privacidade
            </Link>
          </p>
        </div>
        <div className={styles.entra} style={atraso(1.65)}>
          <SponsorStrip className="mt-5" />
        </div>
      </div>
      <LoginToque className={styles.onda} />
    </main>
  );
}
