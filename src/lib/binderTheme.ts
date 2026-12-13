// Per-binder look. Today it's just the binder's color; later binders can get
// their own backgrounds, fonts or stickers by adding fields here.
import type { CSSProperties } from "react";
import type { StorageContainer } from "./types";

export interface BinderTheme {
  color: string;
}

export function binderTheme(c: StorageContainer): BinderTheme {
  return { color: c.color };
}

/** Black or white text, whichever reads better on this color. */
function textOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return "#ffffff";
  const n = parseInt(m[1], 16);
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return L > 0.4 ? "#111111" : "#ffffff";
}

/** CSS variables that re-color the whole app while you're inside a binder. */
export function binderThemeStyle(t: BinderTheme): CSSProperties {
  return {
    "--binder-color": t.color,
    "--color-primary": t.color,
    "--color-primary-text": textOn(t.color),
  } as CSSProperties;
}
