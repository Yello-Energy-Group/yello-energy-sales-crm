const sydneyTimeZone = "Australia/Sydney";
const contactDateTime = new Intl.DateTimeFormat("en-AU", {
  timeZone: sydneyTimeZone,
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
});

const sydneyWallTime = new Intl.DateTimeFormat("en-AU", {
  timeZone: sydneyTimeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function parseSydneyDeadline(date: string, offset: string) {
  if (!date && !offset) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(date) || date.startsWith("0000") ||
      (offset !== "+10:00" && offset !== "+11:00")) return undefined;

  const deadline = date + offset;
  const instant = new Date(deadline);
  if (!Number.isFinite(instant.getTime())) return undefined;

  // The wall time must exist in Sydney at the chosen offset. This distinguishes
  // the repeated hour in autumn and rejects the skipped hour in spring.
  const parts = Object.fromEntries(sydneyWallTime.formatToParts(instant).map(({ type, value }) => [type, value]));
  const roundTrip = `${parts.year.padStart(4, "0")}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
  return date === roundTrip ? deadline : undefined;
}

export function formatSydneyTime(timestamp: string) {
  return contactDateTime.format(new Date(timestamp));
}
