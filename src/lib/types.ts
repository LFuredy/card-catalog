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
  /** Optional card-type flags Ryan can tick. Never auto-filled with guesses. */
  isXrc?: boolean;
  isParallel?: boolean;
  isShortPrint?: boolean;
  isRpa?: boolean;
  isInsert?: boolean;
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
  /** Optional grading details. All left blank unless typed in from the slab. */
  isSlabbed?: boolean;
  certNumber?: string;
  subgrades?: Subgrades;
  /** How many copies the grader has graded at this level (from their pop report). */
  popCount?: string;
  notes: string;
  isFavorite: boolean;
  forTrade: boolean;
  status: OwnedStatus;
  /** 1, 2, 3… if picked as a top card for the home screen backdrop. */
  showcaseRank?: number;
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

export interface Subgrades {
  centering?: string;
  corners?: string;
  edges?: string;
  surface?: string;
}

export type CardTypeFlag = "isRookie" | "isXrc" | "isParallel" | "isShortPrint" | "isRpa" | "isAutograph" | "isInsert";

/** Card types shown as tick boxes. `short` is the badge on the card page. */
export const CARD_TYPES: { key: CardTypeFlag; short: string; label: string; help: string }[] = [
  { key: "isRookie", short: "RC", label: "RC (Rookie Card)", help: "First official card of a player" },
  { key: "isXrc", short: "XRC", label: "XRC (Extended Rookie)", help: "Early card from before the official rookie year" },
  { key: "isParallel", short: "Parallel", label: "Parallel", help: "Different color, foil or numbering than the base card" },
  { key: "isShortPrint", short: "SP", label: "SP (Short Print)", help: "Fewer printed than other cards in the set" },
  { key: "isRpa", short: "RPA", label: "RPA (Rookie Patch Auto)", help: "Rookie card with a worn patch and an autograph" },
  { key: "isAutograph", short: "Auto", label: "Autograph", help: "Signed by the player" },
  { key: "isInsert", short: "Insert", label: "Insert", help: "Special card that isn't part of the base set" },
];

export const GRADERS = ["PSA", "BGS", "SGC", "CGC"];

/** Suggestions only. Ryan can type any grade exactly as it's printed on the slab. */
export const GRADE_SUGGESTIONS = [
  "Gem Mint 10", "Pristine 10", "Black Label 10", "Mint 9", "Gem Mint 9.5", "NM-MT 8", "NM-MT 8.5", "NM 7", "EX-MT 6", "EX 5",
];

export const SUBGRADE_KEYS: (keyof Subgrades)[] = ["centering", "corners", "edges", "surface"];
