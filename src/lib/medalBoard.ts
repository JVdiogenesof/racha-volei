import type { Badge } from "./badges";

/**
 * Quadro de medalhas: quanto vale cada medalha do catálogo. Título pesa mais
 * (Copa acima de tudo), depois pódio, prêmio de torneio e, por fim, presença em
 * evento e medalha especial. Medalha criada depois pelo organizador, sem valor
 * aqui, cai na regra de `medalPoints`.
 */
const POINTS: Record<string, number> = {
  "campeao-copa-vpa": 100,
  "tricampeao-vpa": 100,
  "campeao-pre-torneio": 60,
  "mvp-copa-vpa": 60,
  "campeao-mini-torneio": 50, // Campeão da Liga VPA
  "vice-copa-vpa": 50,
  "campeao-invicto": 40,
  "campeao-especial": 30,
  "semifinal-copa-vpa": 30,
  "mvp-torneio": 30,
  "craque-da-temporada": 30,
  "lenda-viva": 30,
  "vice-pre-torneio": 25,
  "vice-mini-torneio": 20,
  "melhor-levantamento": 15,
  "melhor-ataque": 15,
  "melhor-bloqueio": 15,
  "melhor-defesa": 15,
  "melhor-saque": 15,
  "terceiro-liga": 10,
  "torneio-abril": 10,
};

export function medalPoints(badge: Pick<Badge, "id" | "title" | "kind">): number {
  const fixed = POINTS[badge.id];
  if (fixed !== undefined) return fixed;
  if (badge.kind !== "tournament") return 5;
  if (/vice/i.test(badge.title)) return 20;
  return /campe[ãa]/i.test(badge.title) ? 50 : 10;
}

export type MedalPerson = { id: string; fullName: string; avatarUrl: string | null; avatarFrame: string | null };
export type MedalRow = MedalPerson & {
  /** Empate total em pontos e medalhas divide a mesma posição. */
  position: number;
  points: number;
  /** Da mais valiosa para a menos. */
  medals: { badge: Badge; points: number }[];
};

export function buildMedalBoard(people: MedalPerson[], catalog: Badge[], awards: { profile_id: string; badge_id: string }[], attendance: Map<string, number>): MedalRow[] {
  const badgeById = new Map(catalog.map((badge) => [badge.id, badge]));
  const medalsByPerson = new Map<string, MedalRow["medals"]>();
  for (const award of awards) {
    const badge = badgeById.get(award.badge_id);
    if (!badge) continue;
    const list = medalsByPerson.get(award.profile_id) ?? [];
    list.push({ badge, points: medalPoints(badge) });
    medalsByPerson.set(award.profile_id, list);
  }

  const rows = people.flatMap((person) => {
    const medals = medalsByPerson.get(person.id);
    if (!medals) return [];
    medals.sort((a, b) => b.points - a.points || a.badge.sort_order - b.badge.sort_order);
    return [{ ...person, position: 0, medals, points: medals.reduce((sum, medal) => sum + medal.points, 0) }];
  });
  rows.sort(
    (a, b) =>
      b.points - a.points ||
      b.medals.length - a.medals.length ||
      (attendance.get(b.id) ?? 0) - (attendance.get(a.id) ?? 0) ||
      a.fullName.localeCompare(b.fullName, "pt-BR"),
  );
  rows.forEach((row, index) => {
    const above = rows[index - 1];
    row.position = above && above.points === row.points && above.medals.length === row.medals.length ? above.position : index + 1;
  });
  return rows;
}
