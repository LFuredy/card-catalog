// Card of the Day: one card from Ryan's own collection, plus fun facts worked out
// from his collection data. Facts are only shown when the data supports them;
// nothing is looked up or guessed.
import type { CardIdentity, OwnedCard, StorageContainer } from "./types";

/** Today's date on this device, like "2026-12-13". The card changes at local midnight. */
export function todayKey(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Picks the same card all day. Each card gets a score from (date + card id) and the lowest wins,
 * so adding a new card only changes today's pick if the new card happens to win.
 * Cards with a front photo are preferred.
 */
export function pickCardOfTheDay(owned: OwnedCard[], day: string): OwnedCard | undefined {
  const withPhoto = owned.filter((c) => c.frontImageId);
  const pool = withPhoto.length ? withPhoto : owned;
  let best: OwnedCard | undefined;
  let bestScore = Infinity;
  for (const c of pool) {
    const s = hash(`${day}|${c.id}`);
    if (s < bestScore) {
      bestScore = s;
      best = c;
    }
  }
  return best;
}

const norm = (s: string | undefined) => (s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const yearOf = (i?: CardIdentity) => {
  const m = /\b(18|19|20)\d{2}\b/.exec(i?.year ?? "");
  return m ? Number(m[0]) : undefined;
};
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Fun facts about this card, all counted from the collection. Most interesting first. */
export function funFacts(
  card: OwnedCard,
  owned: OwnedCard[],
  identities: Map<string, CardIdentity>,
  containers: StorageContainer[],
  now = new Date(),
): string[] {
  const id = identities.get(card.identityId);
  if (!id) return [];
  const idOf = (c: OwnedCard) => identities.get(c.identityId);
  const facts: { score: number; text: string }[] = [];

  // Age: oldest / newest card, and how old it is.
  const year = yearOf(id);
  if (year) {
    const years = owned.map((c) => yearOf(idOf(c))).filter((y): y is number => y !== undefined);
    const older = years.filter((y) => y < year).length;
    const newer = years.filter((y) => y > year).length;
    const age = now.getFullYear() - year;
    if (years.length >= 3 && older === 0) {
      facts.push({ score: 10, text: `This is the oldest card in your collection! It's from ${year}${age > 1 ? `, ${age} years ago` : ""}.` });
    } else if (years.length >= 3 && newer === 0) {
      facts.push({ score: 6, text: `This is one of your newest cards, from ${year}.` });
    } else if (age >= 2) {
      facts.push({ score: 4, text: `This card came out in ${year}, ${age} years ago.` });
    }
  }

  // Serial-numbered: "23/99" means only 99 were made.
  const serial = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(card.serialNumber ?? "");
  if (serial) {
    const [, n, of] = serial;
    facts.push({ score: Number(of) <= 25 ? 11 : 8, text: `It's numbered ${n} of ${of}. Only ${of} of these were made!` });
  }

  // Same player.
  if (norm(id.playerName)) {
    const n = owned.filter((c) => norm(idOf(c)?.playerName) === norm(id.playerName)).length;
    if (n >= 2) facts.push({ score: 7, text: `You have ${plural(n, "card")} of ${id.playerName.trim()}.` });
  }

  // Same team, and whether it's his biggest team.
  if (norm(id.team)) {
    const byTeam = new Map<string, number>();
    for (const c of owned) {
      const t = norm(idOf(c)?.team);
      if (t) byTeam.set(t, (byTeam.get(t) ?? 0) + 1);
    }
    const n = byTeam.get(norm(id.team)) ?? 0;
    const top = Math.max(...byTeam.values());
    const topCount = [...byTeam.values()].filter((v) => v === top).length;
    if (n >= 3 && n === top && topCount === 1 && byTeam.size >= 2) {
      facts.push({ score: 9, text: `${id.team.trim()} is your most-collected team: ${plural(n, "card")}!` });
    } else if (n >= 2) {
      facts.push({ score: 5, text: `You have ${plural(n, "card")} from the ${id.team.trim()}.` });
    }
  }

  // Rookie cards.
  if (id.isRookie) {
    const n = owned.filter((c) => idOf(c)?.isRookie).length;
    facts.push({ score: 6, text: n >= 2 ? `It's a rookie card, one of ${n} rookies you own.` : "It's a rookie card: the player's first official card." });
  }
  if (id.isAutograph) facts.push({ score: 8, text: "It's signed by the player!" });

  // Graded.
  if (card.gradingCompany && card.grade) {
    facts.push({ score: 5, text: `It's graded ${card.gradingCompany} ${card.grade}.` });
  }

  // Same set.
  if (norm(id.setName) && norm(id.year)) {
    const n = owned.filter((c) => {
      const o = idOf(c);
      return norm(o?.setName) === norm(id.setName) && norm(o?.year) === norm(id.year) && norm(o?.manufacturer) === norm(id.manufacturer);
    }).length;
    if (n >= 3) facts.push({ score: 3, text: `You have ${n} cards from ${[id.year, id.manufacturer, id.setName].filter((s) => s.trim()).join(" ")}.` });
  }

  // More than one copy.
  const copies = owned.filter((c) => c.identityId === card.identityId).length;
  if (copies >= 2) facts.push({ score: 4, text: `You own ${copies} copies of this exact card.` });

  // Where to find it.
  const box = card.location && containers.find((c) => c.id === card.location!.containerId);
  if (box && card.location) {
    facts.push({ score: 1, text: `Find it in ${box.name}, page ${card.location.page}, pocket ${card.location.slot}.` });
  }

  return facts.sort((a, b) => b.score - a.score).map((f) => f.text);
}
