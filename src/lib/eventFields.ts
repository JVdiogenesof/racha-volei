import { userError } from "@/lib/userError";
import { DEFAULT_LOGO_ID, DEFAULT_THEME_ID, isEventKind, isEventLogoId, isEventThemeId } from "@/lib/eventStyle";

export function parseGoal(raw: FormDataEntryValue | null) {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const value = Number(text.replace(/[^\d,.]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  if (!Number.isFinite(value) || value <= 0) return "invalid" as const;
  return Math.round(value * 100) / 100;
}


/** Lê e valida os campos do criador de eventos (comuns a criar e editar). */
export function readEventFields(formData: FormData) {
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const goal = parseGoal(formData.get("goal"));
  const kindRaw = String(formData.get("kind") ?? "campanha");
  const logoRaw = String(formData.get("logoId") ?? "");
  const themeRaw = String(formData.get("themeId") ?? "");
  const priceMode = String(formData.get("priceMode") ?? "free");
  const minRaw = parseGoal(formData.get("minAmount"));
  const eventDate = String(formData.get("eventDate") ?? "").trim();
  const eventTime = String(formData.get("eventTime") ?? "").trim();
  const location = String(formData.get("location") ?? "").trim();

  if (title.length < 2) throw userError("Dê um nome para o evento.");
  if (title.length > 80) throw userError("O nome pode ter até 80 letras.");
  if (description.length > 600) throw userError("A descrição pode ter até 600 letras.");
  if (goal === "invalid") throw userError("A meta precisa ser um valor maior que zero.");
  if (!isEventKind(kindRaw)) throw userError("Tipo de evento inválido.");
  if (location.length > 80) throw userError("O local pode ter até 80 letras.");
  if (eventDate && !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) throw userError("Data inválida.");
  if (eventTime && !/^\d{2}:\d{2}$/.test(eventTime)) throw userError("Horário inválido.");

  let minAmount: number | null = null;
  if (priceMode === "min") {
    if (minRaw === null || minRaw === "invalid") throw userError("Informe o valor mínimo.");
    if (minRaw < 1 || minRaw > 5000) throw userError("O valor mínimo precisa estar entre R$ 1,00 e R$ 5.000,00.");
    minAmount = minRaw;
  }

  return {
    title,
    description: description || null,
    goal_amount: goal,
    kind: kindRaw,
    logo_id: isEventLogoId(logoRaw) ? logoRaw : DEFAULT_LOGO_ID,
    theme_id: isEventThemeId(themeRaw) ? themeRaw : DEFAULT_THEME_ID,
    min_amount: minAmount,
    event_date: eventDate || null,
    event_time: eventTime || null,
    location: location || null,
    show_on_home: formData.get("showOnHome") === "on",
  };
}
