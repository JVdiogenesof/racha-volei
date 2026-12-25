/** O que a própria pessoa já pagou em uma campanha ou evento de apoio. */
export type MyDonation = { total: number; count: number; lastPaidAt: string | null };

/** Soma os pagamentos confirmados da pessoa por campanha. */
export function groupMyDonations(rows: { campaign_id: string; amount: number | string; paid_at: string | null }[] | null) {
  const byCampaign = new Map<string, MyDonation>();
  for (const row of rows ?? []) {
    const current = byCampaign.get(row.campaign_id) ?? { total: 0, count: 0, lastPaidAt: null };
    current.total += Number(row.amount);
    current.count += 1;
    if (row.paid_at && (!current.lastPaidAt || row.paid_at > current.lastPaidAt)) current.lastPaidAt = row.paid_at;
    byCampaign.set(row.campaign_id, current);
  }
  return byCampaign;
}
