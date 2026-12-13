"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { get, getAll, newId, now, putMany, requestPersistence } from "./db";
import { processPhoto } from "./images";
import type { ActivityEntry, CardIdentity, OwnedCard, StorageContainer, StoredImage } from "./types";

export type IdentityInput = Omit<CardIdentity, "id" | "createdAt" | "idSource">;
export type OwnedInput = Pick<
  OwnedCard,
  "serialNumber" | "gradingCompany" | "grade" | "notes" | "isFavorite" | "forTrade"
> &
  Partial<Pick<OwnedCard, "isSlabbed" | "certNumber" | "subgrades" | "popCount">>;
export type Location = { containerId: string; page: number; slot: number };

interface StoreValue {
  ready: boolean;
  error: string | null;
  identities: Map<string, CardIdentity>;
  owned: OwnedCard[]; // only status === "owned"
  containers: StorageContainer[];
  persisted: boolean | null;
  createContainer: (c: Pick<StorageContainer, "name" | "pageCount" | "pocketsPerPage" | "color" | "kind">) => Promise<StorageContainer>;
  updateContainer: (c: StorageContainer) => Promise<void>;
  saveCard: (args: {
    ownedId?: string;
    identity: IdentityInput;
    owned: OwnedInput;
    location?: Location | null;
    front?: Blob | null;
    back?: Blob | null;
  }) => Promise<OwnedCard>;
  moveCard: (ownedId: string, to: Location | null) => Promise<void>;
  removeCard: (ownedId: string) => Promise<void>;
  cardAt: (loc: Location) => OwnedCard | undefined;
  copiesOf: (identityId: string) => OwnedCard[];
  imageUrl: (imageId: string | undefined, size: "thumb" | "full") => string | undefined;
  reload: () => Promise<void>;
  /** Top cards for the home screen backdrop, in order. */
  showcase: OwnedCard[];
  setShowcase: (ownedIds: string[]) => Promise<void>;
}

const Ctx = createContext<StoreValue | null>(null);

export function useStore(): StoreValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStore outside StoreProvider");
  return v;
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
const identityKey = (i: IdentityInput) =>
  [i.sport, i.year, i.manufacturer, i.setName, i.cardNumber, i.playerName, i.parallel].map(norm).join("|");

