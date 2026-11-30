import { redirect } from "next/navigation";

/** O racha e a lista agora são uma tela só; este endereço continua valendo. */
export default async function RachaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (typeof value === "string") query.set(key, value);
  }
  const suffix = query.size ? `?${query}` : "";
  redirect(`/racha/${id}/confirmar${suffix}`);
}
