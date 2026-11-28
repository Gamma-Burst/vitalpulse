import type { StreakDayCalendarItem } from "@/lib/streak-engine";

export interface StreakSharePayload {
  displayName?: string;
  currentStreak: number;
  bestStreak: number;
  milestoneLabel: string;
  motto?: string;
  last7Days?: StreakDayCalendarItem[];
}

export const FOLLOWEIGHT_PUBLIC_URL = "https://followeight.com";

export function buildStreakShareText(input: StreakSharePayload): string {
  const days = Math.max(0, Math.round(input.currentStreak));
  const best = Math.max(days, Math.round(input.bestStreak));
  const dayUnit = days <= 1 ? "jour consécutif" : "jours consécutifs";
  const who = input.displayName?.trim() ? `${input.displayName.trim()} sur FolloWeight` : "FolloWeight";
  const mottoPart = input.motto?.trim() ? `\n« ${input.motto.trim()} »` : "";

  return [
    `🔥 ${days} ${dayUnit} de série sur ${who} !`,
    `🏅 Palier : ${input.milestoneLabel} · Record personnel : ${best} j`,
    mottoPart.trim(),
    `Chaque petite action compte (nutrition, hydratation, pas, sport). Rejoins-nous : ${FOLLOWEIGHT_PUBLIC_URL}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildWhatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildTwitterShareUrl(text: string): string {
  return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
}

export function buildFacebookShareUrl(text: string): string {
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    FOLLOWEIGHT_PUBLIC_URL
  )}&quote=${encodeURIComponent(text)}`;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export async function renderStreakTrophyCardPng(
  payload: StreakSharePayload
): Promise<string | null> {
  if (typeof document === "undefined") return null;
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Fond profond dégradé émeraude + nuit
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, "#050b10");
  bgGrad.addColorStop(0.55, "#071a19");
  bgGrad.addColorStop(1, "#0a1019");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Halo central flamme & émeraude
  const flameGlow = ctx.createRadialGradient(540, 490, 40, 540, 490, 430);
  flameGlow.addColorStop(0, "rgba(251, 146, 60, 0.36)");
  flameGlow.addColorStop(0.5, "rgba(245, 158, 11, 0.16)");
  flameGlow.addColorStop(1, "rgba(16, 185, 129, 0)");
  ctx.fillStyle = flameGlow;
  ctx.fillRect(0, 0, width, height);

  const emeraldGlow = ctx.createRadialGradient(840, 1080, 30, 840, 1080, 380);
  emeraldGlow.addColorStop(0, "rgba(16, 185, 129, 0.22)");
  emeraldGlow.addColorStop(1, "rgba(16, 185, 129, 0)");
  ctx.fillStyle = emeraldGlow;
  ctx.fillRect(0, 0, width, height);

  // Carte bordure intérieure
  drawRoundedRectPath(ctx, 48, 48, width - 96, height - 96, 48);
  ctx.fillStyle = "rgba(15, 23, 42, 0.56)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(52, 211, 153, 0.32)";
  ctx.stroke();

  // En-tête FolloWeight
  ctx.textAlign = "left";
  ctx.fillStyle = "#f8fafc";
  ctx.font = "800 44px system-ui, -apple-system, sans-serif";
  ctx.fillText("Follo", 104, 142);
  const folloWidth = ctx.measureText("Follo").width;
  ctx.fillStyle = "#34d399";
  ctx.fillText("Weight", 104 + folloWidth, 142);

  // Badge "SÉRIE QUOTIDIENNE"
  drawRoundedRectPath(ctx, 646, 98, 330, 58, 29);
  ctx.fillStyle = "rgba(249, 115, 22, 0.18)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(251, 146, 60, 0.45)";
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#fdba74";
  ctx.font = "700 24px system-ui, -apple-system, sans-serif";
  ctx.fillText("SÉRIE QUOTIDIENNE", 811, 136);

  // Icône Flamme stylisée (vecteur Canvas net sans dépendance de police emoji)
  ctx.save();
  ctx.translate(540, 360);
  const outerFlameGrad = ctx.createLinearGradient(0, -145, 0, 120);
  outerFlameGrad.addColorStop(0, "#fde047");
  outerFlameGrad.addColorStop(0.45, "#f97316");
  outerFlameGrad.addColorStop(1, "#ea580c");
  ctx.fillStyle = outerFlameGrad;
  ctx.beginPath();
  ctx.moveTo(0, -142);
  ctx.bezierCurveTo(75, -75, 118, -5, 102, 58);
  ctx.bezierCurveTo(88, 112, 46, 134, 0, 134);
  ctx.bezierCurveTo(-54, 134, -98, 105, -104, 52);
  ctx.bezierCurveTo(-110, -2, -62, -55, -24, -84);
  ctx.bezierCurveTo(-10, -96, -8, -122, 0, -142);
  ctx.closePath();
  ctx.fill();

  const innerFlameGrad = ctx.createLinearGradient(0, -45, 0, 110);
  innerFlameGrad.addColorStop(0, "#fef9c3");
  innerFlameGrad.addColorStop(1, "#f59e0b");
  ctx.fillStyle = innerFlameGrad;
  ctx.beginPath();
  ctx.moveTo(4, -46);
  ctx.bezierCurveTo(42, -5, 58, 36, 46, 74);
  ctx.bezierCurveTo(36, 102, 16, 112, 0, 112);
  ctx.bezierCurveTo(-24, 112, -46, 94, -46, 62);
  ctx.bezierCurveTo(-46, 28, -22, 0, 4, -46);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Grand compteur de jours
  const days = Math.max(0, Math.round(payload.currentStreak));
  const best = Math.max(days, Math.round(payload.bestStreak));
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 184px system-ui, -apple-system, sans-serif";
  ctx.fillText(String(days), 540, 668);

  ctx.fillStyle = "#fed7aa";
  ctx.font = "800 42px system-ui, -apple-system, sans-serif";
  ctx.fillText(days <= 1 ? "JOUR CONSÉCUTIF" : "JOURS CONSÉCUTIFS", 540, 730);

  // Pill palier
  drawRoundedRectPath(ctx, 260, 772, 560, 68, 34);
  ctx.fillStyle = "rgba(16, 185, 129, 0.16)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(52, 211, 153, 0.48)";
  ctx.stroke();
  ctx.fillStyle = "#a7f3d0";
  ctx.font = "700 30px system-ui, -apple-system, sans-serif";
  ctx.fillText(`🏅 ${payload.milestoneLabel}`, 540, 817);

  // Frise 7 jours
  const days7 = payload.last7Days?.slice(-7) ?? [];
  if (days7.length > 0) {
    const startX = 165;
    const stepX = 125;
    const centerY = 950;
    for (let i = 0; i < days7.length; i++) {
      const item = days7[i];
      const cx = startX + i * stepX;
      ctx.beginPath();
      ctx.arc(cx, centerY, 34, 0, Math.PI * 2);
      if (item.visualStatus === "active" || item.visualStatus === "repaired") {
        ctx.fillStyle = "rgba(249, 115, 22, 0.92)";
      } else if (item.visualStatus === "frozen") {
        ctx.fillStyle = "rgba(56, 189, 248, 0.85)";
      } else {
        ctx.fillStyle = "rgba(51, 65, 85, 0.65)";
      }
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.font = "700 24px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        item.visualStatus === "frozen"
          ? "❄"
          : item.visualStatus === "active" || item.visualStatus === "repaired"
            ? "✓"
            : "•",
        cx,
        centerY + 8
      );

      ctx.fillStyle = "#94a3b8";
      ctx.font = "600 22px system-ui, -apple-system, sans-serif";
      ctx.fillText(item.weekdayShortFr, cx, centerY + 66);
    }
  }

  // Devise ou nom + Record
  const displayWho = payload.displayName?.trim() || "Mon défi quotidien";
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "700 30px system-ui, -apple-system, sans-serif";
  ctx.fillText(`${displayWho} · Record : ${best} j`, 540, 1122);

  if (payload.motto?.trim()) {
    ctx.fillStyle = "#94a3b8";
    ctx.font = "italic 28px system-ui, -apple-system, sans-serif";
    ctx.fillText(`« ${payload.motto.trim().slice(0, 62)} »`, 540, 1175);
  }

  ctx.fillStyle = "#34d399";
  ctx.font = "700 26px system-ui, -apple-system, sans-serif";
  ctx.fillText("followeight.com · Santé, Nutrition & Régularité", 540, 1254);

  return canvas.toDataURL("image/png");
}

export async function shareTrophyCardNativeOrDownload(
  payload: StreakSharePayload
): Promise<"shared" | "downloaded" | "failed"> {
  const dataUrl = await renderStreakTrophyCardPng(payload);
  if (!dataUrl || typeof window === "undefined") return "failed";

  const text = buildStreakShareText(payload);

  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const file = new File([blob], `followeight-serie-${payload.currentStreak}j.png`, {
      type: "image/png",
    });

    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function" &&
      typeof navigator.canShare === "function" &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({
        title: `Ma série FolloWeight · ${payload.currentStreak} j 🔥`,
        text,
        files: [file],
      });
      return "shared";
    }
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return "failed";
    }
    // Fallback download below
  }

  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = `followeight-serie-${payload.currentStreak}j.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return "downloaded";
}
