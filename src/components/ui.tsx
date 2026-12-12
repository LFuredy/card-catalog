"use client";

import { useStore } from "@/lib/store";
import type { CardIdentity, OwnedCard } from "@/lib/types";

export function CardImage({ imageId, size, alt }: { imageId?: string; size: "thumb" | "full"; alt: string }) {
  const { imageUrl } = useStore();
  const url = imageUrl(imageId, size);
  if (!imageId) return <span>No photo</span>;
  if (!url) return <span>Loading…</span>;
  // eslint-disable-next-line @next/next/no-img-element -- local blob URLs
  return <img src={url} alt={alt} />;
}

export function cardTitle(i?: CardIdentity) {
  if (!i) return "Unknown card";
  return i.playerName || "Unnamed card";
}

export function cardSubtitle(i?: CardIdentity) {
  if (!i) return "";
  return [i.year, i.manufacturer, i.setName, i.cardNumber && `#${i.cardNumber}`].filter(Boolean).join(" ");
}

export function CardTile({ card, onOpen }: { card: OwnedCard; onOpen: () => void }) {
  const { identities, containers, copiesOf } = useStore();
  const i = identities.get(card.identityId);
  const c = card.location && containers.find((x) => x.id === card.location!.containerId);
  const copies = copiesOf(card.identityId).length;
  return (
    <button className="tile" onClick={onOpen}>
      <div className="img">
        <CardImage imageId={card.frontImageId} size="thumb" alt={cardTitle(i)} />
      </div>
      <div className="meta">
        <b>
          {card.isFavorite ? "★ " : ""}
          {cardTitle(i)}
        </b>
        <div className="muted small">{cardSubtitle(i) || "No details yet"}</div>
        <div className="muted small">
          {c ? `${c.name} · p${card.location!.page} · #${card.location!.slot}` : "No location"}
          {copies > 1 ? ` · ${copies} copies` : ""}
        </div>
      </div>
    </button>
  );
}
