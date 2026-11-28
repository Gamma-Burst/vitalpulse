/**
 * Moteur local "Autour de moi" pour FolloWeight :
 * - Mission pas du jour -> distance & durée réelle de marche
 * - Liens officiels Google Maps (par lieu/commune réel ou /@lat,lng,13z sans "near") & Google Agenda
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

/**
 * Construit un lien Google Maps toujours valide :
 * - Avec commune/lieu : `?api=1&query=<lieu, commune>` (jamais `near lat,lng` qui provoque une erreur Maps)
 * - Sans commune (GPS seul) : `/maps/search/<requête>/@lat,lng,13z`
 */
export function buildGoogleMapsSearchUrl(
  query: string,
  opts?: { city?: string; lat?: number; lng?: number }
): string {
  const cleaned = String(query || "")
    .replace(/\bnear\s+[-0-9.,\s]+/gi, "")
    .replace(/\bautour de moi\b/gi, "")
    .trim();
  const safeQuery = cleaned || "parc sentier randonnee";
  const city = opts?.city?.trim();
  const hasCoords =
    typeof opts?.lat === "number" &&
    Number.isFinite(opts.lat) &&
    typeof opts?.lng === "number" &&
    Number.isFinite(opts.lng);

  if (city) {
    const queryWithCity = safeQuery.toLowerCase().includes(city.toLowerCase())
      ? safeQuery
      : `${safeQuery}, ${city}`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(queryWithCity)}`;
  }

  if (hasCoords) {
    return `https://www.google.com/maps/search/${encodeURIComponent(safeQuery)}/@${opts!.lat!.toFixed(5)},${opts!.lng!.toFixed(5)},13z`;
  }

  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(safeQuery)}`;
}

export function buildGoogleMapsPlaceOrCoordsUrl(params: {
  placeQuery: string;
  city?: string;
  lat?: number;
  lng?: number;
}): string {
  return buildGoogleMapsSearchUrl(params.placeQuery, {
    city: params.city,
    lat: params.lat,
    lng: params.lng,
  });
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
  region?: string;
  lat?: number;
  lng?: number;
  remainingSteps: number;
  favoriteSportsLabels?: string[];
  mode?: LocalActivityCategory;
}): LocalActivitySuggestion[] {
  const cleanCity = params.city?.trim();
  const areaLabel = cleanCity
    ? params.region
      ? `${cleanCity} (${params.region})`
      : cleanCity
    : "Secteur local";
  const mission = computeStepWalkMission(params.remainingSteps);
  const nonWalkingSports = (params.favoriteSportsLabels || [])
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !/marche adeps|randonn/i.test(s));
  const clubSport = nonWalkingSports[0] || "Club de sport & fitness";

  const adepsSteps = mission.recommendedAdepsKm * 1320;
  const adepsMin = mission.recommendedAdepsKm * 12;
  const parkSteps = Math.max(2500, mission.remainingSteps || 4000);
  const parkMin = Math.max(24, Math.round(parkSteps / 105));
  const parkKm = +(parkSteps / 1320).toFixed(1);

  const items: LocalActivitySuggestion[] = [
    {
      id: "local-adeps-walk",
      title: cleanCity
        ? `Marche ADEPS / Rando ${mission.recommendedAdepsKm} km · ${cleanCity}`
        : `Marche ADEPS / Randonnée ${mission.recommendedAdepsKm} km`,
      category: "adeps",
      locationLabel: areaLabel,
      distanceKm: mission.recommendedAdepsKm,
      estimatedSteps: adepsSteps,
      estimatedMinutes: adepsMin,
      scheduleFr: "Dimanches & jours fériés · 08h00–18h00",
      descriptionFr: cleanCity
        ? `Départs Point Vert ADEPS et sentiers balisés autour de ${cleanCity} (boucles 5, 10 ou 15 km).`
        : "Consultez les départs Point Vert ADEPS (5, 10 ou 15 km) et sentiers balisés près de votre position.",
      googleMapsUrl: buildGoogleMapsPlaceOrCoordsUrl({
        placeQuery: cleanCity ? `sentier randonnée ${cleanCity}` : "sentier randonnée",
        city: cleanCity,
        lat: params.lat,
        lng: params.lng,
      }),
      googleCalendarUrl: buildGoogleCalendarEventUrl({
        title: `FolloWeight · Marche ADEPS ${mission.recommendedAdepsKm} km (${cleanCity || "Sortie"})`,
        details: `Objectif ~${adepsSteps.toLocaleString("fr-FR")} pas via FolloWeight. Emportez eau + collation.`,
        location: areaLabel,
        durationMinutes: adepsMin,
      }),
      sourceUrl: "https://www.sport-adeps.be/index.php?id=5931",
      sourceLabel: "Portail Marches ADEPS",
    },
    {
      id: "local-park-loop",
      title: cleanCity
        ? `Parcours Parc / RAVeL ${parkKm} km · ${cleanCity}`
        : `Parcours Parc / Voie verte · ${parkKm} km`,
      category: "parks",
      locationLabel: areaLabel,
      distanceKm: parkKm,
      estimatedSteps: parkSteps,
      estimatedMinutes: parkMin,
      scheduleFr: "Ouvert aujourd'hui",
      descriptionFr: `Itinéraire piéton calibré sur ${parkSteps.toLocaleString("fr-FR")} pas dans un parc ou sur un RAVeL / voie verte proche.`,
      googleMapsUrl: buildGoogleMapsPlaceOrCoordsUrl({
        placeQuery: cleanCity ? `parc promenade ${cleanCity}` : "parc promenade",
        city: cleanCity,
        lat: params.lat,
        lng: params.lng,
      }),
      googleCalendarUrl: buildGoogleCalendarEventUrl({
        title: `FolloWeight · Marche active ${parkSteps.toLocaleString("fr-FR")} pas`,
        details: `Boucle de ${parkKm} km (~${parkMin} min) pour compléter l'objectif quotidien.`,
        location: areaLabel,
        durationMinutes: parkMin,
      }),
    },
    {
      id: "local-sport-club",
      title: cleanCity ? `${clubSport} · ${cleanCity}` : `${clubSport} à proximité`,
      category: "clubs",
      locationLabel: areaLabel,
      estimatedSteps: 3800,
      estimatedMinutes: 60,
      scheduleFr: "Clubs & salles ouverts",
      descriptionFr: `Clubs, salles et terrains pour pratiquer (${clubSport}) dans le secteur de ${areaLabel}.`,
      googleMapsUrl: buildGoogleMapsPlaceOrCoordsUrl({
        placeQuery: cleanCity ? `${clubSport} ${cleanCity}` : clubSport,
        city: cleanCity,
        lat: params.lat,
        lng: params.lng,
      }),
      googleCalendarUrl: buildGoogleCalendarEventUrl({
        title: `FolloWeight · Séance ${clubSport}`,
        details: `Hydratation + échauffement 12 min avant la séance (${areaLabel}).`,
        location: areaLabel,
        durationMinutes: 60,
      }),
    },
  ];

  if (params.mode && params.mode !== "all") {
    return items.filter((item) => item.category === params.mode);
  }
  return items;
}
