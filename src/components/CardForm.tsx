"use client";

import { useEffect, useMemo, useState } from "react";
import { useStore, type IdentityInput, type Location, type OwnedInput } from "@/lib/store";
import { CARD_TYPES, GRADERS, GRADE_SUGGESTIONS, SPORTS, SUBGRADE_KEYS, type Sport, type Subgrades } from "@/lib/types";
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
    sport: ident?.sport ?? "baseball",
    year: ident?.year ?? "",
    manufacturer: ident?.manufacturer ?? "",
    setName: ident?.setName ?? "",
    cardNumber: ident?.cardNumber ?? "",
    playerName: ident?.playerName ?? "",
    team: ident?.team ?? "",
    parallel: ident?.parallel ?? "",
    isRookie: ident?.isRookie ?? false,
    isAutograph: ident?.isAutograph ?? false,
    isXrc: ident?.isXrc ?? false,
    isParallel: ident?.isParallel ?? false,
    isShortPrint: ident?.isShortPrint ?? false,
    isRpa: ident?.isRpa ?? false,
    isInsert: ident?.isInsert ?? false,
  });
  const [owned, setOwned] = useState<OwnedInput>({
    serialNumber: existing?.serialNumber ?? "",
    gradingCompany: existing?.gradingCompany ?? "",
    grade: existing?.grade ?? "",
    notes: existing?.notes ?? "",
    isFavorite: existing?.isFavorite ?? false,
    forTrade: existing?.forTrade ?? false,
    isSlabbed: existing?.isSlabbed ?? !!(existing?.gradingCompany || existing?.grade),
    certNumber: existing?.certNumber ?? "",
    subgrades: existing?.subgrades ?? {},
    popCount: existing?.popCount ?? "",
  });
  const [showSubgrades, setShowSubgrades] = useState(
    () => !!existing?.subgrades && Object.values(existing.subgrades).some(Boolean),
  );
  const initialLoc = presetLocation ?? existing?.location;
  const [containerId, setContainerId] = useState(initialLoc?.containerId ?? "");
  const [page, setPage] = useState(initialLoc?.page ?? 1);
  const [slot, setSlot] = useState(initialLoc?.slot ?? 1);
  const [front, setFront] = useState<Blob | null>(null);
  const [back, setBack] = useState<Blob | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const container = store.containers.find((c) => c.id === containerId);
  const setI = <K extends keyof IdentityInput>(k: K, v: IdentityInput[K]) => setIdentity((s) => ({ ...s, [k]: v }));
  const setO = <K extends keyof OwnedInput>(k: K, v: OwnedInput[K]) => setOwned((s) => ({ ...s, [k]: v }));

  const occupant = container ? store.cardAt({ containerId, page, slot }) : undefined;
  const occupiedByOther = occupant && occupant.id !== ownedId;

  const canSave = identity.playerName.trim() !== "" || front !== null || !!existing?.frontImageId;

  async function save() {
    setSaving(true);
    setErr(null);
    try {
      // If it's not slabbed, don't keep half-typed grading details around.
      const ownedToSave: OwnedInput = owned.isSlabbed
        ? { ...owned, subgrades: cleanSubgrades(owned.subgrades) }
        : { ...owned, gradingCompany: "", grade: "", certNumber: "", subgrades: undefined, popCount: "" };
      const rec = await store.saveCard({
        ownedId,
        identity,
        owned: ownedToSave,
        location: container ? { containerId, page, slot } : null,
        front,
        back,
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
          Automatic card recognition is coming soon. For now, take a photo and type what you can read on the card.
          Only the player name or a photo is required.
        </div>
      )}

      <div className="card">
        <h3>Photos</h3>
        <p className="muted small">Take a new photo, or pick one you already have from Photos.</p>
        <div className="photo-pick">
          <PhotoPicker label="Front" file={front} existingId={existing?.frontImageId} onPick={setFront} />
          <PhotoPicker label="Back" file={back} existingId={existing?.backImageId} onPick={setBack} />
        </div>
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
          <select className="input" value={identity.sport} onChange={(e) => setI("sport", e.target.value as Sport)}>
            {SPORTS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </label>
        <span className="muted small">What kind of card is it? Tap all that fit (or none).</span>
        <div className="type-grid">
          {CARD_TYPES.map((t) => {
            const on = !!identity[t.key];
            return (
              <button
                key={t.key}
                type="button"
                className={`type-btn ${on ? "on" : ""}`}
                aria-pressed={on}
                onClick={() => setI(t.key, !on)}
              >
                <b>{on ? "✓ " : ""}{t.label}</b>
                <span>{t.help}</span>
              </button>
            );
          })}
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
        <label className="field"><span>Serial number (like 23/99)</span><input className="input" value={owned.serialNumber} onChange={(e) => setO("serialNumber", e.target.value)} /></label>
        <label className="field"><span>Notes</span><textarea className="input" value={owned.notes} onChange={(e) => setO("notes", e.target.value)} /></label>
        <div className="row">
          <label className="check"><input type="checkbox" checked={owned.isFavorite} onChange={(e) => setO("isFavorite", e.target.checked)} /> ★ Favorite</label>
          <label className="check"><input type="checkbox" checked={owned.forTrade} onChange={(e) => setO("forTrade", e.target.checked)} /> Up for trade</label>
        </div>
      </div>

      <div className="card">
        <h3>Grading</h3>
        <label className="check">
          <input type="checkbox" checked={!!owned.isSlabbed} onChange={(e) => setO("isSlabbed", e.target.checked)} />
          It&apos;s graded (sealed in a hard plastic slab)
        </label>
        {owned.isSlabbed && (
          <>
            <span className="muted small">Who graded it?</span>
            <div className="row" style={{ margin: "6px 0 12px" }}>
              {GRADERS.map((g) => (
                <button
                  key={g}
                  type="button"
                  className={`chip ${owned.gradingCompany === g ? "on" : ""}`}
                  onClick={() => setO("gradingCompany", owned.gradingCompany === g ? "" : g)}
                >
                  {g}
                </button>
              ))}
              <input
                className="input"
                style={{ width: 140 }}
                placeholder="Other"
                value={GRADERS.includes(owned.gradingCompany) ? "" : owned.gradingCompany}
                onChange={(e) => setO("gradingCompany", e.target.value)}
              />
            </div>
            <div className="grid3">
              <label className="field">
                <span>Grade (like Gem Mint 10)</span>
                <input className="input" list="grade-suggestions" value={owned.grade} onChange={(e) => setO("grade", e.target.value)} />
                <datalist id="grade-suggestions">
                  {GRADE_SUGGESTIONS.map((g) => <option key={g} value={g} />)}
                </datalist>
              </label>
              <label className="field">
                <span>Cert number (on the slab label)</span>
                <input className="input" inputMode="numeric" value={owned.certNumber ?? ""} onChange={(e) => setO("certNumber", e.target.value)} />
              </label>
              <label className="field">
                <span>Pop report (how many graded this high)</span>
                <input className="input" inputMode="numeric" value={owned.popCount ?? ""} onChange={(e) => setO("popCount", e.target.value)} />
              </label>
            </div>
            {showSubgrades || owned.gradingCompany === "BGS" ? (
              <>
                <span className="muted small">Subgrades (BGS slabs show these 4 scores)</span>
                <div className="grid4">
                  {SUBGRADE_KEYS.map((k) => (
                    <label key={k} className="field">
                      <span style={{ textTransform: "capitalize" }}>{k}</span>
                      <input
                        className="input"
                        inputMode="decimal"
                        value={owned.subgrades?.[k] ?? ""}
                        onChange={(e) => setO("subgrades", { ...owned.subgrades, [k]: e.target.value })}
                      />
                    </label>
                  ))}
                </div>
              </>
            ) : (
              <button type="button" className="btn" onClick={() => setShowSubgrades(true)}>+ Add subgrades</button>
            )}
          </>
        )}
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

function cleanSubgrades(s?: Subgrades): Subgrades | undefined {
  if (!s) return undefined;
  const out: Subgrades = {};
  for (const k of SUBGRADE_KEYS) {
    const v = s[k]?.trim();
    if (v) out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}
