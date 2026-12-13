import { describe, expect, it } from "vitest";
import { DEFAULT_ACCENT_HEX, buildThemeVars, resolveAccentHex } from "./color";

const lin = (c: number) => {
  const v = c / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const lum = (t: string) => {
  const [r, g, b] = t.split(" ").map(Number) as [number, number, number];
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

describe("theme colors", () => {
  it("defaults to amber; old 'emerald' accounts keep their green", () => {
    expect(DEFAULT_ACCENT_HEX).toBe("#B7791F");
    expect(resolveAccentHex(null)).toBe("#B7791F");
    expect(resolveAccentHex("emerald")).toBe("#1F6F54");
  });

  it("keeps button text readable (4.5:1) for every quick pick, light and dark", () => {
    for (const hex of ["#B7791F", "#1F6F54", "#4B4FA3", "#1D6FA3", "#1C7A77", "#6C3F63", "#B23A5B", "#8D4428", "#E8C547"]) {
      for (const mode of ["light", "dark"] as const) {
        const v = buildThemeVars(hex, mode);
        expect(contrast(v.accent!, v["accent-ink"]!), `${hex} ${mode}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
