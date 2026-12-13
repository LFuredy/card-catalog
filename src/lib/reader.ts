// Talks to the server's card reader (/api/recognize).
import { photoForReader } from "./images";
import type { CardReading, PageReadResult, SingleReadResult } from "./recognition";
import type { IdentityInput } from "./store";

async function post<T>(body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch("/api/recognize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("No internet connection, so the card can't be read right now. You can type the details in.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? "The card reader had a problem. Please try again.");
  return data as T;
}

export async function readSingleCard(front: Blob, back?: Blob | null): Promise<SingleReadResult> {
  const [f, b] = await Promise.all([photoForReader(front, 1600), back ? photoForReader(back, 1600) : undefined]);
  return post<SingleReadResult>({ mode: "single", front: f, back: b });
}

export async function readBinderPage(front: Blob, back: Blob | null, pockets: number, columns: number): Promise<PageReadResult> {
  const [f, b] = await Promise.all([photoForReader(front, 2400), back ? photoForReader(back, 2400) : undefined]);
  return post<PageReadResult>({ mode: "page", front: f, back: b, pockets, columns });
}

/** Turn a reading into form values. Unknown stays blank. */
export function readingToIdentity(c: CardReading | null): IdentityInput {
  return {
    sport: c?.sport ?? "",
    year: c?.year ?? "",
    manufacturer: c?.manufacturer ?? "",
    setName: c?.setName ?? "",
    cardNumber: c?.cardNumber ?? "",
    playerName: c?.playerName ?? "",
    team: c?.team ?? "",
    parallel: c?.parallel ?? "",
    isRookie: c?.isRookie ?? false,
    isAutograph: c?.isAutograph ?? false,
  };
}
