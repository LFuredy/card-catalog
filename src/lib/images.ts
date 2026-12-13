// Resize photos on the device before storing them, so thousands of cards fit.

async function loadBitmap(file: Blob): Promise<{ src: CanvasImageSource; w: number; h: number; close: () => void }> {
  if ("createImageBitmap" in window) {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { src: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close() };
    } catch {
      /* fall back to <img> below */
    }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  await img.decode();
  return { src: img, w: img.naturalWidth, h: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not process photo"))), "image/jpeg", quality),
  );
}

async function resize(
  src: CanvasImageSource,
  w: number,
  h: number,
  maxSide: number,
  quality: number,
): Promise<{ blob: Blob; w: number; h: number }> {
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const cw = Math.round(w * scale);
  const ch = Math.round(h * scale);
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not process photo");
  ctx.drawImage(src, 0, 0, cw, ch);
  const blob = await toBlob(canvas, quality);
  canvas.width = canvas.height = 0; // free memory on iPad
  return { blob, w: cw, h: ch };
}

export async function processPhoto(file: Blob) {
  const bmp = await loadBitmap(file);
  try {
    const full = await resize(bmp.src, bmp.w, bmp.h, 1400, 0.85);
    const thumb = await resize(bmp.src, bmp.w, bmp.h, 320, 0.75);
    return { full: full.blob, thumb: thumb.blob, width: full.w, height: full.h };
  } finally {
    bmp.close();
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(r.error ?? new Error("Could not read photo"));
    r.readAsDataURL(blob);
  });
}

/** Shrink a photo and turn it into base64 JPEG for the card reader. */
export async function photoForReader(file: Blob, maxSide: number): Promise<string> {
  const bmp = await loadBitmap(file);
  try {
    const out = await resize(bmp.src, bmp.w, bmp.h, maxSide, 0.85);
    return await blobToBase64(out.blob);
  } finally {
    bmp.close();
  }
}

/**
 * Cut a photo of a whole binder page into one picture per pocket, using an even grid.
 * Works best when the page fills the photo. Pocket 1 is top-left, left to right, top to bottom.
 */
export async function cropPockets(file: Blob, columns: number, pockets: number): Promise<Blob[]> {
  const bmp = await loadBitmap(file);
  try {
    const rows = Math.ceil(pockets / columns);
    const cw = bmp.w / columns;
    const ch = bmp.h / rows;
    const out: Blob[] = [];
    for (let i = 0; i < pockets; i++) {
      const r = Math.floor(i / columns);
      const c = i % columns;
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 1000 / Math.max(cw, ch));
      canvas.width = Math.round(cw * scale);
      canvas.height = Math.round(ch * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Could not process photo");
      ctx.drawImage(bmp.src, c * cw, r * ch, cw, ch, 0, 0, canvas.width, canvas.height);
      out.push(await toBlob(canvas, 0.85));
      canvas.width = canvas.height = 0;
    }
    return out;
  } finally {
    bmp.close();
  }
}

/** Same as cropPockets but for a photo of the page's back side (columns are mirrored). */
export async function cropPocketsMirrored(file: Blob, columns: number, pockets: number): Promise<Blob[]> {
  const crops = await cropPockets(file, columns, pockets);
  return crops.map((_, i) => {
    const r = Math.floor(i / columns);
    const c = i % columns;
    return crops[r * columns + (columns - 1 - c)] ?? crops[i];
  });
}
