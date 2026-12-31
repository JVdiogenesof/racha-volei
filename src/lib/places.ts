export const NR_SPORT_TRAINING_ADDRESS = "NR Sport Training, Rua Maria Josefina Pessoa, 226, Fortaleza, Brazil";

export function isNrSportTraining(location: string | null) {
  return !!location && location.toLowerCase().includes("nr sport");
}

/** Endereço completo quando a quadra é conhecida, para o mapa da agenda achar. */
export function calendarLocation(location: string | null) {
  return isNrSportTraining(location) ? NR_SPORT_TRAINING_ADDRESS : location;
}
