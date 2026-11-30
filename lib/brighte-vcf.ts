export const brighteVcfEffectiveDate = "2027-01-04";

const brighteVcfSchedule = [
  [6, 1000],
  [12, 1134],
  [18, 1370],
  [24, 1375],
  [30, 1690],
  [36, 1700],
  [40, 1905],
  [42, 1910],
  [48, 2115],
  [50, 2120],
  [60, 2225],
  [72, null],
] as const;

export const brighteVcfTerms = brighteVcfSchedule.map(([months, basisPoints]) => ({ months, basisPoints }));

export function brighteVcfRate(months: number, date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < brighteVcfEffectiveDate) return null;
  return brighteVcfTerms.find((term) => term.months === months)?.basisPoints ?? null;
}

export function estimateBrighteVcf(amount: string, basisPoints: number) {
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(amount)) return null;
  const cents = Math.round(Number(amount) * 100);
  const scaledFee = cents * basisPoints;
  if (cents <= 0 || !Number.isSafeInteger(scaledFee)) return null;
  return Math.round(scaledFee / 10_000) / 100;
}
