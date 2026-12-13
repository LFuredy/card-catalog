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
export interface SaveArgs {
  ownedId?: string;
  identity: IdentityInput;
  owned: OwnedInput;
  location?: Location | null;
  front?: Blob | null;
  back?: Blob | null;
  /** "claude" when details were read from photos. */
  source?: CardIdentity["idSource"];
}

interface StoreValue {
  ready: boolean;
  error: string | null;
  identities: Map<string, CardIdentity>;
  owned: OwnedCard[]; // only status === "owned"
  containers: StorageContainer[];
  persisted: boolean | null;
  createContainer: (c: Pick<StorageContainer, "name" | "pageCount" | "pocketsPerPage" | "color" | "kind">) => Promise<StorageContainer>;
  updateContainer: (c: StorageContainer) => Promise<void>;
  saveCard: (args: SaveArgs) => Promise<OwnedCard>;
  /** Save several cards at once (all or nothing), e.g. a whole binder page. */
  saveCards: (items: SaveArgs[]) => Promise<OwnedCard[]>;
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

/** Enough is known to say two entries are the very same card. */
const isSpecific = (i: IdentityInput) =>
  !!(i.playerName.trim() && i.year.trim() && i.cardNumber.trim() && (i.manufacturer.trim() || i.setName.trim()));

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

  // Builds the records for one card. `ctx` carries identities/locations already used in
  // the same batch, so a whole binder page can be saved in one go.
  const prepareCard = async (
    { ownedId, identity, owned: o, location, front, back, source }: SaveArgs,
    ctx: { identities: Map<string, CardIdentity>; taken: Map<string, string> },
  ) => {
    const existing = ownedId ? allOwned.find((x) => x.id === ownedId) : undefined;
    const newLoc = location === undefined ? existing?.location : (location ?? undefined);
    if (newLoc) {
      const there = ctx.taken.get(locKey(newLoc));
      if (there && there !== ownedId) throw new Error("That pocket already has a card in it. Move that card first.");
    }

    // Reuse a matching identity (exact same card design), so duplicates are counted.
    // Only when enough is known to be sure it's the same card; partial readings stay separate.
    const key = identityKey(identity);
    let ident = isSpecific(identity) ? [...ctx.identities.values()].find((i) => identityKey(i) === key) : undefined;
    const oldIdent = existing ? ctx.identities.get(existing.identityId) : undefined;
    if (!ident && oldIdent && copiesOf(oldIdent.id).length <= 1) {
      // Only this copy uses the old identity: correct it in place.
      ident = { ...oldIdent, ...identity, idSource: source ?? oldIdent.idSource };
    }
    if (!ident) ident = { ...identity, id: newId(), idSource: source ?? "manual", createdAt: now() };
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
    ctx.identities.set(ident.id, ident);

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
    if (existing?.location) ctx.taken.delete(locKey(existing.location));
    if (newLoc) ctx.taken.set(locKey(newLoc), rec.id);
    const entry = log(existing ? "edited" : "added", rec.id, newLoc ? { location: newLoc, source: source ?? "manual" } : { source: source ?? "manual" });
    return { ident, rec, images, entry, isNew: !existing };
  };

  const saveCards: StoreValue["saveCards"] = async (items) => {
    const ctx = {
      identities: new Map(identities),
      taken: new Map([...byLocation.entries()].map(([k, v]) => [k, v.id])),
    };
    const prepared: Awaited<ReturnType<typeof prepareCard>>[] = [];
    for (const item of items) prepared.push(await prepareCard(item, ctx));
    await putMany({
      identities: [...new Map(prepared.map((p) => [p.ident.id, p.ident])).values()],
      owned: prepared.map((p) => p.rec),
      images: prepared.flatMap((p) => p.images),
      activity: prepared.map((p) => p.entry),
    });
    setIdentities((m) => {
      const next = new Map(m);
      for (const p of prepared) next.set(p.ident.id, p.ident);
      return next;
    });
    setAllOwned((all) => {
      const updated = new Map(prepared.map((p) => [p.rec.id, p.rec]));
      return [...all.map((x) => updated.get(x.id) ?? x), ...prepared.filter((p) => p.isNew).map((p) => p.rec)];
    });
    return prepared.map((p) => p.rec);
  };

  const saveCard: StoreValue["saveCard"] = async (args) => (await saveCards([args]))[0];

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
    saveCards,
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
