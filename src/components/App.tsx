"use client";

import { useEffect, useMemo, useState } from "react";
import { StoreProvider, useStore, type Location } from "@/lib/store";
import { buildBackup, buildCsv, restoreBackup, saveFile } from "@/lib/export";
import { CARD_TYPES, SPORTS, SUBGRADE_KEYS, type OwnedCard, type StorageContainer } from "@/lib/types";
import { CardForm } from "./CardForm";
import { PageScan } from "./PageScan";
import { filledCount, pageColumns } from "@/lib/recognition";
import { binderTheme, binderThemeStyle } from "@/lib/binderTheme";
import { Market } from "./Market";
import { VenueScene } from "./VenueScene";
import { DreamLineup } from "./DreamLineup";
import { DEFAULT_VENUE_ID, SPORT_ICON, VENUES, VENUE_KEY, venueById, venueStyle, type Venue } from "@/lib/venues";
import { funFacts, pickCardOfTheDay, todayKey } from "@/lib/cardOfTheDay";
import { CardImage, CardTile, cardSubtitle, cardTitle } from "./ui";

type Tab = "home" | "collection" | "add" | "binders" | "more";
type View =
  | { kind: "tab"; tab: Tab }
  | { kind: "binder"; id: string; page: number }
  | { kind: "newBinder" }
  | { kind: "card"; id: string }
  | { kind: "edit"; id?: string; preset?: Location }
  | { kind: "scanPage"; preset?: { containerId: string; page: number } }
  | { kind: "market" }
  | { kind: "showcase" }
  | { kind: "venues" }
  | { kind: "lineup" };

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}

