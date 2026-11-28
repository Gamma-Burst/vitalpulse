/**
 * Moteur local "Autour de moi" pour FolloWeight :
 * - Mission pas du jour -> distance & durée réelle de marche
 * - Liens officiels Google Maps & Google Agenda (zéro coût clé API Maps)
 * - Suggestions déterministes (Marches ADEPS, Parcs/RAVeL, Clubs sportifs)
 */

export type LocalActivityCategory = "all" | "adeps" | "parks" | "clubs";

export interface LocalActivitySuggestion {
  id: string;
  title: string;
  category: Exclude<LocalActivityCategory, "all">;
  locationLabel: string;
  distanceKm?: number;
  estimatedSteps: number;
  estimatedMinutes: number;
  scheduleFr?: string;
  descriptionFr: string;
  googleMapsUrl: string;
  googleCalendarUrl: string;
  sourceUrl?: string;
  sourceLabel?: string;
}

export interface StepWalkMission {
  remainingSteps: number;
  distanceKm: number;
  walkMinutes: number;
  recommendedAdepsKm: 5 | 10 | 15;
  completed: boolean;
}

export function computeStepWalkMission(remainingStepsRaw: number): StepWalkMission {
  const remainingSteps = Math.max(0, Math.round(Number(remainingStepsRaw) || 0));
  if (remainingSteps === 0) {
    return {
      remainingSteps: 0,
      distanceKm: 0,
      walkMinutes: 0,
      recommendedAdepsKm: 5,
      completed: true,
    };
  }
  // Environ 1 320 pas par kilomètre (~76 cm/pas), cadence ~5 km/h (105 pas/min)
  const distanceKm = +Math.max(0.4, remainingSteps / 1320).toFixed(1);
  const walkMinutes = Math.max(5, Math.round(remainingSteps / 105));
  const recommendedAdepsKm: 5 | 10 | 15 =
    distanceKm >= 11 ? 15 : distanceKm >= 6.5 ? 10 : 5;
  return {
    remainingSteps,
    distanceKm,
    walkMinutes,
    recommendedAdepsKm,
    completed: false,
  };
}

