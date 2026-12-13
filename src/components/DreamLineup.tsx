"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { LINEUP_FIELDS, loadLineups, placeCard, saveLineups, type LineupField, type LineupSport, type Lineups } from "@/lib/lineup";
import type { OwnedCard } from "@/lib/types";
import { CardImage, cardSubtitle, cardTitle } from "./ui";

/** Ryan's dream team: his own cards standing in their positions on the field. */
export function DreamLineup({ startSport, onOpen }: { startSport: string; onOpen: (id: string) => void }) {
  const { owned, identities } = useStore();
  const [sport, setSport] = useState<LineupSport>(
    LINEUP_FIELDS.some((f) => f.sport === startSport) ? (startSport as LineupSport) : "baseball",
  );
  const [lineups, setLineups] = useState<Lineups>({});
  const [slot, setSlot] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [allSports, setAllSports] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read saved lineups once on mount
    setLineups(loadLineups());
  }, []);
  useEffect(() => {
    if (slot) pickerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [slot]);

  const field = LINEUP_FIELDS.find((f) => f.sport === sport)!;
  const byId = useMemo(() => new Map(owned.map((c) => [c.id, c])), [owned]);
  const team = lineups[sport] ?? {};
  const placed = (posId: string) => {
    const id = team[posId];
    return id ? byId.get(id) : undefined; // a traded or removed card just leaves the spot open
  };
  const filled = field.positions.filter((p) => placed(p.id)).length;
  const position = field.positions.find((p) => p.id === slot);
  const current = slot ? placed(slot) : undefined;

  const set = (ownedId: string | null) => {
    if (!slot) return;
    const next = placeCard(lineups, sport, slot, ownedId);
    setLineups(next);
    saveLineups(next);
    setSlot(null);
  };

  const choices = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return owned
      .filter((c) => {
        const i = identities.get(c.identityId);
        if (!i) return false;
        if (!allSports && i.sport !== sport) return false;
        const hay = [i.playerName, i.team, i.year, i.manufacturer, i.setName].join(" ").toLowerCase();
        return words.every((w) => hay.includes(w));
      })
      .sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || cardTitle(identities.get(a.identityId)).localeCompare(cardTitle(identities.get(b.identityId))));
  }, [owned, identities, q, allSports, sport]);

  const sportCount = owned.filter((c) => identities.get(c.identityId)?.sport === sport).length;

  return (
    <div>
      <div className="chips">
        {LINEUP_FIELDS.map((f) => (
          <button key={f.sport} className={`chip ${f.sport === sport ? "on" : ""}`} onClick={() => { setSport(f.sport); setSlot(null); }}>
            {f.label}
          </button>
        ))}
      </div>
      <p className="muted small" style={{ marginTop: 0 }}>
        Tap a spot to put one of your cards there. {filled} of {field.positions.length} spots filled.
      </p>

      <div className={`lineup-field lineup-${sport}`} style={{ aspectRatio: `100 / ${field.height}` }}>
        <FieldDrawing field={field} />
        {field.positions.map((p) => {
          const c = placed(p.id);
          const i = c && identities.get(c.identityId);
          return (
            <button
              key={p.id}
              className={`lineup-slot ${c ? "filled" : ""} ${slot === p.id ? "active" : ""}`}
              style={{ left: `${p.x}%`, top: `${(p.y / field.height) * 100}%` }}
              onClick={() => setSlot(slot === p.id ? null : p.id)}
              aria-label={c ? `${p.label}: ${cardTitle(i)}` : `Pick a ${p.label}`}
            >
              <span className="lineup-card">
                {c ? <CardImage imageId={c.frontImageId} size="thumb" alt={cardTitle(i)} /> : <span className="lineup-plus">+</span>}
              </span>
              <span className="lineup-tag">
                <b>{p.short}</b>
                {c && <span>{lastName(cardTitle(i))}</span>}
              </span>
            </button>
          );
        })}
      </div>

      {position && (
        <div className="card lineup-picker" ref={pickerRef}>
          <div className="row">
            <h3 style={{ margin: 0 }}>{position.label}</h3>
            <span className="spacer" />
            <button className="btn" onClick={() => setSlot(null)}>Done</button>
          </div>
          {current && (
            <div className="row" style={{ margin: "10px 0" }}>
              <span>Now: <b>{cardTitle(identities.get(current.identityId))}</b></span>
              <button className="btn" onClick={() => onOpen(current.id)}>Open card</button>
              <button className="btn danger" onClick={() => set(null)}>Take off field</button>
            </div>
          )}
          <input className="input" placeholder="Search your cards…" value={q} onChange={(e) => setQ(e.target.value)} style={{ margin: "10px 0" }} />
          <label className="check small">
            <input type="checkbox" checked={allSports} onChange={(e) => setAllSports(e.target.checked)} />
            Show cards from every sport
          </label>
          {choices.length === 0 ? (
            <p className="muted">
              {sportCount === 0 && !allSports ? `No ${field.label.toLowerCase()} cards yet. Tick the box above to pick from every sport.` : "No cards match."}
            </p>
          ) : (
            <div className="lineup-choices">
              {choices.map((c) => (
                <Choice key={c.id} card={c} spot={Object.entries(team).find(([, id]) => id === c.id)?.[0]} field={field} onPick={() => set(c.id)} />
              ))}
            </div>
          )}
        </div>
      )}
      <p className="muted small">Your dream teams are saved on this device.</p>
    </div>
  );
}

