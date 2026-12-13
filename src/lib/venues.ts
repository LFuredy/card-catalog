// Home screen "fields": Ryan picks a ballpark or stadium and the Home screen becomes that place.
// All art is original (drawn in src/components/VenueScene.tsx) and only *evokes* classic
// venues: no real names, team logos or trademarks.
//
// To add a new venue (a hockey rink, a basketball court…):
//   1. add an entry to VENUES below,
//   2. draw its scene in VenueScene.tsx and add it to the SCENES map there.
import type { CSSProperties } from "react";

export type VenueSport = "baseball" | "football" | "hockey" | "basketball";

export interface Venue {
  id: string;
  name: string;
  sport: VenueSport;
  /** One line shown under the name. */
  tagline: string;
  /** Optional moving weather drawn over the scene on Home. */
  weather?: "snow";
  colors: {
    /** Header, main buttons, the welcome sign. */
    primary: string;
    primaryText: string;
    /** Scoreboard background and its numbers. */
    board: string;
    boardText: string;
    /** Stripes of grass (or ice) that fill the rest of the page. */
    ground1: string;
    ground2: string;
    /** Painted lines on the ground. */
    line: string;
    /** Trim on signs and frames. */
    trim: string;
  };
}

export const VENUES: Venue[] = [
  {
    id: "ivy-wall",
    name: "Ivy Wall Park",
    sport: "baseball",
    tagline: "Day game. Brick, ivy and a hand-turned scoreboard.",
    colors: {
      primary: "#1f5a32", primaryText: "#ffffff",
      board: "#1d4529", boardText: "#ffffff",
      ground1: "#3f8f3a", ground2: "#4a9c43", line: "#f4f1e6", trim: "#c8a24a",
    },
  },
  {
    id: "green-wall",
    name: "Big Green Wall Park",
    sport: "baseball",
    tagline: "A giant green wall in left field. Can you hit it over?",
    colors: {
      primary: "#22543a", primaryText: "#ffffff",
      board: "#1b3f2c", boardText: "#ffffff",
      ground1: "#3c8a3f", ground2: "#47984a", line: "#f4f1e6", trim: "#e8c547",
    },
  },
  {
    id: "night-lights",
    name: "Night Lights Park",
    sport: "baseball",
    tagline: "Big lights, three decks and a sky full of stars.",
    colors: {
      primary: "#13254a", primaryText: "#ffffff",
      board: "#0b1630", boardText: "#ffe27a",
      ground1: "#2f8a43", ground2: "#3a9a4e", line: "#ffffff", trim: "#d9dee8",
    },
  },
  {
    id: "snow-bowl",
    name: "Snow Bowl",
    sport: "football",
    tagline: "Open-air football in the snow. Bundle up!",
    weather: "snow",
    colors: {
      primary: "#24422f", primaryText: "#ffffff",
      board: "#17291e", boardText: "#ffd25a",
      ground1: "#3b7d3e", ground2: "#468a48", line: "#ffffff", trim: "#e8b23a",
    },
  },
  {
    id: "sunset-arches",
    name: "Sunset Arches Bowl",
    sport: "football",
    tagline: "A giant bowl with tall arches and a torch at sunset.",
    colors: {
      primary: "#8a1f1f", primaryText: "#ffffff",
      board: "#3d1210", boardText: "#ffcf6a",
      ground1: "#3f8a3c", ground2: "#4a9746", line: "#ffffff", trim: "#f2b84b",
    },
  },
];

export const DEFAULT_VENUE_ID = VENUES[0].id;
export const VENUE_KEY = "card-catalog:venue";

export function venueById(id: string | null | undefined): Venue {
  return VENUES.find((v) => v.id === id) ?? VENUES[0];
}

export const SPORT_ICON: Record<VenueSport, string> = { baseball: "⚾", football: "🏈", hockey: "🏒", basketball: "🏀" };

/** CSS variables that color the app for this venue. A binder's own color still wins inside a binder. */
export function venueStyle(v: Venue): CSSProperties {
  const c = v.colors;
  return {
    "--color-primary": c.primary,
    "--color-primary-text": c.primaryText,
    "--venue-board": c.board,
    "--venue-board-text": c.boardText,
    "--venue-ground-1": c.ground1,
    "--venue-ground-2": c.ground2,
    "--venue-line": c.line,
    "--venue-trim": c.trim,
  } as CSSProperties;
}
