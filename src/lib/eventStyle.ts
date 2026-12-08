/** Identidade visual dos eventos de apoio (confra, aniversário etc.): 10 logos e 10 paletas de cor. */

export type EventThemeId = (typeof EVENT_THEMES)[number]["id"];
export type EventLogoId = (typeof EVENT_LOGOS)[number]["id"];

export const EVENT_LOGOS = [
  { id: "brinde", label: "Brinde" },
  { id: "bolo", label: "Bolo" },
  { id: "churrasco", label: "Churrasco" },
  { id: "praia", label: "Praia" },
  { id: "festa", label: "Festa" },
  { id: "trofeu", label: "Troféu" },
  { id: "bola", label: "Vôlei" },
  { id: "coracao", label: "Coração" },
  { id: "musica", label: "Música" },
  { id: "presente", label: "Presente" },
] as const;

/** `from`/`to` pintam o escudo; `accent` é o destaque claro; `deep` é o fundo de botões (escuro, texto branco). */
export const EVENT_THEMES = [
  { id: "violeta", label: "Violeta", from: "#8b5cf6", to: "#4c1d95", accent: "#c4b5fd", deep: "#6d28d9" },
  { id: "rosa", label: "Rosa", from: "#ec4899", to: "#9d174d", accent: "#f9a8d4", deep: "#be185d" },
  { id: "por-do-sol", label: "Pôr do sol", from: "#fb923c", to: "#be123c", accent: "#fdba74", deep: "#c2410c" },
  { id: "verde", label: "Verde", from: "#34d399", to: "#047857", accent: "#6ee7b7", deep: "#047857" },
  { id: "oceano", label: "Oceano", from: "#38bdf8", to: "#1d4ed8", accent: "#7dd3fc", deep: "#1d4ed8" },
  { id: "ouro", label: "Ouro", from: "#fbbf24", to: "#b45309", accent: "#fde68a", deep: "#b45309" },
  { id: "vermelho", label: "Vermelho", from: "#f87171", to: "#991b1b", accent: "#fca5a5", deep: "#b91c1c" },
  { id: "neon", label: "Neon", from: "#22d3ee", to: "#7c3aed", accent: "#67e8f9", deep: "#6d28d9" },
  { id: "uva", label: "Uva", from: "#e879f9", to: "#6b21a8", accent: "#f0abfc", deep: "#86198f" },
  { id: "grafite", label: "Grafite", from: "#94a3b8", to: "#1e293b", accent: "#cbd5e1", deep: "#334155" },
] as const;

export const DEFAULT_LOGO_ID: EventLogoId = "brinde";
export const DEFAULT_THEME_ID: EventThemeId = "violeta";

export const isEventLogoId = (value: unknown): value is EventLogoId => EVENT_LOGOS.some((logo) => logo.id === value);
export const isEventThemeId = (value: unknown): value is EventThemeId => EVENT_THEMES.some((theme) => theme.id === value);

export function eventTheme(id: string | null | undefined) {
  return EVENT_THEMES.find((theme) => theme.id === id) ?? EVENT_THEMES[0];
}

export const EVENT_KINDS = [
  { id: "confra", label: "Confra", hint: "Confraternização, festa, churrasco" },
  { id: "evento", label: "Evento", hint: "Qualquer encontro com data e local" },
  { id: "campanha", label: "Campanha", hint: "Arrecadação para uma causa ou compra" },
] as const;
export type EventKind = (typeof EVENT_KINDS)[number]["id"];
export const isEventKind = (value: unknown): value is EventKind => EVENT_KINDS.some((kind) => kind.id === value);

/** Fundo suave de cartão e borda na cor da paleta (cores em hex + transparência). */
export function themedCardStyle(theme: { from: string; to: string; accent: string }) {
  return {
    background: `linear-gradient(135deg, ${theme.from}38 0%, ${theme.to}26 55%, transparent 100%)`,
    borderColor: `${theme.accent}55`,
  };
}
