import { NextRequest, NextResponse } from "next/server";
import {
  callGeminiWithGoogleSearch,
  getGeminiApiKey,
  parseGeminiJsonSafe,
} from "@/lib/gemini-client";
import {
  buildFallbackLocalSuggestions,
  buildGoogleCalendarEventUrl,
  buildGoogleMapsSearchUrl,
  computeStepWalkMission,
  type LocalActivityCategory,
  type LocalActivitySuggestion,
} from "@/lib/local-activities-engine";

export const runtime = "nodejs";
export const maxDuration = 25;

interface CacheEntry {
  expiresAt: number;
  provider: "gemini-local-search" | "local-fallback";
  suggestions: LocalActivitySuggestion[];
  sources: Array<{ title: string; url: string; domain: string }>;
}

const LOCAL_CACHE = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

function getIsoWeekKey(now = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function normalizeCategory(raw: unknown): Exclude<LocalActivityCategory, "all"> {
  const s = String(raw || "").toLowerCase();
  if (s.includes("adeps")) return "adeps";
  if (s.includes("club") || s.includes("sport")) return "clubs";
  return "parks";
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const city =
      typeof body.city === "string" && body.city.trim()
        ? body.city.trim().slice(0, 80)
        : undefined;
    const lat =
      typeof body.lat === "number" && Number.isFinite(body.lat)
        ? Number(body.lat)
        : undefined;
    const lng =
      typeof body.lng === "number" && Number.isFinite(body.lng)
        ? Number(body.lng)
        : undefined;
    const remainingSteps = Math.max(
      0,
      Math.min(40000, Math.round(Number(body.remainingSteps) || 3500))
    );
    const mode: LocalActivityCategory =
      body.mode === "adeps" || body.mode === "parks" || body.mode === "clubs"
        ? body.mode
        : "all";
    const favoriteSportsLabels: string[] = Array.isArray(body.favoriteSportsLabels)
      ? body.favoriteSportsLabels
          .map((x: unknown) => String(x ?? "").trim())
          .filter(Boolean)
          .slice(0, 4)
      : [];

    const mission = computeStepWalkMission(remainingSteps);
    const fallback = buildFallbackLocalSuggestions({
      city,
      lat,
      lng,
      remainingSteps,
      favoriteSportsLabels,
      mode,
    });

    if (!city && (lat === undefined || lng === undefined)) {
      return NextResponse.json({
        provider: "local-fallback",
        mission,
        suggestions: fallback,
        sources: [],
      });
    }

    const locKey = city
      ? city.toLowerCase()
      : `${lat!.toFixed(2)},${lng!.toFixed(2)}`;
    const sportsKey = favoriteSportsLabels.join("|").toLowerCase();
    const cacheKey = `${getIsoWeekKey()}::${locKey}::${mode}::${sportsKey}`;

    const cached = LOCAL_CACHE.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return NextResponse.json({
        provider: cached.provider,
        mission,
        suggestions: cached.suggestions,
        sources: cached.sources,
        cached: true,
      });
    }

    const geminiKey = getGeminiApiKey();
    if (!geminiKey) {
      return NextResponse.json({
        provider: "local-fallback",
        mission,
        suggestions: fallback,
        sources: [],
      });
    }

    const locationText = city
      ? `${city} (Belgique / Europe francophone)`
      : `coordonnées GPS ${lat!.toFixed(4)}, ${lng!.toFixed(4)}`;

    const prompt = [
      `Lieu ciblé : ${locationText}.`,
      `Pas restants à réaliser aujourd'hui : ${remainingSteps} pas (~${mission.distanceKm} km / ${mission.walkMinutes} min).`,
      `Catégorie demandée : ${mode}.`,
      favoriteSportsLabels.length > 0
        ? `Sports pratiqués par l'utilisateur : ${favoriteSportsLabels.join(", ")}.`
        : "Sports : marche active, course, fitness ou sports généraux.",
      "Trouve 3 à 4 suggestions RÉELLES et concrètes autour de ce lieu en utilisant Google Search :",
      "- Si catégorie all ou adeps : prochaines Marches ADEPS (Points Verts ADEPS) ou randonnées pédestres publiques à proximité (avec commune, distances 5/10/15/20 km et date/horaire si trouvé sur le web).",
      "- Si catégorie all ou parks : 1 ou 2 parcs, bois, RAVeL ou voies vertes réels proches pour marcher ~" +
        mission.distanceKm +
        " km.",
      "- Si catégorie all ou clubs : clubs ou salles réelles correspondant aux sports pratiqués par l'utilisateur.",
      'Réponds uniquement en JSON valide : { "suggestions": [{ "title": "string", "category": "adeps|parks|clubs", "locationLabel": "string", "distanceKm": 5, "estimatedSteps": 6500, "estimatedMinutes": 60, "scheduleFr": "string", "descriptionFr": "string", "mapsQuery": "nom exact lieu + ville" }] }.',
    ].join("\n");

    try {
      const searchRes = await callGeminiWithGoogleSearch({
        systemPrompt:
          "Tu es le moteur local d'activités sportives et de marches ADEPS / parcours piétons de FolloWeight. N'invente JAMAIS un événement inexistant : appuie-toi sur les résultats Google Search réels ou sinon sur les parcs/clubs réels de la commune demandée.",
        userPrompt: prompt,
        temperature: 0.25,
        timeoutMs: 16000,
      });

      if (searchRes?.text) {
        const parsed = parseGeminiJsonSafe<{
          suggestions?: Array<Record<string, unknown>>;
        }>(searchRes.text);
        const rows = Array.isArray(parsed?.suggestions) ? parsed.suggestions : [];
        const normalized: LocalActivitySuggestion[] = [];

        for (let i = 0; i < rows.length && normalized.length < 4; i++) {
          const r = rows[i];
          const title = String(r?.title ?? "").trim();
          if (title.length < 4) continue;
          const cat = normalizeCategory(r.category);
          if (mode !== "all" && cat !== mode) continue;

          const locationLabel =
            String(r.locationLabel ?? "").trim() || city || "À proximité";
          const distanceKm =
            typeof r.distanceKm === "number" && Number.isFinite(r.distanceKm)
              ? Math.max(0.5, Math.min(40, +r.distanceKm.toFixed(1)))
              : undefined;
          const estSteps = Math.max(
            800,
            Math.min(
              35000,
              Math.round(
                Number(r.estimatedSteps) ||
                  (distanceKm ? distanceKm * 1320 : mission.remainingSteps || 4500)
              )
            )
          );
          const estMin = Math.max(
            15,
            Math.min(300, Math.round(Number(r.estimatedMinutes) || estSteps / 105))
          );
          const scheduleFr = String(r.scheduleFr ?? "").trim() || undefined;
          const descriptionFr =
            String(r.descriptionFr ?? "").trim() ||
            "Parcours local vérifié pour accumuler vos pas en plein air.";
          const mapsQuery = String(r.mapsQuery ?? "").trim() || title;

          normalized.push({
            id: `gem-loc-${i}-${cat}`,
            title,
            category: cat,
            locationLabel,
            ...(distanceKm !== undefined ? { distanceKm } : {}),
            estimatedSteps: estSteps,
            estimatedMinutes: estMin,
            ...(scheduleFr ? { scheduleFr } : {}),
            descriptionFr,
            googleMapsUrl: buildGoogleMapsSearchUrl(mapsQuery, {
              city: city || locationLabel,
              lat,
              lng,
            }),
            googleCalendarUrl: buildGoogleCalendarEventUrl({
              title: `FolloWeight · ${title}`,
              details: `${descriptionFr} (~${estSteps.toLocaleString("fr-FR")} pas)`,
              location: locationLabel,
              durationMinutes: estMin,
            }),
          });
        }

        if (normalized.length > 0) {
          const entry: CacheEntry = {
            expiresAt: Date.now() + CACHE_TTL_MS,
            provider: "gemini-local-search",
            suggestions: normalized,
            sources: searchRes.sources.slice(0, 4),
          };
          LOCAL_CACHE.set(cacheKey, entry);
          return NextResponse.json({
            provider: entry.provider,
            mission,
            suggestions: entry.suggestions,
            sources: entry.sources,
          });
        }
      }
    } catch (err) {
      console.warn("local-activities Gemini search fallback:", err);
    }

    return NextResponse.json({
      provider: "local-fallback",
      mission,
      suggestions: fallback,
      sources: [],
    });
  } catch (error) {
    console.error("local-activities route error:", error);
    return NextResponse.json(
      { error: "Impossible de rechercher les activités locales pour le moment." },
      { status: 400 }
    );
  }
}
