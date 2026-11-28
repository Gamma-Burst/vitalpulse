import { WearableEcosystem, WearableSyncState } from "@/types/vitalpulse";

export interface WearableEcosystemSpec {
  id: WearableEcosystem;
  name: string;
  brands: string[];
  platformNote: string;
  exportHintFr: string;
  syncMethods: string[];
  accentColor: string;
}

export const WEARABLE_ECOSYSTEMS: WearableEcosystemSpec[] = [
  {
    id: "samsung_health",
    name: "Samsung Galaxy Watch & Health Connect",
    brands: ["Samsung", "Galaxy Watch", "Galaxy Fit", "Galaxy Ring", "Health Connect"],
    platformNote: "Android · Scan IA Samsung Health, export CSV/JSON, BLE 0x180D ou lien auto",
    exportHintFr: "Samsung Health → Paramètres → Télécharger les données personnelles (CSV/JSON) ou capture du résumé.",
    syncMethods: ["Pas", "Dépense active", "FC BPM", "Poids"],
    accentColor: "#38BDF8",
  },
  {
    id: "apple_watch",
    name: "Apple Watch & Apple Santé",
    brands: ["Apple Watch", "iPhone", "Apple Santé", "Apple Forme", "watchOS"],
    platformNote: "iPhone · Scan capture Forme/Santé, Raccourci iOS 1-clic ou export ZIP/XML",
    exportHintFr: "App Forme (Anneaux) en capture d'écran, ou Apple Santé → Profil → Exporter toutes les données (.zip).",
    syncMethods: ["Anneaux Forme", "Raccourci iOS", "ZIP / XML", "Cardio BPM"],
    accentColor: "#FB7185",
  },
  {
    id: "garmin",
    name: "Garmin Connect",
    brands: ["Garmin", "Forerunner", "Fenix", "Venu", "Vivoactive", "Instinct", "Edge"],
    platformNote: "Tous OS · Export .tcx/.gpx/.csv/.json Garmin Connect, capture IA ou diffusion BLE",
    exportHintFr: "Garmin Connect Web → Activité → Roue crantée → Exporter (.tcx / .gpx / .csv), ou activez Diffusion FC BLE.",
    syncMethods: ["TCX / GPX", "CSV / JSON", "Scan IA", "Cardio BLE"],
    accentColor: "#34D399",
  },
  {
    id: "fitbit_pixel",
    name: "Fitbit · Google Pixel Watch · Google Fit",
    brands: ["Fitbit", "Pixel Watch", "Google Fit", "Charge", "Versa", "Inspire", "Google"],
    platformNote: "Android / iOS · Export Fitbit / Google Takeout JSON/CSV, capture IA ou lien auto",
    exportHintFr: "Faites une capture de l'écran Aujourd'hui Fitbit / Google Fit, ou importez le JSON/CSV Fitbit.",
    syncMethods: ["Pas", "Kcal actives", "Min actives", "Poids"],
    accentColor: "#2DD4BF",
  },
  {
    id: "xiaomi_zepp",
    name: "Xiaomi Mi Band · Amazfit · Zepp · Redmi",
    brands: ["Xiaomi", "Mi Band", "Smart Band", "Redmi Watch", "Amazfit", "Zepp", "Haylou"],
    platformNote: "Android / iOS · Scan IA Mi Fitness / Zepp, import CSV/GPX/TCX ou cardio BLE",
    exportHintFr: "Capture d'écran Mi Fitness / Zepp ou export activité (.csv / .gpx / .tcx). BLE dispo si diffusion FC activée.",
    syncMethods: ["Scan IA", "CSV / GPX", "Cardio BLE", "Pas & Kcal"],
    accentColor: "#FBBF24",
  },
  {
    id: "huawei_honor",
    name: "Huawei Watch / Band · Honor",
    brands: ["Huawei", "Huawei Health", "Huawei Santé", "Watch GT", "Honor", "HarmonyOS"],
    platformNote: "Android / iOS · Scan capture Huawei Santé, export JSON/CSV/TCX ou lien auto",
    exportHintFr: "Capture de l'écran d'accueil Huawei Santé / Honor Santé ou export séance (.tcx / .gpx / .json).",
    syncMethods: ["Scan IA", "TCX / GPX / JSON", "Pas", "Cardio"],
    accentColor: "#F97316",
  },
  {
    id: "polar_suunto_coros",
    name: "Polar · Suunto · Coros · Wahoo",
    brands: ["Polar", "Polar Flow", "Suunto", "Coros", "Wahoo", "Bryton"],
    platformNote: "Sport & Endurance · Import direct .tcx / .gpx / .csv, diffusion cardio BLE 0x180D ou capture IA",
    exportHintFr: "Polar Flow / Suunto / Coros → Exporter séance en .tcx, .gpx ou .csv, ou diffuser la FC en Bluetooth.",
    syncMethods: ["TCX / GPX", "BLE 0x180D", "Scan IA", "Calories & Min"],
    accentColor: "#818CF8",
  },
  {
    id: "withings_rings",
    name: "Withings · Oura Ring · WHOOP · Ultrahuman",
    brands: ["Withings", "ScanWatch", "Body Scan", "Oura", "WHOOP", "Ultrahuman", "Circular"],
    platformNote: "Montres hybrides & Bagues · Capture IA, export CSV/JSON (Withings/Oura/WHOOP) ou poids",
    exportHintFr: "Capture d'écran de l'appli (Withings / Oura / WHOOP) ou import CSV/JSON exporté depuis votre compte web.",
    syncMethods: ["Scan IA", "CSV / JSON", "Poids & Pas", "FC & Kcal"],
    accentColor: "#A78BFA",
  },
  {
    id: "ble_hr",
    name: "Bluetooth Cardio Direct (BLE 0x180D)",
    brands: ["Bluetooth", "BLE", "Ceinture cardio", "Decathlon", "Kalenji", "Coospo", "Magene", "Sigma"],
    platformNote: "Chrome Android / Bureau · Lecture BPM en temps réel de toute montre ou ceinture cardio BLE",
    exportHintFr: "Activez « Diffusion FC / Heart Rate Broadcast » sur votre montre ou mettez votre ceinture cardio puis connectez.",
    syncMethods: ["FC temps réel (BPM)", "0x180D universel"],
    accentColor: "#F472B6",
  },
  {
    id: "other_universal",
    name: "Toute autre montre ou bracelet connecté",
    brands: ["OnePlus", "Oppo", "TicWatch", "Mobvoi", "Nothing", "CMF", "Realme", "Fossil", "Strava", "Autre"],
    platformNote: "100% Universel · Scan capture d'écran IA, import fichier (.csv/.json/.gpx/.tcx/.zip), BLE ou saisie rapide",
    exportHintFr: "Prenez simplement une capture d'écran de l'application de votre montre/bracelet : l'IA lit vos pas, kcal, min et FC.",
    syncMethods: ["Scan Capture IA", "Tous fichiers", "BLE", "Saisie 10s"],
    accentColor: "#06B6D4",
  },
];

function normalizeSearchToken(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function searchWearableEcosystems(query: string): WearableEcosystemSpec[] {
  const clean = normalizeSearchToken(query);
  if (!clean) return WEARABLE_ECOSYSTEMS;
  const terms = clean.split(/\s+/).filter(Boolean);
  return WEARABLE_ECOSYSTEMS.filter((eco) => {
    const haystack = normalizeSearchToken(
      `${eco.name} ${eco.brands.join(" ")} ${eco.platformNote}`
    );
    return terms.every((term) => haystack.includes(term));
  });
}

/**
 * Décode le paquet officiel Bluetooth SIG Heart Rate Measurement (0x2A37).
 * Bit 0 du byte 0 = 0 => uint8 BPM (offset 1) ; Bit 0 = 1 => uint16 LE BPM (offset 1..2).
 */
export function parseHeartRateMeasurement(data: DataView): number {
  if (data.byteLength < 2) return 0;
  const flags = data.getUint8(0);
  const is16Bit = (flags & 0x01) !== 0;
  if (is16Bit && data.byteLength >= 3) {
    return data.getUint16(1, true);
  }
  return data.getUint8(1);
}

export const HEART_RATE_SERVICE_UUID = "0000180d-0000-1000-8000-00805f9b34fb";
export const HEART_RATE_MEASUREMENT_CHAR_UUID = "00002a37-0000-1000-8000-00805f9b34fb";
export const BATTERY_SERVICE_UUID = "0000180f-0000-1000-8000-00805f9b34fb";
export const BATTERY_LEVEL_CHAR_UUID = "00002a19-0000-1000-8000-00805f9b34fb";

export function supportsNativeCapacitorBluetooth(): boolean {
  if (typeof window === "undefined") return false;
  const cap = (
    window as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        isPluginAvailable?: (name: string) => boolean;
      };
    }
  ).Capacitor;
  return Boolean(
    cap?.isNativePlatform?.() && cap?.isPluginAvailable?.("BluetoothLe")
  );
}

export function supportsWebBluetooth(): boolean {
  return typeof navigator !== "undefined" && "bluetooth" in navigator;
}

export function supportsAnyBluetooth(): boolean {
  return supportsNativeCapacitorBluetooth() || supportsWebBluetooth();
}

