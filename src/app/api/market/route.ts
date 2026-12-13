import { cacheLife } from "next/cache";
import { connection } from "next/server";
import type { MarketItem, MarketResponse, MarketSport, MarketTopic } from "@/lib/market";

// The Market: live trading-card news pulled from real RSS feeds, server-side,
// cached for about an hour. Every item links to the original article.
// Nothing is invented: if every feed fails, the page says so instead.

type Feed = { name: string; url: string; sport?: MarketSport };

const FEEDS: Feed[] = [
  { name: "Sports Collectors Daily", url: "https://www.sportscollectorsdaily.com/feed/" },
  { name: "Beckett News", url: "https://www.beckett.com/news/feed/" },
  { name: "Cardboard Connection", url: "https://www.cardboardconnection.com/feed" },
  { name: "Google News", url: googleNews('"baseball cards"'), sport: "baseball" },
  { name: "Google News", url: googleNews('"football cards"'), sport: "football" },
  { name: "Google News", url: googleNews('"hockey cards"'), sport: "hockey" },
];

function googleNews(q: string) {
  return `https://news.google.com/rss/search?q=${encodeURIComponent(`${q} when:14d`)}&hl=en-US&gl=US&ceid=US:en`;
}

const MAX_AGE_DAYS = 30;
const MAX_ITEMS = 80;

// Ryan is 10: skip anything about gambling, crime or other grown-up topics.
const BLOCK = /\b(casino|gambl\w*|sportsbook|betting|bets?|wager\w*|lottery|poker|crypto\w*|nft|bitcoin|arrest\w*|indict\w*|charged|guilty|sentenc\w*|fraud\w*|scam\w*|theft|stolen|steal\w*|lawsuit|sued|sues|murder\w*|killed|death|dies|died|obituar\w*|shooting|drugs?|alcohol|beer|vodka|whiskey|bourbon|sex\w*|nude|playboy|onlyfans|adult|weed|cannabis|vape)\b/i;
// Not one of Ryan's sports (unless it also mentions one of his).
const OTHER = /\b(basketball|nba|wnba|pok[eé]mon|magic: the gathering|mtg|yu-?gi-?oh|lorcana|one piece|soccer|f1|formula 1|ufc|wwe|wrestling|golf|tennis|star wars|marvel|disney)\b/i;

const SPORT_WORDS: Record<MarketSport, RegExp> = {
  baseball: /\b(baseball|mlb|bowman|topps chrome|t206|world series|ohtani|judge|yankees|dodgers|red sox|cubs|mets|braves|astros|phillies|mariners|giants)\b/i,
  football: /\b(football|nfl|super bowl|quarterback|qb|panini prizm football|mahomes|chiefs|eagles|cowboys|packers|49ers|bills|ravens|bengals|lions|steelers|patriots)\b/i,
  hockey: /\b(hockey|nhl|young guns|upper deck series|o-pee-chee|stanley cup|mcdavid|bedard|crosby|gretzky|ovechkin|oilers|maple leafs|bruins|penguins|canadiens|rangers|blackhawks)\b/i,
};
const TOPIC_WORDS: Record<MarketTopic, RegExp> = {
  new: /\b(release[sd]?|release calendar|checklist|first look|preview|new set|arrives|hits shelves|coming soon|on sale)\b/i,
  finds: /\b(found|discover\w*|attic|pulls?|pulled|rare|record|1\/1|one-of-one|superfractor|grail|unearthed|hidden|stash)\b/i,
  events: /\b(card shows?|shows? (this|next) weekend|convention|expo|the national|signings?|fan fest|card fest|trade night)\b/i,
};

export async function GET() {
  await connection(); // always run at request time (the cache below keeps it fast)
  try {
    return Response.json(await loadMarket());
  } catch {
    return Response.json(
      { fetchedAt: new Date().toISOString(), items: [], sources: FEEDS.map((f) => ({ name: f.name, ok: false, count: 0 })) } satisfies MarketResponse,
      { status: 502 },
    );
  }
}

