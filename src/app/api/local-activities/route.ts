import { NextRequest, NextResponse } from "next/server";
import {
  callGeminiWithGoogleSearch,
  getGeminiApiKey,
  parseGeminiJsonSafe,
} from "@/lib/gemini-client";
import {
  buildFallbackLocalSuggestions,
  buildGoogleCalendarEventUrl,
  buildGoogleMapsPlaceOrCoordsUrl,
  computeStepWalkMission,
  type LocalActivityCategory,
  type LocalActivitySuggestion,
} from "@/lib/local-activities-engine";

export const runtime = "nodejs";
export const maxDuration = 25;

interface CacheEntry {
  expiresAt: number;
  provider: "gemini-local-search" | "local-fallback";
  resolvedCity?: string;
  resolvedRegion?: string;
  suggestions: LocalActivitySuggestion[];
  sources: Array<{ title: string; url: string; domain: string }>;
}

interface ReverseGeoResult {
  city?: string;
  region?: string;
  postalCode?: string;
  country?: string;
}

const LOCAL_CACHE = new Map<string, CacheEntry>();
const GEO_CACHE = new Map<string, { expiresAt: number; data: ReverseGeoResult }>();
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const GEO_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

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
  if (s.includes("adeps") || s.includes("point vert")) return "adeps";
  if (s.includes("club") || s.includes("sport") || s.includes("salle")) return "clubs";
  return "parks";
}

