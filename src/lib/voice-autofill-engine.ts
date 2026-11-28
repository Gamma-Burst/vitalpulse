import { analyzeMealDeterministically } from "@/data/ciqual-reference";
import {
  EXERCISES_COMPENDIUM,
  SPORT_DISCIPLINES_CATALOG,
} from "@/data/exercises-compendium";
import { detectFwAiOffTopicQuestion } from "@/lib/fw-ai-engine";
import type {
  ExerciseCategory,
  MealEntry,
  MealType,
  MedicationCategory,
  MedicationReminder,
  SportDisciplineId,
  WorkoutSession,
} from "@/types/vitalpulse";

export interface VoiceAutofillMealAction {
  id: string;
  kind: "meal";
  mealType: MealType;
  description: string;
  dishTitle: string;
  estimatedKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  sodiumMg: number;
}

export interface VoiceAutofillWaterAction {
  id: string;
  kind: "water";
  mode: "add" | "set";
  milliliters: number;
}

export interface VoiceAutofillWeightAction {
  id: string;
  kind: "weight";
  weightKg: number;
  waistCm?: number;
}

export interface VoiceAutofillStepsAction {
  id: string;
  kind: "steps";
  mode: "add" | "set";
  steps: number;
}

export interface VoiceAutofillWorkoutAction {
  id: string;
  kind: "workout";
  title: string;
  sportTag?: SportDisciplineId;
  durationMinutes: number;
  met: number;
  estimatedKcal: number;
  rpe?: number;
}

export interface VoiceAutofillMedicationAction {
  id: string;
  kind: "medication_toggle";
  nameHint: string;
  category?: MedicationCategory;
  matchedMedicationId?: string;
  matchedMedicationName?: string;
}

export interface VoiceAutofillFastingAction {
  id: string;
  kind: "fasting";
  action: "start_fast" | "end_fast" | "day_off";
}

export type VoiceAutofillAction =
  | VoiceAutofillMealAction
  | VoiceAutofillWaterAction
  | VoiceAutofillWeightAction
  | VoiceAutofillStepsAction
  | VoiceAutofillWorkoutAction
  | VoiceAutofillMedicationAction
  | VoiceAutofillFastingAction;

export interface VoiceAutofillResult {
  transcript: string;
  summaryFr: string;
  actions: VoiceAutofillAction[];
  provider: "gemini-voice-autofill" | "deterministic-voice-autofill";
  offTopicBlocked?: boolean;
  warningsFr?: string[];
}

const VALID_MEAL_TYPES = new Set<MealType>([
  "breakfast",
  "lunch",
  "snack",
  "dinner",
]);

const VALID_SPORT_IDS = new Set<SportDisciplineId>(
  SPORT_DISCIPLINES_CATALOG.map((s) => s.id)
);