export interface BluetoothConnectionResult {
  deviceName: string;
  transport: "capacitor-ble" | "web-bluetooth" | "companion-manager";
  hasHeartRateStream: boolean;
  batteryLevel?: number;
  infoMessageFr?: string;
  ecosystem?: WearableEcosystem;
  brandLabel?: string;
  appearanceLabel?: string;
  disconnect: () => void;
}

export function decodeBase64ToUint8Array(b64?: string | null): Uint8Array | null {
  if (!b64 || typeof b64 !== "string") return null;
  const cleaned = b64.trim();
  if (!cleaned) return null;
  try {
    if (typeof atob === "function") {
      const bin = atob(cleaned);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        out[i] = bin.charCodeAt(i) & 0xff;
      }
      return out;
    }
    if (typeof Buffer !== "undefined") {
      return new Uint8Array(Buffer.from(cleaned, "base64"));
    }
  } catch {
    return null;
  }
  return null;
}

export function supportsAndroidCompanionDeviceManager(): boolean {
  if (typeof window === "undefined") return false;
  const cap = (
    window as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        isPluginAvailable?: (name: string) => boolean;
      };
    }
  ).Capacitor;
  return Boolean(
    cap?.isNativePlatform?.() && cap?.isPluginAvailable?.("CompanionWatch")
  );
}

interface CompanionWatchNativeResult {
  deviceId?: string;
  name?: string;
  rssi?: number;
  rawAdvertisementBase64?: string;
  associationId?: number;
  transport?: string;
}

export async function associateWatchWithCompanionManager(
  onBpm: (bpm: number, deviceName: string) => void
): Promise<BluetoothConnectionResult> {
  if (!supportsAndroidCompanionDeviceManager()) {
    throw new Error(
      "Le sélecteur système Android Companion est disponible dès FolloWeight 1.1.5."
    );
  }
  const { registerPlugin } = await import("@capacitor/core");
  const CompanionWatch = registerPlugin<{
    associateWatch: () => Promise<CompanionWatchNativeResult>;
  }>("CompanionWatch");

  const picked = await CompanionWatch.associateWatch();
  const rawBytes = decodeBase64ToUint8Array(picked.rawAdvertisementBase64);
  const sig = parseBleAdvertisementSignature(rawBytes, null);
  const cleanName = sanitizeBleDeviceName(picked.name);
  const deviceName =
    cleanName ??
    (sig.appearanceLabel && sig.brandLabel
      ? `${sig.appearanceLabel} ${sig.brandLabel}`
      : sig.brandLabel
        ? `Montre / Appareil ${sig.brandLabel}`
        : sig.appearanceLabel
          ? sig.appearanceLabel
          : "Montre associée");

  if (picked.deviceId && supportsNativeCapacitorBluetooth()) {
    try {
      const bleConn = await connectNativeBluetoothDeviceById(
        picked.deviceId,
        deviceName,
        onBpm
      );
      return {
        ...bleConn,
        ecosystem: sig.ecosystem,
        brandLabel: sig.brandLabel,
        appearanceLabel: sig.appearanceLabel,
      };
    } catch {
      // Beaucoup de montres (Huawei, Samsung...) s'associent au niveau système sans accepter GATT cardio direct
    }
  }

  return {
    deviceName,
    transport: "companion-manager",
    hasHeartRateStream: false,
    ecosystem: sig.ecosystem,
    brandLabel: sig.brandLabel,
    appearanceLabel: sig.appearanceLabel,
    infoMessageFr: `Montre « ${deviceName} » associée via Android CompanionDeviceManager.${
      sig.brandLabel ? ` Marque détectée : ${sig.brandLabel}.` : ""
    } Pour lire la FC en direct ici, activez « Diffusion FC » sur la montre (profil BLE 0x180D), ou synchronisez vos pas via Health Connect / Capture IA ci-dessus.`,
    disconnect: () => {},
  };
}

export interface DiscoveredBleDevice {
  deviceId: string;
  name: string;
  hasRealName: boolean;
  bonded: boolean;
  hasHeartRateService: boolean;
  rssi?: number;
  brandLabel?: string;
  ecosystem?: WearableEcosystem;
  appearanceLabel?: string;
  isWearableAppearance?: boolean;
  manufacturerId?: number;
}

export const BLE_MANUFACTURER_BRANDS: Record<
  number,
  { brand: string; ecosystem: WearableEcosystem }
> = {
  0x027d: { brand: "Huawei", ecosystem: "huawei_honor" },
  0x0157: { brand: "Xiaomi / Amazfit", ecosystem: "xiaomi_zepp" },
  0x038f: { brand: "Xiaomi", ecosystem: "xiaomi_zepp" },
  0x0075: { brand: "Samsung", ecosystem: "samsung_health" },
  0x0087: { brand: "Garmin", ecosystem: "garmin" },
  0x006b: { brand: "Polar", ecosystem: "polar_suunto_coros" },
  0x009f: { brand: "Suunto", ecosystem: "polar_suunto_coros" },
  0x00d2: { brand: "Fitbit", ecosystem: "fitbit_pixel" },
  0x004c: { brand: "Apple", ecosystem: "apple_watch" },
  0x00e0: { brand: "Google / Pixel", ecosystem: "fitbit_pixel" },
  0x0397: { brand: "Withings", ecosystem: "withings_rings" },
};

export const BLE_WEARABLE_APPEARANCES: Record<number, string> = {
  0x00c0: "Montre",
  0x00c1: "Montre sport",
  0x0540: "Capteur cardio",
  0x0340: "Capteur cardio",
  0x0341: "Capteur cardio",
  0x0440: "Capteur sport",
  0x0441: "Capteur sport",
  0x0442: "Capteur sport",
  0x0c80: "Balance",
};

export interface BleAdvertisementSignature {
  manufacturerId?: number;
  brandLabel?: string;
  ecosystem?: WearableEcosystem;
  appearanceCode?: number;
  appearanceLabel?: string;
  isWearableAppearance: boolean;
}

function toUint8Array(data?: DataView | Uint8Array | null): Uint8Array | null {
  if (!data) return null;
  if (data instanceof Uint8Array) return data;
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  return null;
}

function parseManufacturerKey(rawKey: string): number | undefined {
  const trimmed = rawKey.trim();
  if (!trimmed) return undefined;
  if (/^0x[0-9a-f]+$/i.test(trimmed)) {
    const val = Number.parseInt(trimmed, 16);
    return Number.isFinite(val) ? val : undefined;
  }
  if (/^\d+$/.test(trimmed)) {
    const dec = Number.parseInt(trimmed, 10);
    if (Number.isFinite(dec) && BLE_MANUFACTURER_BRANDS[dec]) return dec;
    if (trimmed.length === 4) {
      const hexFallback = Number.parseInt(trimmed, 16);
      if (Number.isFinite(hexFallback) && BLE_MANUFACTURER_BRANDS[hexFallback]) {
        return hexFallback;
      }
    }
    return Number.isFinite(dec) ? dec : undefined;
  }
  if (/^[0-9a-f]{1,4}$/i.test(trimmed)) {
    const hexVal = Number.parseInt(trimmed, 16);
    return Number.isFinite(hexVal) ? hexVal : undefined;
  }
  return undefined;
}

export function parseBleAdvertisementSignature(
  rawAdvertisement?: DataView | Uint8Array | null,
  manufacturerData?: Record<string, unknown> | null
): BleAdvertisementSignature {
  let manufacturerId: number | undefined;
  let appearanceCode: number | undefined;

  if (manufacturerData && typeof manufacturerData === "object") {
    for (const key of Object.keys(manufacturerData)) {
      const parsedId = parseManufacturerKey(key);
      if (parsedId !== undefined) {
        manufacturerId = parsedId;
        if (BLE_MANUFACTURER_BRANDS[parsedId]) break;
      }
    }
  }

  const bytes = toUint8Array(rawAdvertisement);
  if (bytes && bytes.length >= 2) {
    let i = 0;
    while (i < bytes.length) {
      const len = bytes[i];
      if (len === 0 || i + 1 + len > bytes.length) break;
      const adType = bytes[i + 1];
      if (adType === 0x19 && len >= 3) {
        appearanceCode = bytes[i + 2] | (bytes[i + 3] << 8);
      } else if (adType === 0xff && len >= 3 && manufacturerId === undefined) {
        manufacturerId = bytes[i + 2] | (bytes[i + 3] << 8);
      }
      i += 1 + len;
    }
  }

  const brandInfo =
    manufacturerId !== undefined ? BLE_MANUFACTURER_BRANDS[manufacturerId] : undefined;
  const appearanceLabel =
    appearanceCode !== undefined ? BLE_WEARABLE_APPEARANCES[appearanceCode] : undefined;

  return {
    manufacturerId,
    brandLabel: brandInfo?.brand,
    ecosystem: brandInfo?.ecosystem,
    appearanceCode,
    appearanceLabel,
    isWearableAppearance: Boolean(appearanceLabel),
  };
}

const RAW_MAC_REGEX = /^([0-9a-f]{2}[:\-]){5}[0-9a-f]{2}$/i;

export function sanitizeBleDeviceName(
  rawName?: string | null,
  localName?: string | null
): string | null {
  for (const candidate of [localName, rawName]) {
    if (typeof candidate !== "string") continue;
    const trimmed = candidate.trim();
    if (!trimmed) continue;
    const lower = trimmed.toLowerCase();
    if (lower === "unknown" || lower === "null" || lower === "n/a") continue;
    if (RAW_MAC_REGEX.test(trimmed)) continue;
    return trimmed;
  }
  return null;
}

