"use client";

// Add a whole binder page from one photo: the page is split into pockets, each card is read,
// and you review the results before anything is saved.

import { useEffect, useMemo, useState } from "react";
import { cropPockets, cropPocketsMirrored } from "@/lib/images";
import { readBinderPage, readingToIdentity } from "@/lib/reader";
import { filledCount, pageColumns, type CardReading } from "@/lib/recognition";
import { useStore, type IdentityInput, type Location, type SaveArgs } from "@/lib/store";
import { SPORTS, type Sport } from "@/lib/types";
import { cardTitle } from "./ui";

interface Draft {
  slot: number;
  include: boolean;
  empty: boolean;
  identity: IdentityInput;
  serialNumber: string;
  reading: CardReading | null;
  front: Blob | null;
  back: Blob | null;
  /** Card already saved in this pocket in the app, if any. */
  existingId?: string;
}

function useBlobUrl(b: Blob | null) {
  const url = useMemo(() => (b ? URL.createObjectURL(b) : null), [b]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return url;
}

function PhotoButton({ label, file, onPick }: { label: string; file: Blob | null; onPick: (f: Blob | null) => void }) {
  const url = useBlobUrl(file);
  return (
    <div className="page-photo">
      <div className="preview">
        {/* eslint-disable-next-line @next/next/no-img-element -- local blob URL */}
        {url ? <img src={url} alt={label} /> : <span>{label}</span>}
      </div>
      <label className="btn block">
        📷 {file ? "Retake" : label}
        <input type="file" accept="image/*" hidden onChange={(e) => onPick(e.target.files?.[0] ?? null)} />
      </label>
    </div>
  );
}

function PocketTile({ d, selected, onTap, existingName }: { d: Draft; selected: boolean; onTap: () => void; existingName?: string }) {
  const url = useBlobUrl(d.front);
  const n = filledCount(d.identity);
  let badge = "";
  if (d.empty && !d.include) badge = "Empty";
  else if (d.existingId) badge = d.include ? "Update blanks" : "Already saved";
  else if (!d.include) badge = "Skipped";
  else if (!d.identity.playerName) badge = "Couldn't read";
  else if (n < 4) badge = "Some details";
  else badge = "✓ Read";
  return (
    <button className={`pocket filled ${selected ? "selected" : ""} ${d.include ? "" : "dim"}`} onClick={onTap}>
      {/* eslint-disable-next-line @next/next/no-img-element -- local blob URL */}
      {url && <img src={url} alt={`Pocket ${d.slot}`} />}
      <span className="num badge">{d.slot} · {badge}</span>
      <span className="label">{d.existingId ? existingName : d.identity.playerName || (d.empty ? "No card" : "Unknown card")}</span>
    </button>
  );
}

export function PageScan({
  preset,
  onDone,
  onCancel,
  onNewBinder,
}: {
  preset?: { containerId: string; page: number };
  onDone: (loc: { containerId: string; page: number }) => void;
  onCancel: () => void;
  onNewBinder: () => void;
}) {
  const store = useStore();
  const binders = store.containers.filter((c) => c.kind === "binder" || c.pocketsPerPage > 1);
  const [containerId, setContainerId] = useState(preset?.containerId ?? binders[0]?.id ?? "");
  const container = store.containers.find((c) => c.id === containerId);

  const firstOpenPage = (cid: string) => {
    const c = store.containers.find((x) => x.id === cid);
    if (!c) return 1;
    for (let p = 1; p <= c.pageCount; p++) {
      for (let s = 1; s <= c.pocketsPerPage; s++) if (!store.cardAt({ containerId: cid, page: p, slot: s })) return p;
    }
    return c.pageCount;
  };
  const [page, setPage] = useState(preset?.page ?? firstOpenPage(containerId));
  const [front, setFront] = useState<Blob | null>(null);
  const [back, setBack] = useState<Blob | null>(null);
  const [step, setStep] = useState<"photo" | "reading" | "review" | "saving">("photo");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (binders.length === 0) {
    return (
      <div className="card">
        <h3>First, make a binder</h3>
        <p className="muted">Binder pages are added into a binder, so the app knows where each card lives.</p>
        <button className="btn primary" onClick={onNewBinder}>📒 Make a binder</button>
      </div>
    );
  }

  const columns = container ? pageColumns(container.pocketsPerPage) : 3;
  const pockets = container?.pocketsPerPage ?? 9;

  async function read() {
    if (!container || !front) return;
    setErr(null);
    setStep("reading");
    try {
      const [result, fronts, backs] = await Promise.all([
        readBinderPage(front, back, pockets, columns),
        cropPockets(front, columns, pockets),
        back ? cropPocketsMirrored(back, columns, pockets) : Promise.resolve(null),
      ]);
      const next: Draft[] = result.pockets.map((p, i) => {
        const slot = i + 1;
        const existing = store.cardAt({ containerId: container.id, page, slot });
        const identity = readingToIdentity(p.card);
        let include = !p.empty && !!p.card;
        if (existing) {
          // Only offer an update if the photo adds something the saved card is missing.
          const cur = store.identities.get(existing.identityId);
          include = include && !!cur && (Object.keys(identity) as (keyof IdentityInput)[]).some(
            (k) => typeof identity[k] === "string" && identity[k] && !cur[k],
          );
        }
        return {
          slot,
          include,
          empty: p.empty,
          identity,
          serialNumber: p.card?.serialNumber ?? "",
          reading: p.card,
          front: fronts[i] ?? null,
          back: backs?.[i] ?? null,
          existingId: existing?.id,
        };
      });
      setDrafts(next);
      setSel(null);
      setStep("review");
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setStep("photo");
    }
  }

  async function save() {
    if (!container) return;
    setErr(null);
    setStep("saving");
    try {
      const items: SaveArgs[] = [];
      for (const d of drafts.filter((x) => x.include)) {
        const location: Location = { containerId: container.id, page, slot: d.slot };
        const existing = d.existingId ? store.owned.find((o) => o.id === d.existingId) : undefined;
        if (existing) {
          // Fill in only what's blank on the saved card; never overwrite what's there.
          const cur = store.identities.get(existing.identityId);
          const merged = { ...d.identity };
          if (cur) {
            for (const k of Object.keys(merged) as (keyof IdentityInput)[]) {
              const v = cur[k];
              if (typeof v === "string" ? v.trim() : v) (merged as Record<string, unknown>)[k] = v;
            }
          }
          items.push({
            ownedId: existing.id,
            identity: merged,
            owned: {
              serialNumber: existing.serialNumber || d.serialNumber,
              gradingCompany: existing.gradingCompany,
              grade: existing.grade,
              notes: existing.notes,
              isFavorite: existing.isFavorite,
              forTrade: existing.forTrade,
            },
            location,
            front: existing.frontImageId ? null : d.front,
            back: existing.backImageId ? null : d.back,
            source: "claude",
          });
        } else {
          items.push({
            identity: d.identity,
            owned: { serialNumber: d.serialNumber, gradingCompany: "", grade: "", notes: "", isFavorite: false, forTrade: false },
            location,
            front: d.front,
            back: d.back,
            source: d.reading ? "claude" : "manual",
          });
        }
      }
      await store.saveCards(items);
      onDone({ containerId: container.id, page });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setStep("review");
    }
  }

  if (step === "photo" || step === "reading") {
    const filledHere = container
      ? Array.from({ length: pockets }, (_, i) => store.cardAt({ containerId: container.id, page, slot: i + 1 })).filter(Boolean).length
      : 0;
    return (
      <div>
        <div className="card">
          <h3>Which page is this?</h3>
          <div className="grid2">
            <label className="field">
              <span>Binder</span>
              <select className="input" value={containerId} onChange={(e) => { setContainerId(e.target.value); setPage(firstOpenPage(e.target.value)); }} disabled={step === "reading"}>
                {binders.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.pocketsPerPage}-pocket)</option>)}
              </select>
            </label>
            {container && (
              <label className="field">
                <span>Page</span>
                <select className="input" value={page} onChange={(e) => setPage(Number(e.target.value))} disabled={step === "reading"}>
                  {Array.from({ length: container.pageCount }, (_, i) => i + 1).map((p) => <option key={p} value={p}>Page {p}</option>)}
                </select>
              </label>
            )}
          </div>
          {filledHere > 0 && (
            <p className="muted small">This page already has {filledHere} card{filledHere === 1 ? "" : "s"} saved. Those stay as they are; a new photo can only fill in their blanks.</p>
          )}
        </div>

        <div className="card">
          <h3>Take the photos</h3>
          <p className="muted small">
            Lay the page flat and fill the photo with just the page, straight on, with no glare. You can take new photos or pick ones from Photos. A photo of the back
            side (the card backs) is optional but helps read years and card numbers.
          </p>
          <div className="photo-pick">
            <PhotoButton label="Page front" file={front} onPick={setFront} />
            <PhotoButton label="Backs (optional)" file={back} onPick={setBack} />
          </div>
        </div>

        {err && <p className="error">{err}</p>}
        <div className="row">
          <button className="btn" onClick={onCancel} disabled={step === "reading"}>Cancel</button>
          <span className="spacer" />
          <button className="btn primary" onClick={() => void read()} disabled={!front || !container || step === "reading"}>
            {step === "reading" ? `Reading ${pockets} pockets…` : "✨ Read this page"}
          </button>
        </div>
        {step === "reading" && <p className="muted small" style={{ textAlign: "right" }}>This can take up to a minute.</p>}
      </div>
    );
  }

  // Review step
  const d = sel !== null ? drafts.find((x) => x.slot === sel) : undefined;
  const update = (slot: number, patch: Partial<Draft>) => setDrafts((ds) => ds.map((x) => (x.slot === slot ? { ...x, ...patch } : x)));
  const setField = <K extends keyof IdentityInput>(k: K, v: IdentityInput[K]) =>
    d && update(d.slot, { identity: { ...d.identity, [k]: v } });
  const count = drafts.filter((x) => x.include).length;
  const existingName = (id?: string) => {
    const o = id ? store.owned.find((x) => x.id === id) : undefined;
    return o ? cardTitle(store.identities.get(o.identityId)) : "";
  };

  return (
    <div>
      <div className="notice">
        Here&apos;s what could be read. Tap a pocket to check or fix it. Blank details are fine; you can fill them in later.
      </div>
      <div className="binder-grid" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}>
        {drafts.map((x) => (
          <PocketTile key={x.slot} d={x} selected={sel === x.slot} onTap={() => setSel(sel === x.slot ? null : x.slot)} existingName={existingName(x.existingId)} />
        ))}
      </div>

      {d && (
        <div className="card" style={{ marginTop: 14 }}>
          <div className="row">
            <h3 style={{ margin: 0 }}>Pocket {d.slot}</h3>
            <span className="spacer" />
            <label className="check">
              <input type="checkbox" checked={d.include} onChange={(e) => update(d.slot, { include: e.target.checked })} />
              {d.existingId ? "Fill in blanks on the saved card" : "Add this card"}
            </label>
          </div>
          {d.existingId && <p className="muted small">This pocket already has {existingName(d.existingId)}. Only its blank details would be filled in.</p>}
          {d.empty && !d.existingId && <p className="muted small">This pocket looked empty. Tick the box if there is a card here.</p>}
          {d.reading?.note && <p className="muted small">Reader note: {d.reading.note}</p>}
          {d.reading?.confidence === "low" && <p className="notice">The reader wasn&apos;t very sure about this card. Double-check it.</p>}
          <label className="field"><span>Player</span><input className="input" value={d.identity.playerName} onChange={(e) => setField("playerName", e.target.value)} /></label>
          <div className="grid3">
            <label className="field"><span>Year / season</span><input className="input" value={d.identity.year} onChange={(e) => setField("year", e.target.value)} /></label>
            <label className="field"><span>Brand</span><input className="input" value={d.identity.manufacturer} onChange={(e) => setField("manufacturer", e.target.value)} /></label>
            <label className="field"><span>Set</span><input className="input" value={d.identity.setName} onChange={(e) => setField("setName", e.target.value)} /></label>
          </div>
          <div className="grid3">
            <label className="field"><span>Card number</span><input className="input" value={d.identity.cardNumber} onChange={(e) => setField("cardNumber", e.target.value)} /></label>
            <label className="field"><span>Team</span><input className="input" value={d.identity.team} onChange={(e) => setField("team", e.target.value)} /></label>
            <label className="field">
              <span>Sport</span>
              <select className="input" value={d.identity.sport} onChange={(e) => setField("sport", e.target.value as Sport | "")}>
                <option value="">Not sure yet</option>
                {SPORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </label>
          </div>
          <div className="row">
            <label className="check"><input type="checkbox" checked={d.identity.isRookie} onChange={(e) => setField("isRookie", e.target.checked)} /> Rookie</label>
            <label className="check"><input type="checkbox" checked={d.identity.isAutograph} onChange={(e) => setField("isAutograph", e.target.checked)} /> Autograph</label>
            <span className="spacer" />
            <button className="btn" onClick={() => setSel(null)}>Done</button>
          </div>
        </div>
      )}

      {err && <p className="error">{err}</p>}
      <div className="row" style={{ marginTop: 14 }}>
        <button className="btn" onClick={() => setStep("photo")} disabled={step === "saving"}>‹ Retake</button>
        <span className="spacer" />
        <button className="btn primary" onClick={() => void save()} disabled={count === 0 || step === "saving"}>
          {step === "saving" ? "Saving…" : `Save ${count} card${count === 1 ? "" : "s"}`}
        </button>
      </div>
    </div>
  );
}
