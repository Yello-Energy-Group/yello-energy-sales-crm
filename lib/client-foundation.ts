import type { Deal } from "./preview-deals";

export type FoundationProfile = {
  clientId: string;
  leadId?: string;
  address: string;
  phone?: string;
  email?: string;
  suburb?: string;
  postcode?: string;
  nmi?: string;
  gridProvider?: string;
  phaseType?: string;
  height?: string;
};

export const clientProfileStorageKey = "yeg-client-profile-register-review-v1";
export const defaultClientId = "CID-001245";
export const defaultLeadId = "PL-001245";

export function readSavedProfiles<T extends FoundationProfile>(): T[] {
  try {
    const profiles = JSON.parse(window.localStorage.getItem(clientProfileStorageKey) ?? "[]");
    if (!Array.isArray(profiles)) return [];
    return profiles.filter((profile: T) =>
      typeof profile?.clientId === "string" && !profile.clientId.startsWith("SAMPLE-")
    ).map((profile: T) =>
      // Earlier previews saved the default client with Ava Morgan's lead ID.
      profile.clientId === defaultClientId && profile.leadId === "PL-001000"
        ? { ...profile, leadId: defaultLeadId }
        : profile
    );
  } catch {
    return [];
  }
}

export function resolveFoundation(deal: Deal, profiles: FoundationProfile[]) {
  const profile = deal.leadId ? profiles.find((item) => item.leadId === deal.leadId) : undefined;
  return {
    ...deal,
    phone: profile?.phone || deal.phone,
    email: profile?.email || deal.email,
    address: [profile?.address, profile?.suburb, profile?.postcode].filter(Boolean).join(", ") || deal.address,
    nmi: profile?.nmi || deal.nmi,
    gridProvider: profile?.gridProvider || deal.gridProvider,
    phaseType: profile?.phaseType || deal.phaseType,
    height: profile?.height || deal.height,
  };
}
