"use client";

import { useRouter } from "next/navigation";
import { Apresentacao } from "./Apresentacao";

/** Versão do link /apresentacao: qualquer pessoa pode ver; no fim, vai para a entrada. */
export function ApresentacaoPublica() {
  const router = useRouter();
  return <Apresentacao finishLabel="Quero fazer parte" onFinish={() => router.push("/login")} />;
}
