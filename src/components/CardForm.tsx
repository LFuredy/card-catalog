"use client";

import { useEffect, useMemo, useState } from "react";
import { get } from "@/lib/db";
import { readSingleCard, readingToIdentity } from "@/lib/reader";
import type { CardReading } from "@/lib/recognition";
import { useStore, type IdentityInput, type Location, type OwnedInput } from "@/lib/store";
import { SPORTS, type Sport } from "@/lib/types";
import { CardImage } from "./ui";

function PhotoPicker({
  label,
  file,
  existingId,
  onPick,
}: {
  label: string;
  file: Blob | null;
  existingId?: string;
  onPick: (f: Blob | null) => void;
}) {
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  return (
    <div className="photo-box">
      <div className="preview">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt={label} />
        ) : existingId ? (
          <CardImage imageId={existingId} size="thumb" alt={label} />
        ) : (
          <span>{label}</span>
        )}
      </div>
      <label className="btn block">
        📷 {file || existingId ? "Retake" : label}
        <input
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => onPick(e.target.files?.[0] ?? null)}
        />
      </label>
    </div>
  );
}

export function CardForm({
  ownedId,
  presetLocation,
  onDone,
  onCancel,
}: {
  ownedId?: string;
  presetLocation?: Location;
  onDone: (id: string) => void;
  onCancel: () => void;
}) {
  const store = useStore();
  const existing = ownedId ? store.owned.find((o) => o.id === ownedId) : undefined;
  const ident = existing ? store.identities.get(existing.identityId) : undefined;

  const [identity, setIdentity] = useState<IdentityInput>({
    sport: ident?.sport ?? "",
    year: ident?.year ?? "",
    manufacturer: ident?.manufacturer ?? "",
    setName: ident?.setName ?? "",
    cardNumber: ident?.cardNumber ?? "",
    playerName: ident?.playerName ?? "",
    team: ident?.team ?? "",
    parallel: ident?.parallel ?? "",
    isRookie: ident?.isRookie ?? false,
    isAutograph: ident?.isAutograph ?? false,
  });
  const [owned, setOwned] = useState<OwnedInput>({
    serialNumber: existing?.serialNumber ?? "",
    gradingCompany: existing?.gradingCompany ?? "",
    grade: existing?.grade ?? "",
    notes: existing?.notes ?? "",
    isFavorite: existing?.isFavorite ?? false,
    forTrade: existing?.forTrade ?? false,
  });
  const initialLoc = presetLocation ?? existing?.location;
  const [containerId, setContainerId] = useState(initialLoc?.containerId ?? "");
  const [page, setPage] = useState(initialLoc?.page ?? 1);
  const [slot, setSlot] = useState(initialLoc?.slot ?? 1);
  const [front, setFront] = useState<Blob | null>(null);
  const [back, setBack] = useState<Blob | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [readMsg, setReadMsg] = useState<{ text: string; warn?: boolean } | null>(null);
  const [usedReader, setUsedReader] = useState(false);

  const container = store.containers.find((c) => c.id === containerId);
  const setI = <K extends keyof IdentityInput>(k: K, v: IdentityInput[K]) => setIdentity((s) => ({ ...s, [k]: v }));
  const setO = <K extends keyof OwnedInput>(k: K, v: OwnedInput[K]) => setOwned((s) => ({ ...s, [k]: v }));

  const occupant = container ? store.cardAt({ containerId, page, slot }) : undefined;
  const occupiedByOther = occupant && occupant.id !== ownedId;

  const canSave = identity.playerName.trim() !== "" || front !== null || !!existing?.frontImageId;
  const hasFront = front !== null || !!existing?.frontImageId;

  // Read details from the photos. Only fills boxes that are still blank, so nothing typed is lost.
  async function readPhotos(f = front, b = back) {
    setReading(true);
    setReadMsg(null);
    try {
      const frontBlob = f ?? (existing?.frontImageId ? (await get("images", existing.frontImageId))?.full : undefined);
      const backBlob = b ?? (existing?.backImageId ? (await get("images", existing.backImageId))?.full : undefined);
      if (!frontBlob) return;
      const res = await readSingleCard(frontBlob, backBlob);
      if (!res.isCard) {
        setReadMsg({ text: "That photo doesn't look like a card. Try again with the card filling most of the photo.", warn: true });
        return;
      }
      const c: CardReading = res.card;
      const got = readingToIdentity(c);
      const keys = ["playerName", "year", "manufacturer", "setName", "cardNumber", "team", "parallel", "sport"] as const;
      const filled = keys.filter((k) => !String(identity[k]).trim() && String(got[k]).trim()).length;
      setIdentity((cur) => {
        const next = { ...cur };
        for (const k of keys) if (!String(cur[k]).trim() && String(got[k]).trim()) next[k] = got[k] as never;
        if (c.isRookie === true) next.isRookie = true;
        if (c.isAutograph === true) next.isAutograph = true;
        return next;
      });
      if (c.serialNumber) setOwned((o) => (o.serialNumber ? o : { ...o, serialNumber: c.serialNumber! }));
      setUsedReader(true);
      const missing = [!got.playerName && "player", !got.year && "year", !got.setName && !got.manufacturer && "set", !got.cardNumber && "card number"].filter(Boolean);
      const parts = [
        filled > 0 || c.serialNumber ? "Filled in what could be read from the photo. Please check it." : "Nothing new could be read from the photo.",
        missing.length ? `Couldn't read: ${missing.join(", ")}.${!backBlob ? " A photo of the back usually helps." : ""}` : "",
        c.note ? `(${c.note})` : "",
        c.confidence === "low" ? "The reader wasn't very sure, so double-check these." : "",
      ];
      setReadMsg({ text: parts.filter(Boolean).join(" "), warn: c.confidence === "low" || filled === 0 });
    } catch (e) {
      setReadMsg({ text: e instanceof Error ? e.message : String(e), warn: true });
    } finally {
      setReading(false);
    }
  }

  function pickFront(f: Blob | null) {
    setFront(f);
    if (f && !existing) void readPhotos(f, back);
  }
  function pickBack(b: Blob | null) {
    setBack(b);
    if (b && (front || existing?.frontImageId) && !existing) void readPhotos(front, b);
  }

  async function save() {
    setSaving(true);
    setErr(null);
    try {
      const rec = await store.saveCard({
        ownedId,
        identity,
        owned,
        location: container ? { containerId, page, slot } : null,
        front,
        back,
        source: usedReader ? "claude" : undefined,
      });
      onDone(rec.id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  }

  const text = (k: keyof IdentityInput, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="field">
      <span>{label}</span>
      <input
        className="input"
        value={identity[k] as string}
        onChange={(e) => setI(k, e.target.value as never)}
        autoCapitalize="words"
        autoCorrect="off"
        {...props}
      />
    </label>
  );

  return (
    <div>
      {!existing && (
        <div className="notice">
          Take a photo of the front, then the back, or pick photos you already have. The details are read from the photos automatically. Anything that
          can&apos;t be read is left blank, and you can fill it in now or later.
        </div>
      )}

      <div className="card">
        <h3>Photos</h3>
        <div className="photo-pick">
          <PhotoPicker label="Front" file={front} existingId={existing?.frontImageId} onPick={pickFront} />
          <PhotoPicker label="Back" file={back} existingId={existing?.backImageId} onPick={pickBack} />
        </div>
        {hasFront && (
          <button className="btn" onClick={() => void readPhotos()} disabled={reading}>
            {reading ? "Reading the card…" : "✨ Read details from photos"}
          </button>
        )}
        {reading && <p className="muted small">This can take up to 30 seconds.</p>}
        {readMsg && <p className={readMsg.warn ? "notice" : "muted"} style={{ marginTop: 10 }}>{readMsg.text}</p>}
      </div>

      <div className="card">
        <h3>The card</h3>
        {text("playerName", "Player")}
        <div className="grid3">
          {text("year", "Year / season", { inputMode: "numeric" })}
          {text("manufacturer", "Brand (Topps, Panini, Upper Deck…)")}
          {text("setName", "Set (Chrome, Prizm, Series 1…)")}
        </div>
        <div className="grid3">
          {text("cardNumber", "Card number")}
          {text("team", "Team")}
          {text("parallel", "Parallel / color (if any)")}
        </div>
        <label className="field">
          <span>Sport</span>
          <select className="input" value={identity.sport} onChange={(e) => setI("sport", e.target.value as Sport | "")}>
            <option value="">Not sure yet</option>
            {SPORTS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </label>
        <div className="row">
          <label className="check"><input type="checkbox" checked={identity.isRookie} onChange={(e) => setI("isRookie", e.target.checked)} /> Rookie card</label>
          <label className="check"><input type="checkbox" checked={identity.isAutograph} onChange={(e) => setI("isAutograph", e.target.checked)} /> Autograph</label>
        </div>
      </div>

      <div className="card">
        <h3>Where it lives</h3>
        {store.containers.length === 0 ? (
          <p className="muted">No binders yet. You can add one from the Binders tab and move this card in later.</p>
        ) : (
          <>
            <label className="field">
              <span>Binder</span>
              <select className="input" value={containerId} onChange={(e) => { setContainerId(e.target.value); setPage(1); setSlot(1); }}>
                <option value="">Not in a binder</option>
                {store.containers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
            {container && (
              <div className="grid2">
                <label className="field">
                  <span>Page</span>
                  <select className="input" value={page} onChange={(e) => setPage(Number(e.target.value))}>
                    {Array.from({ length: container.pageCount }, (_, i) => i + 1).map((p) => <option key={p} value={p}>Page {p}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Pocket</span>
                  <select className="input" value={slot} onChange={(e) => setSlot(Number(e.target.value))}>
                    {Array.from({ length: container.pocketsPerPage }, (_, i) => i + 1).map((s) => <option key={s} value={s}>Pocket {s}</option>)}
                  </select>
                </label>
              </div>
            )}
            {occupiedByOther && <p className="error">That pocket already has a card. Pick another pocket or move that card first.</p>}
          </>
        )}
      </div>

      <div className="card">
        <h3>My copy</h3>
        <div className="grid3">
          <label className="field"><span>Serial number (like 23/99)</span><input className="input" value={owned.serialNumber} onChange={(e) => setO("serialNumber", e.target.value)} /></label>
          <label className="field"><span>Graded by (PSA, BGS, SGC)</span><input className="input" value={owned.gradingCompany} onChange={(e) => setO("gradingCompany", e.target.value)} /></label>
          <label className="field"><span>Grade</span><input className="input" value={owned.grade} onChange={(e) => setO("grade", e.target.value)} /></label>
        </div>
        <label className="field"><span>Notes</span><textarea className="input" value={owned.notes} onChange={(e) => setO("notes", e.target.value)} /></label>
        <div className="row">
          <label className="check"><input type="checkbox" checked={owned.isFavorite} onChange={(e) => setO("isFavorite", e.target.checked)} /> ★ Favorite</label>
          <label className="check"><input type="checkbox" checked={owned.forTrade} onChange={(e) => setO("forTrade", e.target.checked)} /> Up for trade</label>
        </div>
      </div>

      {err && <p className="error">{err}</p>}
      <div className="row">
        <button className="btn" onClick={onCancel} disabled={saving}>Cancel</button>
        <span className="spacer" />
        <button className="btn primary" onClick={save} disabled={!canSave || saving || !!occupiedByOther}>
          {saving ? "Saving…" : existing ? "Save changes" : "Add card"}
        </button>
      </div>
    </div>
  );
}
