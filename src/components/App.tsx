"use client";

import { useEffect, useMemo, useState } from "react";
import { StoreProvider, useStore, type Location } from "@/lib/store";
import { buildBackup, buildCsv, restoreBackup, saveFile } from "@/lib/export";
import { SPORTS, type StorageContainer } from "@/lib/types";
import { CardForm } from "./CardForm";
import { PageScan } from "./PageScan";
import { filledCount, pageColumns } from "@/lib/recognition";
import { CardImage, CardTile, cardSubtitle, cardTitle } from "./ui";

type Tab = "home" | "collection" | "add" | "binders" | "more";
type View =
  | { kind: "tab"; tab: Tab }
  | { kind: "binder"; id: string; page: number }
  | { kind: "newBinder" }
  | { kind: "card"; id: string }
  | { kind: "edit"; id?: string; preset?: Location }
  | { kind: "scanPage"; preset?: { containerId: string; page: number } };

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
    if (view.tab === "home") body = <Home push={push} goTab={goTab} />;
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
  } else if (view.kind === "edit") {
    title = view.id ? "Edit Card" : "Add a Card";
    body = <CardForm ownedId={view.id} presetLocation={view.preset} onDone={(id) => (view.id ? back() : replace({ kind: "card", id }))} onCancel={back} />;
  }

  return (
    <div className="app">
      <header className="topbar">
        {stack.length > 1 && <button onClick={back} aria-label="Back">‹ Back</button>}
        <h1>{title}</h1>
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

function Home({ push, goTab }: { push: (v: View) => void; goTab: (t: Tab) => void }) {
  const { owned, containers, identities, persisted } = useStore();
  const favorites = owned.filter((o) => o.isFavorite);
  const recent = [...owned].sort((a, b) => b.catalogedAt.localeCompare(a.catalogedAt)).slice(0, 6);
  const players = new Set(owned.map((o) => identities.get(o.identityId)?.playerName.toLowerCase()).filter(Boolean));
  const standalone = useStandalone();
  return (
    <div>
      {!standalone && (
        <div className="notice">
          Tip: tap the Share button in Safari, then <b>Add to Home Screen</b>, so this works like an app.
        </div>
      )}
      {persisted === false && (
        <div className="notice">Cards are saved on this iPad only. Make a backup from the More tab now and then.</div>
      )}
      <div className="stats">
        <div className="stat"><b>{owned.length}</b><span className="muted">cards</span></div>
        <div className="stat"><b>{players.size}</b><span className="muted">players</span></div>
        <div className="stat"><b>{containers.length}</b><span className="muted">binders</span></div>
        <div className="stat"><b>{favorites.length}</b><span className="muted">favorites</span></div>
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
            <>
              <h2>★ Favorites</h2>
              <div className="gallery" style={{ marginBottom: 20 }}>
                {favorites.slice(0, 6).map((c) => <CardTile key={c.id} card={c} onOpen={() => push({ kind: "card", id: c.id })} />)}
              </div>
            </>
          )}
          <h2>Recently added</h2>
          <div className="gallery">
            {recent.map((c) => <CardTile key={c.id} card={c} onOpen={() => push({ kind: "card", id: c.id })} />)}
          </div>
        </>
      )}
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
      </div>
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
          {i?.isRookie && <span className="pill">Rookie</span>}
          {i?.isAutograph && <span className="pill">Auto</span>}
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
          <dt>Grade</dt><dd>{card.gradingCompany || card.grade ? `${card.gradingCompany} ${card.grade}`.trim() : "Raw (not graded)"}</dd>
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
