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
