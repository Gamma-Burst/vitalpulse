import type { CapacitorConfig } from "@capacitor/cli";

const serverUrl = process.env.NEXT_PUBLIC_APP_URL || "https://followeight.com";

const config: CapacitorConfig = {
  appId: "com.followeight.app",
  appName: "FolloWeight",
  webDir: "capacitor-shell",
  android: {
    allowMixedContent: false,
    captureInput: false,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    LocalNotifications: {
      smallIcon: "ic_launcher",
      iconColor: "#10B981",
    },
    BluetoothLe: {
      displayStrings: {
        scanning: "Recherche de montres et bracelets Bluetooth...",
        cancel: "Annuler",
        availableDevices: "Appareils Bluetooth détectés",
        noDeviceFound: "Aucune montre ou capteur détecté à proximité",
      },
    },
  },
  ...(serverUrl && serverUrl.startsWith("https://")
    ? {
        server: {
          url: serverUrl,
          cleartext: false,
        },
      }
    : {}),
};

export default config;