export function sortDiscoveredBleDevices(
  list: DiscoveredBleDevice[]
): DiscoveredBleDevice[] {
  return [...list].sort((a, b) => {
    if (a.hasHeartRateService !== b.hasHeartRateService) {
      return a.hasHeartRateService ? -1 : 1;
    }
    const wearA = Boolean(a.isWearableAppearance);
    const wearB = Boolean(b.isWearableAppearance);
    if (wearA !== wearB) {
      return wearA ? -1 : 1;
    }
    if (a.hasRealName !== b.hasRealName) {
      return a.hasRealName ? -1 : 1;
    }
    if (a.bonded !== b.bonded) {
      return a.bonded ? -1 : 1;
    }
    const rssiA = a.rssi ?? -999;
    const rssiB = b.rssi ?? -999;
    if (rssiA !== rssiB) return rssiB - rssiA;
    return a.name.localeCompare(b.name, "fr");
  });
}

export async function connectNativeBluetoothDeviceById(
  deviceId: string,
  deviceName: string,
  onBpm: (bpm: number, deviceName: string) => void
): Promise<BluetoothConnectionResult> {
  if (!supportsNativeCapacitorBluetooth()) {
    throw new Error("Bluetooth natif Android indisponible sur cet appareil.");
  }
  const { BleClient } = await import("@capacitor-community/bluetooth-le");
  await BleClient.stopLEScan().catch(() => {});
  await BleClient.connect(deviceId);

  let batteryLevel: number | undefined;
  try {
    const battView = await BleClient.read(
      deviceId,
      BATTERY_SERVICE_UUID,
      BATTERY_LEVEL_CHAR_UUID
    );
    if (battView.byteLength >= 1) {
      const pct = battView.getUint8(0);
      if (pct >= 0 && pct <= 100) batteryLevel = pct;
    }
  } catch {
    // Service batterie optionnel absent
  }

  let hasHeartRateStream = false;
  let infoMessageFr: string | undefined;
  try {
    await BleClient.startNotifications(
      deviceId,
      HEART_RATE_SERVICE_UUID,
      HEART_RATE_MEASUREMENT_CHAR_UUID,
      (value: DataView) => {
        const bpm = parseHeartRateMeasurement(value);
        if (bpm > 25 && bpm < 240) {
          onBpm(bpm, deviceName);
        }
      }
    );
    hasHeartRateStream = true;
  } catch {
    const batteryPart =
      batteryLevel !== undefined ? ` (batterie ${batteryLevel}%)` : "";
    infoMessageFr = `Appareil « ${deviceName} » connecté en Bluetooth${batteryPart}, mais la diffusion cardio standard (0x180D) n'est pas active sur cette montre. Activez « Diffusion FC » dans les réglages de votre montre, ou utilisez l'import par capture d'écran ci-dessus.`;
  }

  return {
    deviceName,
    transport: "capacitor-ble",
    hasHeartRateStream,
    batteryLevel,
    infoMessageFr,
    disconnect: () => {
      void (async () => {
        if (hasHeartRateStream) {
          try {
            await BleClient.stopNotifications(
              deviceId,
              HEART_RATE_SERVICE_UUID,
              HEART_RATE_MEASUREMENT_CHAR_UUID
            );
          } catch {
            // noop
          }
        }
        try {
          await BleClient.disconnect(deviceId);
        } catch {
          // noop
        }
      })();
    },
  };
}

export async function scanNativeBluetoothDevices(
  onUpdate: (devices: DiscoveredBleDevice[]) => void,
  durationMs = 7000
): Promise<{ stop: () => Promise<void> }> {
  if (!supportsNativeCapacitorBluetooth()) {
    throw new Error("Bluetooth natif Android indisponible.");
  }
  const { BleClient } = await import("@capacitor-community/bluetooth-le");
  await BleClient.initialize({ androidNeverForLocation: true });

  const enabled = await BleClient.isEnabled();
  if (!enabled) {
    try {
      await BleClient.requestEnable();
    } catch {
      throw new Error("Activez le Bluetooth de votre téléphone puis réessayez.");
    }
  }

  const devicesMap = new Map<string, DiscoveredBleDevice>();
  const emit = () => {
    onUpdate(sortDiscoveredBleDevices([...devicesMap.values()]));
  };

  try {
    const bonded = await BleClient.getBondedDevices();
    for (const dev of bonded) {
      const cleanName = sanitizeBleDeviceName(dev.name);
      const hasHr = Boolean(
        dev.uuids?.some((u) => u.toLowerCase().includes("180d"))
      );
      devicesMap.set(dev.deviceId, {
        deviceId: dev.deviceId,
        name: cleanName || `Appareil appairé (${dev.deviceId.slice(-5)})`,
        hasRealName: Boolean(cleanName),
        bonded: true,
        hasHeartRateService: hasHr,
      });
    }
    if (devicesMap.size > 0) emit();
  } catch {
    // getBondedDevices optionnel selon OEM Android
  }

  let stopped = false;
  let timerId: ReturnType<typeof setTimeout> | null = null;
  const stop = async () => {
    if (stopped) return;
    stopped = true;
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
    await BleClient.stopLEScan().catch(() => {});
  };

  await BleClient.requestLEScan(
    { optionalServices: [HEART_RATE_SERVICE_UUID, BATTERY_SERVICE_UUID] },
    (result) => {
      if (stopped) return;
      const devId = result.device?.deviceId;
      if (!devId) return;
      const existing = devicesMap.get(devId);
      const cleanName = sanitizeBleDeviceName(result.device?.name, result.localName);
      const sig = parseBleAdvertisementSignature(
        result.rawAdvertisement as DataView | Uint8Array | undefined,
        result.manufacturerData as Record<string, unknown> | undefined
      );
      const brandLabel = sig.brandLabel ?? existing?.brandLabel;
      const ecosystem = sig.ecosystem ?? existing?.ecosystem;
      const appearanceLabel = sig.appearanceLabel ?? existing?.appearanceLabel;
      const isWearableAppearance = Boolean(
        sig.isWearableAppearance || existing?.isWearableAppearance
      );
      const manufacturerId = sig.manufacturerId ?? existing?.manufacturerId;

      const hasHr =
        Boolean(result.uuids?.some((u) => u.toLowerCase().includes("180d"))) ||
        Boolean(existing?.hasHeartRateService);
      const hasRealName = Boolean(
        cleanName || existing?.hasRealName || brandLabel || appearanceLabel
      );

      let inferredLabel: string | null = null;
      if (appearanceLabel && brandLabel) {
        inferredLabel = `${appearanceLabel} ${brandLabel}`;
      } else if (brandLabel) {
        inferredLabel = `Montre / Appareil ${brandLabel}`;
      } else if (appearanceLabel) {
        inferredLabel = `${appearanceLabel} (${devId.slice(-5)})`;
      }

      const displayName =
        cleanName ??
        (existing?.hasRealName ? existing.name : null) ??
        inferredLabel ??
        `Capteur sans nom (${devId.slice(-5)})`;

      devicesMap.set(devId, {
        deviceId: devId,
        name: displayName,
        hasRealName,
        bonded: Boolean(existing?.bonded),
        hasHeartRateService: hasHr,
        rssi: result.rssi ?? existing?.rssi,
        brandLabel,
        ecosystem,
        appearanceLabel,
        isWearableAppearance,
        manufacturerId,
      });
      emit();
    }
  );

  timerId = setTimeout(() => {
    void stop();
  }, durationMs);

  return { stop };
}

