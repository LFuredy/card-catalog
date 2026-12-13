"use client";

import { useEffect, useState } from "react";
import { SPORT_LABELS, TOPIC_LABELS, type MarketItem, type MarketResponse, type MarketSport, type MarketTopic } from "@/lib/market";

// The Market: real card-hobby news (fetched live from news feeds by /api/market),
// safe ways to trade, and a few card words. No prices, nothing made up.

type Section = "news" | "trade" | "words";

export function Market() {
  const [section, setSection] = useState<Section>("news");
  return (
    <div>
      <div className="chips market-tabs">
        <button className={`chip ${section === "news" ? "on" : ""}`} onClick={() => setSection("news")}>📰 Card news</button>
        <button className={`chip ${section === "trade" ? "on" : ""}`} onClick={() => setSection("trade")}>🤝 Shows & trading</button>
        <button className={`chip ${section === "words" ? "on" : ""}`} onClick={() => setSection("words")}>📖 Card words</button>
      </div>
      {section === "news" && <News />}
      {section === "trade" && <Trade />}
      {section === "words" && <Words />}
    </div>
  );
}

function News() {
  const [data, setData] = useState<MarketResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [sport, setSport] = useState<MarketSport | "all">("all");
  const [topic, setTopic] = useState<MarketTopic | "all">("all");
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let live = true;
    fetch("/api/market")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: MarketResponse) => live && (setData(d), setFailed(false)))
      .catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [tries]);

  if (failed && !data) {
    return (
      <div className="card">
        <h3>Couldn&apos;t load the news right now</h3>
        <p className="muted">The news sites didn&apos;t answer. Check the Wi-Fi and try again.</p>
        <button className="btn primary" onClick={() => { setFailed(false); setTries((t) => t + 1); }}>Try again</button>
      </div>
    );
  }
  if (!data) return <p className="muted">Getting the latest card news…</p>;

  const items = data.items.filter((it) => (sport === "all" || it.sports.includes(sport)) && (topic === "all" || it.topics.includes(topic)));
  const okSources = data.sources.filter((s) => s.ok).map((s) => s.name);

  return (
    <div>
      <div className="chips">
        <button className={`chip ${sport === "all" ? "on" : ""}`} onClick={() => setSport("all")}>All sports</button>
        {(Object.keys(SPORT_LABELS) as MarketSport[]).map((s) => (
          <button key={s} className={`chip ${sport === s ? "on" : ""}`} onClick={() => setSport(s)}>{SPORT_LABELS[s]}</button>
        ))}
      </div>
      <div className="chips">
        <button className={`chip ${topic === "all" ? "on" : ""}`} onClick={() => setTopic("all")}>Everything</button>
        {(Object.keys(TOPIC_LABELS) as MarketTopic[]).map((t) => (
          <button key={t} className={`chip ${topic === t ? "on" : ""}`} onClick={() => setTopic(t)}>{TOPIC_LABELS[t]}</button>
        ))}
      </div>
      <p className="muted small">
        Updated {timeAgo(data.fetchedAt)}. Tapping a story opens the news site. Ask a grown-up if you&apos;re not sure about a website.
      </p>
      {items.length === 0 ? (
        <div className="card muted">No stories match right now. Try “All sports” or “Everything”.</div>
      ) : (
        <div className="market-list">
          {items.map((it) => <Story key={it.id} item={it} />)}
        </div>
      )}
      {okSources.length > 0 && (
        <p className="muted small" style={{ marginTop: 16 }}>
          News from: {okSources.join(", ")}. Stories from the last {30} days, newest first.
        </p>
      )}
    </div>
  );
}

function Story({ item }: { item: MarketItem }) {
  const [imgOk, setImgOk] = useState(true);
  return (
    <a className="market-story" href={item.link} target="_blank" rel="noopener noreferrer">
      {item.image && imgOk && (
        // eslint-disable-next-line @next/next/no-img-element -- remote news thumbnails
        <img src={item.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setImgOk(false)} />
      )}
      <div>
        <b>{item.title}</b>
        {item.summary && <p className="small muted">{item.summary}</p>}
        <div className="small muted">
          {item.source} · {timeAgo(item.published)}
          {item.sports.map((s) => <span key={s} className="pill" style={{ marginLeft: 6 }}>{SPORT_LABELS[s]}</span>)}
        </div>
      </div>
    </a>
  );
}