const SPORT_KEYWORD_MAP: Array<{
  pattern: RegExp;
  sportTag: SportDisciplineId;
  title: string;
  met: number;
}> = [
  {
    pattern: /\b(boxe thai|muay thai|boxe thailandaise)\b/i,
    sportTag: "muay_thai",
    title: "Boxe Thaï (Muay Thaï)",
    met: 9.8,
  },
  {
    pattern: /\b(kickboxing|k-?1|full contact)\b/i,
    sportTag: "kickboxing_k1",
    title: "Kickboxing / K-1",
    met: 9.2,
  },
  {
    pattern: /\b(boxe anglaise|boxe|boxing)\b/i,
    sportTag: "boxing_english",
    title: "Boxe anglaise",
    met: 8.5,
  },
  {
    pattern: /\b(mma|arts martiaux mixtes)\b/i,
    sportTag: "mma",
    title: "MMA",
    met: 9.5,
  },
  {
    pattern: /\b(jjb|jiu[- ]?jitsu|grappling)\b/i,
    sportTag: "bjj_grappling",
    title: "Jiu-Jitsu Brésilien / Grappling",
    met: 8.5,
  },
  {
    pattern: /\b(judo)\b/i,
    sportTag: "judo",
    title: "Judo",
    met: 8.5,
  },
  {
    pattern: /\b(karate|taekwondo)\b/i,
    sportTag: "karate_taekwondo",
    title: "Karaté / Taekwondo",
    met: 8.0,
  },
  {
    pattern: /\b(lutte|sambo)\b/i,
    sportTag: "wrestling",
    title: "Lutte / Sambo",
    met: 8.5,
  },
  {
    pattern: /\b(foot|football|futsal|five)\b/i,
    sportTag: "football_team",
    title: "Football / Futsal",
    met: 8.0,
  },
  {
    pattern: /\b(basket|basketball)\b/i,
    sportTag: "basketball",
    title: "Basketball",
    met: 7.5,
  },
  {
    pattern: /\b(handball)\b/i,
    sportTag: "handball",
    title: "Handball",
    met: 8.0,
  },
  {
    pattern: /\b(volley|volleyball)\b/i,
    sportTag: "volleyball",
    title: "Volleyball",
    met: 5.5,
  },
  {
    pattern: /\b(rugby)\b/i,
    sportTag: "rugby",
    title: "Rugby",
    met: 8.5,
  },
  {
    pattern: /\b(tennis)\b/i,
    sportTag: "tennis",
    title: "Tennis",
    met: 7.3,
  },
  {
    pattern: /\b(padel)\b/i,
    sportTag: "racket_padel",
    title: "Padel",
    met: 6.8,
  },
  {
    pattern: /\b(badminton|squash)\b/i,
    sportTag: "badminton_squash",
    title: "Badminton / Squash",
    met: 7.5,
  },
  {
    pattern: /\b(muscu|musculation|salle|renforcement|poids libres|halteres)\b/i,
    sportTag: "gym_hypertrophy",
    title: "Musculation / Renforcement",
    met: 5.5,
  },
  {
    pattern: /\b(calisthenics|street workout|tractions|pompes)\b/i,
    sportTag: "calisthenics",
    title: "Calisthenics / Street Workout",
    met: 6.2,
  },
  {
    pattern: /\b(crossfit|hiit|fractionne|circuit)\b/i,
    sportTag: "crossfit_hiit",
    title: "CrossFit / HIIT",
    met: 8.8,
  },
  {
    pattern: /\b(escalade|bloc)\b/i,
    sportTag: "climbing",
    title: "Escalade / Bloc",
    met: 7.0,
  },
  {
    pattern: /\b(course|courir|jogging|running|footing|trail)\b/i,
    sportTag: "running_trail",
    title: "Course à pied / Trail",
    met: 9.0,
  },
  {
    pattern: /\b(velo|cyclisme|vtt|home trainer|spinning)\b/i,
    sportTag: "cycling",
    title: "Vélo / Cyclisme",
    met: 7.5,
  },
  {
    pattern: /\b(natation|nager|piscine|brasse|crawl)\b/i,
    sportTag: "swimming",
    title: "Natation",
    met: 7.8,
  },
  {
    pattern: /\b(aviron|rameur)\b/i,
    sportTag: "rowing",
    title: "Aviron / Rameur",
    met: 7.5,
  },
  {
    pattern: /\b(triathlon)\b/i,
    sportTag: "triathlon",
    title: "Triathlon",
    met: 9.0,
  },
  {
    pattern: /\b(marche adeps|adeps|randonnee|rando|ravel)\b/i,
    sportTag: "walking_hiking",
    title: "Marche ADEPS / Randonnée",
    met: 4.3,
  },
  {
    pattern: /\b(marche|marcher|balade|promenade)\b/i,
    sportTag: "walking_hiking",
    title: "Marche active",
    met: 3.8,
  },
  {
    pattern: /\b(danse|zumba|salsa)\b/i,
    sportTag: "dance_fitness",
    title: "Danse / Fitness",
    met: 5.8,
  },
  {
    pattern: /\b(gym|gymnastique)\b/i,
    sportTag: "gymnastics",
    title: "Gymnastique",
    met: 5.5,
  },
  {
    pattern: /\b(yoga|pilates|etirement|stretching|mobilite)\b/i,
    sportTag: "yoga_pilates",
    title: "Yoga / Pilates / Mobilité",
    met: 3.0,
  },
];