function Shell() {
  const store = useStore();
  const [stack, setStack] = useState<View[]>([{ kind: "tab", tab: "home" }]);
  const view = stack[stack.length - 1];
  const tab = (stack.find((v) => v.kind === "tab") as { tab: Tab } | undefined)?.tab ?? "home";
  const push = (v: View) => setStack((s) => [...s, v]);
  const back = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
  const replace = (v: View) => setStack((s) => [...s.slice(0, -1), v]);
  const goTab = (t: Tab) => setStack([{ kind: "tab", tab: t }]);
  const [venueId, setVenueId] = useState(DEFAULT_VENUE_ID);
  useEffect(() => {
    const saved = localStorage.getItem(VENUE_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read saved field once on mount
    if (saved) setVenueId(venueById(saved).id);
  }, []);
  const venue = venueById(venueId);
  const pickVenue = (id: string) => {
    setVenueId(id);
    localStorage.setItem(VENUE_KEY, id);
  };

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [stack.length, view]);

  let title = "Card Catalog";
  let body: React.ReactNode = null;

  if (store.error) {
    body = <div className="card error">Could not open the card storage on this device: {store.error}</div>;
  } else if (!store.ready) {
    body = <p className="muted">Loading…</p>;
  } else if (view.kind === "tab") {
    if (view.tab === "home") body = <Home push={push} goTab={goTab} venue={venue} />;
    if (view.tab === "collection") { title = "My Collection"; body = <Collection push={push} />; }
    if (view.tab === "add") {
      title = "Add Cards";
      body = (
        <AddCards
          onCardDone={(id) => setStack([{ kind: "tab", tab: "collection" }, { kind: "card", id }])}
          onPageDone={(loc) => setStack([{ kind: "tab", tab: "binders" }, { kind: "binder", id: loc.containerId, page: loc.page }])}
          onCancel={() => goTab("home")}
          onNewBinder={() => push({ kind: "newBinder" })}
        />
      );
    }
    if (view.tab === "binders") { title = "My Binders"; body = <Binders push={push} />; }
    if (view.tab === "more") { title = "More"; body = <More />; }
  } else if (view.kind === "binder") {
    const c = store.containers.find((x) => x.id === view.id);
    title = c?.name ?? "Binder";
    body = c ? <BinderView container={c} page={view.page} setPage={(p) => replace({ ...view, page: p })} push={push} /> : null;
  } else if (view.kind === "newBinder") {
    title = "New Binder";
    body = <NewBinder onDone={(c) => replace({ kind: "binder", id: c.id, page: 1 })} onCancel={back} />;
  } else if (view.kind === "card") {
    title = "Card";
    body = <CardDetail id={view.id} push={push} back={back} />;
  } else if (view.kind === "scanPage") {
    title = "Add a Binder Page";
    body = (
      <PageScan
        preset={view.preset}
        onDone={(loc) => replace({ kind: "binder", id: loc.containerId, page: loc.page })}
        onCancel={back}
        onNewBinder={() => push({ kind: "newBinder" })}
      />
    );
  } else if (view.kind === "market") {
    title = "The Market";
    body = <Market />;
  } else if (view.kind === "showcase") {
    title = "Pick Top Cards";
    body = <ShowcasePicker onDone={back} />;
  } else if (view.kind === "lineup") {
    title = "Dream Team";
    body = <DreamLineup startSport={venue.sport} onOpen={(id) => push({ kind: "card", id })} />;
  } else if (view.kind === "venues") {
    title = "Pick Your Field";
    body = <VenuePicker current={venue.id} onPick={(id) => { pickVenue(id); back(); }} />;
  } else if (view.kind === "edit") {
    title = view.id ? "Edit Card" : "Add a Card";
    body = <CardForm ownedId={view.id} presetLocation={view.preset} onDone={(id) => (view.id ? back() : replace({ kind: "card", id }))} onCancel={back} />;
  }

  // Inside a binder (and anything opened from it), the app takes on that binder's color.
  const binderView = [...stack].reverse().find((v) => v.kind === "binder") as { id: string } | undefined;
  const themeBinder = binderView && store.containers.find((c) => c.id === binderView.id);
  const theme = themeBinder ? binderTheme(themeBinder) : undefined;
  const onHome = view.kind === "tab" && view.tab === "home" && store.ready && !store.error;

  return (
    <div
      className={`app venue-${venue.sport} ${onHome ? "venue-on" : ""} ${theme ? "binder-themed" : ""}`}
      style={{ ...venueStyle(venue), ...(theme ? binderThemeStyle(theme) : {}) }}
    >
      <header className="topbar">
        {stack.length > 1 && <button onClick={back} aria-label="Back">‹ Back</button>}
        <h1>{onHome ? `${SPORT_ICON[venue.sport]} ${title}` : title}</h1>
      </header>
      <main className="content">{body}</main>
      <nav className="tabbar">
        {([
          ["home", "🏠", "Home"],
          ["collection", "🗂️", "Collection"],
          ["add", "+", "Add Card"],
          ["binders", "📒", "Binders"],
          ["more", "⋯", "More"],
        ] as [Tab, string, string][]).map(([t, ico, label]) => (
          <button key={t} className={`${t === "add" ? "scan" : ""} ${tab === t && stack.length === 1 ? "active" : ""}`} onClick={() => goTab(t)}>
            <span className="ico">{ico}</span>
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}

function AddCards({
  onCardDone,
  onPageDone,
  onCancel,
  onNewBinder,
}: {
  onCardDone: (id: string) => void;
  onPageDone: (loc: { containerId: string; page: number }) => void;
  onCancel: () => void;
  onNewBinder: () => void;
}) {
  const [mode, setMode] = useState<"choose" | "card" | "page">("choose");
  if (mode === "card") return <CardForm onDone={onCardDone} onCancel={() => setMode("choose")} />;
  if (mode === "page") return <PageScan onDone={onPageDone} onCancel={() => setMode("choose")} onNewBinder={onNewBinder} />;
  return (
    <div>
      <p className="muted">Take photos and the details are read for you. Anything that can&apos;t be read is left blank to fill in later.</p>
      <button className="choice" onClick={() => setMode("card")}>
        <span className="ico">🃏</span>
        <span>
          <b>One card</b>
          <span className="muted small">Front and back photos, for the most detail.</span>
        </span>
      </button>
      <button className="choice" onClick={() => setMode("page")}>
        <span className="ico">📒</span>
        <span>
          <b>A whole binder page</b>
          <span className="muted small">One photo of a 9- or 12-pocket page. Every card goes into its pocket.</span>
        </span>
      </button>
      <button className="btn" onClick={onCancel}>Cancel</button>
    </div>
  );
}

function Home({ push, goTab, venue }: { push: (v: View) => void; goTab: (t: Tab) => void; venue: Venue }) {
  const { owned, containers, identities, persisted } = useStore();
  const favorites = owned.filter((o) => o.isFavorite);
  const recent = [...owned].sort((a, b) => b.catalogedAt.localeCompare(a.catalogedAt)).slice(0, 6);
  const players = new Set(owned.map((o) => identities.get(o.identityId)?.playerName.toLowerCase()).filter(Boolean));
  const standalone = useStandalone();
  return (
    <div className="venue-home">
      <VenueScene venue={venue} className="venue-scene" />
      {venue.weather === "snow" && <div className="venue-weather" aria-hidden><i /></div>}
      <div className="venue-welcome">
        <div className="venue-sign">
          <small>Welcome to</small>
          <b>{venue.name}</b>
        </div>
        <button className="hero-btn venue-switch" onClick={() => push({ kind: "venues" })}>🏟️ Change field</button>
      </div>
      <HomeHero
        onPick={() => push({ kind: "showcase" })}
        onOpen={(id) => push({ kind: "card", id })}
        stats={
          <div className="stats scoreboard">
            <div className="stat"><b>{owned.length}</b><span className="muted">cards</span></div>
            <div className="stat"><b>{players.size}</b><span className="muted">players</span></div>
            <div className="stat"><b>{containers.length}</b><span className="muted">binders</span></div>
            <div className="stat"><b>{favorites.length}</b><span className="muted">favorites</span></div>
          </div>
        }
      />
      {!standalone && (
        <div className="notice">
          Tip: tap the Share button in Safari, then <b>Add to Home Screen</b>, so this works like an app.
        </div>
      )}
      {persisted === false && (
        <div className="notice">Cards are saved on this iPad only. Make a backup from the More tab now and then.</div>
      )}
      <CardOfTheDay onOpen={(id) => push({ kind: "card", id })} />
      <div className="venue-signs">
        <button className="venue-sign-btn wide" onClick={() => push({ kind: "market" })}>
          <span className="ico">🏪</span><b>The Market</b><small>card news, shows &amp; trading</small>
        </button>
        <button className="venue-sign-btn wide" onClick={() => push({ kind: "lineup" })}>
          <span className="ico">⭐</span><b>Dream Team</b><small>put your cards in their positions</small>
        </button>
        <button className="venue-sign-btn" onClick={() => goTab("binders")}><span className="ico">📒</span><b>Binders</b></button>
        <button className="venue-sign-btn" onClick={() => goTab("collection")}><span className="ico">🗂️</span><b>Collection</b></button>
      </div>
      {owned.length === 0 ? (
        <div className="card">
          <h3>Let&apos;s start!</h3>
          <p className="muted">First make a binder, then add cards into its pockets.</p>
          <div className="row">
            <button className="btn primary" onClick={() => push({ kind: "newBinder" })}>📒 Make a binder</button>
            <button className="btn" onClick={() => goTab("add")}>+ Add a card</button>
          </div>
        </div>
      ) : (
        <>
          {favorites.length > 0 && (
            <section className="venue-panel">
              <h2>★ Favorites</h2>
              <div className="gallery">
                {favorites.slice(0, 6).map((c) => <CardTile key={c.id} card={c} onOpen={() => push({ kind: "card", id: c.id })} />)}
              </div>
            </section>
          )}
          <section className="venue-panel">
            <h2>Recently added</h2>
            <div className="gallery">
              {recent.map((c) => <CardTile key={c.id} card={c} onOpen={() => push({ kind: "card", id: c.id })} />)}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

/** One card from the collection each day, with fun facts counted from the collection itself. */
function CardOfTheDay({ onOpen }: { onOpen: (id: string) => void }) {
  const { owned, identities, containers } = useStore();
  const [day, setDay] = useState<string | null>(null);
  useEffect(() => {
    // Worked out on the device (not the server) so it uses Ryan's local date.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the local date once on mount
    setDay(todayKey());
  }, []);
  const card = useMemo(() => (day ? pickCardOfTheDay(owned, day) : undefined), [owned, day]);
  const facts = useMemo(() => (card ? funFacts(card, owned, identities, containers).slice(0, 3) : []), [card, owned, identities, containers]);
  if (!card) return null;
  const id = identities.get(card.identityId);
  return (
    <section className="cotd">
      <div className="cotd-label">⭐ Card of the Day</div>
      <div className="cotd-body">
        <button className="cotd-card" onClick={() => onOpen(card.id)} aria-label="Open card of the day">
          <CardImage imageId={card.frontImageId} size="full" alt={cardTitle(id)} />
        </button>
        <div className="cotd-info">
          <b className="cotd-name">{cardTitle(id)}</b>
          <div className="cotd-sub">{[cardSubtitle(id), id?.team].filter(Boolean).join(" · ")}</div>
          {facts.length > 0 && (
            <>
              <div className="cotd-fact-label">Fun fact{facts.length > 1 ? "s" : ""}</div>
              <ul className="cotd-facts">
                {facts.map((f) => <li key={f}>{f}</li>)}
              </ul>
            </>
          )}
          <button className="hero-btn" onClick={() => onOpen(card.id)}>Open card ›</button>
        </div>
      </div>
    </section>
  );
}

function VenuePicker({ current, onPick }: { current: string; onPick: (id: string) => void }) {
  return (
    <div>
      <p className="muted">Pick your favorite field. Your Home screen turns into that place. You can switch any time.</p>
      <div className="venue-grid">
        {VENUES.map((v) => (
          <button key={v.id} className={`venue-option ${v.id === current ? "on" : ""}`} onClick={() => onPick(v.id)}>
            <VenueScene venue={v} className="venue-thumb" />
            <div className="venue-option-meta">
              <b>{SPORT_ICON[v.sport]} {v.name}{v.id === current ? " ✓" : ""}</b>
              <span>{v.tagline}</span>
            </div>
          </button>
        ))}
      </div>
      <p className="muted small">More fields, rinks and courts can be added later.</p>
    </div>
  );
}

const MAX_TOP = 5;
type HeroStyle = "fan" | "wall";
const HERO_STYLE_KEY = "card-catalog:hero-style";

/** The home screen backdrop: a collage made from the cards Ryan picked as his top cards. */
function HomeHero({ stats, onPick, onOpen }: { stats: React.ReactNode; onPick: () => void; onOpen: (id: string) => void }) {
  const { showcase, owned, imageUrl } = useStore();
  const [style, setStyle] = useState<HeroStyle>("fan");
  useEffect(() => {
    const saved = localStorage.getItem(HERO_STYLE_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read saved look once on mount
    if (saved === "fan" || saved === "wall") setStyle(saved);
  }, []);
  const toggleStyle = () => {
    const next: HeroStyle = style === "fan" ? "wall" : "fan";
    setStyle(next);
    localStorage.setItem(HERO_STYLE_KEY, next);
  };

  const top = showcase.filter((c) => c.frontImageId);
  const anyPhotos = owned.some((c) => c.frontImageId);
  if (top.length === 0) {
    return (
      <>
        {stats}
        {anyPhotos && (
          <button className="hero-empty" onClick={onPick}>
            <b>🎨 Make your home screen theme</b>
            <span>Pick your top cards and their pictures become the background here.</span>
          </button>
        )}
      </>
    );
  }

  // Background tiles: repeat the top cards to fill a mosaic.
  const tiles = Array.from({ length: 18 }, (_, k) => top[k % top.length]);
  const n = top.length;
  return (
    <div className={`home-hero style-${style}`}>
      <div className="hero-bg" aria-hidden>
        {tiles.map((c, k) => {
          const url = imageUrl(c.frontImageId, "thumb");
          return <div key={k} className="hero-tile" style={url ? { backgroundImage: `url(${url})` } : undefined} />;
        })}
      </div>
      {style === "fan" && (
        <div className="hero-fan">
          {top.map((c, k) => {
            const mid = (n - 1) / 2;
            const off = k - mid;
            return (
              <button
                key={c.id}
                className="hero-card"
                style={{
                  transform: `translateX(${off * 56}%) translateY(${Math.abs(off) * 6}%) rotate(${off * 8}deg)`,
                  zIndex: 10 - Math.abs(Math.round(off * 2)),
                }}
                onClick={() => onOpen(c.id)}
                aria-label="Open top card"
              >
                <TopCardImage card={c} />
              </button>
            );
          })}
        </div>
      )}
      <div className="hero-stats">{stats}</div>
      <div className="hero-actions">
        <button className="hero-btn" onClick={toggleStyle}>{style === "fan" ? "🧱 Wall look" : "🃏 Fan look"}</button>
        <button className="hero-btn" onClick={onPick}>🎨 Change top cards</button>
      </div>
    </div>
  );
}

function TopCardImage({ card }: { card: OwnedCard }) {
  const { identities } = useStore();
  return <CardImage imageId={card.frontImageId} size="full" alt={cardTitle(identities.get(card.identityId))} />;
}

function ShowcasePicker({ onDone }: { onDone: () => void }) {
  const { owned, showcase, setShowcase, identities } = useStore();
  const [picked, setPicked] = useState<string[]>(() => showcase.filter((c) => c.frontImageId).map((c) => c.id));
  const [saving, setSaving] = useState(false);
  const withPhotos = useMemo(
    () =>
      owned
        .filter((c) => c.frontImageId)
        .sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || b.catalogedAt.localeCompare(a.catalogedAt)),
    [owned],
  );
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= MAX_TOP ? p : [...p, id]));
  const save = async (ids: string[]) => {
    setSaving(true);
    await setShowcase(ids);
    onDone();
  };
  if (withPhotos.length === 0) {
    return <p className="muted">Add some cards with photos first. Then you can pick your top cards here.</p>;
  }
  return (
    <div>
      <p className="muted">
        Tap up to {MAX_TOP} cards. Their pictures make the background on the Home screen. Tap in order: #1 goes in the
        middle. Favorites are shown first.
      </p>
      <div className="row" style={{ marginBottom: 12 }}>
        <b>{picked.length} of {MAX_TOP} picked</b>
        <span className="spacer" />
        <button className="btn" disabled={saving} onClick={() => setPicked([])}>Clear</button>
        <button className="btn primary" disabled={saving} onClick={() => save(picked)}>{saving ? "Saving…" : "Save"}</button>
      </div>
      <div className="gallery">
        {withPhotos.map((c) => {
          const rank = picked.indexOf(c.id) + 1;
          const full = !rank && picked.length >= MAX_TOP;
          return (
            <button key={c.id} className={`tile pick-tile ${rank ? "picked" : ""}`} disabled={full} onClick={() => toggle(c.id)}>
              <div className="img">
                <CardImage imageId={c.frontImageId} size="thumb" alt={cardTitle(identities.get(c.identityId))} />
                {rank > 0 && <span className="rank">#{rank}</span>}
              </div>
              <div className="meta">
                <b>{c.isFavorite ? "★ " : ""}{cardTitle(identities.get(c.identityId))}</b>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function useStandalone() {
  const [s, setS] = useState(true);
  useEffect(() => {
    const nav = navigator as Navigator & { standalone?: boolean };
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once on mount
    setS(nav.standalone === true || window.matchMedia("(display-mode: standalone)").matches);
  }, []);
  return s;
}

type Sort = "recent" | "player" | "year" | "binder";

function Collection({ push }: { push: (v: View) => void }) {
  const { owned, identities, containers } = useStore();
  const [q, setQ] = useState("");
  const [sport, setSport] = useState<string>("all");
  const [only, setOnly] = useState<"all" | "fav" | "trade" | "dupes" | "nowhere" | "needs">("all");
  const [sort, setSort] = useState<Sort>("recent");

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const o of owned) m.set(o.identityId, (m.get(o.identityId) ?? 0) + 1);
    return m;
  }, [owned]);

  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const cname = new Map(containers.map((c) => [c.id, c.name]));
    const res = owned.filter((o) => {
      const i = identities.get(o.identityId);
      if (sport !== "all" && i?.sport !== sport) return false;
      if (only === "fav" && !o.isFavorite) return false;
      if (only === "trade" && !o.forTrade) return false;
      if (only === "dupes" && (counts.get(o.identityId) ?? 0) < 2) return false;
      if (only === "nowhere" && o.location) return false;
      if (only === "needs" && i && filledCount(i) >= 4) return false;
      if (words.length) {
        const hay = [i?.playerName, i?.team, i?.year, i?.manufacturer, i?.setName, i?.cardNumber, i?.parallel, o.notes, o.location && cname.get(o.location.containerId)]
          .join(" ")
          .toLowerCase();
        if (!words.every((w) => hay.includes(w))) return false;
      }
      return true;
    });
    const id = (o: (typeof res)[number]) => identities.get(o.identityId);
    res.sort((a, b) => {
      if (sort === "player") return (id(a)?.playerName ?? "").localeCompare(id(b)?.playerName ?? "");
      if (sort === "year") return (id(b)?.year ?? "").localeCompare(id(a)?.year ?? "");
      if (sort === "binder") {
        const ka = a.location ? `${cname.get(a.location.containerId)}|${String(a.location.page).padStart(4, "0")}|${a.location.slot}` : "~";
        const kb = b.location ? `${cname.get(b.location.containerId)}|${String(b.location.page).padStart(4, "0")}|${b.location.slot}` : "~";
        return ka.localeCompare(kb);
      }
      return b.catalogedAt.localeCompare(a.catalogedAt);
    });
    return res;
  }, [owned, identities, containers, q, sport, only, sort, counts]);

  return (
    <div>
      <input className="input" placeholder="Search player, team, set, year…" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 10 }} type="search" />
      <div className="chips">
        {[{ value: "all", label: "All sports" }, ...SPORTS].map((s) => (
          <button key={s.value} className={`chip ${sport === s.value ? "on" : ""}`} onClick={() => setSport(s.value)}>{s.label}</button>
        ))}
      </div>
      <div className="chips">
        {([["all", "Everything"], ["fav", "★ Favorites"], ["trade", "For trade"], ["dupes", "Duplicates"], ["nowhere", "Not in a binder"], ["needs", "Needs details"]] as const).map(([v, l]) => (
          <button key={v} className={`chip ${only === v ? "on" : ""}`} onClick={() => setOnly(v)}>{l}</button>
        ))}
      </div>
      <div className="row" style={{ marginBottom: 12 }}>
        <span className="muted">{list.length} {list.length === 1 ? "card" : "cards"}</span>
        <span className="spacer" />
        <select className="input" style={{ width: "auto" }} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="recent">Newest first</option>
          <option value="player">Player A–Z</option>
          <option value="year">Year (newest)</option>
          <option value="binder">Binder order</option>
        </select>
      </div>
      {owned.length === 0 ? (
        <p className="muted">No cards yet. Tap + Add Card to add your first one.</p>
      ) : (
        <div className="gallery">
          {list.slice(0, 300).map((c) => <CardTile key={c.id} card={c} onOpen={() => push({ kind: "card", id: c.id })} />)}
        </div>
      )}
      {list.length > 300 && <p className="muted">Showing the first 300. Search to narrow it down.</p>}
    </div>
  );
}

function Binders({ push }: { push: (v: View) => void }) {
  const { containers, owned } = useStore();
  return (
    <div>
      {containers.map((c) => {
        const n = owned.filter((o) => o.location?.containerId === c.id).length;
        return (
          <button key={c.id} className="list-item" onClick={() => push({ kind: "binder", id: c.id, page: 1 })}>
            <span className="swatch" style={{ background: c.color }} />
            <span style={{ flex: 1 }}>
              <b>{c.name}</b>
              <div className="muted small">{n} of {c.pageCount * c.pocketsPerPage} pockets filled · {c.pageCount} pages</div>
            </span>
            <span className="muted">›</span>
          </button>
        );
      })}
      <button className="btn primary block" onClick={() => push({ kind: "newBinder" })}>+ New binder</button>
    </div>
  );
}

const COLORS = ["#1f3a5f", "#b3261e", "#1e7a46", "#6a3d9a", "#e07b00", "#222222", "#0077b6", "#c2185b"];

function NewBinder({ onDone, onCancel }: { onDone: (c: StorageContainer) => void; onCancel: () => void }) {
  const { createContainer, containers } = useStore();
  const [name, setName] = useState(`Binder ${containers.length + 1}`);
  const [pages, setPages] = useState(20);
  const [pockets, setPockets] = useState(9);
  const [color, setColor] = useState(COLORS[containers.length % COLORS.length]);
  const [saving, setSaving] = useState(false);
  return (
    <div className="card">
      <label className="field"><span>Name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <div className="grid2">
        <label className="field"><span>Pages</span><input className="input" type="number" inputMode="numeric" min={1} max={500} value={pages} onChange={(e) => setPages(Math.max(1, Math.min(500, Number(e.target.value) || 1)))} /></label>
        <label className="field">
          <span>Pockets per page</span>
          <select className="input" value={pockets} onChange={(e) => setPockets(Number(e.target.value))}>
            {[4, 9, 12, 18].map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
      </div>
      <span className="muted small">Color</span>
      <div className="row" style={{ margin: "6px 0 16px" }}>
        {COLORS.map((c) => (
          <button key={c} aria-label={c} onClick={() => setColor(c)} style={{ width: 44, height: 44, borderRadius: 10, background: c, border: color === c ? "4px solid var(--color-accent)" : "2px solid var(--color-border)" }} />
        ))}
      </div>
      <div className="row">
        <button className="btn" onClick={onCancel}>Cancel</button>
        <span className="spacer" />
        <button className="btn primary" disabled={!name.trim() || saving} onClick={async () => { setSaving(true); onDone(await createContainer({ name: name.trim(), pageCount: pages, pocketsPerPage: pockets, color, kind: "binder" })); }}>Create binder</button>
      </div>
    </div>
  );
}

function BinderView({ container, page, setPage, push }: { container: StorageContainer; page: number; setPage: (p: number) => void; push: (v: View) => void }) {
  const { cardAt, identities, updateContainer } = useStore();
  const [pickColor, setPickColor] = useState(false);
  const cols = pageColumns(container.pocketsPerPage);
  return (
    <div>
      <div className="pager">
        <button className="btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Prev</button>
        <span>Page {page} of {container.pageCount}</span>
        <button className="btn" disabled={page >= container.pageCount} onClick={() => setPage(page + 1)}>Next ›</button>
      </div>
      <div className="binder-grid" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {Array.from({ length: container.pocketsPerPage }, (_, i) => i + 1).map((slot) => {
          const card = cardAt({ containerId: container.id, page, slot });
          const ident = card && identities.get(card.identityId);
          return card ? (
            <button key={slot} className="pocket filled" onClick={() => push({ kind: "card", id: card.id })}>
              {card.frontImageId ? <CardImage imageId={card.frontImageId} size="thumb" alt={cardTitle(ident)} /> : <span>{cardTitle(ident)}</span>}
              <span className="label">{cardTitle(ident)}</span>
            </button>
          ) : (
            <button key={slot} className="pocket" onClick={() => push({ kind: "edit", preset: { containerId: container.id, page, slot } })}>
              <span className="num">{slot}</span>
              <span style={{ fontSize: 28 }}>+</span>
            </button>
          );
        })}
      </div>
      <p className="muted small" style={{ textAlign: "center" }}>Tap an empty pocket to add a card there, or scan the whole page at once.</p>
      <div className="row" style={{ justifyContent: "center" }}>
        <button className="btn primary" onClick={() => push({ kind: "scanPage", preset: { containerId: container.id, page } })}>📷 Scan this page</button>
        <button className="btn" onClick={() => updateContainer({ ...container, pageCount: container.pageCount + 1 })}>+ Add a page</button>
        <button className="btn" onClick={() => setPickColor(!pickColor)}>🎨 Binder color</button>
      </div>
      {pickColor && (
        <div className="row" style={{ justifyContent: "center", marginTop: 12 }}>
          {COLORS.map((c) => (
            <button
              key={c}
              aria-label={c}
              onClick={() => updateContainer({ ...container, color: c })}
              style={{ width: 44, height: 44, borderRadius: 10, background: c, border: container.color === c ? "4px solid var(--color-accent)" : "2px solid var(--color-border)" }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function CardDetail({ id, push, back }: { id: string; push: (v: View) => void; back: () => void }) {
  const store = useStore();
  const card = store.owned.find((o) => o.id === id);
  const [moving, setMoving] = useState(false);
  const [showBack, setShowBack] = useState(false);
  if (!card) return <p className="muted">This card isn&apos;t in the collection anymore.</p>;
  const i = store.identities.get(card.identityId);
  const c = card.location && store.containers.find((x) => x.id === card.location!.containerId);
  const copies = store.copiesOf(card.identityId);
  const sport = SPORTS.find((s) => s.value === i?.sport)?.label;
  return (
    <div className="detail">
      <div>
        <div className="bigimg">
          <CardImage imageId={showBack ? card.backImageId : card.frontImageId} size="full" alt={cardTitle(i)} />
        </div>
        {card.backImageId && (
          <button className="btn block" style={{ marginTop: 8 }} onClick={() => setShowBack(!showBack)}>Show {showBack ? "front" : "back"}</button>
        )}
      </div>
      <div>
        <h2>{cardTitle(i)}</h2>
        <p className="muted" style={{ marginTop: -6 }}>{cardSubtitle(i)}</p>
        <p>
          {card.isFavorite && <span className="pill star">★ Favorite</span>}
          {CARD_TYPES.filter((t) => i?.[t.key]).map((t) => <span key={t.key} className="pill type" title={t.label}>{t.short}</span>)}
          {card.isSlabbed && <span className="pill">Slabbed</span>}
          {card.forTrade && <span className="pill">For trade</span>}
          {i?.idSource === "manual" && <span className="pill">Typed in by hand</span>}
          {i?.idSource === "claude" && <span className="pill">✨ Read from photo</span>}
        </p>
        {i && filledCount(i) < 4 && (
          <div className="notice">Some details are still blank. Tap <b>Edit</b> to fill them in, or to read them from a back photo.</div>
        )}
        <div className="card">
          <h3>📍 Where it is</h3>
          {c ? (
            <p style={{ fontSize: 18, margin: "4px 0 12px" }}><b>{c.name}</b> · Page {card.location!.page} · Pocket {card.location!.slot}</p>
          ) : (
            <p className="muted">Not in a binder.</p>
          )}
          <div className="row">
            {c && <button className="btn" onClick={() => push({ kind: "binder", id: c.id, page: card.location!.page })}>Open binder page</button>}
            <button className="btn" onClick={() => setMoving(!moving)}>Move</button>
          </div>
          {moving && <MovePanel ownedId={card.id} current={card.location} onDone={() => setMoving(false)} />}
        </div>
        <dl className="kv card">
          <dt>Sport</dt><dd>{sport ?? "—"}</dd>
          <dt>Team</dt><dd>{i?.team || "—"}</dd>
          <dt>Parallel</dt><dd>{i?.parallel || "—"}</dd>
          <dt>Serial #</dt><dd>{card.serialNumber || "—"}</dd>
          <dt>Grade</dt><dd>{card.gradingCompany || card.grade ? `${card.gradingCompany} ${card.grade}`.trim() : card.isSlabbed ? "Graded" : "Raw (not graded)"}</dd>
          {card.certNumber && (<><dt>Cert #</dt><dd>{card.certNumber}</dd></>)}
          {card.subgrades && SUBGRADE_KEYS.some((k) => card.subgrades?.[k]) && (
            <><dt>Subgrades</dt><dd>{SUBGRADE_KEYS.filter((k) => card.subgrades?.[k]).map((k) => `${k[0].toUpperCase()}${k.slice(1)} ${card.subgrades![k]}`).join(" · ")}</dd></>
          )}
          {card.popCount && (<><dt>Pop report</dt><dd>{card.popCount} graded at this level</dd></>)}
          <dt>Copies I own</dt><dd>{copies.length}</dd>
          <dt>Value</dt><dd className="muted">Not tracked yet</dd>
          <dt>Added</dt><dd>{new Date(card.catalogedAt).toLocaleDateString()}</dd>
          {card.notes && (<><dt>Notes</dt><dd>{card.notes}</dd></>)}
        </dl>
        {copies.length > 1 && (
          <div className="card">
            <h3>Other copies</h3>
            {copies.filter((x) => x.id !== card.id).map((x) => {
              const xc = x.location && store.containers.find((k) => k.id === x.location!.containerId);
              return (
                <button key={x.id} className="list-item" onClick={() => push({ kind: "card", id: x.id })}>
                  {xc ? `${xc.name} · Page ${x.location!.page} · Pocket ${x.location!.slot}` : "Not in a binder"}
                </button>
              );
            })}
          </div>
        )}
        <div className="row">
          <button className="btn primary" onClick={() => push({ kind: "edit", id: card.id })}>Edit</button>
          <span className="spacer" />
          <button
            className="btn danger"
            onClick={async () => {
              if (window.confirm("Remove this card from the collection? (It stays in backups and history.)")) {
                await store.removeCard(card.id);
                back();
              }
            }}
          >
            Remove
          </button>
        </div>
      </div>
    </div>
  );
}

function MovePanel({ ownedId, current, onDone }: { ownedId: string; current?: Location; onDone: () => void }) {
  const store = useStore();
  const [containerId, setContainerId] = useState(current?.containerId ?? store.containers[0]?.id ?? "");
  const [page, setPage] = useState(current?.page ?? 1);
  const [slot, setSlot] = useState(current?.slot ?? 1);
  const [err, setErr] = useState<string | null>(null);
  const c = store.containers.find((x) => x.id === containerId);
  const occupant = c ? store.cardAt({ containerId, page, slot }) : undefined;
  const busy = occupant && occupant.id !== ownedId;
  return (
    <div style={{ marginTop: 12 }}>
      <label className="field">
        <span>Move to</span>
        <select className="input" value={containerId} onChange={(e) => { setContainerId(e.target.value); setPage(1); setSlot(1); }}>
          <option value="">Take out of binder</option>
          {store.containers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </label>
      {c && (
        <div className="grid2">
          <label className="field"><span>Page</span>
            <select className="input" value={page} onChange={(e) => setPage(Number(e.target.value))}>
              {Array.from({ length: c.pageCount }, (_, k) => k + 1).map((p) => <option key={p} value={p}>Page {p}</option>)}
            </select>
          </label>
          <label className="field"><span>Pocket</span>
            <select className="input" value={slot} onChange={(e) => setSlot(Number(e.target.value))}>
              {Array.from({ length: c.pocketsPerPage }, (_, k) => k + 1).map((s) => {
                const occ = store.cardAt({ containerId, page, slot: s });
                return <option key={s} value={s}>Pocket {s}{occ && occ.id !== ownedId ? " (full)" : ""}</option>;
              })}
            </select>
          </label>
        </div>
      )}
      {busy && <p className="error">That pocket is full.</p>}
      {err && <p className="error">{err}</p>}
      <button className="btn primary" disabled={!!busy} onClick={async () => {
        try { await store.moveCard(ownedId, c ? { containerId, page, slot } : null); onDone(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
      }}>Move card</button>
    </div>
  );
}

function More() {
  const store = useStore();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const stamp = () => new Date().toISOString().slice(0, 10);
  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setMsg(null);
    try { await fn(); } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); } finally { setBusy(null); }
  };
  return (
    <div>
      <div className="card">
        <h3>Back up and export</h3>
        <p className="muted small">Right now your cards are saved only on this device. A full backup includes the photos, so you can restore everything later or move it to the real app.</p>
        <div className="row">
          <button className="btn primary" disabled={!!busy} onClick={() => run("full", async () => saveFile(await buildBackup(true), `card-catalog-backup-${stamp()}.json`))}>{busy === "full" ? "Preparing…" : "Full backup (with photos)"}</button>
          <button className="btn" disabled={!!busy} onClick={() => run("csv", async () => saveFile(await buildCsv(), `card-catalog-${stamp()}.csv`))}>Spreadsheet (CSV)</button>
        </div>
      </div>
      <div className="card">
        <h3>Restore a backup</h3>
        <p className="muted small">Adds cards from a backup file. Nothing already here is deleted.</p>
        <label className="btn">
          Choose backup file
          <input type="file" accept="application/json,.json" hidden onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) run("restore", async () => { const r = await restoreBackup(f); await store.reload(); setMsg(`Restored ${r.cards} cards and ${r.binders} binders.`); });
          }} />
        </label>
      </div>
      {msg && <p>{msg}</p>}
      <div className="card">
        <h3>About this version</h3>
        <ul className="small">
          <li>Cards and photos are stored on this device only.</li>
          <li>When you add cards from photos, the photos are sent to Claude (by Anthropic) only to read the card details. Only details that can actually be read are saved.</li>
          <li>No prices are shown. We only add values from a real, named source.</li>
          <li>Storage on this device: {store.persisted ? "protected" : "may be cleared by Safari if unused for a long time, so keep backups"}.</li>
        </ul>
      </div>
    </div>
  );
}
