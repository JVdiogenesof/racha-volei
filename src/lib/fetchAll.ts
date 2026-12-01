/**
 * O Supabase devolve no máximo 1000 linhas por consulta e corta o resto sem
 * avisar. Nas tabelas que crescem com o histórico (times, presenças, vitórias,
 * notas, caixa), a leitura precisa ir em páginas até acabar.
 *
 * Toda consulta passada aqui precisa de uma ordem fixa que termine numa coluna
 * única (o id): sem isso uma linha pode repetir ou sumir entre uma página e outra.
 */
export const PAGE_SIZE = 1000;
/** Uma lista de ids muito longa estoura o tamanho do endereço da consulta. */
export const IDS_PER_QUERY = 100;

type Result<Row> = { data: Row[] | null; error: { message: string } | null };

export async function fetchAll<Row>(page: (from: number, to: number) => PromiseLike<Result<Row>>): Promise<Result<Row>> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) return { data: null, error };
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE_SIZE) return { data: rows, error: null };
  }
}

/**
 * Igual, para consultas com `.in(coluna, ids)`: manda os ids em lotes. A ordem
 * vale dentro de cada lote; linhas de um mesmo id ficam sempre no mesmo lote.
 */
export async function fetchAllIn<Row>(ids: string[], page: (chunk: string[], from: number, to: number) => PromiseLike<Result<Row>>): Promise<Result<Row>> {
  const chunks: string[][] = [];
  for (let start = 0; start < ids.length; start += IDS_PER_QUERY) chunks.push(ids.slice(start, start + IDS_PER_QUERY));
  const results = await Promise.all(chunks.map((chunk) => fetchAll<Row>((from, to) => page(chunk, from, to))));
  const failed = results.find((result) => result.error);
  if (failed) return { data: null, error: failed.error };
  return { data: results.flatMap((result) => result.data ?? []), error: null };
}
