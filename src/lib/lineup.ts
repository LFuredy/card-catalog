// Dream Lineup: Ryan puts his own cards in positions on a field to build his dream team.
// Saved on this device (localStorage). Each sport has its own lineup.

export type LineupSport = "baseball" | "football" | "hockey";

export interface Position {
  /** Unique within the sport, e.g. "WR1". */
  id: string;
  /** Shown on the field, e.g. "WR". */
  short: string;
  label: string;
  /** Center of the card on the field drawing, in the drawing's units (width is always 100). */
  x: number;
  y: number;
}

export interface LineupField {
  sport: LineupSport;
  label: string;
  /** Height of the drawing when its width is 100. */
  height: number;
  positions: Position[];
}

export const LINEUP_FIELDS: LineupField[] = [
  {
    sport: "baseball",
    label: "Baseball",
    height: 124,
    positions: [
      { id: "LF", short: "LF", label: "Left field", x: 16, y: 24 },
      { id: "CF", short: "CF", label: "Center field", x: 50, y: 13 },
      { id: "RF", short: "RF", label: "Right field", x: 84, y: 24 },
      { id: "SS", short: "SS", label: "Shortstop", x: 34, y: 50 },
      { id: "2B", short: "2B", label: "Second base", x: 66, y: 50 },
      { id: "3B", short: "3B", label: "Third base", x: 16, y: 76 },
      { id: "P", short: "P", label: "Pitcher", x: 50, y: 80 },
      { id: "1B", short: "1B", label: "First base", x: 84, y: 76 },
      { id: "C", short: "C", label: "Catcher", x: 50, y: 108 },
      { id: "DH", short: "DH", label: "Designated hitter", x: 86, y: 108 },
    ],
  },
  {
    sport: "football",
    label: "Football",
    height: 140,
    positions: [
      { id: "S", short: "S", label: "Safety", x: 50, y: 12 },
      { id: "CB1", short: "CB", label: "Cornerback", x: 12, y: 34 },
      { id: "LB", short: "LB", label: "Linebacker", x: 50, y: 36 },
      { id: "CB2", short: "CB", label: "Cornerback", x: 88, y: 34 },
      { id: "DL", short: "DL", label: "Defensive line", x: 50, y: 60 },
      { id: "WR1", short: "WR", label: "Wide receiver", x: 12, y: 86 },
      { id: "TE", short: "TE", label: "Tight end", x: 66, y: 86 },
      { id: "WR2", short: "WR", label: "Wide receiver", x: 88, y: 86 },
      { id: "QB", short: "QB", label: "Quarterback", x: 40, y: 104 },
      { id: "RB", short: "RB", label: "Running back", x: 50, y: 126 },
      { id: "K", short: "K", label: "Kicker", x: 14, y: 124 },
    ],
  },
  {
    sport: "hockey",
    label: "Hockey",
    height: 140,
    positions: [
      { id: "LW", short: "LW", label: "Left wing", x: 18, y: 40 },
      { id: "C", short: "C", label: "Center", x: 50, y: 34 },
      { id: "RW", short: "RW", label: "Right wing", x: 82, y: 40 },
      { id: "LD", short: "D", label: "Left defense", x: 28, y: 80 },
      { id: "RD", short: "D", label: "Right defense", x: 72, y: 80 },
      { id: "G", short: "G", label: "Goalie", x: 50, y: 116 },
    ],
  },
];

/** sport -> position id -> owned card id */
export type Lineups = Partial<Record<LineupSport, Record<string, string>>>;

const KEY = "card-catalog:lineup";

export function loadLineups(): Lineups {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? JSON.parse(raw) : {};
    return v && typeof v === "object" ? (v as Lineups) : {};
  } catch {
    return {};
  }
}

export function saveLineups(l: Lineups) {
  localStorage.setItem(KEY, JSON.stringify(l));
}

/** Put a card at a position. If that card was already somewhere else in this lineup, it moves. */
export function placeCard(l: Lineups, sport: LineupSport, positionId: string, ownedId: string | null): Lineups {
  const team = { ...(l[sport] ?? {}) };
  for (const [pos, id] of Object.entries(team)) if (id === ownedId) delete team[pos];
  if (ownedId) team[positionId] = ownedId;
  else delete team[positionId];
  return { ...l, [sport]: team };
}
