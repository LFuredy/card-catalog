// What the card reader sends back. Shared by the server route and the app.
// Every field is null unless it could actually be read from the photo.

import type { Sport } from "./types";

export interface CardReading {
  playerName: string | null;
  year: string | null;
  manufacturer: string | null;
  setName: string | null;
  cardNumber: string | null;
  team: string | null;
  parallel: string | null;
  serialNumber: string | null;
  sport: Sport | null;
  isRookie: boolean | null;
  isAutograph: boolean | null;
  confidence: "high" | "medium" | "low";
  /** Short note about anything hard to read, e.g. "glare over the name". */
  note: string;
}

export interface SingleReadResult {
  mode: "single";
  isCard: boolean;
  card: CardReading;
}

export interface PocketReading {
  pocket: number;
  empty: boolean;
  card: CardReading | null;
}

export interface PageReadResult {
  mode: "page";
  pockets: PocketReading[];
}

export type ReadRequest =
  | { mode: "single"; front: string; back?: string }
  | { mode: "page"; front: string; back?: string; pockets: number; columns: number };

/** Columns for a binder page layout (shared by the binder view, cropping and the reader). */
export function pageColumns(pocketsPerPage: number): number {
  return pocketsPerPage === 4 ? 2 : 3;
}

/** Count how many of the main details were read, to flag cards that need filling in. */
export function filledCount(c: Pick<CardReading, "playerName" | "year" | "manufacturer" | "setName" | "cardNumber" | "team">) {
  return [c.playerName, c.year, c.manufacturer, c.setName, c.cardNumber, c.team].filter((v) => v && v.trim()).length;
}