const SHOW_FINDERS = [
  { name: "Sports Collectors Digest show calendar", url: "https://www.sportscollectorsdigest.com/showcalendar", note: "Card shows across the country, by state and date." },
  { name: "CardShopFinder events", url: "https://thecardshopfinder.com/events/conventions/", note: "Card shows and conventions, plus a finder for local card shops." },
  { name: "Sports Card Investor show calendar", url: "https://sportscardinvestor.com/card-shows", note: "Another list of upcoming card shows." },
];

function Trade() {
  return (
    <div>
      <div className="card">
        <h3>🎪 Find a card show</h3>
        <p className="muted small">Card shows are big rooms full of tables where people buy, sell, and trade cards. Many shows happen on weekends. Pick one with a grown-up and go together.</p>
        {SHOW_FINDERS.map((s) => (
          <a key={s.url} className="list-item" href={s.url} target="_blank" rel="noopener noreferrer">
            <span style={{ flex: 1 }}><b>{s.name}</b><br /><span className="small muted">{s.note}</span></span>
            <span aria-hidden>›</span>
          </a>
        ))}
      </div>
      <div className="card">
        <h3>🏪 Trade nights at card shops</h3>
        <p className="muted small">
          Lots of local card shops hold trade nights, where kids and grown-ups bring binders and swap cards. Ask a grown-up to call nearby shops and ask
          when theirs is.
        </p>
        <a className="btn" href="https://www.google.com/maps/search/sports+card+shop" target="_blank" rel="noopener noreferrer">🗺️ Card shops near here</a>
      </div>
      <div className="card">
        <h3>✅ Smart trading rules</h3>
        <ul className="market-rules">
          <li>Trade in person, with a grown-up nearby: at shows, shops, school, or with friends and family.</li>
          <li>Never trade with strangers online, and never share your name, address, school, or photos of yourself.</li>
          <li>Before a big trade, look the card up with a grown-up. A <b>comp</b> (a recent real sale) shows what it&apos;s worth.</li>
          <li>Take your time. It&apos;s okay to say “no thanks”.</li>
          <li>A good trade makes both people happy.</li>
          <li>Keep your best cards in sleeves or top loaders when you bring them.</li>
        </ul>
      </div>
    </div>
  );
}

const WORDS: [string, string][] = [
  ["Comp", "Short for “comparable”. A recent real sale of the same card (same player, set, and condition). People use comps to figure out what a card is worth."],
  ["Case hit", "A super-rare card that usually shows up only about once in a whole case (a big box full of boxes of packs). Finding one is a big deal."],
  ["Hit draft", "In a group break, buying a spot so you can go after a specific card you want from the hits that get pulled."],
  ["Grail", "The card you want most of all. Your dream card!"],
  ["Hit", "A special card in a pack, like an autograph, a numbered card, or a card with a piece of jersey."],
  ["Break", "When someone opens a box or case of cards (often live on video) and the cards go to the people who bought spots."],
  ["Rookie card (RC)", "A card from a player's first season in the big leagues. Look for the little “RC” logo."],
  ["Parallel", "A version of a regular card with a different color or shine."],
  ["Numbered card", "A card stamped with a number like 25/99, meaning only 99 were made and this is number 25. A 1/1 means only one exists."],
  ["Auto", "Short for autograph: a card the player signed."],
  ["Patch / relic", "A card with a small piece of a real jersey, bat, or other gear inside."],
  ["Graded / slab", "A card sent to a company that checks its condition, gives it a score from 1 to 10, and seals it in a hard plastic case called a slab."],
];

function Words() {
  return (
    <div className="card">
      <h3>📖 Card words</h3>
      <dl className="market-words">
        {WORDS.map(([w, d]) => (
          <div key={w}>
            <dt>{w}</dt>
            <dd>{d}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function timeAgo(iso: string) {
  const then = new Date(iso);
  const mins = Math.round((Date.now() - then.getTime()) / 60000);
  if (mins < 2) return "just now";
  if (mins < 60) return `${mins} minutes ago`;
  const hours = Math.round(mins / 60);
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  if (then.getTime() >= startOfToday) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  if (then.getTime() >= startOfToday - 86_400_000) return "yesterday";
  const days = Math.ceil((startOfToday - then.getTime()) / 86_400_000);
  if (days < 7) return `${days} days ago`;
  return then.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