export async function connectBluetoothHeartRate(
  onBpm: (bpm: number, deviceName: string) => void
): Promise<BluetoothConnectionResult> {
  // Branche A : Bluetooth LE natif Capacitor (application Android Google Play v1.1.3+)
  if (supportsNativeCapacitorBluetooth()) {
    const { BleClient } = await import("@capacitor-community/bluetooth-le");
    await BleClient.initialize({ androidNeverForLocation: true });

    const enabled = await BleClient.isEnabled();
    if (!enabled) {
      try {
        await BleClient.requestEnable();
      } catch {
        throw new Error("Activez le Bluetooth de votre téléphone puis réessayez.");
      }
    }

    const device = await BleClient.requestDevice({
      optionalServices: [HEART_RATE_SERVICE_UUID, BATTERY_SERVICE_UUID],
    });
    const deviceName =
      sanitizeBleDeviceName(device.name) || "Montre / Capteur BLE";
    return connectNativeBluetoothDeviceById(device.deviceId, deviceName, onBpm);
  }

  // Branche B : Web Bluetooth (Google Chrome Android / Desktop)
  if (!supportsWebBluetooth()) {
    throw new Error(
      "Bluetooth direct indisponible sur ce navigateur. Utilisez l'app FolloWeight 1.1.3+ sur Android, Google Chrome, ou importez une capture/fichier ci-dessus."
    );
  }
  const nav = navigator as unknown as {
    bluetooth: {
      requestDevice: (opts: {
        acceptAllDevices?: boolean;
        filters?: Array<{ services: Array<number | string> }>;
        optionalServices?: Array<number | string>;
      }) => Promise<{
        name?: string;
        gatt?: {
          connect: () => Promise<{
            disconnect: () => void;
            getPrimaryService: (svc: string) => Promise<{
              getCharacteristic: (ch: string) => Promise<{
                readValue?: () => Promise<DataView>;
                startNotifications: () => Promise<void>;
                addEventListener: (ev: string, fn: (e: Event) => void) => void;
              }>;
            }>;
          }>;
        };
      }>;
    };
  };

  const device = await nav.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: ["heart_rate", "battery_service"],
  });

  if (!device.gatt) {
    throw new Error("Appareil Bluetooth sans profil GATT compatible.");
  }

  const server = await device.gatt.connect();
  const deviceName = device.name?.trim() || "Montre / Capteur BLE";

  let batteryLevel: number | undefined;
  try {
    const battSvc = await server.getPrimaryService("battery_service");
    const battChar = await battSvc.getCharacteristic("battery_level");
    if (battChar.readValue) {
      const battView = await battChar.readValue();
      if (battView.byteLength >= 1) {
        const pct = battView.getUint8(0);
        if (pct >= 0 && pct <= 100) batteryLevel = pct;
      }
    }
  } catch {
    // noop
  }

  let hasHeartRateStream = false;
  let infoMessageFr: string | undefined;
  try {
    const service = await server.getPrimaryService("heart_rate");
    const char = await service.getCharacteristic("heart_rate_measurement");
    char.addEventListener("characteristicvaluechanged", (ev: Event) => {
      const target = ev.target as unknown as { value?: DataView };
      if (target?.value) {
        const bpm = parseHeartRateMeasurement(target.value);
        if (bpm > 25 && bpm < 240) {
          onBpm(bpm, deviceName);
        }
      }
    });
    await char.startNotifications();
    hasHeartRateStream = true;
  } catch {
    const batteryPart =
      batteryLevel !== undefined ? ` (batterie ${batteryLevel}%)` : "";
    infoMessageFr = `Appareil « ${deviceName} » détecté en Bluetooth${batteryPart}, mais la diffusion cardio standard (0x180D) n'est pas active sur cette montre. Activez « Diffusion FC » dans les réglages de votre montre, ou utilisez le Scan Capture IA / Import fichier juste au-dessus.`;
  }

  return {
    deviceName,
    transport: "web-bluetooth",
    hasHeartRateStream,
    batteryLevel,
    infoMessageFr,
    disconnect: () => {
      try {
        server.disconnect();
      } catch {
        // noop
      }
    },
  };
}

export interface ParsedWearableSnapshot {
  steps?: number;
  activeKcal?: number;
  exerciseMinutes?: number;
  distanceKm?: number;
  weightKg?: number;
  heartRateBpm?: number;
  sourceLabel: string;
}

/**
 * Détecte un appareil Apple tactile (iPhone / iPad / iPod) où Safari/WebKit
 * bloque l'API Web Bluetooth dans tous les navigateurs iOS.
 */
export function isAppleTouchDevice(
  userAgent?: string,
  platform?: string,
  maxTouchPoints?: number
): boolean {
  const ua =
    userAgent ??
    (typeof navigator !== "undefined" ? navigator.userAgent : "");
  const plat =
    platform ??
    (typeof navigator !== "undefined" ? navigator.platform : "");
  const touches =
    maxTouchPoints ??
    (typeof navigator !== "undefined" ? navigator.maxTouchPoints : 0);

  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  if (/Macintosh/i.test(ua) && touches > 1) return true;
  if (/iPhone|iPad|iPod/i.test(plat)) return true;
  return false;
}

/**
 * URL modèle destinée à l'app Raccourcis (Shortcuts) sur iPhone :
 * permet d'injecter directement les pas, kcal actives, cardio et poids du jour
 * dans FolloWeight en 1 toucher depuis l'iPhone.
 */
export function buildIosShortcutSyncUrlTemplate(origin = "https://followeight.com"): string {
  const cleanOrigin = (origin || "https://followeight.com").replace(/\/$/, "");
  return `${cleanOrigin}/?aw_sync=1&steps=[Pas]&kcal=[EnergieActive]&bpm=[FrequenceCardiaque]&weight=[PoidsKg]&ex=[MinutesExercice]`;
}

export function buildUniversalShortcutSyncUrl(
  origin = "https://followeight.com",
  brandName?: string
): string {
  const cleanOrigin = (origin || "https://followeight.com").replace(/\/$/, "");
  const cleanBrand = brandName?.trim() ? `&brand=${encodeURIComponent(brandName.trim())}` : "";
  return `${cleanOrigin}/?fw_sync=1${cleanBrand}&steps=[Pas]&kcal=[KcalActives]&ex=[MinutesSport]&bpm=[CardioBPM]&weight=[PoidsKg]`;
}

function toBoundedMetric(raw: string | null | undefined, min: number, max: number, allowFloat = false): number | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().replace(/\s+/g, "").replace(",", ".");
  if (!cleaned || /^\[.*\]$/.test(cleaned)) return undefined;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < min || n > max) return undefined;
  return allowFloat ? +n.toFixed(2) : Math.round(n);
}

/**
 * Parse les paramètres d'URL envoyés par un Raccourci iOS (`?aw_sync=1&...`) ou un lien universel
 * (`?fw_sync=1&brand=Huawei&steps=...`).
 */
export function parseAppleWatchSyncParams(
  search: string,
  hash = ""
): ParsedWearableSnapshot | null {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);

  if (hash) {
    const cleanHash = hash.startsWith("#") ? hash.slice(1) : hash;
    const hashQuery = cleanHash.includes("?") ? cleanHash.split("?")[1] : cleanHash;
    if (hashQuery && hashQuery.includes("=")) {
      const hp = new URLSearchParams(hashQuery);
      hp.forEach((v, k) => {
        if (!params.has(k)) params.set(k, v);
      });
    }
  }

  const fwMarker = params.get("fw_sync");
  const awMarker = params.get("aw_sync") || params.get("source");
  const isUniversal = fwMarker === "1" || fwMarker === "true";
  const isAppleShortcut =
    awMarker === "1" || awMarker === "true" || awMarker === "apple_shortcut";
  if (!isUniversal && !isAppleShortcut) {
    return null;
  }

  const steps = toBoundedMetric(params.get("steps") ?? params.get("pas"), 0, 120000);
  const activeKcal = toBoundedMetric(
    params.get("kcal") ?? params.get("activeKcal") ?? params.get("move"),
    1,
    6000
  );
  const exerciseMinutes = toBoundedMetric(
    params.get("ex") ?? params.get("exercise") ?? params.get("minutes"),
    1,
    600
  );
  const heartRateBpm = toBoundedMetric(
    params.get("bpm") ?? params.get("hr") ?? params.get("heartRate"),
    30,
    230
  );
  const weightKg = toBoundedMetric(
    params.get("weight") ?? params.get("weightKg") ?? params.get("poids"),
    30,
    280,
    true
  );

  if (
    steps === undefined &&
    activeKcal === undefined &&
    exerciseMinutes === undefined &&
    heartRateBpm === undefined &&
    weightKg === undefined
  ) {
    return null;
  }

  const customBrand = (params.get("brand") || params.get("device") || "").trim();
  const sourceLabel = customBrand
    ? `${customBrand} · Lien Sync`
    : isAppleShortcut
      ? "Apple Watch · Raccourci iOS"
      : "Montre connectée · Lien Sync";

  return {
    steps,
    activeKcal,
    exerciseMinutes,
    heartRateBpm,
    weightKg,
    sourceLabel,
  };
}

