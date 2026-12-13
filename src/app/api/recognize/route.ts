// Reads card details from photos with Claude (vision). Runs on the server so the
// API key (ANTHROPIC_API_KEY, set in Vercel) never reaches the browser.
// Rule: only report what is actually readable in the photo. Unknown = null.

import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { PageReadResult, ReadRequest, SingleReadResult } from "@/lib/recognition";

export const maxDuration = 120;

const MODEL = "claude-opus-5-5";
const MAX_IMAGE_CHARS = 3_000_000; // ~2.2 MB of JPEG per photo, after base64

const Card = z.object({
  playerName: z.string().nullable(),
  year: z.string().nullable(),
  manufacturer: z.string().nullable(),
  setName: z.string().nullable(),
  cardNumber: z.string().nullable(),
  team: z.string().nullable(),
  parallel: z.string().nullable(),
  serialNumber: z.string().nullable(),
  sport: z.enum(["baseball", "football", "hockey", "basketball", "other"]).nullable(),
  isRookie: z.boolean().nullable(),
  isAutograph: z.boolean().nullable(),
  confidence: z.enum(["high", "medium", "low"]),
  note: z.string(),
});

const SingleOut = z.object({ isCard: z.boolean(), card: Card });
const PageOut = z.object({
  pockets: z.array(z.object({ pocket: z.number().int(), empty: z.boolean(), card: Card.nullable() })),
});

const RULES = `You catalog a kid's sports card collection. You read details off photos of trading cards.

The most important rule: never guess or fill in from memory. Only report a detail if you can actually read it in the photo, or it is unmistakable from what is printed (for example a clearly visible team logo for the team, or a printed "RC" rookie logo). If you are not sure, use null. A blank is much better than a wrong answer.

Fields:
- playerName: the name as printed on the card.
- year: the card's year or season as printed (e.g. "2023" or "2023-24"). If only a copyright year is printed, use that. Otherwise null.
- manufacturer: the brand, e.g. Topps, Panini, Upper Deck, Bowman, Leaf, Donruss, Fleer, O-Pee-Chee.
- setName: the set or product, e.g. "Chrome", "Prizm", "Series 1", "Heritage", only if printed or its logo is clearly visible.
- cardNumber: the number printed on the card (usually on the back), without a leading "#".
- team: the team as printed or shown by a clear logo.
- parallel: a named parallel or color only if printed (e.g. "Gold Refractor"); otherwise null. Do not guess parallels from color alone.
- serialNumber: a printed serial number like "23/99"; otherwise null.
- sport: the sport if clear from the card.
- isRookie: true only if the card shows a rookie marker (RC logo, "Rookie Card" text); false only if you can see the card well enough to be sure there is none; otherwise null.
- isAutograph: true only if there is a visible signature that is part of an autograph card or a sticker auto; otherwise false if clearly not; null if unsure.
- confidence: how sure you are overall about the details you did fill in.
- note: a few plain words about anything you could not read and why (glare, blur, too small, cut off). Empty string if none.`;

function img(data: string): Anthropic.Beta.BetaImageBlockParam {
  return { type: "image", source: { type: "base64", media_type: "image/jpeg", data } };
}

function bad(status: number, error: string) {
  return Response.json({ error }, { status });
}

export async function POST(request: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return bad(503, "Card reading isn't switched on yet. You can still type the details in.");
  }

  // Only accept calls from this app's own pages (stops other websites using the key).
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) return bad(403, "Not allowed.");

  let body: ReadRequest;
  try {
    body = (await request.json()) as ReadRequest;
  } catch {
    return bad(400, "That photo couldn't be sent. Please try again.");
  }
  const okImage = (s: unknown) => typeof s === "string" && s.length > 100 && s.length < MAX_IMAGE_CHARS && /^[A-Za-z0-9+/=]+$/.test(s.slice(0, 200));
  if (!okImage(body.front) || (body.back !== undefined && !okImage(body.back))) {
    return bad(400, "That photo couldn't be read. Please try again.");
  }

  const client = new Anthropic();
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  let format;
  if (body.mode === "single") {
    content.push({ type: "text", text: "Photo 1: the FRONT of one card." }, img(body.front));
    if (body.back) content.push({ type: "text", text: "Photo 2: the BACK of the same card." }, img(body.back));
    content.push({
      type: "text",
      text: "Read this card. Set isCard to false if the photo does not show a trading card (then leave every detail null).",
    });
    format = betaZodOutputFormat(SingleOut);
  } else if (body.mode === "page") {
    const pockets = Math.round(Number(body.pockets));
    const columns = Math.round(Number(body.columns));
    if (![4, 9, 12, 18].includes(pockets) || ![2, 3, 4].includes(columns)) return bad(400, "Unknown page layout.");
    const rows = Math.ceil(pockets / columns);
    content.push(
      { type: "text", text: `Photo 1: the FRONT of a binder page with ${pockets} pockets in ${rows} rows of ${columns}.` },
      img(body.front),
    );
    if (body.back) {
      content.push(
        {
          type: "text",
          text: "Photo 2: the SAME page flipped over, showing the card backs. Because the page is flipped, left and right are swapped: the card in the left column of the front is in the right column of this photo. Rows stay the same. If the backs clearly don't line up with the fronts, ignore this photo.",
        },
        img(body.back),
      );
    }
    content.push({
      type: "text",
      text: `Number the pockets 1 to ${pockets} as seen in Photo 1: left to right, top row first (pocket 1 is top-left). Return exactly one entry per pocket. If a pocket has no card, set empty to true and card to null. If a card is there but you can read nothing, still return it with every detail null. Small text on a whole page is often unreadable; that's fine, leave it null.`,
    });
    format = betaZodOutputFormat(PageOut);
  } else {
    return bad(400, "Unknown request.");
  }

  try {
    const msg = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format },
      system: RULES,
      messages: [{ role: "user", content }],
    });
    if (msg.stop_reason === "refusal" || !msg.parsed_output) {
      return bad(502, "The card reader couldn't read this photo. Try again, or type the details in.");
    }
    if (body.mode === "single") {
      const out = msg.parsed_output as z.infer<typeof SingleOut>;
      const result: SingleReadResult = { mode: "single", ...out };
      return Response.json(result);
    }
    const out = msg.parsed_output as z.infer<typeof PageOut>;
    // Make sure every pocket appears exactly once, in order.
    const byPocket = new Map(out.pockets.map((p) => [p.pocket, p]));
    const result: PageReadResult = {
      mode: "page",
      pockets: Array.from({ length: body.pockets }, (_, i) => byPocket.get(i + 1) ?? { pocket: i + 1, empty: false, card: null }),
    };
    return Response.json(result);
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return bad(503, "The card reader's key isn't working. Check the key in Vercel.");
    if (e instanceof Anthropic.RateLimitError) return bad(429, "The card reader is busy. Wait a minute and try again.");
    if (e instanceof Anthropic.APIError) {
      console.error("recognize failed", e.status, e.message);
      if (e.status === 400 && /credit|billing/i.test(e.message)) return bad(503, "The card reader account is out of credit.");
      return bad(502, "The card reader had a problem. Please try again.");
    }
    console.error("recognize failed", e);
    return bad(500, "Something went wrong reading the photo.");
  }
}
