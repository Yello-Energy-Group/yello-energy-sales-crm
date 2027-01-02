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
  preferredName?: string;
  legalName?: string;
  businessName?: string;
  systemType?: string;
  siteType?: string;
  buildingType?: string;
  strataManagedChoice?: string;
  complexInstallation?: string;
};

export const clientProfileStorageKey = "yeg-client-profile-register-review-v1";
export const defaultClientId = "CID-001245";
export const defaultLeadId = "PL-001245";

export type ClientProfileChange = { label: string; current: string; proposed: string };

type ProfileRevision<T extends FoundationProfile> = {
  id: string;
  at: string;
  actor: string;
  changes: ClientProfileChange[];
  previous: T | null;
  profile: T;
};

function readProfileRegister<T extends FoundationProfile>() {
  const stored = JSON.parse(window.localStorage.getItem(clientProfileStorageKey) ?? "[]");
  const profiles: T[] = Array.isArray(stored) ? stored : stored.profiles;
  const revisions: ProfileRevision<T>[] = Array.isArray(stored) ? [] : stored.revisions;
  if (!Array.isArray(profiles) || !Array.isArray(revisions)) throw new Error("The saved client register could not be read.");
  return { profiles, revisions };
}

function currentProfiles<T extends FoundationProfile>(register: ReturnType<typeof readProfileRegister<T>>) {
  const latest = new Map<string, T>();
  for (const entry of [...register.revisions].reverse()) {
    if (!latest.has(entry.profile.clientId)) latest.set(entry.profile.clientId, entry.profile);
  }
  for (const profile of register.profiles) {
    if (typeof profile?.clientId === "string" && !latest.has(profile.clientId)) latest.set(profile.clientId, profile);
  }
  return [...latest.values()].filter(profile =>
    typeof profile?.clientId === "string" && !profile.clientId.startsWith("SAMPLE-") &&
    !(profile.clientId === defaultClientId && profile.email?.toLowerCase() === "aarav@example.com")
  );
}

export function readSavedProfiles<T extends FoundationProfile>(): T[] {
  try {
    return currentProfiles(readProfileRegister<T>());
  } catch {
    return [];
  }
}

export function readClientProfileHistory(clientId?: string) {
  try {
    return readProfileRegister().revisions.filter(entry => !clientId || entry.profile.clientId === clientId).reverse();
  } catch {
    return [];
  }
}

export function recordClientProfile<T extends FoundationProfile>(profile: T, expected: T | undefined, actor: string, changes: ClientProfileChange[]) {
  const register = readProfileRegister<T>();
  const previous = currentProfiles(register).find(item => item.clientId === profile.clientId);
  if (JSON.stringify(previous) !== JSON.stringify(expected)) {
    throw new Error("This client changed in another tab. Reopen the record before saving.");
  }
  const entry = { id: crypto.randomUUID(), at: new Date().toISOString(), actor, changes, previous: previous ?? null, profile };
  const next = { profiles: register.profiles, revisions: [...register.revisions, entry] };
  window.localStorage.setItem(clientProfileStorageKey, JSON.stringify(next));
  return currentProfiles<T>(next);
}

export function resolveFoundation(deal: Deal, profiles: FoundationProfile[]) {
  const profile = deal.leadId ? profiles.find((item) => item.leadId === deal.leadId) : undefined;
  if (!profile) return deal;
  const commercial = profile.siteType === "Commercial";
  const assessmentType: Deal["assessmentType"] = commercial
    ? deal.assessmentType.includes("Commercial") ? deal.assessmentType : "SME - Commercial"
    : profile.siteType === "Residential" && deal.assessmentType.includes("Commercial") ? "Residential" : deal.assessmentType;
  return {
    ...deal,
    assessmentType,
    client: (commercial && profile.businessName?.trim()) || profile.preferredName?.trim() || profile.legalName?.trim() || deal.client,
    system: profile.systemType || deal.system,
    phone: profile.phone ?? deal.phone,
    email: profile.email ?? deal.email,
    address: [profile.address, profile.suburb, profile.postcode].filter(Boolean).join(", ") || deal.address,
    location: [profile.suburb, profile.postcode].filter(Boolean).join(" ") || deal.location,
    nmi: profile.nmi ?? deal.nmi,
    gridProvider: profile.gridProvider ?? deal.gridProvider,
    phaseType: profile.phaseType ?? deal.phaseType,
    height: profile.height ?? deal.height,
  };
}