function createAppleHealthXmlAccumulator() {
  const stepsByDate = new Map<string, number>();
  const kcalByDate = new Map<string, number>();
  const exerciseByDate = new Map<string, number>();
  let latestWeight: { date: string; kg: number } | undefined;
  let latestHr: { date: string; bpm: number } | undefined;
  let tail = "";

  const feedChunk = (chunk: string) => {
    const combined = tail + chunk;
    const lastClose = combined.lastIndexOf(">");
    if (lastClose === -1) {
      tail = combined.slice(-2048);
      return;
    }
    const completePart = combined.slice(0, lastClose + 1);
    const nextRecStart = combined.lastIndexOf("<Record", lastClose);
    if (nextRecStart > lastClose) {
      tail = combined.slice(nextRecStart);
    } else {
      tail = combined.slice(lastClose + 1);
    }

    const recordRe = /<Record\b([^>]+?)>/g;
    let m: RegExpExecArray | null;
    while ((m = recordRe.exec(completePart)) !== null) {
      const attrs = m[1];
      const typeM = attrs.match(/type="([^"]+)"/);
      if (!typeM) continue;
      const recType = typeM[1];
      const valM = attrs.match(/value="([^"]+)"/);
      const dateM = attrs.match(/startDate="(\d{4}-\d{2}-\d{2})/);
      if (!valM || !dateM) continue;
      const dateKey = dateM[1];

      if (recType === "HKQuantityTypeIdentifierStepCount") {
        const v = toBoundedMetric(valM[1], 0, 120000);
        if (v !== undefined) stepsByDate.set(dateKey, (stepsByDate.get(dateKey) ?? 0) + v);
      } else if (recType === "HKQuantityTypeIdentifierActiveEnergyBurned") {
        const v = toBoundedMetric(valM[1], 1, 6000);
        if (v !== undefined) kcalByDate.set(dateKey, (kcalByDate.get(dateKey) ?? 0) + v);
      } else if (recType === "HKQuantityTypeIdentifierAppleExerciseTime") {
        const v = toBoundedMetric(valM[1], 1, 600);
        if (v !== undefined) exerciseByDate.set(dateKey, (exerciseByDate.get(dateKey) ?? 0) + v);
      } else if (recType === "HKQuantityTypeIdentifierBodyMass") {
        const v = toBoundedMetric(valM[1], 30, 280, true);
        if (v !== undefined && (!latestWeight || dateKey >= latestWeight.date)) {
          latestWeight = { date: dateKey, kg: v };
        }
      } else if (recType === "HKQuantityTypeIdentifierHeartRate") {
        const v = toBoundedMetric(valM[1], 30, 230);
        if (v !== undefined && (!latestHr || dateKey >= latestHr.date)) {
          latestHr = { date: dateKey, bpm: v };
        }
      }
    }
  };

  const finish = (sourceLabel = "Apple Santé (export XML)"): ParsedWearableSnapshot => {
    if (tail) {
      feedChunk("\n>");
      tail = "";
    }
    const allDates = [
      ...Array.from(stepsByDate.keys()),
      ...Array.from(kcalByDate.keys()),
      ...Array.from(exerciseByDate.keys()),
    ].sort();
    const latestDate = allDates.length > 0 ? allDates[allDates.length - 1] : undefined;

    return {
      steps: latestDate ? stepsByDate.get(latestDate) : undefined,
      activeKcal: latestDate ? kcalByDate.get(latestDate) : undefined,
      exerciseMinutes: latestDate ? exerciseByDate.get(latestDate) : undefined,
      weightKg: latestWeight?.kg,
      heartRateBpm: latestHr?.bpm,
      sourceLabel: latestDate ? `${sourceLabel} · ${latestDate}` : sourceLabel,
    };
  };

  return { feedChunk, finish };
}

interface ZipXmlTarget {
  name: string;
  compMethod: number;
  compSize: number;
  localHeaderOffset: number;
}

function readUint64AsNumber(view: DataView, offset: number): number {
  const low = view.getUint32(offset, true);
  const high = view.getUint32(offset + 4, true);
  return high * 4294967296 + low;
}

async function locateZipTargetEntry(blob: Blob): Promise<ZipXmlTarget> {
  const tailLen = Math.min(blob.size, 65557);
  const tailBuf = await blob.slice(blob.size - tailLen, blob.size).arrayBuffer();
  const tailView = new DataView(tailBuf);

  let eocdPos = -1;
  for (let i = tailBuf.byteLength - 22; i >= 0; i--) {
    if (tailView.getUint32(i, true) === 0x06054b50) {
      const commentLen = tailView.getUint16(i + 20, true);
      if (i + 22 + commentLen === tailBuf.byteLength) {
        eocdPos = i;
        break;
      }
    }
  }
  if (eocdPos === -1) {
    throw new Error("Archive ZIP invalide ou corrompue (EOCD introuvable).");
  }

  let cdSize = tailView.getUint32(eocdPos + 12, true);
  let cdOffset = tailView.getUint32(eocdPos + 16, true);

  if (cdOffset === 0xffffffff || cdSize === 0xffffffff) {
    const locPos = eocdPos - 20;
    if (locPos >= 0 && tailView.getUint32(locPos, true) === 0x07064b50) {
      const z64Offset = readUint64AsNumber(tailView, locPos + 8);
      const z64Buf = await blob.slice(z64Offset, z64Offset + 56).arrayBuffer();
      const z64View = new DataView(z64Buf);
      if (z64View.getUint32(0, true) === 0x06064b50) {
        cdSize = readUint64AsNumber(z64View, 40);
        cdOffset = readUint64AsNumber(z64View, 48);
      }
    }
  }

  const cdBuf = await blob.slice(cdOffset, cdOffset + cdSize).arrayBuffer();
  const cdView = new DataView(cdBuf);
  const decoder = new TextDecoder("utf-8");

  let cursor = 0;
  let fallbackCandidate: ZipXmlTarget | null = null;

  while (cursor + 46 <= cdBuf.byteLength) {
    if (cdView.getUint32(cursor, true) !== 0x02014b50) break;
    const compMethod = cdView.getUint16(cursor + 10, true);
    let compSize = cdView.getUint32(cursor + 20, true);
    let uncompSize = cdView.getUint32(cursor + 24, true);
    const nameLen = cdView.getUint16(cursor + 28, true);
    const extraLen = cdView.getUint16(cursor + 30, true);
    const commentLen = cdView.getUint16(cursor + 32, true);
    let localHeaderOffset = cdView.getUint32(cursor + 42, true);

    const name = decoder.decode(new Uint8Array(cdBuf, cursor + 46, nameLen));

    if (
      (compSize === 0xffffffff || uncompSize === 0xffffffff || localHeaderOffset === 0xffffffff) &&
      extraLen >= 4
    ) {
      let exPos = cursor + 46 + nameLen;
      const exEnd = exPos + extraLen;
      while (exPos + 4 <= exEnd) {
        const headerId = cdView.getUint16(exPos, true);
        const dataSize = cdView.getUint16(exPos + 2, true);
        if (headerId === 0x0001) {
          let zPtr = exPos + 4;
          if (uncompSize === 0xffffffff && zPtr + 8 <= exPos + 4 + dataSize) {
            uncompSize = readUint64AsNumber(cdView, zPtr);
            zPtr += 8;
          }
          if (compSize === 0xffffffff && zPtr + 8 <= exPos + 4 + dataSize) {
            compSize = readUint64AsNumber(cdView, zPtr);
            zPtr += 8;
          }
          if (localHeaderOffset === 0xffffffff && zPtr + 8 <= exPos + 4 + dataSize) {
            localHeaderOffset = readUint64AsNumber(cdView, zPtr);
          }
          break;
        }
        exPos += 4 + dataSize;
      }
    }

    const lower = name.toLowerCase();
    const isAppleExportXml =
      !lower.startsWith("__macosx/") &&
      (lower === "export.xml" || lower.endsWith("/export.xml"));

    if (isAppleExportXml) {
      return { name, compMethod, compSize, localHeaderOffset };
    }

    if (
      !fallbackCandidate &&
      !lower.startsWith("__macosx/") &&
      !lower.endsWith("export_cda.xml") &&
      (lower.endsWith(".xml") ||
        lower.endsWith(".csv") ||
        lower.endsWith(".json") ||
        lower.endsWith(".tcx") ||
        lower.endsWith(".gpx"))
    ) {
      fallbackCandidate = { name, compMethod, compSize, localHeaderOffset };
    }

    cursor += 46 + nameLen + extraLen + commentLen;
  }

  if (fallbackCandidate) return fallbackCandidate;
  throw new Error(
    "Aucun fichier export.xml (ni CSV/JSON) trouvé dans l'archive ZIP Apple Santé."
  );
}

async function readStreamChunks(
  stream: ReadableStream<Uint8Array>,
  onText: (chunk: string) => void
): Promise<void> {
  const reader = stream.getReader();
  const decoder = new TextDecoder("utf-8");
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value && value.byteLength > 0) {
      onText(decoder.decode(value, { stream: true }));
    }
  }
  const rest = decoder.decode();
  if (rest) onText(rest);
}

/**
 * Lit et analyse un fichier wearable (.zip Apple Santé en streaming sans saturer la RAM,
 * .xml volumineux, .csv, .json ou .txt).
 */
export async function extractAndParseWearableFile(
  file: Blob,
  fileName = "export.xml"
): Promise<ParsedWearableSnapshot> {
  const magic = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  const isZipMagic =
    magic.length >= 4 &&
    magic[0] === 0x50 &&
    magic[1] === 0x4b &&
    (magic[2] === 0x03 || magic[2] === 0x05);

  if (isZipMagic || fileName.toLowerCase().endsWith(".zip")) {
    const target = await locateZipTargetEntry(file);
    const lhBuf = await file
      .slice(target.localHeaderOffset, target.localHeaderOffset + 30)
      .arrayBuffer();
    const lhView = new DataView(lhBuf);
    if (lhView.getUint32(0, true) !== 0x04034b50) {
      throw new Error("En-tête ZIP local invalide.");
    }
    const lhNameLen = lhView.getUint16(26, true);
    const lhExtraLen = lhView.getUint16(28, true);
    const dataStart = target.localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    const dataSlice = file.slice(dataStart, dataStart + target.compSize);

    let textStream: ReadableStream<Uint8Array>;
    if (target.compMethod === 0) {
      textStream = dataSlice.stream();
    } else if (target.compMethod === 8) {
      if (typeof DecompressionStream === "undefined") {
        throw new Error(
          "Votre navigateur ne supporte pas la décompression ZIP locale (exportez export.xml ou utilisez le Raccourci iOS)."
        );
      }
      textStream = dataSlice
        .stream()
        .pipeThrough(new DecompressionStream("deflate-raw"));
    } else {
      throw new Error(`Méthode de compression ZIP non supportée (${target.compMethod}).`);
    }

    if (target.name.toLowerCase().endsWith(".xml")) {
      const acc = createAppleHealthXmlAccumulator();
      await readStreamChunks(textStream, acc.feedChunk);
      return acc.finish("Apple Santé (export.zip)");
    }

    let collected = "";
    await readStreamChunks(textStream, (chunk) => {
      collected += chunk;
    });
    return parseWearableExportText(target.name, collected);
  }

  // Gros XML (> 2 Mo) : lecture streaming anti-crash iOS Safari
  if (fileName.toLowerCase().endsWith(".xml") && file.size > 2 * 1024 * 1024) {
    const acc = createAppleHealthXmlAccumulator();
    await readStreamChunks(file.stream(), acc.feedChunk);
    return acc.finish("Apple Santé (export.xml)");
  }

  const rawText = await file.text();
  if (rawText.includes("<HealthData") || rawText.includes("HKQuantityTypeIdentifier")) {
    const acc = createAppleHealthXmlAccumulator();
    acc.feedChunk(rawText);
    return acc.finish("Apple Santé (export XML)");
  }
  return parseWearableExportText(fileName, rawText);
}

