"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Check,
  CheckCircle2,
  Columns,
  Crown,
  Edit3,
  History,
  PenLine,
  RefreshCw,
  ScanBarcode,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import {
  AnalysisRevision,
  FastingConfig,
  FastingProtocolId,
  MealEntry,
  MealType,
  OilLevel,
  PrimaryGoal,
  SpecialMode,
  SubscriptionState,
} from "@/types/vitalpulse";
import { canRunVisionScan } from "@/lib/billing-bridge";
import { compressImageFile } from "@/lib/native-bridge";
import {
  analyzeMealDeterministically,
  applyOilClarifierDelta,
} from "@/data/ciqual-reference";
import {
  getDefaultActiveMealSlot,
  getFastingMealSlotStatuses,
} from "@/lib/fasting-engine";
import { computeBmrDeficitBreakdown } from "@/lib/metabolic-engine";
import { InfoTip } from "@/components/ui/InfoTip";
import { ImeSafeTextarea } from "@/components/ui/ImeSafeInput";
import { FoodAutocompleteBar } from "@/components/ui/FoodAutocompleteBar";

type ScannerDraftPayload = Omit<MealEntry, "id" | "createdAt" | "dateKey" | "revisions">;

const SCANNER_SLOT_ORDER: ReadonlyArray<{
  key: MealType;
  shortLabel: string;
  label: string;
  placeholder: string;
}> = [
  {
    key: "breakfast",
    shortLabel: "Petit-déj",
    label: "Petit-déjeuner",
    placeholder: "Ex : deux œufs durs et des morceaux de bacon (ou 50g flocons d'avoine, skyr)...",
  },
  {
    key: "lunch",
    shortLabel: "Déjeuner",
    label: "Déjeuner",
    placeholder: "Ex : 1 tartine demi gris et 4 tranches de salami à l'ail (ou 150g poulet, riz basmati)...",
  },
  {
    key: "snack",
    shortLabel: "Collation",
    label: "Collation / Goûter",
    placeholder: "Ex : 1 skyr, 1 pomme et 25 g d'amandes...",
  },
  {
    key: "dinner",
    shortLabel: "Dîner",
    label: "Dîner",
    placeholder: "Ex : pavé de saumon 150 g, pommes de terre vapeur et haricots verts...",
  },
];

interface MealScannerViewProps {
  meals: MealEntry[];
  todayDateKey: string;
  specialMode: SpecialMode;
  primaryGoal?: PrimaryGoal;
  fasting?: FastingConfig;
  preferredFasting?: FastingProtocolId;
  highlightedMealId?: string | null;
  entryMode?: "photo" | "text";
  isDemoProfile?: boolean;
  bmrKcal?: number;
  todayIntakeKcal?: number;
  totalExpenditureKcal?: number;
  subscription: SubscriptionState;
  onRecordVisionScan: () => void;
  onOpenSubscriptionModal: (reason?: string) => void;
  onSaveMeal: (meal: MealEntry) => void;
  onUpdateMeal: (meal: MealEntry) => void;
  onDeleteMeal: (mealId: string) => void;
  onOpenBarcode?: () => void;
}