export function buildGoogleMapsSearchUrl(
  query: string,
  opts?: { city?: string; lat?: number; lng?: number }
): string {
  const cleanQuery = String(query || "").trim() || "parc marche sentier";
  const city = opts?.city?.trim();
  const hasCoords =
    typeof opts?.lat === "number" &&
    Number.isFinite(opts.lat) &&
    typeof opts?.lng === "number" &&
    Number.isFinite(opts.lng);
  const fullQuery = city
    ? `${cleanQuery} ${city}`
    : hasCoords
      ? `${cleanQuery} near ${opts!.lat!.toFixed(4)},${opts!.lng!.toFixed(4)}`
      : cleanQuery;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullQuery)}`;
}

function formatGoogleCalDateUtc(d: Date): string {
  return d
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

export function buildGoogleCalendarEventUrl(params: {
  title: string;
  details: string;
  location: string;
  durationMinutes: number;
  startDateIso?: string;
}): string {
  const durationMin = Math.max(15, Math.min(360, Math.round(params.durationMinutes || 45)));
  const start = params.startDateIso ? new Date(params.startDateIso) : new Date(Date.now() + 3600_000);
  const safeStart = Number.isNaN(start.getTime()) ? new Date(Date.now() + 3600_000) : start;
  const end = new Date(safeStart.getTime() + durationMin * 60_000);

  const url = new URL("https://calendar.google.com/calendar/render");
  url.searchParams.set("action", "TEMPLATE");
  url.searchParams.set("text", params.title.slice(0, 120));
  url.searchParams.set("details", params.details.slice(0, 600));
  url.searchParams.set("location", params.location.slice(0, 140));
  url.searchParams.set(
    "dates",
    `${formatGoogleCalDateUtc(safeStart)}/${formatGoogleCalDateUtc(end)}`
  );
  return url.toString();
}

export function buildFallbackLocalSuggestions(params: {
  city?: string;
  lat?: number;
  lng?: number;
  remainingSteps: number;
  favoriteSportsLabels?: string[];
  mode?: LocalActivityCategory;
}): LocalActivitySuggestion[] {
  const cityLabel = params.city?.trim() || "autour de moi";
  const mission = computeStepWalkMission(params.remainingSteps);
  const sports = (params.favoriteSportsLabels || []).filter(Boolean);
  const mainSport = sports[0] || "Boxe Thaï";

  const adepsSteps = mission.recommendedAdepsKm * 1320;
  const adepsMin = mission.recommendedAdepsKm * 12;
  const parkSteps = Math.max(2500, mission.remainingSteps || 4000);
  const parkMin = Math.max(24, Math.round(parkSteps / 105));
  const parkKm = +(parkSteps / 1320).toFixed(1);

  const items: LocalActivitySuggestion[] = [
    {
      id: "local-adeps-walk",
      title: `Marche ADEPS ${mission.recommendedAdepsKm} km (${cityLabel})`,
      category: "adeps",
      locationLabel: cityLabel,
      distanceKm: mission.recommendedAdepsKm,
      estimatedSteps: adepsSteps,
      estimatedMinutes: adepsMin,
      scheduleFr: "Dimanches & jours fériés · 08h00–18h00",
      descriptionFr:
        "Parcours balisé Point Vert ADEPS (5, 10 ou 15 km) pour cumuler vos pas en plein air en famille ou en club.",
      googleMapsUrl: buildGoogleMapsSearchUrl("Marche ADEPS Point Vert", {
        city: params.city,
        lat: params.lat,
        lng: params.lng,
      }),
      googleCalendarUrl: buildGoogleCalendarEventUrl({
        title: `FolloWeight · Marche ADEPS ${mission.recommendedAdepsKm} km`,
        details: `Objectif ~${adepsSteps.toLocaleString("fr-FR")} pas via FolloWeight. Emportez eau + collation.`,
        location: cityLabel,
        durationMinutes: adepsMin,
      }),
      sourceUrl: "https://www.sport-adeps.be/index.php?id=5931",
      sourceLabel: "Portail Marches ADEPS",
    },
    {
      id: "local-park-loop",
      title: `Boucle Parc / RAVeL · ${parkKm} km (~${parkSteps.toLocaleString("fr-FR")} pas)`,
      category: "parks",
      locationLabel: cityLabel,
      distanceKm: parkKm,
      estimatedSteps: parkSteps,
      estimatedMinutes: parkMin,
      scheduleFr: "Ouvert aujourd'hui",
      descriptionFr: `Parcours piéton calibré sur vos ${parkSteps.toLocaleString("fr-FR")} pas ciblés dans un parc ou sur le RAVeL / voie verte proche.`,
      googleMapsUrl: buildGoogleMapsSearchUrl("parc sentier pédestre RAVeL", {
        city: params.city,
        lat: params.lat,
        lng: params.lng,
      }),
      googleCalendarUrl: buildGoogleCalendarEventUrl({
        title: `FolloWeight · Marche active ${parkSteps.toLocaleString("fr-FR")} pas`,
        details: `Boucle de ${parkKm} km (~${parkMin} min) pour compléter l'objectif quotidien.`,
        location: cityLabel,
        durationMinutes: parkMin,
      }),
    },
    {
      id: "local-sport-club",
      title: `Club & entraînement ${mainSport} (${cityLabel})`,
      category: "clubs",
      locationLabel: cityLabel,
      estimatedSteps: 3800,
      estimatedMinutes: 60,
      scheduleFr: "Créneaux club & séances libres",
      descriptionFr: `Trouvez les clubs, salles ou créneaux d'entraînement de ${mainSport} les mieux notés sur Google Maps près de chez vous.`,
      googleMapsUrl: buildGoogleMapsSearchUrl(`club ${mainSport}`, {
        city: params.city,
        lat: params.lat,
        lng: params.lng,
      }),
      googleCalendarUrl: buildGoogleCalendarEventUrl({
        title: `FolloWeight · Séance ${mainSport}`,
        details: `Hydratation + échauffement 12 min avant la séance (${cityLabel}).`,
        location: cityLabel,
        durationMinutes: 60,
      }),
    },
  ];

  if (params.mode && params.mode !== "all") {
    return items.filter((item) => item.category === params.mode);
  }
  return items;
}
