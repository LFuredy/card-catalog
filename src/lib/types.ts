// Local data model. Mirrors docs/DATABASE_SCHEMA.md so it can move to Supabase later:
// a CardIdentity is what a card IS; an OwnedCard is one physical copy you own.

export type Sport = "baseball" | "football" | "hockey" | "basketball" | "other";

export interface CardIdentity {
  id: string;
  /** "" when not known yet. */
  sport: Sport | "";
  year: string;
  manufacturer: string;
  setName: string;
  cardNumber: string;
  playerName: string;
  team: string;
  parallel: string;
  isRookie: boolean;
  isAutograph: boolean;
  /** Where the identity came from: typed by hand, or read from photos. */
  idSource: "manual" | "cardsight" | "claude";
  createdAt: string;
}

export type OwnedStatus = "owned" | "traded" | "sold" | "removed";

export interface OwnedCard {
  id: string;
  identityId: string;
  frontImageId?: string;
  backImageId?: string;
  serialNumber: string;
  gradingCompany: string;
  grade: string;
  notes: string;
  isFavorite: boolean;
  forTrade: boolean;
  status: OwnedStatus;
  /** Current physical location. One card per (containerId, page, slot). */
  location?: { containerId: string; page: number; slot: number };
  catalogedAt: string;
  updatedAt: string;
}

export interface StorageContainer {
  id: string;
  name: string;
  kind: "binder" | "box" | "graded_case" | "display" | "loose" | "other";
  pocketsPerPage: number;
  pageCount: number;
  color: string;
  sortOrder: number;
  createdAt: string;
}

export interface StoredImage {
  id: string;
  full: Blob;
  thumb: Blob;
  width: number;
  height: number;
  createdAt: string;
}

export interface ActivityEntry {
  id: string;
  kind: "added" | "edited" | "moved" | "removed" | "binder_created";
  ownedCardId?: string;
  payload?: Record<string, unknown>;
  at: string;
}

export const SPORTS: { value: Sport; label: string }[] = [
  { value: "baseball", label: "Baseball" },
  { value: "football", label: "Football" },
  { value: "hockey", label: "Hockey" },
  { value: "basketball", label: "Basketball" },
  { value: "other", label: "Other" },
];