function stripAccentsLower(s: string): string {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function parseFrenchNumber(raw: string): number {
  const cleaned = String(raw || "")
    .replace(/\s+/g, "")
    .replace(",", ".");
  return Number(cleaned);
}

function inferMealTypeFromText(norm: string): MealType {
  if (/(petit[- ]?dej|ce matin|matin)/i.test(norm)) return "breakfast";
  if (/(midi|dejeuner)/i.test(norm)) return "lunch";
  if (/(collation|gouter|encas|en-cas|apres[- ]?midi)/i.test(norm)) return "snack";
  if (/(diner|souper|ce soir|soir)/i.test(norm)) return "dinner";
  const hour = new Date().getHours();
  if (hour < 11) return "breakfast";
  if (hour < 15) return "lunch";
  if (hour < 18) return "snack";
  return "dinner";
}

function extractDurationMinutes(text: string): number | null {
  const hmMatch = text.match(/\b(\d{1,2})\s*h(?:eures?)?\s*(\d{1,2})?\b/i);
  if (hmMatch) {
    const h = Number(hmMatch[1]);
    const m = hmMatch[2] ? Number(hmMatch[2]) : 0;
    if (Number.isFinite(h) && Number.isFinite(m)) {
      const total = h * 60 + m;
      if (total >= 5 && total <= 300) return total;
    }
  }
  const minMatch = text.match(/\b(\d{1,3})\s*(?:min(?:utes?)?|m\b)\b/i);
  if (minMatch) {
    const mins = Number(minMatch[1]);
    if (Number.isFinite(mins) && mins >= 5 && mins <= 300) return mins;
  }
  return null;
}

export function sanitizeVoiceAutofillActions(
  rawActions: unknown,
  opts: { weightKg?: number; isMinor?: boolean; isPregnant?: boolean } = {}
): { actions: VoiceAutofillAction[]; warningsFr: string[] } {
  const safeWeightKg =
    typeof opts.weightKg === "number" &&
    Number.isFinite(opts.weightKg) &&
    opts.weightKg >= 30 &&
    opts.weightKg <= 280
      ? opts.weightKg
      : 78;
  const warningsFr: string[] = [];
  if (!Array.isArray(rawActions)) {
    return { actions: [], warningsFr };
  }

  const out: VoiceAutofillAction[] = [];
  for (let i = 0; i < rawActions.length && out.length < 10; i += 1) {
    const raw = rawActions[i] as Record<string, unknown> | null;
    if (!raw || typeof raw !== "object") continue;
    const kind = String(raw.kind ?? "").trim();
    const id = String(raw.id ?? "").trim() || `voice-${kind}-${i + 1}`;

    if (kind === "meal") {
      const description = String(raw.description ?? raw.dishTitle ?? "")
        .trim()
        .slice(0, 220);
      if (!description) continue;
      const mealType: MealType = VALID_MEAL_TYPES.has(raw.mealType as MealType)
        ? (raw.mealType as MealType)
        : inferMealTypeFromText(stripAccentsLower(description));

      const fallbackMeal = analyzeMealDeterministically({
        userNotes: description,
        mealType,
        plateDiameterCm: 26,
        portionEatenPct: 100,
      });

      const kcalRaw = Number(raw.estimatedKcal);
      const estimatedKcal =
        Number.isFinite(kcalRaw) && kcalRaw >= 25 && kcalRaw <= 3500
          ? Math.round(kcalRaw)
          : fallbackMeal.caloriesCentral;

      const clampMacro = (val: unknown, fb: number, maxVal: number) => {
        if (val === null || val === undefined || val === "") return fb;
        const n = Number(val);
        return Number.isFinite(n) && n >= 0 && n <= maxVal
          ? +n.toFixed(1)
          : fb;
      };

      let proteinG = clampMacro(raw.proteinG, fallbackMeal.macros.proteinG, 250);
      let carbsG = clampMacro(raw.carbsG, fallbackMeal.macros.carbsG, 450);
      let fatG = clampMacro(raw.fatG, fallbackMeal.macros.fatG, 200);
      let fiberG = clampMacro(raw.fiberG, fallbackMeal.macros.fiberG, 100);
      const rawSodium =
        raw.sodiumMg === null || raw.sodiumMg === undefined || raw.sodiumMg === ""
          ? NaN
          : Number(raw.sodiumMg);
      let sodiumMg =
        Number.isFinite(rawSodium) && rawSodium >= 0 && rawSodium <= 6000
          ? Math.round(rawSodium)
          : fallbackMeal.macros.sodiumMg;

      // Évite des macros incohérentes (ex: 0g P / 0g G / 0g L ou partiel à 0g) pour un plat >= 60 kcal
      const rawMacroKcal = proteinG * 4 + carbsG * 4 + fatG * 9;
      if (
        estimatedKcal >= 60 &&
        (rawMacroKcal < estimatedKcal * 0.65 ||
          (proteinG === 0 && carbsG === 0 && fatG === 0))
      ) {
        const ratio =
          fallbackMeal.caloriesCentral > 0
            ? Math.max(0.4, Math.min(2.5, estimatedKcal / fallbackMeal.caloriesCentral))
            : 1;
        proteinG =
          proteinG > 0 ? proteinG : +(fallbackMeal.macros.proteinG * ratio).toFixed(1);
        carbsG =
          carbsG > 0 ? carbsG : +(fallbackMeal.macros.carbsG * ratio).toFixed(1);
        fatG = fatG > 0 ? fatG : +(fallbackMeal.macros.fatG * ratio).toFixed(1);
        fiberG =
          fiberG > 0 ? fiberG : +(fallbackMeal.macros.fiberG * ratio).toFixed(1);
        if (sodiumMg === 0) {
          sodiumMg = Math.round(fallbackMeal.macros.sodiumMg * ratio);
        }
      }

      out.push({
        id,
        kind: "meal",
        mealType,
        description,
        dishTitle:
          String(raw.dishTitle ?? "").trim().slice(0, 90) ||
          fallbackMeal.dishTitle,
        estimatedKcal,
        proteinG,
        carbsG,
        fatG,
        fiberG,
        sodiumMg,
      });
    } else if (kind === "water") {
      const mlRaw = Number(raw.milliliters);
      if (!Number.isFinite(mlRaw) || mlRaw < 50 || mlRaw > 5000) continue;
      const mode: "add" | "set" = raw.mode === "set" ? "set" : "add";
      out.push({
        id,
        kind: "water",
        mode,
        milliliters: Math.round(mlRaw),
      });
    } else if (kind === "weight") {
      const kgRaw = Number(raw.weightKg);
      if (!Number.isFinite(kgRaw) || kgRaw < 30 || kgRaw > 280) continue;
      const waistRaw = Number(raw.waistCm);
      const waistCm =
        Number.isFinite(waistRaw) && waistRaw >= 42 && waistRaw <= 190
          ? +waistRaw.toFixed(1)
          : undefined;
      out.push({
        id,
        kind: "weight",
        weightKg: +kgRaw.toFixed(2),
        ...(waistCm !== undefined ? { waistCm } : {}),
      });
    } else if (kind === "steps") {
      const stepsRaw = Number(raw.steps);
      if (!Number.isFinite(stepsRaw) || stepsRaw < 100 || stepsRaw > 80000) continue;
      const mode: "add" | "set" = raw.mode === "add" ? "add" : "set";
      out.push({
        id,
        kind: "steps",
        mode,
        steps: Math.round(stepsRaw),
      });
    } else if (kind === "workout") {
      const title = String(raw.title ?? "").trim().slice(0, 80);
      if (!title) continue;
      const durRaw = Number(raw.durationMinutes);
      const durationMinutes =
        Number.isFinite(durRaw) && durRaw >= 5 && durRaw <= 300
          ? Math.round(durRaw)
          : 45;
      const metRaw = Number(raw.met);
      const met =
        Number.isFinite(metRaw) && metRaw >= 1.5 && metRaw <= 16
          ? +metRaw.toFixed(1)
          : 6.5;
      const kcalRaw = Number(raw.estimatedKcal);
      const estimatedKcal =
        Number.isFinite(kcalRaw) && kcalRaw >= 15 && kcalRaw <= 3000
          ? Math.round(kcalRaw)
          : Math.round(met * safeWeightKg * (durationMinutes / 60));
      const sportTag = VALID_SPORT_IDS.has(raw.sportTag as SportDisciplineId)
        ? (raw.sportTag as SportDisciplineId)
        : undefined;
      const rpeRaw = Number(raw.rpe);
      const rpe =
        Number.isFinite(rpeRaw) && rpeRaw >= 1 && rpeRaw <= 10
          ? Math.round(rpeRaw)
          : undefined;
      out.push({
        id,
        kind: "workout",
        title,
        ...(sportTag ? { sportTag } : {}),
        durationMinutes,
        met,
        estimatedKcal,
        ...(rpe !== undefined ? { rpe } : {}),
      });
    } else if (kind === "medication_toggle") {
      const nameHint = String(raw.nameHint ?? "").trim().slice(0, 80);
      if (!nameHint) continue;
      const category: MedicationCategory | undefined =
        raw.category === "supplement" || raw.category === "medication"
          ? raw.category
          : undefined;
      out.push({
        id,
        kind: "medication_toggle",
        nameHint,
        ...(category ? { category } : {}),
      });
    } else if (kind === "fasting") {
      const action = raw.action;
      if (action !== "start_fast" && action !== "end_fast" && action !== "day_off") {
        continue;
      }
      if (action === "start_fast" && (opts.isMinor || opts.isPregnant)) {
        warningsFr.push(
          "Sécurité clinique : le démarrage d'un jeûne est désactivé pour les profils de moins de 18 ans ou pendant la grossesse."
        );
        continue;
      }
      out.push({
        id,
        kind: "fasting",
        action,
      });
    }
  }

  return { actions: out, warningsFr };
}

/**
 * Parseur déterministe rapide (fallback sans coût API ou hors-ligne) capable d'extraire
 * simultanément repas, eau, poids/tour de taille, pas, sport, pilulier et jeûne en français.
 */
export function parseVoiceAutofillDeterministically(params: {
  transcript: string;
  weightKg?: number;
  isMinor?: boolean;
  isPregnant?: boolean;
}): VoiceAutofillResult {
  const transcript = String(params.transcript || "").trim();
  const safeWeightKg =
    typeof params.weightKg === "number" &&
    Number.isFinite(params.weightKg) &&
    params.weightKg >= 30 &&
    params.weightKg <= 280
      ? params.weightKg
      : 78;

  if (!transcript) {
    return {
      transcript: "",
      summaryFr: "Dictez ou saisissez ce que vous souhaitez enregistrer dans FolloWeight.",
      actions: [],
      provider: "deterministic-voice-autofill",
    };
  }

  if (detectFwAiOffTopicQuestion(transcript)) {
    return {
      transcript,
      summaryFr:
        "Le Journal Vocal IA est exclusivement dédié au suivi FolloWeight (repas, eau, poids, pas, séances de sport, jeûne et pilulier).",
      actions: [],
      provider: "deterministic-voice-autofill",
      offTopicBlocked: true,
    };
  }

  const norm = stripAccentsLower(transcript);
  const rawActions: VoiceAutofillAction[] = [];
  const warningsFr: string[] = [];

  // 1. Hydratation
  let waterMl = 0;
  const literMatch = norm.match(/\b(\d+(?:[.,]\d+)?)\s*(?:l\b|litres?)\b/);
  const mlMatch = norm.match(/\b(\d+(?:[.,]\d+)?)\s*ml\b/);
  const clMatch = norm.match(/\b(\d+(?:[.,]\d+)?)\s*cl\b/);
  const glassMatch = norm.match(/\b(\d+)\s*verres?\s*(?:d['’ ]?eau)?\b/);
  const bottleMatch = norm.match(/\b(\d+)\s*(?:gourdes?|bouteilles?)\s*(?:d['’ ]?eau)?\b/);

  if (mlMatch) {
    waterMl = Math.round(parseFrenchNumber(mlMatch[1]));
  } else if (literMatch) {
    waterMl = Math.round(parseFrenchNumber(literMatch[1]) * 1000);
  } else if (clMatch) {
    waterMl = Math.round(parseFrenchNumber(clMatch[1]) * 10);
  } else if (glassMatch) {
    waterMl = Math.round(Number(glassMatch[1]) * 250);
  } else if (bottleMatch) {
    waterMl = Math.round(Number(bottleMatch[1]) * 500);
  }
  if (waterMl >= 50 && waterMl <= 5000) {
    rawActions.push({
      id: "voice-water-1",
      kind: "water",
      mode: /(?:en tout|total|a )\b/i.test(norm) && waterMl >= 1500 ? "set" : "add",
      milliliters: waterMl,
    });
  }

  // 2. Poids & Tour de taille
  const weightMatch = norm.match(/\b(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:kg|kilos?)\b/);
  const waistMatch = norm.match(
    /(?:tour de taille|taille)\s*(?:de|a|:)?\s*(\d{2,3}(?:[.,]\d{1,2})?)\s*cm\b/
  );
  if (weightMatch || waistMatch) {
    const kg = weightMatch ? parseFrenchNumber(weightMatch[1]) : safeWeightKg;
    const cm = waistMatch ? parseFrenchNumber(waistMatch[1]) : undefined;
    if (kg >= 30 && kg <= 280) {
      rawActions.push({
        id: "voice-weight-1",
        kind: "weight",
        weightKg: +kg.toFixed(2),
        ...(cm && cm >= 42 && cm <= 190 ? { waistCm: +cm.toFixed(1) } : {}),
      });
    }
  }

  // 3. Pas
  const stepsMatch = norm.match(/\b(\d[\d\s]{1,6})\s*pas\b/);
  if (stepsMatch) {
    const stepsVal = Number(stepsMatch[1].replace(/\s+/g, ""));
    if (Number.isFinite(stepsVal) && stepsVal >= 100 && stepsVal <= 80000) {
      rawActions.push({
        id: "voice-steps-1",
        kind: "steps",
        mode: /\b(?:ajoute|plus|encore)\b/.test(norm) ? "add" : "set",
        steps: Math.round(stepsVal),
      });
    }
  }

  // 4. Séance de sport
  for (const sport of SPORT_KEYWORD_MAP) {
    if (sport.pattern.test(norm)) {
      const durationMinutes = extractDurationMinutes(norm) ?? 45;
      const estimatedKcal = Math.round(
        sport.met * safeWeightKg * (durationMinutes / 60)
      );
      rawActions.push({
        id: "voice-workout-1",
        kind: "workout",
        title: sport.title,
        sportTag: sport.sportTag,
        durationMinutes,
        met: sport.met,
        estimatedKcal,
        rpe: sport.met >= 8 ? 8 : 6,
      });
      break;
    }
  }

  // 5. Pilulier / Médicament / Complément
  const medRegex =
    /(?:pris|valide|coche|prise de)\s+(?:mon|ma|mes|le|la|l'|du|de la|des)\s+([a-z0-9 -]{3,42})/gi;
  let medMatch: RegExpExecArray | null;
  const seenMedHints = new Set<string>();
  while ((medMatch = medRegex.exec(norm)) !== null) {
    const candidate = medMatch[1]
      .split(/\b(?:et|avec|ce matin|ce soir|a midi|puis|,)\b/)[0]
      .trim();
    if (
      !candidate ||
      candidate.length < 3 ||
      /^(petit|dejeuner|diner|repas|eau|verre|poids|douche|pause|jeune)/.test(candidate)
    ) {
      continue;
    }
    if (
      /(magnesium|vitamine|creatine|omega|fer\b|zinc|probiotique|collagene|medicament|traitement|comprime|gelule|pilule|pilulier|levothyrox|metformine|statine|insuline)/.test(
        candidate
      )
    ) {
      if (!seenMedHints.has(candidate)) {
        seenMedHints.add(candidate);
        const isSupp =
          /(magnesium|vitamine|creatine|omega|fer\b|zinc|probiotique|collagene)/.test(
            candidate
          );
        rawActions.push({
          id: `voice-med-${seenMedHints.size}`,
          kind: "medication_toggle",
          nameHint: candidate,
          category: isSupp ? "supplement" : "medication",
        });
      }
    }
  }
  if (
    seenMedHints.size === 0 &&
    /(?:plus|et)\s+(?:mon|ma)\s+(magnesium|vitamine d3?|creatine|omega[- ]?3|traitement|medicament)/i.test(
      norm
    )
  ) {
    const m2 = norm.match(
      /(?:plus|et)\s+(?:mon|ma)\s+(magnesium|vitamine d3?|creatine|omega[- ]?3|traitement|medicament)/i
    );
    if (m2?.[1]) {
      const hint = m2[1].trim();
      const isSupp = /(magnesium|vitamine|creatine|omega)/.test(hint);
      rawActions.push({
        id: "voice-med-1",
        kind: "medication_toggle",
        nameHint: hint,
        category: isSupp ? "supplement" : "medication",
      });
    }
  }

  // 6. Jeûne
  if (/\b(journee off|pause jeune|pas de jeune aujourd)\b/.test(norm)) {
    rawActions.push({
      id: "voice-fasting-1",
      kind: "fasting",
      action: "day_off",
    });
  } else if (
    /\b(commence|demarre|lance|debute)\s+(?:mon\s+)?jeune\b/.test(norm)
  ) {
    if (params.isMinor || params.isPregnant) {
      warningsFr.push(
        "Sécurité clinique : le démarrage d'un jeûne est désactivé pour les profils de moins de 18 ans ou pendant la grossesse."
      );
    } else {
      rawActions.push({
        id: "voice-fasting-1",
        kind: "fasting",
        action: "start_fast",
      });
    }
  } else if (
    /\b(arrete|termine|finis|stoppe|coupe)\s+(?:mon\s+)?jeune\b/.test(norm)
  ) {
    rawActions.push({
      id: "voice-fasting-1",
      kind: "fasting",
      action: "end_fast",
    });
  }

  // 7. Repas (segment alimentaire)
  const segments = transcript
    .split(/[.;\n]|\b(?:et j['’]ai|et je|puis j['’]ai)\b/i)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const seg of segments) {
    const segNorm = stripAccentsLower(seg);
    const hasMealCue =
      /\b(mange|petit[- ]?dej|dejeuner|diner|souper|collation|gouter|assiette|bol|sandwich|tartine|salade|oeuf|poulet|saumon|steak|viande|poisson|riz|pates|quinoa|lentilles|brocoli|haricots|pomme|banane|yaourt|skyr|fromage|pain|avoine|flocons|cafe|burger|pizza)\b/.test(
        segNorm
      );
    if (!hasMealCue) continue;

    // Nettoyer la partie non-alimentaire en fin de segment ("... bu 500 ml d'eau et je pèse 81,8 kg")
    let foodText = seg
      .replace(/,?\s*\b(?:et\s+)?(?:j['’]ai\s+)?bu\s+[^,.]+/gi, "")
      .replace(/,?\s*\b(?:et\s+)?(?:je\s+p[eè]se|poids)\s+[^,.]+/gi, "")
      .replace(/,?\s*\b(?:et\s+)?(?:j['’]ai\s+)?fait\s+\d+\s*(?:min|h|pas)\b[^,.]*/gi, "")
      .replace(/,?\s*\b(?:plus|et)\s+(?:j['’]ai\s+pris\s+)?(?:mon|ma)\s+(?:magn[ée]sium|vitamine|cr[ée]atine|om[ée]ga|traitement|m[ée]dicament)\b[^,.]*/gi, "")
      .trim();

    foodText = foodText
      .replace(
        /^(?:ce matin|ce midi|ce soir|au petit[- ]?d[ée]j(?:euner)?|pour le d[ée]jeuner|d[ée]jeuner\s*:?|d[îi]ner\s*:?|j['’]ai mang[ée]|j['’]ai pris)\s*/i,
        ""
      )
      .trim();

    if (foodText.length < 3) {
      foodText = seg.trim();
    }

    const mealType = inferMealTypeFromText(segNorm);
    const analyzed = analyzeMealDeterministically({
      userNotes: foodText,
      mealType,
      plateDiameterCm: 26,
      portionEatenPct: 100,
    });
    rawActions.push({
      id: `voice-meal-${rawActions.length + 1}`,
      kind: "meal",
      mealType,
      description: foodText.slice(0, 220),
      dishTitle: analyzed.dishTitle,
      estimatedKcal: analyzed.caloriesCentral,
      proteinG: analyzed.macros.proteinG,
      carbsG: analyzed.macros.carbsG,
      fatG: analyzed.macros.fatG,
      fiberG: analyzed.macros.fiberG,
      sodiumMg: analyzed.macros.sodiumMg,
    });
    break;
  }

  const sanitized = sanitizeVoiceAutofillActions(rawActions, {
    weightKg: safeWeightKg,
    isMinor: params.isMinor,
    isPregnant: params.isPregnant,
  });

  const combinedWarnings = [...warningsFr, ...sanitized.warningsFr];
  const summaryFr =
    sanitized.actions.length > 0
      ? `${sanitized.actions.length} élément${sanitized.actions.length > 1 ? "s" : ""} détecté${sanitized.actions.length > 1 ? "s" : ""} et prêt${sanitized.actions.length > 1 ? "s" : ""} à enregistrer.`
      : "Aucune donnée FolloWeight claire détectée. Précisez par exemple un repas, un volume d'eau, un poids, une séance ou une prise de pilulier.";

  return {
    transcript,
    summaryFr,
    actions: sanitized.actions,
    provider: "deterministic-voice-autofill",
    ...(combinedWarnings.length > 0 ? { warningsFr: combinedWarnings } : {}),
  };
}

/**
 * Rapprochement 100 % local avec le pilulier de l'appareil (aucune liste médicale envoyée au cloud).
 */
export function matchMedicationActionsLocally(
  actions: VoiceAutofillAction[],
  medications: MedicationReminder[]
): VoiceAutofillAction[] {
  return actions.map((action) => {
    if (action.kind !== "medication_toggle") return action;
    const normHint = stripAccentsLower(action.nameHint);
    const matched = medications.find((m) => {
      const normName = stripAccentsLower(m.name);
      return (
        normName.includes(normHint) ||
        normHint.includes(normName) ||
        (normHint.length >= 4 &&
          normName.split(/\s+/).some((tok) => tok.length >= 4 && normHint.includes(tok)))
      );
    });
    if (!matched) return action;
    return {
      ...action,
      matchedMedicationId: matched.id,
      matchedMedicationName: matched.name,
      category: matched.category,
    };
  });
}

export function buildMealEntryFromVoiceAction(
  action: VoiceAutofillMealAction,
  dateKey: string
): MealEntry {
  const base = analyzeMealDeterministically({
    userNotes: action.description,
    mealType: action.mealType,
    plateDiameterCm: 26,
    portionEatenPct: 100,
  });
  const margin = Math.max(30, Math.round(action.estimatedKcal * 0.12));

  return {
    id: `meal-voice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
    dateKey,
    mealType: action.mealType,
    userNotes: action.description,
    plateDiameterCm: 26,
    portionEatenPct: 100,
    dishTitle: action.dishTitle || base.dishTitle,
    summaryFr: `Ajout vocal IA : ${action.description}`,
    confidence: 0.82,
    analysisProvider: "gemini-text",
    caloriesCentral: action.estimatedKcal,
    caloriesMin: Math.max(20, action.estimatedKcal - margin),
    caloriesMax: action.estimatedKcal + margin,
    macros: {
      ...base.macros,
      proteinG: action.proteinG,
      carbsG: action.carbsG,
      fatG: action.fatG,
      fiberG: action.fiberG,
      sodiumMg: action.sodiumMg,
    },
    micronutrients: base.micronutrients,
    novaGroup: base.novaGroup,
    glycemicLoad: base.glycemicLoad,
    satietyScore: base.satietyScore,
    healthScore: base.healthScore,
    items: base.items,
    smartClarifier: base.smartClarifier,
    clinicalSources: base.clinicalSources,
    revisions: [],
  };
}

export function buildWorkoutSessionFromVoiceAction(
  action: VoiceAutofillWorkoutAction,
  dateKey: string
): WorkoutSession {
  const matchedDef = action.sportTag
    ? EXERCISES_COMPENDIUM.find((e) => e.sportTag === action.sportTag)
    : undefined;
  const fallbackCategory: ExerciseCategory = matchedDef?.category ?? "endurance_cardio";
  const overlapPerMin = matchedDef?.stepsPerMinuteOverlap ?? 35;

  return {
    id: `wo-voice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    dateKey,
    exerciseId: matchedDef?.id ?? `voice-${action.sportTag ?? "sport"}`,
    title: action.title,
    category: fallbackCategory,
    durationMinutes: action.durationMinutes,
    met: action.met,
    netCaloriesBurned: action.estimatedKcal,
    estimatedStepsOverlap: Math.round(action.durationMinutes * overlapPerMin),
    rpe: action.rpe ?? 7,
    startedAt: new Date().toISOString(),
    intensityLabel:
      (action.rpe ?? 7) >= 8
        ? "Soutenue"
        : (action.rpe ?? 7) <= 5
          ? "Modérée"
          : "Soutenue",
  };
}
