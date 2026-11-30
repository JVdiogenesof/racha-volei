import { redirect } from "next/navigation";

const FILTER_BY_VIEW: Record<string, string> = { risco: "risco", never: "nunca", "60": "sumidos", "120": "sumidos" };

/** A aba Atividade agora faz parte de Pessoas. Links antigos continuam funcionando. */
export default async function AdminAtividadePage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const filter = FILTER_BY_VIEW[(await searchParams).view ?? ""];
  redirect(filter ? `/admin/jogadores?filtro=${filter}` : "/admin/jogadores");
}