function Choice({ card, spot, field, onPick }: { card: OwnedCard; spot?: string; field: LineupField; onPick: () => void }) {
  const { identities } = useStore();
  const i = identities.get(card.identityId);
  const where = spot && field.positions.find((p) => p.id === spot);
  return (
    <button className="list-item" onClick={onPick}>
      <span className="lineup-choice-img"><CardImage imageId={card.frontImageId} size="thumb" alt={cardTitle(i)} /></span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <b>{card.isFavorite ? "★ " : ""}{cardTitle(i)}</b>
        <span className="muted small" style={{ display: "block" }}>{[cardSubtitle(i), i?.team].filter(Boolean).join(" · ")}</span>
      </span>
      {where && <span className="pill">{where.short}</span>}
    </button>
  );
}

function lastName(name: string) {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : name;
}

/** Top-down drawings of a diamond, a football field and a rink. */
function FieldDrawing({ field }: { field: LineupField }) {
  const h = field.height;
  return (
    <svg className="lineup-drawing" viewBox={`0 0 100 ${h}`} preserveAspectRatio="none" aria-hidden>
      {field.sport === "baseball" && (
        <>
          <rect width={100} height={h} fill="var(--venue-ground-1)" />
          {Array.from({ length: 12 }).map((_, k) => (
            <rect key={k} x={k * 10 - 10} y={-20} width={5} height={h + 40} fill="var(--venue-ground-2)" transform={`rotate(30 50 ${h / 2})`} />
          ))}
          <path d="M2 4 L98 4" stroke="var(--venue-trim)" strokeWidth={2} />
          <path d="M50 114 L14 78 A50 50 0 0 1 86 78 Z" fill="#b9764c" />
          <path d="M50 102 L70 82 L50 62 L30 82 Z" fill="var(--venue-ground-2)" />
          <path d="M50 114 L0 64 M50 114 L100 64" stroke="#fff" strokeWidth={0.8} />
          <circle cx={50} cy={80} r={4} fill="#b9764c" />
          {[[50, 110], [72, 82], [50, 60], [28, 82]].map(([x, y]) => (
            <rect key={`${x}${y}`} x={x - 1.6} y={y - 1.6} width={3.2} height={3.2} fill="#fff" transform={`rotate(45 ${x} ${y})`} />
          ))}
        </>
      )}
      {field.sport === "football" && (
        <>
          {Array.from({ length: 14 }).map((_, k) => (
            <rect key={k} x={0} y={k * 10} width={100} height={10} fill={k % 2 ? "var(--venue-ground-2)" : "var(--venue-ground-1)"} />
          ))}
          {Array.from({ length: 15 }).map((_, k) => (
            <rect key={k} x={0} y={k * 10 - 0.3} width={100} height={0.6} fill="#fff" opacity={0.8} />
          ))}
          {Array.from({ length: 70 }).map((_, k) => (
            <g key={k} fill="#fff" opacity={0.7}>
              <rect x={36} y={k * 2} width={2} height={0.4} />
              <rect x={62} y={k * 2} width={2} height={0.4} />
            </g>
          ))}
          <rect x={0} y={75} width={100} height={1} fill="#3b82f6" />
        </>
      )}
      {field.sport === "hockey" && (
        <>
          <rect width={100} height={h} fill="#c9d6e3" />
          <rect x={2} y={2} width={96} height={h - 4} rx={18} fill="#f4f8fc" stroke="#8a97a8" strokeWidth={1.2} />
          <rect x={2} y={h / 2 - 0.8} width={96} height={1.6} fill="#d0312d" />
          <rect x={2} y={h / 2 - 22} width={96} height={1.6} fill="#2f5fb3" />
          <rect x={2} y={h / 2 + 21} width={96} height={1.6} fill="#2f5fb3" />
          <circle cx={50} cy={h / 2} r={11} fill="none" stroke="#2f5fb3" strokeWidth={0.6} />
          <circle cx={26} cy={h - 32} r={9} fill="none" stroke="#d0312d" strokeWidth={0.6} />
          <circle cx={74} cy={h - 32} r={9} fill="none" stroke="#d0312d" strokeWidth={0.6} />
          <rect x={2} y={h - 14} width={96} height={0.6} fill="#d0312d" />
          <path d={`M42 ${h - 14} A8 8 0 0 1 58 ${h - 14} Z`} fill="#8fb4e8" />
        </>
      )}
    </svg>
  );
}
