export interface AccentPreset {
  id: string;
  label: string;
  hex: string;
}

export const DEFAULT_ACCENT_HEX = "#10b981";
export const ACCENT_STORAGE_KEY = "vitalpulse_accent_color";

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: "emerald", label: "Émeraude", hex: "#10b981" },
  { id: "ocean", label: "Océan", hex: "#0ea5e9" },
  { id: "amber", label: "Ambre", hex: "#f59e0b" },
  { id: "coral", label: "Corail", hex: "#f43f5e" },
  { id: "violet", label: "Violet", hex: "#8b5cf6" },
  { id: "indigo", label: "Indigo", hex: "#6366f1" },
];

export function normalizeHexColor(input: string | null | undefined): string {
  if (!input) return DEFAULT_ACCENT_HEX;
  const trimmed = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    return `#${trimmed.toLowerCase()}`;
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return DEFAULT_ACCENT_HEX;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const norm = normalizeHexColor(hex);
  return {
    r: parseInt(norm.slice(1, 3), 16),
    g: parseInt(norm.slice(3, 5), 16),
    b: parseInt(norm.slice(5, 7), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    "#" +
    [clampByte(r), clampByte(g), clampByte(b)]
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("")
  );
}

function relativeLuminance(r: number, g: number, b: number): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatioFromRgb(
  a: { r: number; g: number; b: number },
  b: { r: number; g: number; b: number }
): number {
  const l1 = relativeLuminance(a.r, a.g, a.b);
  const l2 = relativeLuminance(b.r, b.g, b.b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function mixRgb(
  base: { r: number; g: number; b: number },
  target: { r: number; g: number; b: number },
  amount: number
): { r: number; g: number; b: number } {
  return {
    r: base.r + (target.r - base.r) * amount,
    g: base.g + (target.g - base.g) * amount,
    b: base.b + (target.b - base.b) * amount,
  };
}

export interface ComputedAccentTokens {
  hex: string;
  solidHex: string;
  textHex: string;
  rgbCsv: string;
  contrastText: "#06130e" | "#ffffff";
  softBg: string;
  borderStrong: string;
  chartLine: string;
}

export function computeAccentTokens(
  inputHex: string,
  theme: "dark" | "light"
): ComputedAccentTokens {
  const hex = normalizeHexColor(inputHex);
  const raw = hexToRgb(hex);

  // Surface de fond de référence pour le texte coloré :
  // Sombre : #0f1916 (15, 25, 22), Clair : #ffffff (255, 255, 255)
  const darkSurface = { r: 15, g: 25, b: 22 };
  const lightSurface = { r: 255, g: 255, b: 255 };
  const white = { r: 255, g: 255, b: 255 };
  const darkInk = { r: 6, g: 19, b: 14 };

  // Ajuster la couleur de texte/icône pour garantir >= 4.5:1 sur le fond actif
  let textRgb = { ...raw };
  if (theme === "dark") {
    for (let i = 0; i < 12 && contrastRatioFromRgb(textRgb, darkSurface) < 4.5; i++) {
      textRgb = mixRgb(textRgb, white, 0.2);
    }
  } else {
    const black = { r: 10, g: 15, b: 25 };
    for (let i = 0; i < 12 && contrastRatioFromRgb(textRgb, lightSurface) < 4.5; i++) {
      textRgb = mixRgb(textRgb, black, 0.22);
    }
  }

  // Ajuster légèrement le bouton plein si trop sombre en mode sombre ou trop pâle en mode clair
  let solidRgb = { ...raw };
  if (theme === "dark" && contrastRatioFromRgb(solidRgb, darkSurface) < 2.2) {
    solidRgb = mixRgb(solidRgb, white, 0.28);
  } else if (theme === "light" && contrastRatioFromRgb(solidRgb, lightSurface) < 2.4) {
    const black = { r: 15, g: 23, b: 42 };
    solidRgb = mixRgb(solidRgb, black, 0.25);
  }

  const ratioWhite = contrastRatioFromRgb(solidRgb, white);
  const ratioDarkInk = contrastRatioFromRgb(solidRgb, darkInk);
  const contrastText: "#06130e" | "#ffffff" =
    ratioDarkInk >= ratioWhite ? "#06130e" : "#ffffff";

  const solidHex = rgbToHex(solidRgb.r, solidRgb.g, solidRgb.b);
  const textHex = rgbToHex(textRgb.r, textRgb.g, textRgb.b);
  const rgbCsv = `${Math.round(solidRgb.r)}, ${Math.round(solidRgb.g)}, ${Math.round(solidRgb.b)}`;

  return {
    hex,
    solidHex,
    textHex,
    rgbCsv,
    contrastText,
    softBg: `rgba(${rgbCsv}, ${theme === "light" ? 0.13 : 0.16})`,
    borderStrong: `rgba(${rgbCsv}, ${theme === "light" ? 0.42 : 0.36})`,
    chartLine: textHex,
  };
}

export function applyAccentColorToDocument(
  inputHex: string,
  theme: "dark" | "light"
): ComputedAccentTokens {
  const tokens = computeAccentTokens(inputHex, theme);
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.style.setProperty("--vp-accent", tokens.solidHex);
    root.style.setProperty("--vp-accent-text", tokens.textHex);
    root.style.setProperty("--vp-accent-raw", tokens.hex);
    root.style.setProperty("--vp-accent-rgb", tokens.rgbCsv);
    root.style.setProperty("--vp-accent-contrast", tokens.contrastText);
    root.style.setProperty("--vp-accent-soft", tokens.softBg);
    root.style.setProperty("--vp-accent-border", tokens.borderStrong);
    root.style.setProperty("--vp-border-strong", tokens.borderStrong);
    root.style.setProperty("--vp-chart-ema", tokens.chartLine);
    root.dataset.customAccent =
      tokens.hex.toLowerCase() !== DEFAULT_ACCENT_HEX ? "true" : "false";
  }
  return tokens;
}
