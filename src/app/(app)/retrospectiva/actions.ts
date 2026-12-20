"use server";

import { createClient } from "@/lib/supabase/server";
import { YEAR_RECAP_YEAR } from "@/lib/yearRecap";

/** Marca a retrospectiva como vista, para ela não abrir sozinha de novo. */
export async function markYearRecapSeen() {
  const supabase = await createClient();
  await supabase.rpc("mark_year_recap_seen", { p_year: YEAR_RECAP_YEAR });
}
