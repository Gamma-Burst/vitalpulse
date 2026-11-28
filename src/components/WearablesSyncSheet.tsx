"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bluetooth,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  FileArchive,
  HeartPulse,
  Info,
  Link2,
  Search,
  Sparkles,
  Upload,
  Watch,
} from "lucide-react";
import { DetailSheet } from "@/components/ui/DetailSheet";
import { ImeSafeTextInput } from "@/components/ui/ImeSafeInput";
import { InfoTip } from "@/components/ui/InfoTip";
import { WearableEcosystem, WearableSyncState } from "@/types/vitalpulse";
import {
  associateWatchWithCompanionManager,
  buildIosShortcutSyncUrlTemplate,
  buildUniversalShortcutSyncUrl,
  connectBluetoothHeartRate,
  connectNativeBluetoothDeviceById,
  DiscoveredBleDevice,
  extractAndParseWearableFile,
  isAppleTouchDevice,
  openHealthConnectPermissionsPrompt,
  ParsedWearableSnapshot,
  scanNativeBluetoothDevices,
  searchWearableEcosystems,
  supportsAndroidCompanionDeviceManager,
  supportsAnyBluetooth,
  supportsNativeCapacitorBluetooth,
  supportsNativeHealthConnect,
  supportsWebBluetooth,
  syncHealthConnectToday,
  WEARABLE_ECOSYSTEMS,
} from "@/lib/wearables-bridge";
import {
  compressImageFile,
  detectPlatformCapabilities,
  triggerLightHaptic,
} from "@/lib/native-bridge";

export interface WearablesSyncSheetProps {
  open: boolean;
  onClose: () => void;
  wearable: WearableSyncState;
  onApplySync: (patch: {
    wearable: WearableSyncState;
    stepsToday?: number;
    weightKg?: number;
  }) => void;
}

