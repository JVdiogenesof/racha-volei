/**
 * Visual 2027 (roxo + verde-limão). Estreia para todo mundo à meia-noite de
 * 01/01/2027 (horário de Fortaleza); antes disso, só quem testa.
 * Para voltar todo mundo ao visual antigo, é só trocar THEME_2027_ENABLED para false.
 */
const THEME_2027_ENABLED = true;
const LAUNCH_MS = Date.parse("2027-01-01T00:00:00-03:00");

/** Quem já via o visual antes da estreia (e tem acesso à página /tema-novo). */
export const THEME_2027_TESTERS = new Set<string>(["ea6c4b3a-a774-4ccd-a705-c14220193812"]);

export function isTheme2027On(profileId: string, now = Date.now()): boolean {
  return THEME_2027_TESTERS.has(profileId) || (THEME_2027_ENABLED && now >= LAUNCH_MS);
}

/**
 * Roda no <head>, antes de pintar a tela, para o visual não piscar. Vale também
 * nas telas sem login. "off" é a escolha de quem desligou em /tema-novo.
 */
export const THEME_2027_BOOT_SCRIPT = `try{var t=localStorage.getItem("vpa-tema");if(t==="2027"||(${THEME_2027_ENABLED}&&t!=="off"&&Date.now()>=${LAUNCH_MS}))document.documentElement.classList.add("tema-2027")}catch(e){}`;

/** Boas-vindas da temporada: durante janeiro (data de Fortaleza, AAAA-MM-DD). */
export function isSeasonOpening(today: string): boolean {
  return today >= "2027-01-01" && today <= "2027-01-31";
}
export const SEASON_YEAR = 2027;
