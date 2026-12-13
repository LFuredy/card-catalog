import { getAll, putMany } from "./db";
import type { StoredImage } from "./types";

const BACKUP_FORMAT = "card-catalog-backup";

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });
}

async function dataUrlToBlob(u: string): Promise<Blob> {
  return (await fetch(u)).blob();
}

export async function buildBackup(includePhotos: boolean): Promise<Blob> {
  const [identities, owned, containers, activity] = await Promise.all([
    getAll("identities"),
    getAll("owned"),
    getAll("containers"),
    getAll("activity"),
  ]);
  let images: unknown[] = [];
  if (includePhotos) {
    const raw = await getAll("images");
    images = await Promise.all(
      raw.map(async (i) => ({ ...i, full: await blobToDataUrl(i.full), thumb: await blobToDataUrl(i.thumb) })),
    );
  }
  const data = {
    format: BACKUP_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    includesPhotos: includePhotos,
    identities,
    owned,
    containers,
    activity,
    images,
  };
  return new Blob([JSON.stringify(data)], { type: "application/json" });
}

export async function restoreBackup(file: Blob): Promise<{ cards: number; binders: number }> {
  const data = JSON.parse(await file.text());
  if (data?.format !== BACKUP_FORMAT) throw new Error("This file isn't a card catalog backup.");
  const images: StoredImage[] = await Promise.all(
    (data.images ?? []).map(async (i: StoredImage & { full: string; thumb: string }) => ({
      ...i,
      full: await dataUrlToBlob(i.full),
      thumb: await dataUrlToBlob(i.thumb),
    })),
  );
  // Merge by id: restoring never deletes anything that is already on this device.
  await putMany({
    identities: data.identities ?? [],
    owned: data.owned ?? [],
    containers: data.containers ?? [],
    activity: data.activity ?? [],
    images,
  });
  return { cards: (data.owned ?? []).length, binders: (data.containers ?? []).length };
}

function csvCell(v: unknown): string {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function buildCsv(): Promise<Blob> {
  const [identities, owned, containers] = await Promise.all([
    getAll("identities"),
    getAll("owned"),
    getAll("containers"),
  ]);
  const ids = new Map(identities.map((i) => [i.id, i]));
  const cons = new Map(containers.map((c) => [c.id, c]));
  const header = [
    "player", "year", "manufacturer", "set", "card_number", "team", "sport", "parallel", "rookie", "autograph",
    "xrc", "parallel_type", "short_print", "rpa", "insert",
    "serial_number", "slabbed", "grading_company", "grade", "cert_number", "subgrades", "pop_count", "binder", "page", "pocket", "favorite", "for_trade", "status",
    "notes", "cataloged_at", "owned_card_id", "card_identity_id",
  ];
  const rows = owned.map((o) => {
    const i = ids.get(o.identityId);
    const c = o.location ? cons.get(o.location.containerId) : undefined;
    return [
      i?.playerName, i?.year, i?.manufacturer, i?.setName, i?.cardNumber, i?.team, i?.sport, i?.parallel,
      i?.isRookie ? "yes" : "", i?.isAutograph ? "yes" : "",
      i?.isXrc ? "yes" : "", i?.isParallel ? "yes" : "", i?.isShortPrint ? "yes" : "", i?.isRpa ? "yes" : "", i?.isInsert ? "yes" : "",
      o.serialNumber, o.isSlabbed ? "yes" : "", o.gradingCompany, o.grade, o.certNumber,
      o.subgrades ? Object.entries(o.subgrades).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join("; ") : "", o.popCount,
      c?.name, o.location?.page, o.location?.slot, o.isFavorite ? "yes" : "", o.forTrade ? "yes" : "", o.status,
      o.notes, o.catalogedAt, o.id, o.identityId,
    ].map(csvCell).join(",");
  });
  return new Blob([[header.join(","), ...rows].join("\n")], { type: "text/csv" });
}

/** Save a file on iPad: use the share sheet when possible ("Save to Files"), else a download link. */
export async function saveFile(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