export function WearablesSyncSheet({
  open,
  onClose,
  wearable,
  onApplySync,
}: WearablesSyncSheetProps) {
  const [appleDevice, setAppleDevice] = useState(false);
  const [bleMode, setBleMode] = useState<
    "native" | "web" | "needs_app_update" | "unsupported"
  >("unsupported");
  const [hcMode, setHcMode] = useState<
    "native" | "needs_app_update" | "unsupported"
  >("unsupported");
  const [companionMode, setCompanionMode] = useState<
    "native" | "needs_app_update" | "unsupported"
  >("unsupported");
  const [busyHc, setBusyHc] = useState(false);
  const [busyCompanion, setBusyCompanion] = useState(false);
  const bleSupported = bleMode === "native" || bleMode === "web";
  const [brandQuery, setBrandQuery] = useState("");
  const [selectedEco, setSelectedEco] = useState<WearableEcosystem>(
    wearable.ecosystem && wearable.ecosystem !== "none"
      ? wearable.ecosystem
      : "samsung_health"
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyImport, setBusyImport] = useState(false);
  const [busyVision, setBusyVision] = useState(false);
  const [copiedShortcut, setCopiedShortcut] = useState(false);

  const [manualSteps, setManualSteps] = useState<string>(
    wearable.syncedStepsToday ? String(wearable.syncedStepsToday) : ""
  );
  const [manualKcal, setManualKcal] = useState<string>(
    wearable.syncedActiveKcalToday ? String(wearable.syncedActiveKcalToday) : ""
  );
  const [manualBpm, setManualBpm] = useState<string>(
    wearable.lastHeartRateBpm ? String(wearable.lastHeartRateBpm) : ""
  );

  const [liveBpm, setLiveBpm] = useState<number | null>(
    wearable.lastHeartRateBpm ?? null
  );
  const [bleDeviceName, setBleDeviceName] = useState<string | null>(null);
  const disconnectRef = useRef<(() => void) | null>(null);
  const [blePickerOpen, setBlePickerOpen] = useState(false);
  const [bleScanning, setBleScanning] = useState(false);
  const [bleConnectingId, setBleConnectingId] = useState<string | null>(null);
  const [bleDevices, setBleDevices] = useState<DiscoveredBleDevice[]>([]);
  const [showUnnamedBle, setShowUnnamedBle] = useState(false);
  const stopBleScanRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    const isApple = isAppleTouchDevice();
    setAppleDevice(isApple);
    const caps = detectPlatformCapabilities();

    if (supportsNativeHealthConnect()) {
      setHcMode("native");
    } else if (caps.isCapacitorNative && caps.isAndroid) {
      setHcMode("needs_app_update");
    } else {
      setHcMode("unsupported");
    }

    if (supportsAndroidCompanionDeviceManager()) {
      setCompanionMode("native");
    } else if (caps.isCapacitorNative && caps.isAndroid) {
      setCompanionMode("needs_app_update");
    } else {
      setCompanionMode("unsupported");
    }

    if (supportsNativeCapacitorBluetooth()) {
      setBleMode("native");
    } else if (supportsWebBluetooth()) {
      setBleMode("web");
    } else if (caps.isCapacitorNative && caps.isAndroid) {
      setBleMode("needs_app_update");
    } else if (supportsAnyBluetooth()) {
      setBleMode("web");
    } else {
      setBleMode("unsupported");
    }

    if (
      isApple &&
      !wearable.lastSyncAt &&
      (!wearable.ecosystem ||
        wearable.ecosystem === "none" ||
        wearable.ecosystem === "samsung_health")
    ) {
      setSelectedEco("apple_watch");
    }
  }, [wearable.ecosystem, wearable.lastSyncAt]);

  useEffect(() => {
    if (!open) {
      void stopBleScanRef.current?.();
      stopBleScanRef.current = null;
      setBleScanning(false);
    }
  }, [open]);

  useEffect(() => {
    return () => {
      void stopBleScanRef.current?.();
      stopBleScanRef.current = null;
      disconnectRef.current?.();
      disconnectRef.current = null;
    };
  }, []);

  const filteredEcosystems = useMemo(
    () => searchWearableEcosystems(brandQuery),
    [brandQuery]
  );

  const activeSpec = useMemo(
    () =>
      WEARABLE_ECOSYSTEMS.find((w) => w.id === selectedEco) ??
      WEARABLE_ECOSYSTEMS[0],
    [selectedEco]
  );

  const shortBrandName = useMemo(
    () => activeSpec.brands[0] || activeSpec.name.split("·")[0].trim(),
    [activeSpec]
  );

  const shortcutTemplateUrl = useMemo(() => {
    const origin =
      typeof window !== "undefined" && window.location.origin.startsWith("http")
        ? window.location.origin
        : "https://followeight.com";
    if (selectedEco === "apple_watch") {
      return buildIosShortcutSyncUrlTemplate(origin);
    }
    return buildUniversalShortcutSyncUrl(origin, shortBrandName);
  }, [selectedEco, shortBrandName]);

  function applyParsedSnapshot(
    parsed: ParsedWearableSnapshot,
    ecoOverride?: WearableEcosystem,
    isHealthConnect = false
  ) {
    const targetEco = ecoOverride ?? selectedEco;
    onApplySync({
      wearable: {
        ecosystem: targetEco,
        deviceName: parsed.sourceLabel,
        lastSyncAt: new Date().toISOString(),
        lastHeartRateBpm: parsed.heartRateBpm ?? wearable.lastHeartRateBpm,
        syncedStepsToday: parsed.steps ?? wearable.syncedStepsToday,
        syncedActiveKcalToday: parsed.activeKcal ?? wearable.syncedActiveKcalToday,
        syncedExerciseMinutesToday:
          parsed.exerciseMinutes ?? wearable.syncedExerciseMinutesToday,
        syncedDistanceKmToday:
          parsed.distanceKm ?? wearable.syncedDistanceKmToday,
        syncedWeightKgToday: parsed.weightKg ?? wearable.syncedWeightKgToday,
        healthConnectLinked: isHealthConnect ? true : wearable.healthConnectLinked,
      },
      stepsToday: parsed.steps,
      weightKg: parsed.weightKg,
    });
    if (parsed.heartRateBpm) setLiveBpm(parsed.heartRateBpm);
    if (parsed.steps) setManualSteps(String(parsed.steps));
    if (parsed.activeKcal) setManualKcal(String(parsed.activeKcal));
    if (parsed.heartRateBpm) setManualBpm(String(parsed.heartRateBpm));

    const parts: string[] = [];
    if (parsed.steps !== undefined) parts.push(`${parsed.steps.toLocaleString("fr-FR")} pas`);
    if (parsed.activeKcal !== undefined) parts.push(`${parsed.activeKcal} kcal actives`);
    if (parsed.distanceKm !== undefined) parts.push(`${parsed.distanceKm.toFixed(1).replace(".", ",")} km`);
    if (parsed.exerciseMinutes !== undefined) parts.push(`${parsed.exerciseMinutes} min entraînement`);
    if (parsed.heartRateBpm !== undefined) parts.push(`${parsed.heartRateBpm} BPM`);
    if (parsed.weightKg !== undefined) parts.push(`${parsed.weightKg} kg`);
    setStatusMsg(`${parsed.sourceLabel} appliqué : ${parts.join(" · ")}`);
  }

  function selectEcosystem(eco: WearableEcosystem) {
    triggerLightHaptic();
    setSelectedEco(eco);
    setErrorMsg(null);
    setCopiedShortcut(false);
    onApplySync({
      wearable: {
        ...wearable,
        ecosystem: eco,
      },
    });
  }

  async function handleHealthConnectSync() {
    triggerLightHaptic();
    setErrorMsg(null);
    setStatusMsg("Connexion à Google Health Connect (pas, calories actives, distance, FC)...");
    setBusyHc(true);
    try {
      const res = await syncHealthConnectToday({ requestPermissions: true });
      if (!res.available || !res.authorized) {
        setStatusMsg(null);
        setErrorMsg(
          res.messageFr || "Google Health Connect n'est pas disponible."
        );
        return;
      }
      if (!res.snapshot) {
        onApplySync({
          wearable: {
            ...wearable,
            healthConnectLinked: true,
            deviceName: wearable.deviceName || "Health Connect · Auto",
            lastSyncAt: new Date().toISOString(),
          },
        });
        setStatusMsg(res.messageFr);
        return;
      }
      applyParsedSnapshot(res.snapshot, selectedEco, true);
    } catch (err) {
      setStatusMsg(null);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Impossible de synchroniser Health Connect."
      );
    } finally {
      setBusyHc(false);
    }
  }

  function handleBleConnectionSuccess(conn: {
    deviceName: string;
    hasHeartRateStream: boolean;
    batteryLevel?: number;
    infoMessageFr?: string;
    ecosystem?: WearableEcosystem;
    disconnect: () => void;
  }) {
    const targetEco =
      conn.ecosystem ?? (selectedEco === "none" ? "ble_hr" : selectedEco);
    if (conn.ecosystem) {
      setSelectedEco(conn.ecosystem);
    }
    disconnectRef.current?.();
    disconnectRef.current = conn.disconnect;
    setBleDeviceName(conn.deviceName);
    onApplySync({
      wearable: {
        ...wearable,
        ecosystem: targetEco,
        deviceName: conn.deviceName,
        lastSyncAt: new Date().toISOString(),
      },
    });
    const batteryPart =
      conn.batteryLevel !== undefined ? ` (batterie ${conn.batteryLevel}%)` : "";
    if (conn.hasHeartRateStream) {
      setStatusMsg(
        `Connecté à ${conn.deviceName}${batteryPart} · lecture BPM en direct activée.`
      );
    } else {
      setStatusMsg(
        conn.infoMessageFr ||
          `Appareil « ${conn.deviceName} » connecté en Bluetooth${batteryPart}.`
      );
    }
  }

  async function handleAssociateCompanionWatch() {
    triggerLightHaptic();
    setErrorMsg(null);
    setStatusMsg("Ouverture du sélecteur système Android (CompanionDeviceManager)...");
    setBusyCompanion(true);
    try {
      const targetFallbackEco = selectedEco === "none" ? "ble_hr" : selectedEco;
      const conn = await associateWatchWithCompanionManager((bpm, deviceName) => {
        setLiveBpm(bpm);
        setBleDeviceName(deviceName);
        onApplySync({
          wearable: {
            ...wearable,
            ecosystem: wearable.ecosystem !== "none" ? wearable.ecosystem : targetFallbackEco,
            deviceName,
            lastHeartRateBpm: bpm,
            lastSyncAt: new Date().toISOString(),
          },
        });
      });
      handleBleConnectionSuccess(conn);
    } catch (err) {
      setStatusMsg(null);
      setErrorMsg(
        err instanceof Error ? err.message : "Association Android annulée."
      );
    } finally {
      setBusyCompanion(false);
    }
  }

  async function handleStartNativeBleScan() {
    setErrorMsg(null);
    setBlePickerOpen(true);
    setBleScanning(true);
    setShowUnnamedBle(false);
    await stopBleScanRef.current?.();
    try {
      const scan = await scanNativeBluetoothDevices(
        (list) => setBleDevices(list),
        7000
      );
      stopBleScanRef.current = async () => {
        await scan.stop();
        setBleScanning(false);
      };
      window.setTimeout(() => {
        setBleScanning(false);
      }, 7200);
    } catch (err) {
      setBleScanning(false);
      setErrorMsg(err instanceof Error ? err.message : "Scan Bluetooth annulé.");
    }
  }

  async function handleSelectNativeBleDevice(dev: DiscoveredBleDevice) {
    setErrorMsg(null);
    setBleConnectingId(dev.deviceId);
    await stopBleScanRef.current?.();
    stopBleScanRef.current = null;
    setBleScanning(false);
    try {
      const targetEco =
        dev.ecosystem ?? (selectedEco === "none" ? "ble_hr" : selectedEco);
      if (dev.ecosystem) {
        setSelectedEco(dev.ecosystem);
      }
      const conn = await connectNativeBluetoothDeviceById(
        dev.deviceId,
        dev.name,
        (bpm, deviceName) => {
          setLiveBpm(bpm);
          setBleDeviceName(deviceName);
          onApplySync({
            wearable: {
              ...wearable,
              ecosystem: targetEco,
              deviceName,
              lastHeartRateBpm: bpm,
              lastSyncAt: new Date().toISOString(),
            },
          });
        }
      );
      setBlePickerOpen(false);
      handleBleConnectionSuccess(conn);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : `Impossible de connecter « ${dev.name} ». Vérifiez qu'il est proche et allumé.`
      );
    } finally {
      setBleConnectingId(null);
    }
  }

  async function handleConnectBle() {
    if (bleMode === "native") {
      await handleStartNativeBleScan();
      return;
    }

    setErrorMsg(null);
    setStatusMsg(
      "Recherche de montres, bracelets ou ceintures Bluetooth à proximité..."
    );
    try {
      const targetEco = selectedEco === "none" ? "ble_hr" : selectedEco;
      const conn = await connectBluetoothHeartRate((bpm, deviceName) => {
        setLiveBpm(bpm);
        setBleDeviceName(deviceName);
        onApplySync({
          wearable: {
            ...wearable,
            ecosystem: targetEco,
            deviceName,
            lastHeartRateBpm: bpm,
            lastSyncAt: new Date().toISOString(),
          },
        });
      });
      handleBleConnectionSuccess(conn);
    } catch (err) {
      setStatusMsg(null);
      setErrorMsg(err instanceof Error ? err.message : "Connexion Bluetooth annulée.");
    }
  }

  async function handleCopyShortcutUrl() {
    triggerLightHaptic();
    try {
      await navigator.clipboard.writeText(shortcutTemplateUrl);
      setCopiedShortcut(true);
      setTimeout(() => setCopiedShortcut(false), 3000);
    } catch {
      setStatusMsg(`Copiez ce lien de synchronisation : ${shortcutTemplateUrl}`);
    }
  }

  async function handleScreenshotScan(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setBusyVision(true);
    try {
      const compressed = await compressImageFile(file, 1400);
      const res = await fetch("/api/analyze-wearable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: compressed }),
      });
      const json = (await res.json()) as {
        snapshot?: ParsedWearableSnapshot;
        parsedCount?: number;
        messageFr?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Impossible d'analyser cette capture.");
      }
      const snap = json.snapshot;
      if (
        !snap ||
        (snap.steps === undefined &&
          snap.activeKcal === undefined &&
          snap.exerciseMinutes === undefined &&
          snap.heartRateBpm === undefined &&
          snap.weightKg === undefined)
      ) {
        setErrorMsg(
          json.messageFr ||
            "Aucun chiffre détecté sur cette capture : prenez une capture nette du tableau de bord de votre montre ou appli santé."
        );
        return;
      }
      triggerLightHaptic();
      applyParsedSnapshot(snap, selectedEco);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Échec de l'analyse de capture."
      );
    } finally {
      setBusyVision(false);
      e.target.value = "";
    }
  }

  async function handleFileImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg("Analyse en streaming du fichier montre en cours...");
    setBusyImport(true);
    try {
      const parsed = await extractAndParseWearableFile(file, file.name);
      if (
        !parsed.steps &&
        !parsed.activeKcal &&
        !parsed.exerciseMinutes &&
        !parsed.weightKg &&
        !parsed.heartRateBpm
      ) {
        setStatusMsg(null);
        setErrorMsg(
          "Aucune métrique reconnue dans ce fichier. Formats acceptés : .zip/.xml (Apple Santé), .tcx/.gpx (Garmin, Polar, Suunto, Coros, applis sport), .csv/.json (Samsung, Huawei, Xiaomi/Zepp, Fitbit, Withings, Oura, WHOOP)."
        );
        return;
      }
      triggerLightHaptic();
      applyParsedSnapshot(parsed, selectedEco);
    } catch (err) {
      setStatusMsg(null);
      setErrorMsg(
        err instanceof Error ? err.message : "Impossible de lire le fichier sélectionné."
      );
    } finally {
      setBusyImport(false);
      e.target.value = "";
    }
  }

  function handleApplyManualWatch(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const stepsN = Number(manualSteps.replace(/[^\d]/g, ""));
    const kcalN = Number(manualKcal.replace(/[^\d]/g, ""));
    const bpmN = Number(manualBpm.replace(/[^\d]/g, ""));
    const snap: ParsedWearableSnapshot = {
      steps:
        manualSteps.trim() && Number.isFinite(stepsN) && stepsN >= 0 && stepsN <= 120000
          ? Math.round(stepsN)
          : undefined,
      activeKcal:
        manualKcal.trim() && Number.isFinite(kcalN) && kcalN >= 1 && kcalN <= 6000
          ? Math.round(kcalN)
          : undefined,
      heartRateBpm:
        manualBpm.trim() && Number.isFinite(bpmN) && bpmN >= 30 && bpmN <= 230
          ? Math.round(bpmN)
          : undefined,
      sourceLabel: `${shortBrandName} · Relevé du jour`,
    };

    if (
      snap.steps === undefined &&
      snap.activeKcal === undefined &&
      snap.heartRateBpm === undefined
    ) {
      setErrorMsg("Saisissez au moins les pas, calories actives ou fréquence cardiaque.");
      return;
    }

    triggerLightHaptic();
    applyParsedSnapshot(snap, selectedEco);
  }

  function handleDemoTestSync() {
    triggerLightHaptic();
    onApplySync({
      wearable: {
        ecosystem: selectedEco,
        deviceName: `${shortBrandName} (Démo)`,
        lastSyncAt: new Date().toISOString(),
        lastHeartRateBpm: 68,
        syncedStepsToday: 8450,
        syncedActiveKcalToday: 310,
      },
      stepsToday: 8450,
    });
    setLiveBpm(68);
    setStatusMsg(
      `Données test ${shortBrandName} appliquées (simulation locale : 8 450 pas, 68 BPM, 310 kcal actives).`
    );
  }

  return (
    <DetailSheet
      open={open}
      onClose={onClose}
      title="Montres, Bracelets & Capteurs"
      subtitle="Capture d'écran, import fichier & capteur Bluetooth · 25+ marques"
      icon={<Watch className="h-5 w-5 text-cyan-300" />}
      size="lg"
    >
      <div className="space-y-5">
        <div className="rounded-2xl border border-cyan-400/30 bg-cyan-500/10 p-3.5 text-xs text-cyan-100 space-y-2.5">
          <div>
            <p className="flex items-center gap-1.5 font-bold">
              <Info className="h-4 w-4 shrink-0 text-cyan-300" />
              Synchronisation automatique &amp; passerelles montre
            </p>
            <p className="mt-1 leading-relaxed text-slate-300">
              Sur Android, <strong>Google Health Connect</strong> synchronise automatiquement vos <strong>pas, calories actives, cardio et poids</strong> depuis Samsung Health, Huawei Santé, Xiaomi/Zepp, Fitbit ou Garmin. Le Bluetooth direct lit le cardio (BPM) en direct ; la capture d&apos;écran IA et l&apos;import de fichier complètent partout.
            </p>
          </div>

          <div className="rounded-xl border border-emerald-400/30 bg-slate-950/75 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-white">
                Google Health Connect (Pas &amp; Calories auto)
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                  hcMode === "native"
                    ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                    : "border-amber-400/40 bg-amber-500/15 text-amber-200"
                }`}
              >
                {hcMode === "native"
                  ? "Actif dans cette app"
                  : hcMode === "needs_app_update"
                    ? "Dispo en v1.1.4"
                    : "App Android v1.1.4+"}
              </span>
            </div>

            {hcMode === "native" ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busyHc}
                  onClick={() => void handleHealthConnectSync()}
                  className="flex-1 min-h-[40px] rounded-xl bg-emerald-500 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                >
                  {busyHc
                    ? "Lecture Health Connect..."
                    : "Synchroniser Health Connect (Pas & Calories)"}
                </button>
                <button
                  type="button"
                  onClick={() => void openHealthConnectPermissionsPrompt()}
                  className="min-h-[40px] rounded-xl border border-slate-500/35 bg-slate-500/10 px-3 py-2 text-[11px] font-bold text-slate-200 hover:border-emerald-400/50"
                >
                  Autorisations
                </button>
              </div>
            ) : hcMode === "needs_app_update" ? (
              <p className="text-[11px] text-amber-200">
                Mettez à jour FolloWeight en version <strong>1.1.4</strong> sur Google Play (Test interne) pour activer la lecture automatique de vos pas et calories via Health Connect.
              </p>
            ) : (
              <p className="text-[11px] text-slate-300">
                Sur votre téléphone Android (v1.1.4+ Google Play), Health Connect lit automatiquement vos pas, calories actives et distance à l&apos;ouverture. Sur navigateur Web / iPhone, utilisez les 4 méthodes ci-dessous.
              </p>
            )}
            <p className="text-[10px] leading-relaxed text-slate-400">
              Montre Huawei / Honor ? Huawei Santé utilise son propre système (HMS) et n&apos;écrit pas directement dans Santé Connect : passez par l&apos;app passerelle <strong>Health Sync</strong> (Google Play) vers Santé Connect, ou utilisez la <strong>Capture IA</strong> / le scan Bluetooth ci-dessous (détection automatique des montres Huawei <code>0x027D</code>).
            </p>
          </div>
        </div>

        {/* Recherche & Choix de marque */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Choisissez votre marque ({filteredEcosystems.length}/{WEARABLE_ECOSYSTEMS.length})
            </p>
            {liveBpm ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[11px] font-bold text-rose-300 tabular-nums">
                <HeartPulse className="h-3 w-3" />
                {liveBpm} BPM
              </span>
            ) : null}
          </div>

          <div className="relative mt-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <ImeSafeTextInput
              type="search"
              value={brandQuery}
              onValueChange={setBrandQuery}
              placeholder="Rechercher une marque (Apple, Huawei, Xiaomi, Garmin, Polar, Oura, Decathlon...)"
              aria-label="Rechercher une marque de montre ou bracelet connecté"
              className="w-full rounded-xl border border-slate-500/25 bg-slate-950/75 py-2.5 pl-9 pr-3 text-xs text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          {filteredEcosystems.length === 0 ? (
            <div className="mt-2 rounded-2xl border border-slate-500/25 bg-slate-500/10 p-3 text-xs text-slate-300">
              Marque non listée ? Sélectionnez{" "}
              <button
                type="button"
                onClick={() => {
                  setBrandQuery("");
                  selectEcosystem("other_universal");
                }}
                className="font-bold text-cyan-300 underline"
              >
                Toute autre montre ou bracelet connecté
              </button>{" "}
              — l&apos;IA et les imports universels fonctionnent pour tous les modèles.
            </div>
          ) : (
            <div className="mt-2 grid max-h-60 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {filteredEcosystems.map((eco) => {
                const active = selectedEco === eco.id;
                return (
                  <button
                    key={eco.id}
                    type="button"
                    onClick={() => selectEcosystem(eco.id)}
                    className={`rounded-2xl border p-3 text-left transition ${
                      active
                        ? "border-emerald-400 bg-emerald-500/15"
                        : "border-slate-500/20 bg-slate-500/5 hover:border-slate-400/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">{eco.name}</span>
                      {active && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">{eco.platformNote}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {eco.brands.slice(0, 4).map((b) => (
                        <span
                          key={b}
                          className="rounded-md border border-slate-500/20 bg-slate-500/10 px-1.5 py-0.5 text-[10px] font-medium text-slate-300"
                        >
                          {b}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Guide d'export propre à la marque sélectionnée + 4 passerelles universelles */}
        <div className="space-y-3 rounded-2xl border border-slate-500/25 bg-slate-500/5 p-4">
          <div>
            <p className="text-xs font-extrabold text-white">
              Synchroniser : {activeSpec.name}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">
              {activeSpec.exportHintFr}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {/* 1. Importer les chiffres depuis une capture */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-700/80 bg-slate-950/75 p-3">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                  <Camera className="h-3.5 w-3.5 shrink-0" />
                  1. Importer les chiffres depuis une capture
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Capture d&apos;écran {shortBrandName} : l&apos;IA lit automatiquement pas, kcal, minutes actives, FC et poids.
                </p>
              </div>
              <label className="mt-3 flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400">
                <Sparkles className="h-3.5 w-3.5" />
                {busyVision ? "Lecture IA..." : "Scanner ma capture"}
                <input
                  type="file"
                  accept="image/*"
                  disabled={busyVision}
                  onChange={(e) => void handleScreenshotScan(e)}
                  className="hidden"
                />
              </label>
            </div>

            {/* 2. Importer un fichier de votre appli sportive */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-700/80 bg-slate-950/75 p-3">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <FileArchive className="h-3.5 w-3.5 shrink-0" />
                  2. Importer un fichier de votre appli sportive
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Formats <code>.zip</code>, <code>.xml</code>, <code>.tcx</code>, <code>.gpx</code>, <code>.csv</code> et <code>.json</code> ({shortBrandName}, applis sport, Santé).
                </p>
              </div>
              <label className="mt-3 flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/20 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/30">
                <Upload className="h-3.5 w-3.5" />
                {busyImport ? "Analyse..." : "Importer un fichier"}
                <input
                  type="file"
                  accept=".zip,.xml,.tcx,.gpx,.csv,.json,.txt"
                  disabled={busyImport}
                  onChange={(e) => void handleFileImport(e)}
                  className="hidden"
                />
              </label>
            </div>

            {/* 3. Lire la fréquence cardiaque d'un capteur compatible */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-700/80 bg-slate-950/75 p-3">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold text-cyan-300">
                  <Bluetooth className="h-3.5 w-3.5 shrink-0" />
                  3. Lire la fréquence cardiaque d&apos;un capteur compatible <InfoTip term="ble_hr_0x180d" />
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {bleDeviceName
                    ? `Connecté à : ${bleDeviceName}`
                    : bleMode === "native"
                      ? "Bluetooth natif Android : lit la FC (BPM) en direct des montres, bracelets et ceintures cardio compatibles 0x180D."
                      : bleMode === "web"
                        ? "Lit la FC (BPM) des capteurs compatibles BLE (0x180D) sur Chrome Android / Bureau."
                        : bleMode === "needs_app_update"
                          ? "Mettez à jour l'app FolloWeight en version 1.1.3 sur Google Play (Test interne) pour activer le Bluetooth natif directement ici."
                          : appleDevice
                            ? "Safari iOS bloque Web Bluetooth : utilisez la capture d'écran, le fichier ou le Raccourci iOS."
                            : "Ouvrez sur Chrome Android/Bureau ou installez FolloWeight 1.1.3+ sur Google Play pour activer le Bluetooth direct."}
                </p>
              </div>
              {bleSupported ? (
                <div className="mt-3 space-y-2.5">
                  {companionMode === "native" && (
                    <button
                      type="button"
                      disabled={busyCompanion}
                      onClick={() => void handleAssociateCompanionWatch()}
                      className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                    >
                      <Watch className="h-3.5 w-3.5" />
                      {busyCompanion
                        ? "Sélecteur Android ouvert..."
                        : "Associer ma montre (Sélecteur Android)"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleConnectBle()}
                    className={`flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold ${
                      companionMode === "native"
                        ? "border border-cyan-400/45 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25"
                        : "bg-cyan-500 text-slate-950 hover:bg-cyan-400"
                    }`}
                  >
                    <Bluetooth className="h-3.5 w-3.5" />
                    {blePickerOpen && bleScanning
                      ? "Recherche en cours..."
                      : companionMode === "native"
                        ? "Scanner en Bluetooth BLE"
                        : "Connecter en Bluetooth"}
                  </button>
                  {companionMode === "needs_app_update" && (
                    <p className="text-[10px] text-slate-400">
                      Astuce : le sélecteur système officiel Android (CompanionDeviceManager) arrive avec la version <strong>1.1.5</strong>.
                    </p>
                  )}

                  {blePickerOpen && (() => {
                    const namedDevices = bleDevices.filter((d) => d.hasRealName);
                    const unnamedDevices = bleDevices.filter((d) => !d.hasRealName);
                    const displayed = showUnnamedBle ? bleDevices : namedDevices;
                    return (
                      <div className="rounded-xl border border-cyan-400/35 bg-slate-900/70 p-2.5 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white">
                            Choisissez votre montre ou capteur
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleStartNativeBleScan()}
                              disabled={bleScanning}
                              className="text-[11px] font-semibold text-cyan-300 underline disabled:opacity-50"
                            >
                              {bleScanning ? "Scan..." : "Relancer"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void stopBleScanRef.current?.();
                                setBlePickerOpen(false);
                              }}
                              className="text-[11px] font-semibold text-slate-400 hover:text-white"
                            >
                              Fermer
                            </button>
                          </div>
                        </div>

                        {displayed.length === 0 ? (
                          <p className="text-[11px] text-slate-300 leading-relaxed">
                            {bleScanning
                              ? "Recherche d'appareils avec un nom..."
                              : "Aucune montre nommée détectée : rapprochez votre montre ou activez « Diffusion FC » dessus."}
                          </p>
                        ) : (
                          <div className="max-h-44 space-y-1.5 overflow-y-auto pr-0.5">
                            {displayed.map((dev) => (
                              <button
                                key={dev.deviceId}
                                type="button"
                                disabled={bleConnectingId !== null}
                                onClick={() => void handleSelectNativeBleDevice(dev)}
                                className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-500/25 bg-slate-500/10 px-2.5 py-2 text-left hover:border-cyan-400 disabled:opacity-60"
                              >
                                <span className="truncate font-bold text-white">
                                  {bleConnectingId === dev.deviceId ? `Connexion à ${dev.name}...` : dev.name}
                                </span>
                                <span className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                                  {dev.appearanceLabel && (
                                    <span className="rounded-full border border-cyan-400/40 bg-cyan-500/15 px-1.5 py-0.5 text-[9px] font-bold text-cyan-200">
                                      {dev.appearanceLabel}
                                    </span>
                                  )}
                                  {dev.brandLabel &&
                                    !dev.name.toLowerCase().includes(dev.brandLabel.toLowerCase()) && (
                                      <span className="rounded-full border border-sky-400/40 bg-sky-500/15 px-1.5 py-0.5 text-[9px] font-bold text-sky-200">
                                        {dev.brandLabel}
                                      </span>
                                    )}
                                  {dev.bonded && (
                                    <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-200">
                                      Appairé
                                    </span>
                                  )}
                                  {dev.hasHeartRateService && (
                                    <span className="rounded-full border border-rose-400/40 bg-rose-500/15 px-1.5 py-0.5 text-[9px] font-bold text-rose-200">
                                      Cardio
                                    </span>
                                  )}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                        {unnamedDevices.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowUnnamedBle((v) => !v)}
                            className="text-[10px] font-semibold text-slate-400 underline hover:text-slate-200"
                          >
                            {showUnnamedBle
                              ? "Masquer les appareils sans nom"
                              : `Afficher aussi les appareils sans nom (${unnamedDevices.length})`}
                          </button>
                        )}
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div className="mt-3 rounded-xl border border-slate-500/20 bg-slate-500/10 px-3 py-2 text-center text-[11px] font-semibold text-slate-300">
                  {bleMode === "needs_app_update"
                    ? "Bluetooth natif dispo dès la mise à jour 1.1.3"
                    : "BLE non supporté par ce navigateur"}
                </div>
              )}
            </div>

            {/* 4. Lien rapide (Raccourci iOS / Tasker) */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-700/80 bg-slate-950/75 p-3">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold text-sky-300">
                  <Link2 className="h-3.5 w-3.5 shrink-0" />
                  4. Lien rapide ({selectedEco === "apple_watch" ? "Raccourci iOS" : "Raccourci / Tasker"})
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Envoi semi-auto via lien <code>?{selectedEco === "apple_watch" ? "aw_sync=1" : "fw_sync=1"}</code> depuis Raccourcis iOS, MacroDroid ou Tasker.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyShortcutUrl()}
                className="mt-3 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400"
              >
                {copiedShortcut ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Lien copié !
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copier le lien Sync
                  </>
                )}
              </button>
            </div>
          </div>

          <details className="rounded-xl border border-slate-700/70 bg-slate-950/60 p-3 text-xs">
            <summary className="cursor-pointer font-semibold text-slate-200">
              Ou saisir rapidement les chiffres lus sur votre {shortBrandName} aujourd&apos;hui
            </summary>
            <form
              onSubmit={handleApplyManualWatch}
              className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-4"
            >
              <input
                type="text"
                inputMode="numeric"
                value={manualSteps}
                onChange={(e) => setManualSteps(e.target.value.replace(/[^\d]/g, ""))}
                placeholder="Pas (ex: 8500)"
                aria-label="Pas montre connectée"
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-white tabular-nums"
              />
              <input
                type="text"
                inputMode="numeric"
                value={manualKcal}
                onChange={(e) => setManualKcal(e.target.value.replace(/[^\d]/g, ""))}
                placeholder="Kcal actives (ex: 340)"
                aria-label="Calories actives montre connectée"
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-white tabular-nums"
              />
              <input
                type="text"
                inputMode="numeric"
                value={manualBpm}
                onChange={(e) => setManualBpm(e.target.value.replace(/[^\d]/g, ""))}
                placeholder="Cardio BPM (ex: 64)"
                aria-label="Fréquence cardiaque BPM"
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-white tabular-nums"
              />
              <button
                type="submit"
                className="rounded-lg bg-emerald-500 px-3 py-2 font-bold text-slate-950 hover:bg-emerald-400"
              >
                Appliquer
              </button>
            </form>
          </details>
        </div>

        {statusMsg && (
          <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-2xl border border-rose-400/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {/* Bouton simulation test honnêtement libellé */}
        <div className="border-t border-slate-500/15 pt-3">
          <button
            type="button"
            onClick={handleDemoTestSync}
            className="w-full rounded-2xl border border-slate-500/25 bg-slate-500/10 px-4 py-2.5 text-xs font-semibold text-slate-300 hover:bg-slate-500/20"
          >
            Simuler une synchro {shortBrandName} test (8 450 pas · 68 BPM · démonstration)
          </button>
        </div>
      </div>
    </DetailSheet>
  );
}
