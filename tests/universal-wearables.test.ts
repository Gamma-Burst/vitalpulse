import { afterEach, describe, expect, it } from "vitest";
import {
  aggregateHealthConnectDistanceKm,
  aggregateHealthConnectSamples,
  buildUniversalShortcutSyncUrl,
  decodeBase64ToUint8Array,
  formatLastSyncRelativeFr,
  getTodayStartEndIso,
  HEART_RATE_MEASUREMENT_CHAR_UUID,
  HEART_RATE_SERVICE_UUID,
  isHealthConnectWearableLinked,
  parseAppleWatchSyncParams,
  parseBleAdvertisementSignature,
  parseWearableExportText,
  pickLatestHealthSample,
  sanitizeBleDeviceName,
  searchWearableEcosystems,
  sortDiscoveredBleDevices,
  supportsAndroidCompanionDeviceManager,
  supportsAnyBluetooth,
  supportsNativeCapacitorBluetooth,
  supportsNativeHealthConnect,
  WEARABLE_ECOSYSTEMS,
} from "@/lib/wearables-bridge";

describe("Universal Wearables Hub (All Brands)", () => {
  it("exposes 10 wearable ecosystems covering 25+ watch, band & ring brands", () => {
    expect(WEARABLE_ECOSYSTEMS.length).toBe(10);
    const ids = WEARABLE_ECOSYSTEMS.map((e) => e.id);
    expect(ids).toContain("huawei_honor");
    expect(ids).toContain("polar_suunto_coros");
    expect(ids).toContain("withings_rings");
    expect(ids).toContain("other_universal");

    for (const eco of WEARABLE_ECOSYSTEMS) {
      expect(eco.brands.length).toBeGreaterThanOrEqual(4);
      expect(eco.exportHintFr.length).toBeGreaterThan(10);
    }
  });

  it("filters ecosystems case-insensitively and accent-insensitively by brand", () => {
    expect(searchWearableEcosystems("").length).toBe(10);
    expect(searchWearableEcosystems("huawei")[0]?.id).toBe("huawei_honor");
    expect(searchWearableEcosystems("Santé").some((e) => e.id === "apple_watch")).toBe(true);
    expect(searchWearableEcosystems("oura")[0]?.id).toBe("withings_rings");
    expect(searchWearableEcosystems("coros")[0]?.id).toBe("polar_suunto_coros");
    expect(searchWearableEcosystems("decathlon")[0]?.id).toBe("ble_hr");
    expect(searchWearableEcosystems("marqueinexistante123")).toEqual([]);
  });

  it("parses TCX exports from Polar / Garmin / Huawei / Suunto / Coros", () => {
    const sampleTcx = `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase>
  <Activities>
    <Activity Sport="Running">
      <Lap>
        <TotalTimeSeconds>2400</TotalTimeSeconds>
        <Calories>420</Calories>
        <AverageHeartRateBpm><Value>146</Value></AverageHeartRateBpm>
      </Lap>
    </Activity>
  </Activities>
</TrainingCenterDatabase>`;
    const parsed = parseWearableExportText("polar-run.tcx", sampleTcx);
    expect(parsed.activeKcal).toBe(420);
    expect(parsed.exerciseMinutes).toBe(40);
    expect(parsed.heartRateBpm).toBe(146);
    expect(parsed.sourceLabel).toBe("Import Polar TCX");
  });

  it("parses GPX tracks with coordinates, timestamps, and heart rate extensions", () => {
    const sampleGpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1">
  <trk><trkseg>
    <trkpt lat="48.8566" lon="2.3522"><time>2026-11-27T10:00:00Z</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>138</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>
    <trkpt lat="48.8666" lon="2.3522"><time>2026-11-27T10:25:00Z</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>152</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>
  </trkseg></trk>
</gpx>`;
    const parsed = parseWearableExportText("activity-morning.gpx", sampleGpx);
    expect(parsed.exerciseMinutes).toBe(25);
    expect(parsed.heartRateBpm).toBe(145);
    expect(parsed.activeKcal).toBeGreaterThan(50);
    expect(parsed.sourceLabel).toBe("Import Activité GPX");
  });

  it("parses Huawei/Zepp/WHOOP/Withings JSON & CSV exports", () => {
    const huaweiJson = JSON.stringify({
      summary: { totalSteps: 9120, caloriesBurned: 385, activeMinutes: 42 },
      avgHeartRate: 63,
      weightKg: 71.5,
    });
    const parsedJson = parseWearableExportText("huawei-health.json", huaweiJson);
    expect(parsedJson.steps).toBe(9120);
    expect(parsedJson.activeKcal).toBe(385);
    expect(parsedJson.exerciseMinutes).toBe(42);
    expect(parsedJson.heartRateBpm).toBe(63);
    expect(parsedJson.weightKg).toBe(71.5);
    expect(parsedJson.sourceLabel).toBe("Import Huawei / Honor JSON");

    const whoopKj = JSON.stringify({ kilojoule: 2092, average_heart_rate: 141 });
    const parsedWhoop = parseWearableExportText("whoop-day.json", whoopKj);
    expect(parsedWhoop.activeKcal).toBe(500);
    expect(parsedWhoop.heartRateBpm).toBe(141);
    expect(parsedWhoop.sourceLabel).toBe("Import WHOOP JSON");

    const zeppCsv = "date,step,calorie,active_min,heart_rate\n2026-11-27,10450,430,50,61";
    const parsedCsv = parseWearableExportText("zepp-export.csv", zeppCsv);
    expect(parsedCsv.steps).toBe(10450);
    expect(parsedCsv.activeKcal).toBe(430);
    expect(parsedCsv.exerciseMinutes).toBe(50);
    expect(parsedCsv.heartRateBpm).toBe(61);
    expect(parsedCsv.sourceLabel).toBe("Import Xiaomi / Zepp CSV");
  });

  it("supports universal fw_sync links alongside backward-compatible aw_sync links", () => {
    const tpl = buildUniversalShortcutSyncUrl("https://followeight.com", "Huawei");
    expect(tpl).toContain("https://followeight.com/?fw_sync=1&brand=Huawei");

    const universal = parseAppleWatchSyncParams(
      "?fw_sync=1&brand=Garmin&steps=9400&kcal=410&ex=35&bpm=62&weight=72.4"
    );
    expect(universal).toEqual({
      steps: 9400,
      activeKcal: 410,
      exerciseMinutes: 35,
      heartRateBpm: 62,
      weightKg: 72.4,
      sourceLabel: "Garmin · Lien Sync",
    });

    const legacyApple = parseAppleWatchSyncParams("?aw_sync=1&steps=8200");
    expect(legacyApple?.steps).toBe(8200);
    expect(legacyApple?.sourceLabel).toBe("Apple Watch · Raccourci iOS");
  });

  afterEach(() => {
    delete (globalThis as Record<string, unknown>).window;
    delete (globalThis as Record<string, unknown>).navigator;
  });

  it("detects native Capacitor BluetoothLe plugin across Android 1.1.2 vs 1.1.3", () => {
    expect(HEART_RATE_SERVICE_UUID).toBe("0000180d-0000-1000-8000-00805f9b34fb");
    expect(HEART_RATE_MEASUREMENT_CHAR_UUID).toBe("00002a37-0000-1000-8000-00805f9b34fb");

    // Environnement serveur sans window
    expect(supportsNativeCapacitorBluetooth()).toBe(false);
    expect(supportsAnyBluetooth()).toBe(false);

    // Capacitor Android 1.1.2 (sans BluetoothLe)
    (globalThis as Record<string, unknown>).window = {
      Capacitor: {
        isNativePlatform: () => true,
        isPluginAvailable: (name: string) => name !== "BluetoothLe",
      },
    };
    expect(supportsNativeCapacitorBluetooth()).toBe(false);

    // Capacitor Android 1.1.3 (avec BluetoothLe natif)
    (globalThis as Record<string, unknown>).window = {
      Capacitor: {
        isNativePlatform: () => true,
        isPluginAvailable: (name: string) => name === "BluetoothLe",
      },
    };
    expect(supportsNativeCapacitorBluetooth()).toBe(true);
    expect(supportsAnyBluetooth()).toBe(true);
  });

  it("filters out Unknown and raw MAC names and prioritizes named/bonded BLE devices", () => {
    expect(sanitizeBleDeviceName("Unknown")).toBeNull();
    expect(sanitizeBleDeviceName("  ")).toBeNull();
    expect(sanitizeBleDeviceName(null)).toBeNull();
    expect(sanitizeBleDeviceName("3F:EF:40:F7:63:D1")).toBeNull();
    expect(sanitizeBleDeviceName(undefined, "HUAWEI WATCH GT 4")).toBe("HUAWEI WATCH GT 4");
    expect(sanitizeBleDeviceName("Polar H10")).toBe("Polar H10");

    const sorted = sortDiscoveredBleDevices([
      {
        deviceId: "1",
        name: "Capteur sans nom (F3:AE)",
        hasRealName: false,
        bonded: false,
        hasHeartRateService: false,
        rssi: -50,
      },
      {
        deviceId: "2",
        name: "HUAWEI WATCH GT 4",
        hasRealName: true,
        bonded: true,
        hasHeartRateService: false,
        rssi: -70,
      },
      {
        deviceId: "3",
        name: "Polar H10",
        hasRealName: true,
        bonded: false,
        hasHeartRateService: true,
        rssi: -65,
      },
    ]);

    expect(sorted.map((d) => d.name)).toEqual([
      "Polar H10",
      "HUAWEI WATCH GT 4",
      "Capteur sans nom (F3:AE)",
    ]);
  });

  it("detects native Health Connect plugin and avoids double-counting across sources", () => {
    expect(supportsNativeHealthConnect()).toBe(false);

    (globalThis as Record<string, unknown>).window = {
      Capacitor: {
        isNativePlatform: () => true,
        isPluginAvailable: (name: string) => name === "Health",
      },
    };
    expect(supportsNativeHealthConnect()).toBe(true);

    const { startDate, endDate } = getTodayStartEndIso(new Date(2026, 10, 27, 15, 30, 0).getTime());
    expect(Date.parse(endDate)).toBeGreaterThan(Date.parse(startDate));

    // Deux sources (téléphone + Huawei/Samsung) ne doivent pas être additionnées
    const dedupedSteps = aggregateHealthConnectSamples([
      { value: 4200, startDate, endDate, sourceId: "com.huawei.health" },
      { value: 5100, startDate, endDate, sourceId: "com.huawei.health" },
      { value: 6800, startDate, endDate, sourceId: "com.google.android.apps.fitness" },
    ]);
    expect(dedupedSteps).toBe(9300);

    const latestHr = pickLatestHealthSample(
      [
        { value: 72, startDate: "2026-11-27T08:00:00Z", endDate: "2026-11-27T08:00:00Z" },
        { value: 64, startDate: "2026-11-27T14:00:00Z", endDate: "2026-11-27T14:00:00Z" },
      ],
      30,
      230
    );
    expect(latestHr).toBe(64);
  });

  it("aggregates Health Connect distance in km, formats relative sync time, and detects linked state", () => {
    const distKm = aggregateHealthConnectDistanceKm([
      { value: 2450, startDate: "2026-11-27T08:00:00Z", endDate: "2026-11-27T09:00:00Z", sourceId: "com.huawei.health" },
      { value: 3150, startDate: "2026-11-27T12:00:00Z", endDate: "2026-11-27T13:00:00Z", sourceId: "com.huawei.health" },
      { value: 4100, startDate: "2026-11-27T08:00:00Z", endDate: "2026-11-27T13:00:00Z", sourceId: "com.google.android.apps.fitness" },
    ]);
    expect(distKm).toBe(5.6);
    expect(aggregateHealthConnectDistanceKm([{ value: 5, startDate: "2026-11-27T08:00:00Z", endDate: "2026-11-27T08:01:00Z" }])).toBeUndefined();

    const baseNow = Date.UTC(2026, 10, 27, 12, 0, 0);
    expect(formatLastSyncRelativeFr(undefined, baseNow)).toBe("Non synchronisé");
    expect(formatLastSyncRelativeFr(new Date(baseNow - 20_000).toISOString(), baseNow)).toBe("À l'instant");
    expect(formatLastSyncRelativeFr(new Date(baseNow - 8 * 60_000).toISOString(), baseNow)).toBe("Il y a 8 min");
    expect(formatLastSyncRelativeFr(new Date(baseNow - 3 * 3600_000).toISOString(), baseNow)).toBe("Il y a 3 h");

    expect(isHealthConnectWearableLinked({ ecosystem: "huawei_honor" })).toBe(false);
    expect(isHealthConnectWearableLinked({ ecosystem: "huawei_honor", healthConnectLinked: true })).toBe(true);
    expect(isHealthConnectWearableLinked({ ecosystem: "huawei_honor", deviceName: "Health Connect · Auto" })).toBe(true);
  });

  it("decodes BLE Appearance (0x00C0/0x00C1/0x0540) and Manufacturer IDs (Huawei 0x027D, Xiaomi 0x0157, Samsung 0x0075, Garmin 0x0087)", () => {
    const rawAdv = new Uint8Array([
      0x03, 0x19, 0xc1, 0x00, // AD Type 0x19 (Appearance): 0x00C1 = Sports Watch (little-endian)
      0x05, 0xff, 0x7d, 0x02, 0x01, 0x02, // AD Type 0xFF (Manufacturer): 0x027D = Huawei
    ]);
    const huaweiSig = parseBleAdvertisementSignature(rawAdv, null);
    expect(huaweiSig.manufacturerId).toBe(0x027d);
    expect(huaweiSig.brandLabel).toBe("Huawei");
    expect(huaweiSig.ecosystem).toBe("huawei_honor");
    expect(huaweiSig.appearanceLabel).toBe("Montre sport");
    expect(huaweiSig.isWearableAppearance).toBe(true);

    const xiaomiSig = parseBleAdvertisementSignature(null, { "343": new DataView(new ArrayBuffer(2)) });
    expect(xiaomiSig.brandLabel).toBe("Xiaomi / Amazfit");
    expect(xiaomiSig.ecosystem).toBe("xiaomi_zepp");

    const samsungSig = parseBleAdvertisementSignature(null, { "117": new DataView(new ArrayBuffer(2)) });
    expect(samsungSig.brandLabel).toBe("Samsung");

    const garminSig = parseBleAdvertisementSignature(null, { "135": new DataView(new ArrayBuffer(2)) });
    expect(garminSig.brandLabel).toBe("Garmin");

    const ranked = sortDiscoveredBleDevices([
      {
        deviceId: "other-1",
        name: "Enceinte Salon",
        hasRealName: true,
        bonded: true,
        hasHeartRateService: false,
        rssi: -45,
      },
      {
        deviceId: "watch-1",
        name: "Montre sport Huawei",
        hasRealName: true,
        bonded: false,
        hasHeartRateService: false,
        isWearableAppearance: true,
        brandLabel: "Huawei",
        rssi: -70,
      },
    ]);
    expect(ranked[0]?.deviceId).toBe("watch-1");
  });

  it("detects Android CompanionWatch plugin and decodes base64 advertisement bytes", () => {
    expect(supportsAndroidCompanionDeviceManager()).toBe(false);
    (globalThis as Record<string, unknown>).window = {
      Capacitor: {
        isNativePlatform: () => true,
        isPluginAvailable: (name: string) => name === "CompanionWatch",
      },
    };
    expect(supportsAndroidCompanionDeviceManager()).toBe(true);

    const b64 = Buffer.from([0x03, 0x19, 0xc1, 0x00, 0x05, 0xff, 0x7d, 0x02, 0x01, 0x02]).toString("base64");
    const decoded = decodeBase64ToUint8Array(b64);
    expect(decoded).not.toBeNull();
    const sig = parseBleAdvertisementSignature(decoded, null);
    expect(sig.brandLabel).toBe("Huawei");
    expect(sig.appearanceLabel).toBe("Montre sport");
  });
});