export interface ParsedWearableSnapshotInternal extends ParsedWearableSnapshot {}

/**
 * Parseur universel pour imports Apple Santé XML, Samsung Health CSV/JSON, Garmin ou Fitbit JSON.
 */
function toBoundedPositive(raw: unknown, min: number, max: number): number | undefined {
  if (raw === null || raw === undefined || typeof raw === "boolean") return undefined;
  const normalized = typeof raw === "string" ? raw.trim().replace(",", ".") : raw;
  if (normalized === "") return undefined;
  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0 || num < min || num > max) return undefined;
  return num;
}

export function parseWearableExportText(
  fileName: string,
  content: string
): ParsedWearableSnapshot {
  const lower = fileName.toLowerCase();
  const trimmed = content.trim();

  // 1. Apple Santé export.xml — regrouper par startDate (YYYY-MM-DD) pour ne jamais sommer plusieurs années
  if (lower.endsWith(".xml") || trimmed.includes("<HealthData") || trimmed.includes("HKQuantityTypeIdentifier")) {
    const stepsByDate = new Map<string, number>();
    const kcalByDate = new Map<string, number>();
    let lastValidWeight: number | undefined;
    let lastWeightDate = "";
    let lastValidHr: number | undefined;
    let lastHrDate = "";
    let matchedRecordTags = 0;

    const recordRegex = /<Record\b([^>]*?)(?:\/>|>)/gi;
    let m: RegExpExecArray | null;
    while ((m = recordRegex.exec(trimmed)) !== null) {
      matchedRecordTags += 1;
      const attrs = m[1];
      const typeMatch = attrs.match(/\btype="([^"]+)"/i);
      const valMatch = attrs.match(/\bvalue="([^"]+)"/i);
      if (!typeMatch || !valMatch) continue;
      const recType = typeMatch[1];
      const dateMatch = attrs.match(/\bstartDate="(\d{4}-\d{2}-\d{2})/i);
      const dateKey = dateMatch ? dateMatch[1] : "undated";

      if (recType === "HKQuantityTypeIdentifierStepCount") {
        const v = toBoundedPositive(valMatch[1], 1, 65000);
        if (v !== undefined) {
          stepsByDate.set(dateKey, (stepsByDate.get(dateKey) ?? 0) + v);
        }
      } else if (recType === "HKQuantityTypeIdentifierActiveEnergyBurned") {
        const v = toBoundedPositive(valMatch[1], 1, 6000);
        if (v !== undefined) {
          kcalByDate.set(dateKey, (kcalByDate.get(dateKey) ?? 0) + v);
        }
      } else if (recType === "HKQuantityTypeIdentifierBodyMass") {
        const v = toBoundedPositive(valMatch[1], 30, 250);
        if (v !== undefined && (dateKey === "undated" || dateKey >= lastWeightDate)) {
          lastValidWeight = +v.toFixed(2);
          if (dateKey !== "undated") lastWeightDate = dateKey;
        }
      } else if (recType === "HKQuantityTypeIdentifierHeartRate") {
        const v = toBoundedPositive(valMatch[1], 30, 240);
        if (v !== undefined && (dateKey === "undated" || dateKey >= lastHrDate)) {
          lastValidHr = Math.round(v);
          if (dateKey !== "undated") lastHrDate = dateKey;
        }
      }
    }

    const pickLatestSum = (map: Map<string, number>, maxVal: number): number | undefined => {
      if (map.size === 0) return undefined;
      const datedKeys = [...map.keys()].filter((k) => k !== "undated").sort();
      const targetKey = datedKeys.length > 0 ? datedKeys[datedKeys.length - 1] : "undated";
      const total = map.get(targetKey);
      return total !== undefined && total > 0 ? Math.min(maxVal, Math.round(total)) : undefined;
    };

    let steps = pickLatestSum(stepsByDate, 65000);
    let activeKcal = pickLatestSum(kcalByDate, 6000);

    // Fallback si XML simplifié sans balise <Record ...>
    if (matchedRecordTags === 0) {
      let rawSteps = 0;
      const stepRegex = /HKQuantityTypeIdentifierStepCount"[^>]*value="(\d+(?:\.\d+)?)"/g;
      while ((m = stepRegex.exec(trimmed)) !== null) {
        const v = toBoundedPositive(m[1], 1, 65000);
        if (v !== undefined) rawSteps += v;
      }
      steps = rawSteps > 0 ? Math.min(65000, Math.round(rawSteps)) : undefined;

      let rawKcal = 0;
      const kcalRegex = /HKQuantityTypeIdentifierActiveEnergyBurned"[^>]*value="(\d+(?:\.\d+)?)"/g;
      while ((m = kcalRegex.exec(trimmed)) !== null) {
        const v = toBoundedPositive(m[1], 1, 6000);
        if (v !== undefined) rawKcal += v;
      }
      activeKcal = rawKcal > 0 ? Math.min(6000, Math.round(rawKcal)) : undefined;

      const weightMatches = [...trimmed.matchAll(/HKQuantityTypeIdentifierBodyMass"[^>]*value="(\d+(?:\.\d+)?)"/g)];
      for (const wm of weightMatches) {
        const v = toBoundedPositive(wm[1], 30, 250);
        if (v !== undefined) lastValidWeight = +v.toFixed(2);
      }
      const hrMatches = [...trimmed.matchAll(/HKQuantityTypeIdentifierHeartRate"[^>]*value="(\d+(?:\.\d+)?)"/g)];
      for (const hm of hrMatches) {
        const v = toBoundedPositive(hm[1], 30, 240);
        if (v !== undefined) lastValidHr = Math.round(v);
      }
    }

    return {
      steps,
      activeKcal,
      weightKg: lastValidWeight,
      heartRateBpm: lastValidHr,
      sourceLabel: "Import Apple Santé XML",
    };
  }

  // 1b. Garmin / Polar / Huawei / Suunto / Coros TCX (Training Center XML)
  if (lower.endsWith(".tcx") || trimmed.includes("<TrainingCenterDatabase")) {
    let totalKcal = 0;
    const calRegex = /<Calories>(\d+(?:\.\d+)?)<\/Calories>/gi;
    let m: RegExpExecArray | null;
    while ((m = calRegex.exec(trimmed)) !== null) {
      const v = toBoundedPositive(m[1], 1, 6000);
      if (v !== undefined) totalKcal += v;
    }

    let totalSeconds = 0;
    const timeRegex = /<TotalTimeSeconds>(\d+(?:\.\d+)?)<\/TotalTimeSeconds>/gi;
    while ((m = timeRegex.exec(trimmed)) !== null) {
      const v = toBoundedPositive(m[1], 1, 86400);
      if (v !== undefined) totalSeconds += v;
    }

    const hrRegex = /<(?:Average)?HeartRateBpm[^>]*>[\s\S]*?<Value>(\d+(?:\.\d+)?)<\/Value>/gi;
    let hrSum = 0;
    let hrCount = 0;
    while ((m = hrRegex.exec(trimmed)) !== null) {
      const v = toBoundedPositive(m[1], 30, 240);
      if (v !== undefined) {
        hrSum += v;
        hrCount += 1;
      }
    }

    const activeKcal = totalKcal > 0 ? Math.min(8000, Math.round(totalKcal)) : undefined;
    const exerciseMinutes = totalSeconds >= 60 ? Math.min(600, Math.round(totalSeconds / 60)) : undefined;
    const heartRateBpm = hrCount > 0 ? Math.round(hrSum / hrCount) : undefined;
    const tcxBrand = lower.includes("polar")
      ? "Import Polar TCX"
      : lower.includes("garmin")
        ? "Import Garmin TCX"
        : lower.includes("huawei")
          ? "Import Huawei TCX"
          : lower.includes("suunto")
            ? "Import Suunto TCX"
            : lower.includes("coros")
              ? "Import Coros TCX"
              : "Import Montre TCX";
    return {
      activeKcal,
      exerciseMinutes,
      heartRateBpm,
      sourceLabel: tcxBrand,
    };
  }

  // 1c. GPX (Strava / Garmin / Suunto / Coros / Amazfit / Huawei)
  if (lower.endsWith(".gpx") || trimmed.includes("<gpx")) {
    const trkRegex = /<trkpt\b[^>]*lat="([-0-9.]+)"[^>]*lon="([-0-9.]+)"[^>]*>/gi;
    let m: RegExpExecArray | null;
    let prevLat: number | null = null;
    let prevLon: number | null = null;
    let totalKm = 0;
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    while ((m = trkRegex.exec(trimmed)) !== null) {
      const lat = Number(m[1]);
      const lon = Number(m[2]);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        if (prevLat !== null && prevLon !== null) {
          const dLat = toRad(lat - prevLat);
          const dLon = toRad(lon - prevLon);
          const a =
            Math.sin(dLat / 2) ** 2 +
            Math.cos(toRad(prevLat)) * Math.cos(toRad(lat)) * Math.sin(dLon / 2) ** 2;
          const dist = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
          if (dist > 0 && dist < 5) totalKm += dist;
        }
        prevLat = lat;
        prevLon = lon;
      }
    }

    const timeMatches = [...trimmed.matchAll(/<time>([^<]+)<\/time>/gi)]
      .map((tm) => Date.parse(tm[1]))
      .filter((ts) => Number.isFinite(ts));
    let exerciseMinutes: number | undefined;
    if (timeMatches.length >= 2) {
      const diffMin = Math.round((Math.max(...timeMatches) - Math.min(...timeMatches)) / 60000);
      if (diffMin >= 1 && diffMin <= 720) {
        exerciseMinutes = diffMin;
      }
    }

    const hrMatches = [...trimmed.matchAll(/<(?:[a-z0-9_]+:)?hr>(\d{2,3})<\/(?:[a-z0-9_]+:)?hr>/gi)];
    let hrSum = 0;
    let hrCount = 0;
    for (const hm of hrMatches) {
      const v = toBoundedPositive(hm[1], 30, 240);
      if (v !== undefined) {
        hrSum += v;
        hrCount += 1;
      }
    }
    const heartRateBpm = hrCount > 0 ? Math.round(hrSum / hrCount) : undefined;
    const activeKcal =
      totalKm >= 0.1
        ? Math.min(6000, Math.round(totalKm * 62))
        : exerciseMinutes
          ? Math.min(6000, Math.round(exerciseMinutes * 7))
          : undefined;

    const gpxBrand = lower.includes("strava")
      ? "Import Strava GPX"
      : lower.includes("suunto")
        ? "Import Suunto GPX"
        : lower.includes("coros")
          ? "Import Coros GPX"
          : lower.includes("garmin")
            ? "Import Garmin GPX"
            : "Import Montre GPX";

    return {
      activeKcal,
      exerciseMinutes,
      heartRateBpm,
      sourceLabel: gpxBrand,
    };
  }

  // 2. JSON toutes marques (Samsung / Garmin / Fitbit / Huawei / Xiaomi / Zepp / Withings / Oura / WHOOP)
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown> | Array<Record<string, unknown>>;
      const rawObj = Array.isArray(parsed) ? parsed[parsed.length - 1] ?? {} : parsed;
      const nestedSummary =
        rawObj.summary && typeof rawObj.summary === "object"
          ? (rawObj.summary as Record<string, unknown>)
          : rawObj.data && typeof rawObj.data === "object" && !Array.isArray(rawObj.data)
            ? (rawObj.data as Record<string, unknown>)
            : undefined;
      const obj = { ...(nestedSummary ?? {}), ...rawObj };

      const stepsVal = toBoundedPositive(
        obj.steps ?? obj.step_count ?? obj.totalSteps ?? obj.dailySteps ?? obj.step,
        1,
        100000
      );
      let kcalVal = toBoundedPositive(
        obj.activeKcal ??
          obj.activeKilocalories ??
          obj.active_calories ??
          obj.caloriesBurned ??
          obj.calories ??
          obj.calorie ??
          obj.cal,
        1,
        8000
      );
      if (kcalVal === undefined && obj.kilojoule !== undefined) {
        const kj = toBoundedPositive(obj.kilojoule, 10, 35000);
        if (kj !== undefined) kcalVal = Math.round(kj / 4.184);
      }
      const exVal = toBoundedPositive(
        obj.exerciseMinutes ??
          obj.activeMinutes ??
          obj.active_minutes ??
          obj.moderateIntensityMinutes ??
          obj.durationMinutes,
        1,
        600
      );
      const weightVal = toBoundedPositive(
        obj.weightKg ?? obj.weight ?? obj.bodyMassKg ?? obj.bodyWeightKg,
        30,
        250
      );
      const hrVal = toBoundedPositive(
        obj.heartRateBpm ??
          obj.restingHeartRate ??
          obj.avgHeartRate ??
          obj.average_heart_rate ??
          obj.heartRate ??
          obj.heartrate ??
          obj.bpm ??
          obj.hr,
        30,
        240
      );

      const jsonBrand = lower.includes("garmin")
        ? "Import Garmin JSON"
        : lower.includes("fitbit")
          ? "Import Fitbit JSON"
          : lower.includes("huawei") || lower.includes("honor")
            ? "Import Huawei / Honor JSON"
            : lower.includes("xiaomi") || lower.includes("zepp") || lower.includes("amazfit")
              ? "Import Xiaomi / Zepp JSON"
              : lower.includes("polar")
                ? "Import Polar JSON"
                : lower.includes("withings")
                  ? "Import Withings JSON"
                  : lower.includes("oura")
                    ? "Import Oura Ring JSON"
                    : lower.includes("whoop")
                      ? "Import WHOOP JSON"
                      : lower.includes("samsung")
                        ? "Import Samsung JSON"
                        : "Import Montre JSON";

      return {
        steps: stepsVal !== undefined ? Math.round(stepsVal) : undefined,
        activeKcal: kcalVal !== undefined ? Math.round(kcalVal) : undefined,
        exerciseMinutes: exVal !== undefined ? Math.round(exVal) : undefined,
        weightKg: weightVal !== undefined ? +weightVal.toFixed(2) : undefined,
        heartRateBpm: hrVal !== undefined ? Math.round(hrVal) : undefined,
        sourceLabel: jsonBrand,
      };
    } catch {
      // continue vers parseur CSV/texte
    }
  }

  // 3. CSV toutes marques (`steps,calorie,heart_rate,weight,active_minutes`)
  const lines = trimmed.split(/\r?\n/).filter(Boolean);
  if (lines.length >= 2) {
    const header = lines[0].toLowerCase().split(/[,;\t]/).map((h) => h.trim());
    const last = lines[lines.length - 1].split(/[,;\t]/).map((c) => c.trim());
    const findCol = (names: string[], min: number, max: number): number | undefined => {
      const idx = header.findIndex((h) => names.some((n) => h.includes(n)));
      if (idx === -1) return undefined;
      return toBoundedPositive(last[idx], min, max);
    };
    const steps = findCol(["step", "pas"], 1, 100000);
    const activeKcal = findCol(["kcal", "calor", "energy", "burn"], 1, 8000);
    const exerciseMinutes = findCol(["exercise", "active_min", "duration", "duree"], 1, 600);
    const weightKg = findCol(["weight", "poids", "mass"], 30, 250);
    const heartRateBpm = findCol(["heart", "bpm", "pulse", "fc", "hr"], 30, 240);
    if (steps || activeKcal || exerciseMinutes || weightKg || heartRateBpm) {
      const csvBrand = lower.includes("huawei")
        ? "Import Huawei CSV"
        : lower.includes("zepp") || lower.includes("xiaomi") || lower.includes("amazfit")
          ? "Import Xiaomi / Zepp CSV"
          : lower.includes("garmin")
            ? "Import Garmin CSV"
            : lower.includes("withings")
              ? "Import Withings CSV"
              : lower.includes("polar") || lower.includes("suunto")
                ? "Import Polar / Suunto CSV"
                : "Import Montre CSV";
      return {
        steps: steps !== undefined ? Math.round(steps) : undefined,
        activeKcal: activeKcal !== undefined ? Math.round(activeKcal) : undefined,
        exerciseMinutes: exerciseMinutes !== undefined ? Math.round(exerciseMinutes) : undefined,
        weightKg: weightKg !== undefined ? +weightKg.toFixed(2) : undefined,
        heartRateBpm: heartRateBpm !== undefined ? Math.round(heartRateBpm) : undefined,
        sourceLabel: csvBrand,
      };
    }
  }

  // 4. Fallback regex libre
  const stepsM = trimmed.match(/(\d{3,6})\s*(?:pas|steps)/i);
  const bpmM = trimmed.match(/(\d{2,3})\s*(?:bpm)/i);
  const weightM = trimmed.match(/(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:kg)/i);
  const stepsParsed = stepsM ? toBoundedPositive(stepsM[1], 100, 100000) : undefined;
  const bpmParsed = bpmM ? toBoundedPositive(bpmM[1], 30, 240) : undefined;
  const weightParsed = weightM ? toBoundedPositive(weightM[1], 30, 250) : undefined;
  return {
    steps: stepsParsed !== undefined ? Math.round(stepsParsed) : undefined,
    heartRateBpm: bpmParsed !== undefined ? Math.round(bpmParsed) : undefined,
    weightKg: weightParsed !== undefined ? +weightParsed.toFixed(2) : undefined,
    sourceLabel: "Import texte montre",
  };
}