const locKey = (l: Location) => `${l.containerId}:${l.page}:${l.slot}`;

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [identities, setIdentities] = useState<Map<string, CardIdentity>>(new Map());
  const [allOwned, setAllOwned] = useState<OwnedCard[]>([]);
  const [containers, setContainers] = useState<StorageContainer[]>([]);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const loading = useRef(new Set<string>());

  const reload = useCallback(async () => {
    try {
      const [ids, own, cons] = await Promise.all([getAll("identities"), getAll("owned"), getAll("containers")]);
      setIdentities(new Map(ids.map((i) => [i.id, i])));
      setAllOwned(own);
      setContainers(cons.sort((a, b) => a.sortOrder - b.sortOrder));
      setReady(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load from IndexedDB
    void reload();
    void requestPersistence().then(setPersisted);
  }, [reload]);

  const owned = useMemo(() => allOwned.filter((o) => o.status === "owned"), [allOwned]);

  const byLocation = useMemo(() => {
    const m = new Map<string, OwnedCard>();
    for (const o of owned) if (o.location) m.set(locKey(o.location), o);
    return m;
  }, [owned]);

  const cardAt = useCallback((loc: Location) => byLocation.get(locKey(loc)), [byLocation]);
  const copiesOf = useCallback((identityId: string) => owned.filter((o) => o.identityId === identityId), [owned]);

  const imageUrl = useCallback(
    (imageId: string | undefined, size: "thumb" | "full") => {
      if (!imageId) return undefined;
      const k = `${imageId}:${size}`;
      if (urls[k]) return urls[k];
      if (!loading.current.has(k)) {
        loading.current.add(k);
        void get("images", imageId).then((img) => {
          if (!img) return;
          const url = URL.createObjectURL(size === "thumb" ? img.thumb : img.full);
          setUrls((u) => ({ ...u, [k]: url }));
        });
      }
      return undefined;
    },
    [urls],
  );

  const log = (kind: ActivityEntry["kind"], ownedCardId?: string, payload?: Record<string, unknown>): ActivityEntry => ({
    id: newId(),
    kind,
    ownedCardId,
    payload,
    at: now(),
  });

  const createContainer: StoreValue["createContainer"] = async (c) => {
    const rec: StorageContainer = {
      ...c,
      id: newId(),
      sortOrder: containers.length,
      createdAt: now(),
    };
    await putMany({ containers: [rec], activity: [log("binder_created", undefined, { name: rec.name })] });
    setContainers((cs) => [...cs, rec]);
    return rec;
  };

  const updateContainer: StoreValue["updateContainer"] = async (c) => {
    await putMany({ containers: [c] });
    setContainers((cs) => cs.map((x) => (x.id === c.id ? c : x)));
  };

  const assertFree = (loc: Location | null | undefined, ignoreId?: string) => {
    if (!loc) return;
    const there = byLocation.get(locKey(loc));
    if (there && there.id !== ignoreId) {
      throw new Error("That pocket already has a card in it. Move that card first.");
    }
  };

  const makeImage = async (blob: Blob): Promise<StoredImage> => {
    const p = await processPhoto(blob);
    return { id: newId(), full: p.full, thumb: p.thumb, width: p.width, height: p.height, createdAt: now() };
  };

  const saveCard: StoreValue["saveCard"] = async ({ ownedId, identity, owned: o, location, front, back }) => {
    const existing = ownedId ? allOwned.find((x) => x.id === ownedId) : undefined;
    const newLoc = location === undefined ? existing?.location : (location ?? undefined);
    assertFree(newLoc, ownedId);

    // Reuse a matching identity (exact same card design), so duplicates are counted.
    const key = identityKey(identity);
    let ident = [...identities.values()].find((i) => identityKey(i) === key);
    const oldIdent = existing ? identities.get(existing.identityId) : undefined;
    if (!ident && oldIdent && copiesOf(oldIdent.id).length <= 1) {
      // Only this copy uses the old identity: correct it in place.
      ident = { ...oldIdent, ...identity };
    }
    if (!ident) ident = { ...identity, id: newId(), idSource: "manual", createdAt: now() };
    else
      ident = {
        ...ident,
        team: identity.team || ident.team,
        isRookie: identity.isRookie,
        isAutograph: identity.isAutograph,
        isXrc: identity.isXrc,
        isParallel: identity.isParallel,
        isShortPrint: identity.isShortPrint,
        isRpa: identity.isRpa,
        isInsert: identity.isInsert,
      };

    const images: StoredImage[] = [];
    let frontImageId = existing?.frontImageId;
    let backImageId = existing?.backImageId;
    if (front) {
      const img = await makeImage(front);
      images.push(img);
      frontImageId = img.id;
    }
    if (back) {
      const img = await makeImage(back);
      images.push(img);
      backImageId = img.id;
    }

    const t = now();
    const rec: OwnedCard = {
      id: existing?.id ?? newId(),
      identityId: ident.id,
      frontImageId,
      backImageId,
      ...o,
      showcaseRank: existing?.showcaseRank,
      status: "owned",
      location: newLoc,
      catalogedAt: existing?.catalogedAt ?? t,
      updatedAt: t,
    };
    await putMany({
      identities: [ident],
      owned: [rec],
      images,
      activity: [log(existing ? "edited" : "added", rec.id, newLoc ? { location: newLoc } : undefined)],
    });
    setIdentities((m) => new Map(m).set(ident!.id, ident!));
    setAllOwned((all) => (existing ? all.map((x) => (x.id === rec.id ? rec : x)) : [...all, rec]));
    return rec;
  };

  const moveCard: StoreValue["moveCard"] = async (ownedId, to) => {
    const card = allOwned.find((x) => x.id === ownedId);
    if (!card) return;
    assertFree(to, ownedId);
    const rec: OwnedCard = { ...card, location: to ?? undefined, updatedAt: now() };
    await putMany({ owned: [rec], activity: [log("moved", ownedId, { from: card.location ?? null, to })] });
    setAllOwned((all) => all.map((x) => (x.id === ownedId ? rec : x)));
  };

  const removeCard: StoreValue["removeCard"] = async (ownedId) => {
    const card = allOwned.find((x) => x.id === ownedId);
    if (!card) return;
    // Never hard-delete: mark removed and free the pocket.
    const rec: OwnedCard = { ...card, status: "removed", location: undefined, updatedAt: now() };
    await putMany({ owned: [rec], activity: [log("removed", ownedId, { from: card.location ?? null })] });
    setAllOwned((all) => all.map((x) => (x.id === ownedId ? rec : x)));
  };

  const showcase = useMemo(
    () => owned.filter((o) => o.showcaseRank).sort((a, b) => (a.showcaseRank ?? 0) - (b.showcaseRank ?? 0)),
    [owned],
  );

  const setShowcase: StoreValue["setShowcase"] = async (ids) => {
    const changed: OwnedCard[] = [];
    for (const o of allOwned) {
      const idx = ids.indexOf(o.id);
      const rank = idx >= 0 ? idx + 1 : undefined;
      if (rank !== o.showcaseRank) changed.push({ ...o, showcaseRank: rank });
    }
    if (changed.length === 0) return;
    await putMany({ owned: changed });
    const byId = new Map(changed.map((c) => [c.id, c]));
    setAllOwned((all) => all.map((x) => byId.get(x.id) ?? x));
  };

  const value: StoreValue = {
    ready,
    error,
    identities,
    owned,
    containers,
    persisted,
    createContainer,
    updateContainer,
    saveCard,
    moveCard,
    removeCard,
    cardAt,
    copiesOf,
    imageUrl,
    reload,
    showcase,
    setShowcase,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
