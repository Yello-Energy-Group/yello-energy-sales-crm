/** Australian display dates with three-letter months, including Sep. */
export function crmDateFormatter(options) {
  const formatter = new Intl.DateTimeFormat("en-AU", options);
  return {
    format(value) {
      return formatter.formatToParts(value).map(part =>
        part.type === "month" && part.value === "Sept" ? "Sep" : part.value,
      ).join("");
    },
  };
}