async function reverseGeocodeCoords(lat: number, lng: number): Promise<ReverseGeoResult> {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const hit = GEO_CACHE.get(key);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.data;
  }

  // 1. OpenStreetMap Nominatim (gratuit, précis en Belgique/France)
  try {
    const nomUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&zoom=13&addressdetails=1&accept-language=fr`;
    const res = await fetch(nomUrl, {
      headers: {
        "User-Agent": "FolloWeight/1.0 (https://followeight.com)",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(3800),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        address?: Record<string, string | undefined>;
      };
      const a = json?.address || {};
      const city =
        a.town || a.village || a.city || a.municipality || a.suburb || a.county;
      const province = a.province || a.state || a.region;
      const country = a.country;
      const regionParts = [province, country].filter(Boolean);
      if (city) {
        const result: ReverseGeoResult = {
          city: city.trim(),
          region: regionParts.join(", ") || undefined,
          postalCode: a.postcode?.trim(),
          country: country?.trim(),
        };
        GEO_CACHE.set(key, { expiresAt: Date.now() + GEO_CACHE_TTL_MS, data: result });
        return result;
      }
    }
  } catch {
    // Bascule sur BigDataCloud ci-dessous
  }

  // 2. Repli gratuit BigDataCloud sans clé API
  try {
    const bdcUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lng)}&localityLanguage=fr`;
    const res = await fetch(bdcUrl, { signal: AbortSignal.timeout(3800) });
    if (res.ok) {
      const json = (await res.json()) as {
        city?: string;
        locality?: string;
        principalSubdivision?: string;
        countryName?: string;
      };
      const city = (json.city || json.locality || "").trim();
      const regionParts = [json.principalSubdivision, json.countryName].filter(Boolean);
      if (city) {
        const result: ReverseGeoResult = {
          city,
          region: regionParts.join(", ") || undefined,
          country: json.countryName?.trim(),
        };
        GEO_CACHE.set(key, { expiresAt: Date.now() + GEO_CACHE_TTL_MS, data: result });
        return result;
      }
    }
  } catch {
    // Ignorer
  }

  return {};
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawCity =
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

    const geo =
      !rawCity && lat !== undefined && lng !== undefined
        ? await reverseGeocodeCoords(lat, lng)
        : {};
    const effectiveCity = rawCity || geo.city;
    const effectiveRegion = geo.region;

    const mission = computeStepWalkMission(remainingSteps);
    const fallback = buildFallbackLocalSuggestions({
      city: effectiveCity,
      region: effectiveRegion,
      lat,
      lng,
      remainingSteps,
      favoriteSportsLabels,
      mode,
    });

    if (!effectiveCity && (lat === undefined || lng === undefined)) {
      return NextResponse.json({
        provider: "local-fallback",
        resolvedCity: undefined,
        resolvedRegion: undefined,
        mission,
        suggestions: fallback,
        sources: [],
      });
    }

    const locKey = effectiveCity
      ? `${effectiveCity.toLowerCase()}::${geo.postalCode || ""}`
      : `${lat!.toFixed(2)},${lng!.toFixed(2)}`;
    const sportsKey = favoriteSportsLabels.join("|").toLowerCase();
    const cacheKey = `v3::${getIsoWeekKey()}::${locKey}::${mode}::${sportsKey}`;

    const cached = LOCAL_CACHE.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return NextResponse.json({
        provider: cached.provider,
        resolvedCity: cached.resolvedCity || effectiveCity,
        resolvedRegion: cached.resolvedRegion || effectiveRegion,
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
        resolvedCity: effectiveCity,
        resolvedRegion: effectiveRegion,
        mission,
        suggestions: fallback,
        sources: [],
      });
    }

    const locationText = effectiveCity
      ? `${effectiveCity}${geo.postalCode ? ` (${geo.postalCode})` : ""}${effectiveRegion ? `, ${effectiveRegion}` : ""}`
      : `coordonnées GPS ${lat!.toFixed(4)}, ${lng!.toFixed(4)}`;

    const prompt = [
      `Commune / lieu ciblé : ${locationText}.`,
      `Pas restants à réaliser aujourd'hui : ${remainingSteps} pas (~${mission.distanceKm} km / ${mission.walkMinutes} min).`,
      `Catégorie demandée : ${mode}.`,
      favoriteSportsLabels.length > 0
        ? `Sports pratiqués par l'utilisateur : ${favoriteSportsLabels.join(", ")}.`
        : "Sports : marche active, course, fitness.",
      "Utilise Google Search pour trouver 3 à 5 propositions RÉELLES, NOMMÉES et LOCALISÉES avec précision :",
      `- Pour catégorie 'adeps' ou 'all' : trouve 1 ou 2 vraies Marches ADEPS (Points Verts ADEPS en Wallonie/Bruxelles ou randonnées locales) proches de ${locationText}, en précisant OBLIGATOIREMENT le nom exact du village/commune d'organisation, l'adresse ou salle de départ si trouvée, les distances (5/10/15/20 km) et le jour.`,
      `- Pour catégorie 'parks' ou 'all' : trouve 1 ou 2 parcs, bois, domaines ou RAVeL réels autour de ${locationText} (~${mission.distanceKm} km).`,
      `- Pour catégorie 'clubs' ou 'all' : trouve 1 ou 2 vrais clubs ou infrastructures sportives proches correspondant aux sports pratiqués (ou complexe sportif local).`,
      "RÈGLES STRICTES SUR `mapsQuery`, `title` ET `locationLabel` :",
      "- `title` doit contenir le vrai nom de l'événement ou du lieu ET le nom de la commune/village (JAMAIS 'autour de moi').",
      "- `locationLabel` doit être clair et lisible : ex. 'Jodoigne (1370) · Château Pastur' ou 'Incourt · Salle communale'.",
      "- `mapsQuery` doit être un VRAI nom de lieu/parc/rue/salle + commune + code postal cherchable tel quel dans Google Maps (ex. 'Parc du Château Pastur Jodoigne' ou 'Lesve Profondeville'). JAMAIS 'Point Vert near' ni 'autour de moi'.",
      'Réponds uniquement en JSON valide : { "suggestions": [{ "title": "string", "category": "adeps|parks|clubs", "locationLabel": "string", "distanceKm": 5, "estimatedSteps": 6500, "estimatedMinutes": 60, "scheduleFr": "string", "descriptionFr": "string", "mapsQuery": "lieu + ville" }] }.',
    ].join("\n");

    try {
      const searchRes = await callGeminiWithGoogleSearch({
        systemPrompt:
          "Tu es le moteur de recherche locale FolloWeight (Belgique/France). Chaque résultat doit indiquer explicitement la vraie ville/commune, le nom réel de la marche/du lieu et un champ mapsQuery exploitable directement sur Google Maps sans erreur.",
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

        for (let i = 0; i < rows.length && normalized.length < 6; i++) {
          const r = rows[i];
          const title = String(r?.title ?? "").trim();
          if (title.length < 4) continue;
          const cat = normalizeCategory(r.category);
          if (mode !== "all" && cat !== mode) continue;

          const locationLabel =
            String(r.locationLabel ?? "").trim() ||
            effectiveCity ||
            "Secteur local";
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
            `Sortie locale à ${locationLabel} pour accumuler vos pas en plein air.`;
          const rawMapsQuery =
            String(r.mapsQuery ?? "")
              .replace(/\bnear\s+[-0-9.,\s]+/gi, "")
              .replace(/\bautour de moi\b/gi, "")
              .trim() || locationLabel.replace(/\s*·\s*/g, ", ");

          // Évite de concaténer la commune GPS (ex: Glimes) si le lieu trouvé indique déjà sa propre ville/code postal (ex: Perwez 1360)
          const hasOwnPlaceContext =
            /\b\d{4,5}\b/.test(rawMapsQuery) ||
            rawMapsQuery.includes(",") ||
            !effectiveCity ||
            rawMapsQuery.toLowerCase() !== rawMapsQuery.replace(/\s+/g, "").toLowerCase() ||
            locationLabel.toLowerCase().includes(rawMapsQuery.toLowerCase());
          const mapsCountryHint =
            geo.country && !rawMapsQuery.toLowerCase().includes(geo.country.toLowerCase())
              ? geo.country
              : undefined;
          const normalizedQuery =
            /\b\d{4,5}\b/.test(rawMapsQuery) || rawMapsQuery.includes(",")
              ? rawMapsQuery
              : rawMapsQuery.toLowerCase() === effectiveCity?.toLowerCase() || !hasOwnPlaceContext
                ? rawMapsQuery
                : `${rawMapsQuery}${mapsCountryHint ? `, ${mapsCountryHint}` : ""}`;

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
            googleMapsUrl: buildGoogleMapsPlaceOrCoordsUrl({
              placeQuery: normalizedQuery,
              city:
                /\b\d{4,5}\b/.test(normalizedQuery) ||
                normalizedQuery.includes(",") ||
                (effectiveCity &&
                  !locationLabel.toLowerCase().includes(effectiveCity.toLowerCase()))
                  ? undefined
                  : effectiveCity,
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
            resolvedCity: effectiveCity,
            resolvedRegion: effectiveRegion,
            suggestions: normalized,
            sources: searchRes.sources.slice(0, 4),
          };
          LOCAL_CACHE.set(cacheKey, entry);
          return NextResponse.json({
            provider: entry.provider,
            resolvedCity: effectiveCity,
            resolvedRegion: effectiveRegion,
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
      resolvedCity: effectiveCity,
      resolvedRegion: effectiveRegion,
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
