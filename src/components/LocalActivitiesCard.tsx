"use client";

import React, { useMemo, useState } from "react";
import {
  CalendarPlus,
  Compass,
  ExternalLink,
  Footprints,
  Loader2,
  MapPin,
  Navigation,
  Sparkles,
} from "lucide-react";
import {
  buildFallbackLocalSuggestions,
  computeStepWalkMission,
  type LocalActivityCategory,
  type LocalActivitySuggestion,
} from "@/lib/local-activities-engine";
import { ImeSafeTextInput } from "@/components/ui/ImeSafeInput";

interface LocalActivitiesCardProps {
  defaultCity?: string;
  remainingSteps: number;
  dailyStepGoal: number;
  favoriteSportsLabels: string[];
}

const FILTER_TABS: Array<{ id: LocalActivityCategory; label: string }> = [
  { id: "all", label: "Tout" },
  { id: "adeps", label: "Marches ADEPS" },
  { id: "parks", label: "Parcs & RAVeL" },
  { id: "clubs", label: "Mes sports" },
];

export function LocalActivitiesCard({
  defaultCity = "",
  remainingSteps,
  dailyStepGoal,
  favoriteSportsLabels,
}: LocalActivitiesCardProps) {
  const [city, setCity] = useState(defaultCity);
  const [resolvedRegion, setResolvedRegion] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [mode, setMode] = useState<LocalActivityCategory>("all");
  const [loading, setLoading] = useState(false);
  const [provider, setProvider] = useState<"gemini-local-search" | "local-fallback">(
    "local-fallback"
  );
  const [remoteSuggestions, setRemoteSuggestions] = useState<LocalActivitySuggestion[] | null>(
    null
  );
  const [sources, setSources] = useState<Array<{ title: string; url: string; domain: string }>>([]);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const mission = useMemo(() => computeStepWalkMission(remainingSteps), [remainingSteps]);

  const fallbackSuggestions = useMemo(
    () =>
      buildFallbackLocalSuggestions({
        city: city.trim() || undefined,
        region: resolvedRegion || undefined,
        lat: coords?.lat,
        lng: coords?.lng,
        remainingSteps,
        favoriteSportsLabels,
        mode,
      }),
    [city, resolvedRegion, coords, remainingSteps, favoriteSportsLabels, mode]
  );

  const displayedSuggestions = useMemo(() => {
    if (!remoteSuggestions) return fallbackSuggestions;
    if (mode === "all") return remoteSuggestions;
    const filtered = remoteSuggestions.filter((item) => item.category === mode);
    return filtered.length > 0 ? filtered : fallbackSuggestions;
  }, [remoteSuggestions, fallbackSuggestions, mode]);

  const uniqueSources = useMemo(() => {
    const seen = new Set<string>();
    const out: Array<{ title: string; url: string; domain: string }> = [];
    for (const s of sources) {
      const label = (s.domain || s.title || "").trim();
      if (!label || /vertexaisearch\.cloud\.google\.com/i.test(label)) continue;
      if (seen.has(label.toLowerCase())) continue;
      seen.add(label.toLowerCase());
      out.push(s);
    }
    return out.slice(0, 4);
  }, [sources]);

  async function runLocalSearch(
    overrideCoords?: { lat: number; lng: number },
    overrideMode?: LocalActivityCategory,
    overrideCity?: string
  ) {
    const activeMode = overrideMode ?? mode;
    const activeCoords = overrideCoords ?? coords;
    const trimmedCity = (overrideCity ?? city).trim();
    if (!trimmedCity && !activeCoords) {
      setStatusNotice(
        "Entrez votre ville (ex: Namur, Jodoigne, Lyon) ou cliquez sur GPS pour trouver des marches ADEPS et parcours réels."
      );
      return;
    }

    setStatusNotice(null);
    setLoading(true);
    try {
      const res = await fetch("/api/local-activities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          city: trimmedCity || undefined,
          lat: activeCoords?.lat,
          lng: activeCoords?.lng,
          remainingSteps,
          favoriteSportsLabels,
          mode: activeMode,
        }),
      });
      if (!res.ok) throw new Error("Recherche indisponible");
      const data = await res.json();
      if (typeof data.resolvedCity === "string" && data.resolvedCity.trim() && !trimmedCity) {
        setCity(data.resolvedCity.trim());
      }
      if (typeof data.resolvedRegion === "string" && data.resolvedRegion.trim()) {
        setResolvedRegion(data.resolvedRegion.trim());
      }
      if (typeof data.resolvedCity === "string" && data.resolvedCity.trim()) {
        setStatusNotice(
          `Secteur détecté : ${data.resolvedCity.trim()}${
            data.resolvedRegion ? ` (${data.resolvedRegion})` : ""
          }`
        );
      }
      setProvider(
        data.provider === "gemini-local-search" ? "gemini-local-search" : "local-fallback"
      );
      setRemoteSuggestions(Array.isArray(data.suggestions) ? data.suggestions : null);
      setSources(Array.isArray(data.sources) ? data.sources : []);
    } catch {
      setProvider("local-fallback");
      setRemoteSuggestions(null);
      setStatusNotice(
        "Affichage des itinéraires Google Maps directs pour votre objectif de pas."
      );
    } finally {
      setLoading(false);
    }
  }

  function handleRequestGps() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setStatusNotice("Géolocalisation indisponible : saisissez simplement votre ville.");
      return;
    }
    setStatusNotice("Localisation GPS et identification de votre commune en cours…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCoords(nextCoords);
        // Passe "" en ville afin que le serveur résolve la vraie commune des coordonnées GPS
        setCity("");
        setResolvedRegion(null);
        void runLocalSearch(nextCoords, mode, "");
      },
      () => {
        setStatusNotice(
          "Position non autorisée — saisissez simplement votre commune ou ville ci-dessous."
        );
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  return (
    <div className="vp-card rounded-3xl p-4 sm:p-5 space-y-3.5 border border-emerald-500/25">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
            <Compass className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-400 shrink-0" />
            Autour de moi · Google Maps &amp; Marches ADEPS
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {mission.completed
              ? `Objectif de ${dailyStepGoal.toLocaleString("fr-FR")} pas déjà atteint ! Envie d'une sortie bonus ?`
              : `Mission du jour : il reste ${mission.remainingSteps.toLocaleString("fr-FR")} pas (~${mission.distanceKm} km · ${mission.walkMinutes} min de marche).`}
          </p>
        </div>

        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-200">
          <Sparkles className="h-3 w-3" />
          {provider === "gemini-local-search" ? "Google Search & Maps" : "Itinéraires Maps"}
        </span>
      </div>

      {/* Saisie ville / GPS + bouton recherche */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <MapPin className="h-3.5 w-3.5 text-emerald-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <ImeSafeTextInput
            value={city}
            onValueChange={(v) => {
              setCity(v);
              setResolvedRegion(null);
              setRemoteSuggestions(null);
            }}
            placeholder="Votre ville ou commune (ex: Jodoigne, Namur, Lyon...)"
            aria-label="Ville pour trouver des marches ADEPS et activités"
            className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-slate-900/90 pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={handleRequestGps}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-500/10 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-500/20"
        >
          <Navigation className="h-3.5 w-3.5" />
          GPS
        </button>

        <button
          type="button"
          disabled={loading}
          onClick={() => void runLocalSearch()}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Footprints className="h-3.5 w-3.5" />
          )}
          Trouver autour de moi
        </button>
      </div>

      {/* Filtres catégories locales */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setMode(tab.id);
              if (
                remoteSuggestions &&
                tab.id !== "all" &&
                !remoteSuggestions.some((item) => item.category === tab.id) &&
                (city.trim() || coords)
              ) {
                void runLocalSearch(undefined, tab.id);
              }
            }}
            className={`shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-bold transition ${
              mode === tab.id
                ? "bg-emerald-500 text-slate-950"
                : "border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {statusNotice && (
        <p className="text-[11px] text-emerald-200 bg-emerald-500/10 border border-emerald-400/25 rounded-xl px-3 py-2">
          {statusNotice}
        </p>
      )}

      {/* Cartes de suggestions locales */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {displayedSuggestions.map((item) => (
          <div
            key={item.id}
            className="rounded-2xl border border-slate-800 bg-slate-900/80 p-3 flex flex-col justify-between gap-2.5"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-1.5 text-[10px]">
                <span className="rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2 py-0.5 font-bold text-emerald-300">
                  {item.category === "adeps"
                    ? "Marche ADEPS"
                    : item.category === "clubs"
                      ? "Club & Sport"
                      : "Parc & Balade"}
                </span>
                <span className="font-bold text-sky-300 tabular-nums">
                  +{item.estimatedSteps.toLocaleString("fr-FR")} pas
                </span>
              </div>

              <h4 className="text-xs font-extrabold text-white leading-snug">
                {item.title}
              </h4>

              <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-200/95">
                <MapPin className="h-3 w-3 shrink-0 text-amber-300" />
                <span>{item.locationLabel}</span>
              </p>

              <p className="text-[11px] text-slate-400 leading-relaxed">
                {item.descriptionFr}
              </p>
              {item.scheduleFr && (
                <p className="text-[10px] font-semibold text-emerald-300/90">
                  {item.scheduleFr} · ~{item.estimatedMinutes} min
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800/80">
              <a
                href={item.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 min-h-[36px] items-center justify-center gap-1 rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500 hover:text-slate-950 transition"
              >
                <ExternalLink className="h-3 w-3 shrink-0" />
                Google Maps
              </a>
              <a
                href={item.googleCalendarUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Ajouter au Google Agenda avec rappel hydratation"
                className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-sky-400/50"
              >
                <CalendarPlus className="h-3 w-3 shrink-0 text-sky-300" />
                Agenda
              </a>
            </div>
          </div>
        ))}
      </div>

      {uniqueSources.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px] text-slate-400">
          <span>Sources :</span>
          {uniqueSources.map((s) => (
            <a
              key={s.url}
              href={s.url}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-sky-300 hover:border-sky-400/50"
            >
              {s.domain}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