// ---------- GOOGLE HEALTH CONNECT (Android @capgo/capacitor-health v7.2.x) ----------

export interface HealthConnectSyncResult {
  available: boolean;
  authorized: boolean;
  snapshot: ParsedWearableSnapshot | null;
  messageFr: string;
}

export interface HealthMetricSampleLike {
  value: number;
  startDate: string;
  endDate: string;
  sourceId?: string;
  sourceName?: string;
}

export function supportsNativeHealthConnect(): boolean {
  if (typeof window === "undefined") return false;
  const cap = (
    window as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        isPluginAvailable?: (name: string) => boolean;
      };
    }
  ).Capacitor;
  return Boolean(
    cap?.isNativePlatform?.() && cap?.isPluginAvailable?.("Health")
  );
}

export function getTodayStartEndIso(nowMs: number = Date.now()): {
  startDate: string;
  endDate: string;
} {
  const now = new Date(nowMs);
  const startOfDay = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0
  );
  return {
    startDate: startOfDay.toISOString(),
    endDate: now.toISOString(),
  };
}

/**
 * Agrège des échantillons cumulables (pas, kcal) par source pour éviter de doubler
 * le total lorsque téléphone + appli montre écrivent tous les deux dans Health Connect.
 */
export function aggregateHealthConnectSamples(
  samples: HealthMetricSampleLike[],
  minTotal = 1,
  maxTotal = 120000
): number | undefined {
  if (!Array.isArray(samples) || samples.length === 0) return undefined;
  const totalsBySource = new Map<string, number>();
  for (const s of samples) {
    if (!Number.isFinite(s.value) || s.value <= 0) continue;
    const key = s.sourceId?.trim() || s.sourceName?.trim() || "default";
    totalsBySource.set(key, (totalsBySource.get(key) ?? 0) + s.value);
  }
  if (totalsBySource.size === 0) return undefined;
  const best = Math.max(...totalsBySource.values());
  if (!Number.isFinite(best) || best < minTotal) return undefined;
  return Math.min(maxTotal, Math.round(best));
}

