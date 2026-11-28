import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  computeAccentTokens,
  contrastRatioFromRgb,
  DEFAULT_ACCENT_HEX,
  normalizeHexColor,
} from "@/lib/theme-accent";

function listSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "__tests__") continue;
      out.push(...listSourceFiles(full));
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      out.push(full);
    }
  }
  return out;
}

describe("theme-accent & brand hygiene", () => {
  it("normalizes hex codes and maintains readable contrast on dark & light surfaces", () => {
    expect(normalizeHexColor("invalid")).toBe(DEFAULT_ACCENT_HEX);
    expect(normalizeHexColor("#38BDF8")).toBe("#38bdf8");
    expect(normalizeHexColor("#abc")).toBe("#aabbcc");

    const darkTokens = computeAccentTokens("#2563eb", "dark");
    const lightTokens = computeAccentTokens("#facc15", "light");
    expect(darkTokens.contrastText).toBe("#ffffff");
    expect(lightTokens.contrastText).toBe("#06130e");

    const parse = (hex: string) => ({
      r: parseInt(hex.slice(1, 3), 16),
      g: parseInt(hex.slice(3, 5), 16),
      b: parseInt(hex.slice(5, 7), 16),
    });
    expect(
      contrastRatioFromRgb(parse(darkTokens.textHex), { r: 15, g: 25, b: 22 })
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contrastRatioFromRgb(parse(lightTokens.textHex), { r: 255, g: 255, b: 255 })
    ).toBeGreaterThanOrEqual(4.5);
  });

  it("contains zero forbidden competitor brand mentions in src/components and src/data", () => {
    const root = path.resolve(process.cwd(), "src");
    const targets = [
      ...listSourceFiles(path.join(root, "components")),
      ...listSourceFiles(path.join(root, "data")),
    ];
    const forbidden =
      /\b(yazio|noom|macrofactor|cal ai|gentler streak|happy scale|macadam|bevel|strava|nike training)\b/i;

    for (const file of targets) {
      const content = fs.readFileSync(file, "utf8");
      const match = forbidden.exec(content);
      expect(match, `Marque concurrente trouvée dans ${file}: ${match?.[0]}`).toBeNull();
    }
  });
});
