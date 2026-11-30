/** Cor de cada time nas telas de Times e Confrontos (o nome define a cor). */
const BY_NAME: Record<string, string> = {
  cobertor: "#2563eb",
  magica: "#9333ea",
  "ficha limpa": "#15803d",
  refem: "#dc2626",
};

// Times sem nome de música (ex.: um quinto time) ganham cor pela numeração.
const EXTRA = ["#b45309", "#0e7490", "#be185d", "#4d7c0f"];

export function teamColor(name: string, teamNumber = 1) {
  const key = name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/^time\s+/, "").trim();
  return BY_NAME[key] ?? EXTRA[Math.abs(teamNumber - 1) % EXTRA.length];
}