/**
 * Agrège la distance Health Connect (exprimée en mètres par le plugin) en km
 * en conservant la source la plus élevée pour éviter les doublons téléphone + montre.
 */
export function aggregateHealthConnectDistanceKm(
  samples: HealthMetricSampleLike[]
): number | undefined {
  if (!Array.isArray(samples) || samples.length === 0) return undefined;
  const totalsBySource = new Map<string, number>();
  for (const s of samples) {
    if (!Number.isFinite(s.value) || s.value <= 0) continue;
    const key = s.sourceId?.trim() || s.sourceName?.trim() || "default";
    totalsBySource.set(key, (totalsBySource.get(key) ?? 0) + s.value);
  }
  if (totalsBySource.size === 0) return undefined;
  const bestMeters = Math.max(...totalsBySource.values());
  const km = bestMeters / 1000;
  if (!Number.isFinite(km) || km < 0.01) return undefined;
  return Math.min(200, +km.toFixed(2));
}

export function formatLastSyncRelativeFr(
  iso?: string,
  nowMs: number = Date.now()
): string {
  if (!iso) return "Non synchronisé";
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return "Non synchronisé";
  const diffSec = Math.max(0, Math.floor((nowMs - parsed) / 1000));
  if (diffSec < 60) return "À l'instant";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Il y a ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Il y a ${diffHours} h`;
  try {
    return new Date(parsed).toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "short",
    });
  } catch {
    return "Synchronisé";
  }
}

export function isHealthConnectWearableLinked(
  wearable?: WearableSyncState | null
): boolean {
  if (!wearable) return false;
  if (wearable.healthConnectLinked) return true;
  return Boolean(wearable.deviceName?.toLowerCase().includes("health connect"));
}

export function pickLatestHealthSample(
  samples: HealthMetricSampleLike[],
  minVal: number,
  maxVal: number,
  decimals = 0
): number | undefined {
  if (!Array.isArray(samples) || samples.length === 0) return undefined;
  const sorted = [...samples]
    .filter((s) => Number.isFinite(s.value) && s.value >= minVal && s.value <= maxVal)
    .sort((a, b) => (b.endDate || b.startDate).localeCompare(a.endDate || a.startDate));
  if (sorted.length === 0) return undefined;
  const val = sorted[0].value;
  return decimals > 0 ? +val.toFixed(decimals) : Math.round(val);
}

export async function syncHealthConnectToday(
  options?: { requestPermissions?: boolean }
): Promise<HealthConnectSyncResult> {
  if (!supportsNativeHealthConnect()) {
    return {
      available: false,
      authorized: false,
      snapshot: null,
      messageFr:
        "Google Health Connect est disponible dans l'application Android FolloWeight (version 1.1.4+).",
    };
  }

  const { Health } = await import("@capgo/capacitor-health");
  const avail = await Health.isAvailable();
  if (!avail.available) {
    return {
      available: false,
      authorized: false,
      snapshot: null,
      messageFr:
        "Google Health Connect (« Santé Connect ») n'est pas installé ou activé sur ce téléphone. Installez ou activez « Santé Connect » depuis le Google Play Store puis réessayez.",
    };
  }

  const readTypes: Array<"steps" | "calories" | "distance" | "heartRate" | "weight"> = [
    "steps",
    "calories",
    "distance",
    "heartRate",
    "weight",
  ];

  const auth = options?.requestPermissions
    ? await Health.requestAuthorization({ read: readTypes, write: [] })
    : await Health.checkAuthorization({ read: readTypes });

  const grantedSet = new Set(auth.readAuthorized ?? []);
  if (grantedSet.size === 0) {
    return {
      available: true,
      authorized: false,
      snapshot: null,
      messageFr: options?.requestPermissions
        ? "Autorisation Health Connect refusée ou incomplète. Ouvrez « Santé Connect » sur votre téléphone pour autoriser FolloWeight."
        : "",
    };
  }

  const { startDate, endDate } = getTodayStartEndIso();
  let steps: number | undefined;
  let activeKcal: number | undefined;
  let distanceKm: number | undefined;
  let heartRateBpm: number | undefined;
  let weightKg: number | undefined;

  if (grantedSet.has("steps")) {
    try {
      const res = await Health.readSamples({
        dataType: "steps",
        startDate,
        endDate,
        limit: 1000,
        ascending: false,
      });
      steps = aggregateHealthConnectSamples(res.samples, 1, 120000);
    } catch {
      // ignorer l'échec isolé
    }
  }

  if (grantedSet.has("calories")) {
    try {
      const res = await Health.readSamples({
        dataType: "calories",
        startDate,
        endDate,
        limit: 1000,
        ascending: false,
      });
      activeKcal = aggregateHealthConnectSamples(res.samples, 1, 8000);
    } catch {
      // noop
    }
  }

  if (grantedSet.has("distance")) {
    try {
      const res = await Health.readSamples({
        dataType: "distance",
        startDate,
        endDate,
        limit: 1000,
        ascending: false,
      });
      distanceKm = aggregateHealthConnectDistanceKm(res.samples);
    } catch {
      // noop
    }
  }

  if (grantedSet.has("heartRate")) {
    try {
      const res = await Health.readSamples({
        dataType: "heartRate",
        startDate,
        endDate,
        limit: 100,
        ascending: false,
      });
      heartRateBpm = pickLatestHealthSample(res.samples, 30, 230, 0);
    } catch {
      // noop
    }
  }

  if (grantedSet.has("weight")) {
    try {
      const res = await Health.readSamples({
        dataType: "weight",
        startDate,
        endDate,
        limit: 20,
        ascending: false,
      });
      weightKg = pickLatestHealthSample(res.samples, 30, 250, 2);
    } catch {
      // noop
    }
  }

  const hasAny =
    steps !== undefined ||
    activeKcal !== undefined ||
    distanceKm !== undefined ||
    heartRateBpm !== undefined ||
    weightKg !== undefined;

  if (!hasAny) {
    return {
      available: true,
      authorized: true,
      snapshot: null,
      messageFr:
        "Health Connect connecté, mais aucune donnée n'est encore partagée pour aujourd'hui. Vérifiez dans votre appli montre (Samsung Health, Huawei Santé, Zepp, Fitbit, Garmin…) que la synchro vers « Santé Connect » est activée.",
    };
  }

  const snapshot: ParsedWearableSnapshot = {
    steps,
    activeKcal,
    distanceKm,
    heartRateBpm,
    weightKg,
    sourceLabel: "Health Connect · Auto",
  };

  const parts: string[] = [];
  if (steps !== undefined) parts.push(`${steps.toLocaleString("fr-FR")} pas`);
  if (activeKcal !== undefined) parts.push(`${activeKcal} kcal actives`);
  if (distanceKm !== undefined) parts.push(`${distanceKm.toFixed(1).replace(".", ",")} km`);
  if (heartRateBpm !== undefined) parts.push(`${heartRateBpm} BPM`);
  if (weightKg !== undefined) parts.push(`${weightKg} kg`);

  return {
    available: true,
    authorized: true,
    snapshot,
    messageFr: `Health Connect synchronisé : ${parts.join(" · ")}`,
  };
}

export async function openHealthConnectPermissionsPrompt(): Promise<void> {
  if (!supportsNativeHealthConnect()) return;
  try {
    const { Health } = await import("@capgo/capacitor-health");
    await Health.requestAuthorization({
      read: ["steps", "calories", "distance", "heartRate", "weight"],
      write: [],
    });
  } catch {
    // noop
  }
}