async function loadMarket(): Promise<MarketResponse> {
  "use cache";
  cacheLife("hours");

  const results = await Promise.all(FEEDS.map((f) => fetchFeed(f).catch(() => null)));
  if (results.every((r) => r === null)) throw new Error("all feeds failed"); // don't cache an empty page

  const cutoff = Date.now() - MAX_AGE_DAYS * 86_400_000;
  const seen = new Set<string>();
  const items: MarketItem[] = [];
  for (const list of results) {
    for (const it of list ?? []) {
      const key = it.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (seen.has(key) || seen.has(it.link)) continue;
      if (Date.parse(it.published) < cutoff) continue;
      seen.add(key);
      seen.add(it.link);
      items.push(it);
    }
  }
  items.sort((a, b) => b.published.localeCompare(a.published));

  const shown = new Set(items.slice(0, MAX_ITEMS));
  const sources = new Map<string, { name: string; ok: boolean; count: number }>();
  FEEDS.forEach((f, i) => {
    const s = sources.get(f.name) ?? { name: f.name, ok: false, count: 0 };
    s.ok ||= results[i] !== null;
    s.count += results[i]?.filter((r) => shown.has(r)).length ?? 0;
    sources.set(f.name, s);
  });

  return { fetchedAt: new Date().toISOString(), items: [...shown], sources: [...sources.values()] };
}

async function fetchFeed(feed: Feed): Promise<MarketItem[]> {
  const res = await fetch(feed.url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; CardCatalogMarket/1.0)", Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`${feed.url}: ${res.status}`);
  const xml = await res.text();
  const blocks = [...xml.matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/gi)].map((m) => m[0]);
  const out: MarketItem[] = [];
  for (const b of blocks) {
    let title = text(tag(b, "title"));
    const link = linkOf(b);
    const dateRaw = tag(b, "pubDate") || tag(b, "published") || tag(b, "updated") || tag(b, "dc:date");
    const time = Date.parse(dateRaw);
    if (!title || !link || Number.isNaN(time)) continue;

    let source = feed.name;
    const gSource = text(tag(b, "source"));
    if (feed.name === "Google News" && gSource) {
      source = gSource;
      if (title.endsWith(` - ${gSource}`)) title = title.slice(0, -(gSource.length + 3));
    }
    const rawSummary = tag(b, "description") || tag(b, "summary") || "";
    const summary = feed.name === "Google News" ? undefined : clip(text(rawSummary), 220);
    const categories = [...b.matchAll(/<category\b[^>]*?(?:term="([^"]*)")?[^>]*?(?:\/>|>([\s\S]*?)<\/category>)/gi)]
      .map((m) => text(m[1] || m[2] || ""))
      .join(" ");

    const hay = `${title} ${summary ?? ""} ${categories}`;
    if (BLOCK.test(hay)) continue;
    const sports = (Object.keys(SPORT_WORDS) as MarketSport[]).filter((s) => s === feed.sport || SPORT_WORDS[s].test(hay));
    if (sports.length === 0 && OTHER.test(hay)) continue;
    const topics = (Object.keys(TOPIC_WORDS) as MarketTopic[]).filter((t) => TOPIC_WORDS[t].test(`${title} ${categories}`));

    out.push({
      id: link,
      title,
      link,
      source,
      published: new Date(time).toISOString(),
      summary: summary || undefined,
      image: imageOf(b, rawSummary),
      sports,
      topics,
    });
  }
  return out;
}

function tag(block: string, name: string) {
  const m = block.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return m ? m[1] : "";
}

function linkOf(b: string) {
  const rss = text(tag(b, "link"));
  if (/^https:\/\//.test(rss)) return rss;
  const atom = b.match(/<link\b[^>]*?rel="alternate"[^>]*?href="([^"]+)"/i) || b.match(/<link\b[^>]*?href="([^"]+)"/i);
  const href = atom ? decode(atom[1]) : rss;
  return /^https?:\/\//.test(href) ? href.replace(/^http:/, "https:") : "";
}

function imageOf(b: string, html: string) {
  const candidates = [
    b.match(/<media:(?:content|thumbnail)\b[^>]*?url="([^"]+)"/i)?.[1],
    b.match(/<enclosure\b[^>]*?url="([^"]+)"[^>]*?type="image/i)?.[1],
    decode(tag(b, "content:encoded") + html).match(/<img\b[^>]*?src="([^"]+)"/i)?.[1],
  ];
  const url = candidates.map((u) => (u ? decode(u) : "")).find((u) => /^https:\/\/[^"'\s]+$/.test(u));
  return url || undefined;
}

function text(s: string) {
  return decode(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1"))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function decode(s: string) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

function clip(s: string, n: number) {
  s = s.replace(/\s*(The post .*? appeared first on .*|\[…\]|\[\.\.\.\]|Continue reading.*)$/i, "").trim();
  return s.length > n ? `${s.slice(0, n).replace(/\s+\S*$/, "")}…` : s;
}