function generateSampleRasterPlate(kind: "salmon" | "pasta" | "salad"): {
  dataUrl: string;
  notes: string;
  mealType: MealType;
} {
  if (typeof document === "undefined") {
    return { dataUrl: "", notes: "", mealType: "lunch" };
  }
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#172026";
    ctx.fillRect(0, 0, 640, 480);
    ctx.fillStyle = "#e2e8f0";
    ctx.beginPath();
    ctx.arc(320, 240, 178, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 4;
    ctx.stroke();

    if (kind === "salmon") {
      ctx.fillStyle = "#fb7185";
      ctx.fillRect(195, 160, 130, 82);
      ctx.fillStyle = "#fde68a";
      ctx.beginPath();
      ctx.arc(390, 200, 56, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#22c55e";
      ctx.beginPath();
      ctx.arc(310, 315, 58, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === "pasta") {
      ctx.fillStyle = "#fbbf24";
      ctx.beginPath();
      ctx.arc(320, 240, 110, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ef4444";
      ctx.beginPath();
      ctx.arc(320, 225, 52, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#92400e";
      ctx.fillRect(280, 205, 80, 40);
    } else {
      ctx.fillStyle = "#4ade80";
      ctx.beginPath();
      ctx.arc(320, 240, 120, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(250, 185, 55, 42);
      ctx.fillStyle = "#d97706";
      ctx.beginPath();
      ctx.arc(365, 255, 42, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
  if (kind === "salmon") {
    return {
      dataUrl,
      notes: "Pavé de saumon 150g grillé, quinoa 150g, brocoli vapeur, 1 c.à.s d'huile d'olive",
      mealType: "lunch",
    };
  }
  if (kind === "pasta") {
    return {
      dataUrl,
      notes: "Pâtes bolognaise maison 220g, bœuf 120g, parmesan 20g, assiette 26cm",
      mealType: "dinner",
    };
  }
  return {
    dataUrl,
    notes: "Salade pois chiches 150g, feta 40g, demi avocat, tomates cerises, filet d'huile",
    mealType: "lunch",
  };
}

export function MealScannerView({
  meals,
  todayDateKey,
  specialMode,
  primaryGoal = "fat_loss",
  fasting,
  preferredFasting,
  highlightedMealId,
  entryMode = "photo",
  isDemoProfile = false,
  bmrKcal,
  todayIntakeKcal = 0,
  totalExpenditureKcal,
  subscription,
  onRecordVisionScan,
  onOpenSubscriptionModal,
  onSaveMeal,
  onUpdateMeal,
  onDeleteMeal,
  onOpenBarcode,
}: MealScannerViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const visionQuota = useMemo(
    () => canRunVisionScan(subscription, todayDateKey),
    [subscription, todayDateKey]
  );

  const fastingSlotStatuses = useMemo(
    () => getFastingMealSlotStatuses(fasting, preferredFasting),
    [fasting, preferredFasting]
  );

  const todayMealsBySlot = useMemo(() => {
    const grouped: Record<MealType, MealEntry[]> = {
      breakfast: [],
      lunch: [],
      snack: [],
      dinner: [],
    };
    for (const m of meals) {
      if (m.dateKey === todayDateKey && grouped[m.mealType]) {
        grouped[m.mealType].push(m);
      }
    }
    return grouped;
  }, [meals, todayDateKey]);

  const [scannerTab, setScannerTab] = useState<"photo" | "text">(entryMode);
  const [photoDataUrl, setPhotoDataUrl] = useState<string>("");
  const [userNotes, setUserNotes] = useState<string>("");
  const [textNotesBySlot, setTextNotesBySlot] = useState<Record<MealType, string>>({
    breakfast: "",
    lunch: "",
    snack: "",
    dinner: "",
  });
  const [overrideFastedBySlot, setOverrideFastedBySlot] = useState<Record<MealType, boolean>>({
    breakfast: false,
    lunch: false,
    snack: false,
    dinner: false,
  });
  const [mealType, setMealType] = useState<MealType>(() =>
    getDefaultActiveMealSlot(fasting, preferredFasting)
  );
  const [plateDiameterCm, setPlateDiameterCm] = useState<number>(26);
  const [portionEatenPct, setPortionEatenPct] = useState<number>(100);
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [draftResult, setDraftResult] = useState<ScannerDraftPayload | null>(null);
  const [textDraftBySlot, setTextDraftBySlot] = useState<Record<MealType, ScannerDraftPayload | null>>({
    breakfast: null,
    lunch: null,
    snack: null,
    dinner: null,
  });
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const activeDraftResult = scannerTab === "text" ? textDraftBySlot[mealType] : draftResult;
  const activeNotes = scannerTab === "text" ? textNotesBySlot[mealType] : userNotes;

  function setActiveDraft(next: ScannerDraftPayload | null, targetSlot: MealType = mealType) {
    if (scannerTab === "text") {
      setTextDraftBySlot((prev) => ({ ...prev, [targetSlot]: next }));
    } else {
      setDraftResult(next);
    }
  }

  // Historique, révision & comparateur
  const [selectedMeal, setSelectedMeal] = useState<MealEntry | null>(null);
  const [editNotes, setEditNotes] = useState("");
  const [showSamples, setShowSamples] = useState(false);
  const [showPhotoOptions, setShowPhotoOptions] = useState(false);
  const [showResultDetails, setShowResultDetails] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [reanalyzing, setReanalyzing] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [itemGramDrafts, setItemGramDrafts] = useState<Record<number, string>>({});
  const hasDraftResult = activeDraftResult !== null;
  const draftDishTitle = activeDraftResult?.dishTitle ?? "";

  useEffect(() => {
    setScannerTab(entryMode);
    if (entryMode === "text") {
      setMealType((cur) => {
        if (
          fastingSlotStatuses[cur].isFastedSlot &&
          !textNotesBySlot[cur].trim() &&
          todayMealsBySlot[cur].length === 0 &&
          !overrideFastedBySlot[cur]
        ) {
          return getDefaultActiveMealSlot(fasting, preferredFasting);
        }
        return cur;
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entryMode]);

  useEffect(() => {
    setItemGramDrafts({});
  }, [hasDraftResult, draftDishTitle]);

  useEffect(() => {
    if (highlightedMealId) {
      const found = meals.find((m) => m.id === highlightedMealId);
      if (found) {
        setSelectedMeal(found);
        setEditNotes(found.userNotes || "");
      }
    }
  }, [highlightedMealId, meals]);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    const compressed = await compressImageFile(file, 1080);
    setPhotoDataUrl(compressed);
  }

  async function runAnalysis(
    overrideOil?: OilLevel,
    notesOverride?: string,
    targetSlotOverride?: MealType
  ): Promise<ScannerDraftPayload | null> {
    const targetSlot = targetSlotOverride ?? mealType;
    const rawSlotNotes =
      scannerTab === "text" ? textNotesBySlot[targetSlot] : userNotes;
    const activeText = (notesOverride ?? rawSlotNotes).trim();
    const effectivePhoto = scannerTab === "photo" ? photoDataUrl : "";
    if (!effectivePhoto && !activeText) {
      setErrorMsg(
        scannerTab === "text"
          ? "Décrivez ce que vous avez mangé (ex : 1 tartine demi gris et 4 tranches de salami à l'ail)."
          : "Ajoutez une photo de votre plat ou décrivez-le dans la zone de texte en dessous."
      );
      return null;
    }
    const hasPhoto = Boolean(effectivePhoto);
    if (hasPhoto && !visionQuota.allowed) {
      onOpenSubscriptionModal(
        visionQuota.isPlus
          ? "Limite quotidienne de sécurité atteinte pour aujourd'hui."
          : "Vos 5 scans photo IA de découverte ont été utilisés ! Activez vos 7 jours d'essai gratuit FolloWeight Plus (FW+) pour scanner vos assiettes, votre frigo et vos codes-barres en caméra (jusqu'à 80 analyses IA/j partagées) — la saisie manuelle code EAN et la saisie par écrit restent 100 % gratuites et sans pub."
      );
      return null;
    }
    setAnalyzing(true);
    setErrorMsg(null);
    setSavedToast(null);
    try {
      const res = await fetch("/api/analyze-meal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entryMode: hasPhoto ? "photo" : "text",
          imageBase64: effectivePhoto || undefined,
          userNotes: activeText,
          plateDiameterCm,
          portionEatenPct,
          mealType: targetSlot,
          specialMode,
          primaryGoal,
          oilLevel: overrideOil,
          allowVisionAi: hasPhoto ? visionQuota.allowed : false,
          licenseToken: subscription.licenseToken,
        }),
      });
      if (!res.ok) throw new Error("Erreur d'analyse serveur");
      const json = await res.json();
      if (
        hasPhoto &&
        (json.analysisProvider === "gemini-vision" ||
          json.analysisProvider === "openai-vision")
      ) {
        onRecordVisionScan();
      }
      const nextDraft: ScannerDraftPayload = {
        mealType: targetSlot,
        photoDataUrl: effectivePhoto || undefined,
        userNotes: activeText,
        plateDiameterCm,
        portionEatenPct,
        ...json,
      };
      if (hasPhoto) {
        setDraftResult(nextDraft);
      } else {
        setTextDraftBySlot((prev) => ({ ...prev, [targetSlot]: nextDraft }));
      }
      return nextDraft;
    } catch (err) {
      if (!hasPhoto) {
        const local = analyzeMealDeterministically({
          userNotes: activeText,
          mealType: targetSlot,
          plateDiameterCm,
          portionEatenPct,
          oilLevel: overrideOil,
        });
        const nextDraft: ScannerDraftPayload = {
          mealType: targetSlot,
          userNotes: activeText,
          plateDiameterCm,
          portionEatenPct,
          ...local,
        };
        setTextDraftBySlot((prev) => ({ ...prev, [targetSlot]: nextDraft }));
        return nextDraft;
      }
      setErrorMsg(err instanceof Error ? err.message : "Analyse impossible.");
      return null;
    } finally {
      setAnalyzing(false);
    }
  }

  function commitMealDraft(draftToSave: ScannerDraftPayload) {
    const nowIso = new Date().toISOString();
    const newMeal: MealEntry = {
      id: `meal-${Date.now()}`,
      createdAt: nowIso,
      dateKey: todayDateKey,
      ...draftToSave,
      revisions: [
        {
          revisionId: `rev-${Date.now()}`,
          createdAt: nowIso,
          userNotes: draftToSave.userNotes,
          plateDiameterCm: draftToSave.plateDiameterCm,
          portionEatenPct: draftToSave.portionEatenPct,
          oilLevel: draftToSave.smartClarifier.oilLevel,
          caloriesCentral: draftToSave.caloriesCentral,
          caloriesMin: draftToSave.caloriesMin,
          caloriesMax: draftToSave.caloriesMax,
          macros: draftToSave.macros,
          summaryFr: draftToSave.summaryFr,
        },
      ],
    };
    onSaveMeal(newMeal);
    const slotLabel =
      SCANNER_SLOT_ORDER.find((s) => s.key === draftToSave.mealType)?.label ??
      draftToSave.mealType;
    setSavedToast(
      `✓ Enregistré dans ${slotLabel} : "${newMeal.dishTitle}" (~${newMeal.caloriesCentral} kcal) !`
    );
    if (scannerTab === "text") {
      setTextDraftBySlot((prev) => ({ ...prev, [draftToSave.mealType]: null }));
      setTextNotesBySlot((prev) => ({ ...prev, [draftToSave.mealType]: "" }));
    } else {
      setDraftResult(null);
      setPhotoDataUrl("");
      setUserNotes("");
    }
    setTimeout(() => setSavedToast(null), 4500);
  }

  async function saveWrittenSlotDirectly() {
    const targetSlot = mealType;
    const notes = textNotesBySlot[targetSlot].trim();
    if (!notes) {
      setErrorMsg("Écrivez ce que vous avez mangé avant d'enregistrer ce repas.");
      return;
    }
    const existing = textDraftBySlot[targetSlot];
    if (existing && existing.userNotes.trim() === notes) {
      commitMealDraft(existing);
      return;
    }
    const computed = await runAnalysis(undefined, notes, targetSlot);
    if (computed) {
      commitMealDraft(computed);
    }
  }

  function applyQuickOilAdjustment(newLevel: OilLevel) {
    if (!activeDraftResult) return;
    const oldDelta = activeDraftResult.smartClarifier.appliedOilDeltaKcal || 0;
    const newDelta = Math.round(applyOilClarifierDelta(newLevel) * (portionEatenPct / 100));
    const diffKcal = newDelta - oldDelta;
    const diffFatG = +(diffKcal / 9).toFixed(1);
    setActiveDraft({
      ...activeDraftResult,
      caloriesCentral: Math.max(20, activeDraftResult.caloriesCentral + diffKcal),
      caloriesMin: Math.max(10, activeDraftResult.caloriesMin + diffKcal),
      caloriesMax: Math.max(30, activeDraftResult.caloriesMax + diffKcal),
      macros: {
        ...activeDraftResult.macros,
        fatG: Math.max(0, +(activeDraftResult.macros.fatG + diffFatG).toFixed(1)),
      },
      smartClarifier: {
        ...activeDraftResult.smartClarifier,
        oilLevel: newLevel,
        appliedOilDeltaKcal: newDelta,
      },
    });
  }

  function updateDraftItemGrams(idx: number, newGrams: number) {
    if (!activeDraftResult || !activeDraftResult.items[idx]) return;
    const target = activeDraftResult.items[idx];
    const ratio = newGrams / Math.max(1, target.grams);
    const updatedItems = activeDraftResult.items.map((it, i) =>
      i !== idx
        ? it
        : {
            ...it,
            grams: newGrams,
            kcal: Math.round(it.kcal * ratio),
            proteinG: +(it.proteinG * ratio).toFixed(1),
            carbsG: +(it.carbsG * ratio).toFixed(1),
            fatG: +(it.fatG * ratio).toFixed(1),
            fiberG: +(it.fiberG * ratio).toFixed(1),
            sodiumMg: Math.round(it.sodiumMg * ratio),
          }
    );
    const deltaKcal = updatedItems[idx].kcal - target.kcal;
    const deltaP = updatedItems[idx].proteinG - target.proteinG;
    const deltaC = updatedItems[idx].carbsG - target.carbsG;
    const deltaF = updatedItems[idx].fatG - target.fatG;
    const deltaFib = updatedItems[idx].fiberG - target.fiberG;
    const deltaSod = updatedItems[idx].sodiumMg - target.sodiumMg;

    setActiveDraft({
      ...activeDraftResult,
      items: updatedItems,
      caloriesCentral: Math.max(10, activeDraftResult.caloriesCentral + deltaKcal),
      caloriesMin: Math.max(10, activeDraftResult.caloriesMin + deltaKcal),
      caloriesMax: Math.max(20, activeDraftResult.caloriesMax + deltaKcal),
      macros: {
        ...activeDraftResult.macros,
        proteinG: Math.max(0, +(activeDraftResult.macros.proteinG + deltaP).toFixed(1)),
        carbsG: Math.max(0, +(activeDraftResult.macros.carbsG + deltaC).toFixed(1)),
        fatG: Math.max(0, +(activeDraftResult.macros.fatG + deltaF).toFixed(1)),
        fiberG: Math.max(0, +(activeDraftResult.macros.fiberG + deltaFib).toFixed(1)),
        sodiumMg: Math.max(0, activeDraftResult.macros.sodiumMg + deltaSod),
      },
    });
  }

  function saveDraftToJournal() {
    if (!activeDraftResult) return;
    commitMealDraft(activeDraftResult);
  }

  async function handleReanalyzeSavedMeal() {
    if (!selectedMeal) return;
    const hasSavedPhoto = Boolean(selectedMeal.photoDataUrl);
    if (hasSavedPhoto && !visionQuota.allowed) {
      onOpenSubscriptionModal(
        visionQuota.isPlus
          ? "Limite quotidienne de sécurité atteinte pour aujourd'hui."
          : "Vos 5 scans photo IA de découverte ont été utilisés ! Activez vos 7 jours d'essai gratuit FolloWeight Plus (FW+) pour ré-analyser vos photos (jusqu'à 80 analyses IA/j partagées) — vous pouvez aussi modifier vos notes texte sans photo."
      );
      return;
    }
    setReanalyzing(true);
    try {
      const res = await fetch("/api/analyze-meal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: selectedMeal.photoDataUrl || undefined,
          userNotes: editNotes,
          plateDiameterCm: selectedMeal.plateDiameterCm,
          portionEatenPct: selectedMeal.portionEatenPct,
          mealType: selectedMeal.mealType,
          specialMode,
          allowVisionAi: hasSavedPhoto ? visionQuota.allowed : visionQuota.isPlus,
          licenseToken: subscription.licenseToken,
        }),
      });
      if (!res.ok) return;
      const json = await res.json();
      if (
        hasSavedPhoto &&
        (json.analysisProvider === "gemini-vision" ||
          json.analysisProvider === "openai-vision")
      ) {
        onRecordVisionScan();
      }
      const newRev: AnalysisRevision = {
        revisionId: `rev-${Date.now()}`,
        createdAt: new Date().toISOString(),
        userNotes: editNotes,
        plateDiameterCm: selectedMeal.plateDiameterCm,
        portionEatenPct: selectedMeal.portionEatenPct,
        oilLevel: json.smartClarifier?.oilLevel || "light_1tbsp",
        caloriesCentral: json.caloriesCentral,
        caloriesMin: json.caloriesMin,
        caloriesMax: json.caloriesMax,
        macros: json.macros,
        summaryFr: json.summaryFr,
      };
      const updated: MealEntry = {
        ...selectedMeal,
        ...json,
        userNotes: editNotes,
        revisions: [...(selectedMeal.revisions || []), newRev],
      };
      onUpdateMeal(updated);
      setSelectedMeal(updated);
    } finally {
      setReanalyzing(false);
    }
  }

  function toggleCompare(id: string) {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  }

  const comparedMeals = compareIds
    .map((id) => meals.find((m) => m.id === id))
    .filter((x): x is MealEntry => Boolean(x));

  const photoMeals = meals.filter((m) => m.photoDataUrl || m.items.length > 0 || !m.id.includes("summary"));

  return (
    <div className="space-y-6">
      {/* Zone Capture Photo + Précisions lean */}
      <div className="vp-card-accent p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg sm:text-xl font-extrabold text-white flex items-center gap-2">
            {scannerTab === "text" ? (
              <PenLine className="w-5 h-5 text-emerald-400" />
            ) : (
              <Camera className="w-5 h-5 text-emerald-400" />
            )}
            {scannerTab === "text" ? "Repas par écrit" : "Photo du plat"}
          </h2>

          <div className="flex shrink-0 items-center gap-1.5">
            {scannerTab === "photo" && (
              <button
                type="button"
                onClick={() => onOpenSubscriptionModal()}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                  visionQuota.isPlus
                    ? "border-amber-400/40 bg-amber-500/15 text-amber-200"
                    : visionQuota.allowed
                      ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                      : "border-rose-400/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
                }`}
              >
                {visionQuota.isPlus ? (
                  <>
                    <Crown className="w-3.5 h-3.5" />
                    FW+
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    {visionQuota.remaining}/{visionQuota.limit} scans
                  </>
                )}
              </button>
            )}
            {isDemoProfile && (
              <button
                type="button"
                onClick={() => setShowSamples((v) => !v)}
                className="px-2.5 py-1 rounded-full bg-slate-900/90 border border-slate-700 text-[11px] text-slate-300 hover:border-emerald-400/50"
              >
                {showSamples ? "Masquer ▲" : "Exemples ▾"}
              </button>
            )}
          </div>
        </div>

        {/* Onglets Desktop uniquement (sur mobile, Segmented Sub-Nav unique en haut dans page.tsx) */}
        <div className="hidden lg:grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-500/25 bg-slate-900/75 p-1.5 text-xs font-extrabold">
          <button
            type="button"
            onClick={() => {
              setScannerTab("photo");
              setErrorMsg(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 px-2 transition ${
              scannerTab === "photo"
                ? "bg-emerald-500 text-slate-950"
                : "text-slate-300 hover:text-white"
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span className="truncate">Photo plat</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setScannerTab("text");
              setErrorMsg(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 px-2 transition ${
              scannerTab === "text"
                ? "bg-emerald-500 text-slate-950"
                : "text-slate-300 hover:text-white"
            }`}
          >
            <PenLine className="w-3.5 h-3.5" />
            <span className="truncate">Écrit (Gratuit)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (onOpenBarcode) onOpenBarcode();
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl py-2 px-2 text-amber-300 hover:bg-amber-500/15 transition"
          >
            <ScanBarcode className="w-3.5 h-3.5" />
            <span className="truncate">Code-barres EAN</span>
          </button>
        </div>

        {scannerTab === "photo" && !visionQuota.isPlus && !visionQuota.allowed && (
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="text-slate-200">
              <strong className="text-emerald-300">
                Pack découverte épuisé ({visionQuota.limit}/{visionQuota.limit} scans photo IA) :
              </strong>{" "}
              débloquez les scans photo &amp; caméra code-barres (jusqu&apos;à 80 analyses IA/j partagées) avec 7 jours gratuits, ou utilisez la saisie manuelle code EAN et la saisie texte gratuites sans pub.
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onOpenSubscriptionModal(
                    "Vos 5 scans photo IA de découverte ont été utilisés ! Activez vos 7 jours d'essai gratuit FolloWeight Plus (FW+) pour scanner vos assiettes, votre frigo et vos codes-barres en caméra (jusqu'à 80 analyses IA/j partagées) — la saisie manuelle code EAN et la saisie texte restent 100 % gratuites et sans pub."
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Essayer FW+ 7 jours gratuits (Scans &amp; Caméra EAN)
              </button>
              {onOpenBarcode && (
                <button
                  type="button"
                  onClick={onOpenBarcode}
                  className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
                >
                  Saisie code EAN gratuite
                </button>
              )}
            </div>
          </div>
        )}

        {showSamples && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {(["salmon", "pasta", "salad"] as const).map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  const s = generateSampleRasterPlate(sample);
                  setPhotoDataUrl(s.dataUrl);
                  setUserNotes(s.notes);
                  setMealType(s.mealType);
                  setDraftResult(null);
                  setShowSamples(false);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-slate-700 hover:border-emerald-400/60 text-[11px] text-slate-200 transition"
              >
                Essai {sample === "salmon" ? "Saumon" : sample === "pasta" ? "Pâtes" : "Bowl"}
              </button>
            ))}
          </div>
        )}

        {/* Inputs caméra / galerie */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleFileSelect}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileSelect}
        />

        {scannerTab === "photo" && (
          <div className="rounded-2xl border border-dashed border-emerald-400/35 bg-slate-950/60 p-4 flex flex-col items-center justify-center gap-2.5">
            {photoDataUrl ? (
              <div className="w-full max-w-md space-y-2.5">
                <img
                  src={photoDataUrl}
                  alt="Aperçu du plat à analyser"
                  className="w-full max-h-60 object-cover rounded-xl border border-slate-700"
                />
                <div className="flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="px-3.5 py-1.5 rounded-xl bg-slate-800 text-xs font-bold text-white"
                  >
                    Reprendre
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhotoDataUrl("")}
                    className="px-3.5 py-1.5 rounded-xl bg-slate-900 text-xs font-semibold text-slate-400"
                  >
                    Retirer
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex w-full max-w-sm flex-col items-center gap-2.5 py-2">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex w-full items-center justify-center gap-2.5 px-5 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm shadow-sm transition"
                >
                  <Camera className="w-5 h-5" />
                  Prendre une photo
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white underline-offset-4 hover:underline transition"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Importer depuis la galerie
                </button>
              </div>
            )}
          </div>
        )}

        {scannerTab === "text" ? (() => {
          const activeSlotSpec =
            SCANNER_SLOT_ORDER.find((s) => s.key === mealType) ?? SCANNER_SLOT_ORDER[1];
          const activeFastingStatus = fastingSlotStatuses[mealType];
          const activeSlotMeals = todayMealsBySlot[mealType];
          const isSlotBlockedByFast =
            activeFastingStatus.isFastedSlot &&
            activeSlotMeals.length === 0 &&
            !overrideFastedBySlot[mealType];
          const fastedSlotsList = SCANNER_SLOT_ORDER.filter(
            (s) => fastingSlotStatuses[s.key].isFastedSlot
          );

          return (
            <div className="space-y-3">
              {fastedSlotsList.length > 0 && (
                <p className="rounded-xl border border-violet-400/25 bg-violet-500/10 px-3 py-1.5 text-[11px] text-violet-200">
                  Jeûne {fastedSlotsList[0] ? fastingSlotStatuses[fastedSlotsList[0].key].protocolBadge : ""} :{" "}
                  <strong>{fastedSlotsList.map((s) => s.shortLabel).join(", ")}</strong> en Néant (0 kcal).
                </p>
              )}

              <div className="grid grid-cols-4 gap-2">
                {SCANNER_SLOT_ORDER.map((slot) => {
                  const slotStatus = fastingSlotStatuses[slot.key];
                  const slotSavedMeals = todayMealsBySlot[slot.key];
                  const slotKcal = slotSavedMeals.reduce(
                    (sum, m) => sum + Math.round(m.caloriesCentral),
                    0
                  );
                  const slotHasDraft = textNotesBySlot[slot.key].trim().length > 0;
                  const slotIsFasted =
                    slotStatus.isFastedSlot &&
                    slotSavedMeals.length === 0 &&
                    !overrideFastedBySlot[slot.key];
                  const isSelected = mealType === slot.key;

                  const subLabel =
                    slotSavedMeals.length > 0
                      ? `${slotKcal} kcal`
                      : slotIsFasted
                        ? "Néant (0)"
                        : slotHasDraft
                          ? "Brouillon…"
                          : "À saisir";

                  return (
                    <button
                      key={slot.key}
                      type="button"
                      onClick={() => {
                        setMealType(slot.key);
                        setErrorMsg(null);
                      }}
                      className={`flex flex-col items-center justify-center rounded-xl py-2 px-1.5 text-center transition ${
                        isSelected
                          ? "bg-emerald-500 text-slate-950 shadow-sm"
                          : slotIsFasted
                            ? "border border-violet-400/35 bg-violet-500/10 text-violet-200 hover:border-violet-400"
                            : slotSavedMeals.length > 0
                              ? "border border-emerald-400/40 bg-emerald-500/10 text-emerald-200 hover:border-emerald-400"
                              : "border border-slate-700 bg-slate-900/75 text-slate-300 hover:border-slate-500"
                      }`}
                    >
                      <span className="text-xs font-extrabold">{slot.shortLabel}</span>
                      <span
                        className={`text-[10px] font-bold mt-0.5 tabular-nums ${
                          isSelected
                            ? "text-slate-900"
                            : slotIsFasted
                              ? "text-violet-300"
                              : slotSavedMeals.length > 0
                                ? "text-emerald-300"
                                : slotHasDraft
                                  ? "text-amber-300"
                                  : "text-slate-400"
                        }`}
                      >
                        {subLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              {activeSlotMeals.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-emerald-400/30 bg-slate-950/75 p-3">
                  <div className="flex items-center justify-between text-xs font-bold text-emerald-300">
                    <span>Déjà enregistré ({activeSlotSpec.shortLabel})</span>
                    <span className="tabular-nums">
                      {activeSlotMeals.reduce((s, m) => s + Math.round(m.caloriesCentral), 0)} kcal
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {activeSlotMeals.map((meal) => (
                      <div
                        key={meal.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-white">
                            {meal.userNotes?.trim() || meal.dishTitle}
                          </p>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            {meal.caloriesCentral} kcal · P {meal.macros.proteinG}g · G {meal.macros.carbsG}g · L {meal.macros.fatG}g
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Supprimer ${meal.dishTitle}`}
                          onClick={() => onDeleteMeal(meal.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 transition shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {isSlotBlockedByFast ? (
                <div className="space-y-2 rounded-2xl border border-violet-400/35 bg-slate-950/85 p-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-extrabold text-white">
                      {activeSlotSpec.label} : Néant (0 kcal)
                    </p>
                    <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-bold text-violet-200">
                      {activeFastingStatus.pillBadgeFr ?? "Jeûne"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setOverrideFastedBySlot((prev) => ({ ...prev, [mealType]: true }))
                    }
                    className="rounded-xl border border-slate-600/70 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-emerald-400"
                  >
                    J&apos;ai mangé sur ce créneau
                  </button>
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="meal-user-notes"
                        className="block text-xs font-semibold text-emerald-300"
                      >
                        {activeSlotSpec.label}
                      </label>
                      {activeNotes.trim().length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setTextNotesBySlot((prev) => ({ ...prev, [mealType]: "" }));
                            setTextDraftBySlot((prev) => ({ ...prev, [mealType]: null }));
                            setErrorMsg(null);
                          }}
                          className="text-[11px] font-semibold text-slate-400 hover:text-rose-300"
                        >
                          Effacer
                        </button>
                      )}
                    </div>
                    <ImeSafeTextarea
                      id="meal-user-notes"
                      rows={3}
                      value={activeNotes}
                      onValueChange={(val) => {
                        setTextNotesBySlot((prev) => ({ ...prev, [mealType]: val }));
                        setTextDraftBySlot((prev) => {
                          const existing = prev[mealType];
                          if (existing && existing.userNotes.trim() !== val.trim()) {
                            return { ...prev, [mealType]: null };
                          }
                          return prev;
                        });
                      }}
                      placeholder={activeSlotSpec.placeholder}
                      className="w-full rounded-xl bg-slate-950/90 border border-slate-700 focus:border-emerald-400 outline-none p-3 text-sm text-white placeholder:text-slate-500"
                    />
                    <FoodAutocompleteBar
                      draft={activeNotes}
                      mealType={mealType}
                      onPickText={(val) => {
                        setTextNotesBySlot((prev) => ({ ...prev, [mealType]: val }));
                        setTextDraftBySlot((prev) => ({ ...prev, [mealType]: null }));
                      }}
                    />
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-slate-300 font-semibold">
                        Portion mangée : <strong className="text-emerald-300">{portionEatenPct} %</strong>
                      </label>
                      <div className="flex items-center gap-1.5">
                        {[50, 75, 100].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => setPortionEatenPct(pct)}
                            className={`rounded-lg px-2 py-1 text-[11px] font-bold tabular-nums transition ${
                              portionEatenPct === pct
                                ? "bg-emerald-500 text-slate-950"
                                : "bg-slate-900 border border-slate-700 text-slate-300"
                            }`}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="range"
                      min={25}
                      max={150}
                      step={5}
                      value={portionEatenPct}
                      onChange={(e) => setPortionEatenPct(Number(e.target.value))}
                      className="w-full accent-emerald-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPhotoOptions((v) => !v)}
                      className="text-[11px] font-semibold text-slate-400 hover:text-white"
                    >
                      {showPhotoOptions ? "− Masquer options" : `+ Options (assiette ${plateDiameterCm} cm)`}
                    </button>
                    {showPhotoOptions && (
                      <div className="pt-1">
                        <label className="text-slate-400 block mb-1">
                          Taille assiette : <strong className="text-white">{plateDiameterCm} cm</strong>
                        </label>
                        <input
                          type="range"
                          min={20}
                          max={32}
                          value={plateDiameterCm}
                          onChange={(e) => setPlateDiameterCm(Number(e.target.value))}
                          className="w-full accent-emerald-400"
                        />
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })() : (
          <div className="space-y-3">
            {/* Portion mangée + Précisions en plus (Lean, sans surcharge) */}
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-200">
                  Portion mangée : <strong className="text-emerald-300 tabular-nums">{portionEatenPct} %</strong>
                </span>
                <div className="flex items-center gap-1.5">
                  {[50, 75, 100].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setPortionEatenPct(pct)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold tabular-nums transition ${
                        portionEatenPct === pct
                          ? "bg-emerald-500 text-slate-950"
                          : "bg-slate-900 border border-slate-700 text-slate-300"
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="range"
                aria-label="Pourcentage du plat mangé"
                min={25}
                max={150}
                step={5}
                value={portionEatenPct}
                onChange={(e) => setPortionEatenPct(Number(e.target.value))}
                className="w-full accent-emerald-400"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="meal-user-notes"
                className="block text-xs font-semibold text-slate-300"
              >
                Précisions (optionnel)
              </label>
              <ImeSafeTextarea
                id="meal-user-notes"
                rows={2}
                value={userNotes}
                onValueChange={setUserNotes}
                placeholder="Huile, sauce, poids exact…"
                className="w-full rounded-xl bg-slate-950/90 border border-slate-700 focus:border-emerald-400 outline-none px-3 py-2.5 text-sm text-white placeholder:text-slate-500"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="grid grid-cols-4 gap-1 rounded-xl border border-slate-700/70 bg-slate-900/75 p-1 flex-1 min-w-[220px]">
                {SCANNER_SLOT_ORDER.map((slot) => (
                  <button
                    key={slot.key}
                    type="button"
                    onClick={() => setMealType(slot.key)}
                    className={`rounded-lg py-1.5 px-1 text-[11px] font-bold transition ${
                      mealType === slot.key
                        ? "bg-emerald-500 text-slate-950"
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    {slot.shortLabel}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setShowPhotoOptions((v) => !v)}
                className="shrink-0 text-[11px] font-semibold text-slate-400 hover:text-white px-2 py-1"
              >
                {showPhotoOptions ? "− Options" : `+ Assiette ${plateDiameterCm} cm`}
              </button>
            </div>

            {showPhotoOptions && (
              <div className="rounded-xl border border-slate-700/60 bg-slate-900/50 p-3 text-xs space-y-2">
                <label className="text-slate-300 block">
                  Taille assiette : <strong className="text-white">{plateDiameterCm} cm</strong>
                </label>
                <input
                  type="range"
                  min={20}
                  max={32}
                  value={plateDiameterCm}
                  onChange={(e) => setPlateDiameterCm(Number(e.target.value))}
                  className="w-full accent-emerald-400"
                />
                {!isDemoProfile && (
                  <button
                    type="button"
                    onClick={() => setShowSamples((v) => !v)}
                    className="text-[11px] font-semibold text-emerald-300 underline"
                  >
                    Tester avec un plat exemple
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-400/40 p-3 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}
        {savedToast && (
          <div className="rounded-xl bg-emerald-500/20 border border-emerald-400/40 p-3 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {savedToast}
          </div>
        )}

        {scannerTab === "text" ? (
          !(
            fastingSlotStatuses[mealType].isFastedSlot &&
            todayMealsBySlot[mealType].length === 0 &&
            !overrideFastedBySlot[mealType]
          ) && (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void saveWrittenSlotDirectly()}
                disabled={analyzing}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm transition disabled:opacity-60"
              >
                <Check className="w-4 h-4" />
                {analyzing
                  ? "Enregistrement..."
                  : `Enregistrer (${SCANNER_SLOT_ORDER.find((s) => s.key === mealType)?.shortLabel ?? mealType})`}
              </button>
              <button
                type="button"
                onClick={() => void runAnalysis()}
                disabled={analyzing}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-emerald-400/50 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 font-bold text-sm transition disabled:opacity-60"
              >
                <Sparkles className={`w-4 h-4 ${analyzing ? "animate-spin" : ""}`} />
                {analyzing ? "Estimation Ciqual gratuite..." : "Estimer avant (Gratuit)"}
              </button>
            </div>
          )
        ) : (
          <button
            type="button"
            onClick={() => void runAnalysis()}
            disabled={analyzing}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm transition disabled:opacity-60"
          >
            <Sparkles className={`w-4 h-4 ${analyzing ? "animate-spin" : ""}`} />
            {analyzing ? "Calcul en cours..." : "Calculer les calories"}
          </button>
        )}
      </div>

      {/* Résultat Lean (essentiel d'abord, détails dépliables) */}
      {activeDraftResult && (
        <div className="vp-card p-4 sm:p-5 space-y-3.5 border-emerald-500/40">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[10px] uppercase tracking-wide text-emerald-300 font-bold">
                {activeDraftResult.analysisProvider === "gemini-vision" ||
                activeDraftResult.analysisProvider === "openai-vision"
                  ? "Vision · Ciqual"
                  : activeDraftResult.analysisProvider === "gemini-text" ||
                      activeDraftResult.analysisProvider === "openai-text"
                    ? "Écrit · Ciqual"
                    : "Ciqual"} · {Math.round(activeDraftResult.confidence * 100)}%
              </span>
              <h3 className="text-lg font-extrabold text-white mt-0.5 truncate">{activeDraftResult.dishTitle}</h3>
              <p className="text-xs text-slate-300 mt-0.5 line-clamp-2">{activeDraftResult.summaryFr}</p>
            </div>
            <div className="text-right shrink-0">
              <div className="text-2xl font-extrabold text-emerald-300 tabular-nums">
                ~{activeDraftResult.caloriesCentral} kcal
              </div>
              <div className="text-[11px] text-slate-400 tabular-nums">
                {activeDraftResult.caloriesMin}–{activeDraftResult.caloriesMax} kcal
              </div>
            </div>
          </div>

          {/* 3 Macros essentielles */}
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-xl bg-slate-900 p-2.5">
              <span className="text-slate-400 block text-[11px]">Protéines</span>
              <strong className="text-sm text-emerald-300 tabular-nums">{activeDraftResult.macros.proteinG} g</strong>
            </div>
            <div className="rounded-xl bg-slate-900 p-2.5">
              <span className="text-slate-400 block text-[11px]">Glucides</span>
              <strong className="text-sm text-sky-300 tabular-nums">{activeDraftResult.macros.carbsG} g</strong>
            </div>
            <div className="rounded-xl bg-slate-900 p-2.5">
              <span className="text-slate-400 block text-[11px]">Lipides</span>
              <strong className="text-sm text-amber-300 tabular-nums">{activeDraftResult.macros.fatG} g</strong>
            </div>
          </div>

          {/* Bouton Enregistrer immédiat + ajustement huile rapide */}
          <button
            type="button"
            onClick={saveDraftToJournal}
            className="inline-flex w-full items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm transition"
          >
            <CheckCircle2 className="w-4 h-4" />
            Enregistrer ({SCANNER_SLOT_ORDER.find((s) => s.key === activeDraftResult.mealType)?.shortLabel ?? activeDraftResult.mealType})
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: "none" as const, label: "Sans ajout" },
                { id: "light_1tbsp" as const, label: "+1 c.à.s huile" },
                { id: "rich_restaurant" as const, label: "+Sauce riche" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => applyQuickOilAdjustment(opt.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                    activeDraftResult.smartClarifier.oilLevel === opt.id
                      ? "bg-emerald-500/25 border border-emerald-400/50 text-emerald-200"
                      : "bg-slate-900 border border-slate-700/70 text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowResultDetails((v) => !v)}
              className="text-[11px] font-bold text-cyan-300 hover:underline"
            >
              {showResultDetails ? "Masquer détails ▲" : "Détails & ingrédients ▾"}
            </button>
          </div>

          {showResultDetails && (
            <div className="space-y-3 border-t border-slate-500/20 pt-3">
              {bmrKcal !== undefined && totalExpenditureKcal !== undefined && (() => {
                const proj = computeBmrDeficitBreakdown({
                  bmrKcal,
                  totalExpenditureKcal,
                  intakeKcal: todayIntakeKcal + activeDraftResult.caloriesCentral,
                });
                return (
                  <div className="rounded-xl border border-violet-400/30 bg-violet-500/10 p-3 text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-violet-200">
                        Impact Métabolisme ({bmrKcal} kcal)
                      </span>
                      <span className="font-extrabold text-cyan-300 tabular-nums">
                        Déficit jour : {proj.netDeficitTotalKcal > 0 ? `+${proj.netDeficitTotalKcal}` : proj.netDeficitTotalKcal} kcal
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300">
                      Total : <strong className="text-white">{todayIntakeKcal + activeDraftResult.caloriesCentral} kcal</strong> · {proj.zoneLabelFr}
                    </p>
                  </div>
                );
              })()}

              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-slate-900 p-2">
                  <span className="text-slate-400 block text-[11px]">Fibres</span>
                  <strong className="text-lime-300">{activeDraftResult.macros.fiberG} g</strong>
                </div>
                <div className="rounded-xl bg-slate-900 p-2">
                  <span className="text-slate-400 block text-[11px]">
                    Sodium <InfoTip term="sodium_oms" />
                  </span>
                  <strong className="text-rose-300">{activeDraftResult.macros.sodiumMg} mg</strong>
                </div>
                <div className="rounded-xl bg-slate-900 p-2">
                  <span className="text-slate-400 block text-[11px]">
                    NOVA <InfoTip term="nova" /> · CG <InfoTip term="glycemic_load" />
                  </span>
                  <strong className="text-white">
                    {activeDraftResult.novaGroup} · {activeDraftResult.glycemicLoad}
                  </strong>
                </div>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-[11px] text-slate-300 bg-slate-900/50 rounded-xl p-2.5">
                <span>Fer : <strong>{activeDraftResult.micronutrients.ironMg} mg</strong></span>
                <span>Magnésium : <strong>{activeDraftResult.micronutrients.magnesiumMg} mg</strong></span>
                <span>Calcium : <strong>{activeDraftResult.micronutrients.calciumMg} mg</strong></span>
                <span>Potassium : <strong>{activeDraftResult.micronutrients.potassiumMg} mg</strong></span>
                <span>Vit. C : <strong>{activeDraftResult.micronutrients.vitCMg} mg</strong></span>
                <span>Vit. D : <strong>{activeDraftResult.micronutrients.vitDUg} µg</strong></span>
              </div>

              {activeDraftResult.items.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-300">
                    Ingrédients (ajustez les grammes si besoin) :
                  </p>
                  {activeDraftResult.items.map((item, idx) => (
                    <div
                      key={`${item.name}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-900/80 px-3 py-2 text-xs"
                    >
                      <span className="text-white font-medium">{item.name}</span>
                      <div className="flex items-center gap-3">
                        <label className="inline-flex items-center gap-1 text-slate-400">
                          <input
                            type="text"
                            inputMode="numeric"
                            value={itemGramDrafts[idx] ?? String(item.grams)}
                            onChange={(e) => {
                              const cleaned = e.target.value.replace(/[^\d]/g, "");
                              setItemGramDrafts((prev) => ({ ...prev, [idx]: cleaned }));
                              if (!cleaned) return;
                              const n = Number.parseInt(cleaned, 10);
                              if (Number.isFinite(n) && n >= 5) {
                                updateDraftItemGrams(idx, Math.min(1500, n));
                              }
                            }}
                            onBlur={() => {
                              const raw = itemGramDrafts[idx];
                              setItemGramDrafts((prev) => {
                                const next = { ...prev };
                                delete next[idx];
                                return next;
                              });
                              if (raw === undefined) return;
                              const n = Number.parseInt(raw, 10);
                              if (!Number.isFinite(n)) return;
                              updateDraftItemGrams(idx, Math.min(1500, Math.max(5, n)));
                            }}
                            className="w-16 rounded bg-slate-950 border border-slate-700 px-2 py-1 text-white text-right tabular-nums"
                          />
                          g
                        </label>
                        <span className="text-emerald-300 font-semibold w-16 text-right tabular-nums">
                          {item.kcal} kcal
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <p className="text-[11px] text-slate-400">
                Satiété <InfoTip term="satiety_score" /> : {activeDraftResult.satietyScore}/100 · Score Santé : {activeDraftResult.healthScore}/100
              </p>
            </div>
          )}
        </div>
      )}

      {/* Comparateur Côte-à-Côte de 2 plats */}
      {comparedMeals.length === 2 && (
        <div className="vp-card p-4 sm:p-5 border-sky-500/40 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Columns className="w-4 h-4 text-sky-400" />
              Comparateur côte à côte de 2 repas
            </h3>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="text-xs text-slate-400 hover:text-white"
            >
              Effacer sélection
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            {comparedMeals.map((m) => (
              <div key={m.id} className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 space-y-2">
                {m.photoDataUrl && (
                  <img
                    src={m.photoDataUrl}
                    alt={m.dishTitle}
                    className="w-full h-32 object-cover rounded-lg"
                  />
                )}
                <div className="font-bold text-sm text-white">{m.dishTitle}</div>
                <div className="grid grid-cols-2 gap-1.5 text-slate-300">
                  <span>Calories : <strong className="text-amber-300">{m.caloriesCentral} kcal</strong></span>
                  <span>Protéines : <strong className="text-emerald-300">{m.macros.proteinG} g</strong></span>
                  <span>Fibres : <strong className="text-lime-300">{m.macros.fiberG} g</strong></span>
                  <span>Sodium : <strong>{m.macros.sodiumMg} mg</strong></span>
                  <span>NOVA : <strong>{m.novaGroup}/4</strong></span>
                  <span>Charge Glyc. : <strong>{m.glycemicLoad}</strong></span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Historique permanent des photos & ré-analyses (repliable pour garder une vue épurée) */}
      <div className="vp-card p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="text-base sm:text-lg font-semibold text-white flex items-center gap-2 text-left"
          >
            <History className="w-5 h-5 text-emerald-400" />
            <span>Historique des plats &amp; saisies écrites ({photoMeals.length})</span>
            <span className="text-xs font-medium text-emerald-300">
              {showHistory || comparedMeals.length > 0 ? "▲ Réduire" : "▾ Déplier"}
            </span>
          </button>
          <span className="text-xs text-slate-400">
            Cochez 2 plats pour les comparer côte à côte
          </span>
        </div>

        {(showHistory || comparedMeals.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {photoMeals.map((meal) => {
            const isComp = compareIds.includes(meal.id);
            return (
              <div
                key={meal.id}
                className={`rounded-xl bg-slate-900/85 border transition overflow-hidden flex flex-col justify-between ${
                  isComp ? "border-sky-400" : "border-slate-800"
                }`}
              >
                <div>
                  {meal.photoDataUrl ? (
                    <img
                      src={meal.photoDataUrl}
                      alt={meal.dishTitle}
                      onClick={() => {
                        setSelectedMeal(meal);
                        setEditNotes(meal.userNotes || "");
                      }}
                      className="w-full h-36 object-cover cursor-pointer"
                    />
                  ) : (
                    <div
                      onClick={() => {
                        setSelectedMeal(meal);
                        setEditNotes(meal.userNotes || "");
                      }}
                      className="flex items-center justify-between px-3 py-2 bg-emerald-500/10 border-b border-emerald-400/20 text-[11px] font-bold text-emerald-300 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1">
                        <PenLine className="w-3.5 h-3.5" />
                        Saisie par écrit (Gratuit)
                      </span>
                      <span>Ciqual</span>
                    </div>
                  )}
                  <div className="p-3 text-xs space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <strong className="text-white text-sm leading-tight">{meal.dishTitle}</strong>
                      <span className="text-emerald-300 font-bold tabular-nums shrink-0">
                        {meal.caloriesCentral} kcal
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">{meal.dateKey}</p>
                    {meal.userNotes && (
                      <p className="text-[11px] text-slate-300 bg-slate-950/70 rounded p-2 line-clamp-2">
                        {meal.userNotes}
                      </p>
                    )}
                    <div className="flex justify-between text-[11px] text-slate-400 pt-1">
                      <span>P {meal.macros.proteinG}g · F {meal.macros.fiberG}g</span>
                      <span>NOVA {meal.novaGroup} · Santé {meal.healthScore}/100</span>
                    </div>
                  </div>
                </div>
                <div className="px-3 pb-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => toggleCompare(meal.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium ${
                      isComp ? "bg-sky-500 text-slate-950" : "bg-slate-800 text-slate-300"
                    }`}
                  >
                    {isComp ? "Sélectionné" : "Comparer"}
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMeal(meal);
                        setEditNotes(meal.userNotes || "");
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-white"
                    >
                      <Edit3 className="w-3 h-3" /> Réviser
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMeal(meal.id)}
                      aria-label="Supprimer repas"
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        )}
      </div>

      {/* Modale d'édition & ré-analyse de photo archivée */}
      {selectedMeal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedMeal(null)}
        >
          <div
            className="vp-card max-w-xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            {selectedMeal.photoDataUrl && (
              <img
                src={selectedMeal.photoDataUrl}
                alt={selectedMeal.dishTitle}
                className="w-full max-h-60 object-cover rounded-xl"
              />
            )}
            <div className="flex justify-between items-start gap-2">
              <div>
                <h4 className="text-lg font-bold text-white">{selectedMeal.dishTitle}</h4>
                <p className="text-xs text-slate-400">{selectedMeal.summaryFr}</p>
              </div>
              <span className="text-lg font-bold text-emerald-300 tabular-nums shrink-0">
                {selectedMeal.caloriesCentral} kcal
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-emerald-300 mb-1">
                Modifier les précisions texte &amp; ré-analyser le plat :
              </label>
              <ImeSafeTextarea
                rows={3}
                value={editNotes}
                onValueChange={setEditNotes}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 p-3 text-xs text-white"
              />
            </div>

            {selectedMeal.revisions?.length > 0 && (
              <div className="text-[11px] text-slate-400 space-y-1">
                <strong className="text-slate-300">Historique des révisions ({selectedMeal.revisions.length}) :</strong>
                {selectedMeal.revisions.map((r, i) => (
                  <div key={r.revisionId} className="bg-slate-900 rounded p-2">
                    #{i + 1} · {r.caloriesCentral} kcal — {r.userNotes || "Sans note"}
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedMeal(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-xs text-slate-200"
              >
                Fermer
              </button>
              <button
                type="button"
                onClick={() => void handleReanalyzeSavedMeal()}
                disabled={reanalyzing}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${reanalyzing ? "animate-spin" : ""}`} />
                {reanalyzing ? "Ré-analyse..." : "Ré-analyser (Nouvelle révision)"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
