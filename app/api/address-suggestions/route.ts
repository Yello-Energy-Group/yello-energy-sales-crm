const addressEndpoint = "https://photon.komoot.io/api/";
const stateCodes: Record<string, string> = {
  "Australian Capital Territory": "ACT", "New South Wales": "NSW", "Northern Territory": "NT",
  Queensland: "QLD", "South Australia": "SA", Tasmania: "TAS", Victoria: "VIC", "Western Australia": "WA",
};
type AddressResponse = {
  features?: { properties: {
    countrycode?: string; housenumber?: string; street?: string; district?: string;
    locality?: string; city?: string; state?: string; postcode?: string;
  } }[];
};

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const query = typeof body?.query === "string" ? body.query.trim() : "";
  if (query.length < 5 || query.length > 100 || !/^\d[\dA-Z/ -]*[A-Z][A-Z0-9 '/.,-]*$/i.test(query)) {
    return Response.json([]);
  }

  const params = new URLSearchParams({ q: query, bbox: "112,-45,154,-9", layer: "house", limit: "8" });
  try {
    const response = await fetch(addressEndpoint + "?" + params, {
      cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(6500)]),
    });
    if (!response.ok) throw new Error("Address lookup failed");
    const result: AddressResponse = await response.json();
    const seen = new Set<string>();
    const addresses = (result.features ?? []).flatMap(({ properties }) => {
      const { countrycode, housenumber, street, state, postcode } = properties;
      const suburb = properties.district || properties.locality || properties.city;
      if (countrycode !== "AU" || !housenumber || !street || !suburb || !state || !postcode || !/^\d{4}$/.test(postcode)) return [];
      const streetAddress = housenumber + " " + street;
      const label = streetAddress + ", " + suburb + " " + (stateCodes[state] ?? state) + " " + postcode;
      if (seen.has(label)) return [];
      seen.add(label);
      return [{ label, street: streetAddress, suburb, postcode }];
    }).slice(0, 6);
    return Response.json(addresses, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Address lookup is unavailable" }, { status: 503 });
  }
}
