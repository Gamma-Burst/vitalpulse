package com.maisonmercier.vitalpulse;

import android.app.Activity;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.le.ScanRecord;
import android.bluetooth.le.ScanResult;
import android.companion.AssociationInfo;
import android.companion.AssociationRequest;
import android.companion.BluetoothDeviceFilter;
import android.companion.BluetoothLeDeviceFilter;
import android.companion.CompanionDeviceManager;
import android.content.Intent;
import android.content.IntentSender;
import android.content.pm.PackageManager;
import android.net.MacAddress;
import android.os.Build;
import android.os.Parcelable;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "CompanionWatch")
public class CompanionWatchPlugin extends Plugin {

    private ActivityResultLauncher<IntentSenderRequest> associationLauncher;
    private PluginCall pendingCall;

    @Override
    public void load() {
        if (getActivity() != null) {
            associationLauncher = getActivity()
                .getActivityResultRegistry()
                .register(
                    "fw_companion_watch_assoc",
                    new ActivityResultContracts.StartIntentSenderForResult(),
                    this::handleAssociationActivityResult
                );
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (associationLauncher != null) {
            associationLauncher.unregister();
            associationLauncher = null;
        }
        pendingCall = null;
        super.handleOnDestroy();
    }

    @PluginMethod
    public void isSupported(PluginCall call) {
        JSObject res = new JSObject();
        res.put("supported", hasCompanionSupport());
        call.resolve(res);
    }

    @PluginMethod
    public void getAssociatedDevices(PluginCall call) {
        CompanionDeviceManager cdm = getCompanionDeviceManager();
        JSArray devices = new JSArray();
        if (cdm != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                try {
                    List<AssociationInfo> infos = cdm.getMyAssociations();
                    for (AssociationInfo info : infos) {
                        JSObject item = new JSObject();
                        item.put("associationId", info.getId());
                        MacAddress mac = info.getDeviceMacAddress();
                        if (mac != null) {
                            item.put("deviceId", mac.toString().toUpperCase(Locale.ROOT));
                        }
                        CharSequence label = info.getDisplayName();
                        if (label != null && label.length() > 0) {
                            item.put("name", label.toString());
                        }
                        devices.put(item);
                    }
                } catch (RuntimeException ignored) {
                    // Ignorer si l'accès aux associations échoue sur certains constructeurs
                }
            } else {
                try {
                    @SuppressWarnings("deprecation")
                    List<String> macs = cdm.getAssociations();
                    for (String mac : macs) {
                        JSObject item = new JSObject();
                        item.put("deviceId", mac.toUpperCase(Locale.ROOT));
                        devices.put(item);
                    }
                } catch (RuntimeException ignored) {
                    // Ignorer
                }
            }
        }
        JSObject res = new JSObject();
        res.put("devices", devices);
        call.resolve(res);
    }

    @PluginMethod
    public void associateWatch(PluginCall call) {
        if (getActivity() == null || associationLauncher == null) {
            call.reject("Activité Android non prête.");
            return;
        }
        CompanionDeviceManager cdm = getCompanionDeviceManager();
        if (cdm == null || !hasCompanionSupport()) {
            call.reject("CompanionDeviceManager indisponible sur cet appareil Android.");
            return;
        }

        if (pendingCall != null) {
            pendingCall.reject("Nouvelle recherche d'association démarrée.");
            pendingCall = null;
        }
        pendingCall = call;

        AssociationRequest request = new AssociationRequest.Builder()
            .addDeviceFilter(new BluetoothLeDeviceFilter.Builder().build())
            .addDeviceFilter(new BluetoothDeviceFilter.Builder().build())
            .build();

        final AtomicBoolean launched = new AtomicBoolean(false);
        CompanionDeviceManager.Callback callback = new CompanionDeviceManager.Callback() {
            @Override
            public void onAssociationPending(@NonNull IntentSender chooserLauncher) {
                launchChooser(chooserLauncher, launched);
            }

            @SuppressWarnings("deprecation")
            @Override
            public void onDeviceFound(@NonNull IntentSender chooserLauncher) {
                launchChooser(chooserLauncher, launched);
            }

            @Override
            public void onFailure(@Nullable CharSequence error) {
                PluginCall active = pendingCall;
                pendingCall = null;
                if (active != null) {
                    String msg = (error != null && error.length() > 0)
                        ? error.toString()
                        : "Aucune montre associée. Rapprochez votre montre et vérifiez le Bluetooth.";
                    active.reject(msg);
                }
            }
        };

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                cdm.associate(request, ContextCompat.getMainExecutor(getContext()), callback);
            } else {
                cdm.associate(request, callback, null);
            }
        } catch (RuntimeException err) {
            pendingCall = null;
            call.reject(
                err.getMessage() != null
                    ? err.getMessage()
                    : "Impossible d'ouvrir le sélecteur Android Companion."
            );
        }
    }

    private void launchChooser(@NonNull IntentSender chooserLauncher, @NonNull AtomicBoolean launched) {
        if (!launched.compareAndSet(false, true)) return;
        Activity activity = getActivity();
        if (activity == null || associationLauncher == null) {
            PluginCall active = pendingCall;
            pendingCall = null;
            if (active != null) active.reject("Activité Android interrompue.");
            return;
        }
        activity.runOnUiThread(() -> {
            try {
                associationLauncher.launch(
                    new IntentSenderRequest.Builder(chooserLauncher).build()
                );
            } catch (RuntimeException err) {
                PluginCall active = pendingCall;
                pendingCall = null;
                if (active != null) {
                    active.reject(
                        err.getMessage() != null
                            ? err.getMessage()
                            : "Impossible d'afficher la fenêtre système d'association."
                    );
                }
            }
        });
    }

    private void handleAssociationActivityResult(ActivityResult result) {
        PluginCall active = pendingCall;
        pendingCall = null;
        if (active == null) return;

        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null) {
            active.reject("Association annulée.");
            return;
        }

        String deviceId = null;
        String name = null;
        Integer rssi = null;
        String rawAdvBase64 = null;
        String transport = "bluetooth";
        Integer associationId = null;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            try {
                AssociationInfo info = data.getParcelableExtra(
                    CompanionDeviceManager.EXTRA_ASSOCIATION,
                    AssociationInfo.class
                );
                if (info != null) {
                    associationId = info.getId();
                    MacAddress mac = info.getDeviceMacAddress();
                    if (mac != null) {
                        deviceId = mac.toString().toUpperCase(Locale.ROOT);
                    }
                    CharSequence displayName = info.getDisplayName();
                    if (displayName != null && displayName.length() > 0) {
                        name = displayName.toString();
                    }
                }
            } catch (RuntimeException ignored) {
                // Fallback sur EXTRA_DEVICE
            }
        }

        Parcelable extraDevice = getExtraDeviceParcelable(data);
        if (extraDevice instanceof ScanResult) {
            ScanResult sr = (ScanResult) extraDevice;
            transport = "ble";
            rssi = sr.getRssi();
            ScanRecord record = sr.getScanRecord();
            if (record != null) {
                if ((name == null || name.isEmpty()) && record.getDeviceName() != null) {
                    name = record.getDeviceName();
                }
                byte[] rawBytes = record.getBytes();
                if (rawBytes != null && rawBytes.length > 0) {
                    rawAdvBase64 = Base64.encodeToString(rawBytes, Base64.NO_WRAP);
                }
            }
            BluetoothDevice dev = sr.getDevice();
            if (dev != null) {
                if (deviceId == null) {
                    try {
                        deviceId = dev.getAddress();
                    } catch (SecurityException ignored) {}
                }
                if (name == null || name.isEmpty()) {
                    try {
                        name = dev.getName();
                    } catch (SecurityException ignored) {}
                }
            }
        } else if (extraDevice instanceof BluetoothDevice) {
            BluetoothDevice dev = (BluetoothDevice) extraDevice;
            transport = "classic";
            if (deviceId == null) {
                try {
                    deviceId = dev.getAddress();
                } catch (SecurityException ignored) {}
            }
            if (name == null || name.isEmpty()) {
                try {
                    name = dev.getName();
                } catch (SecurityException ignored) {}
            }
        }

        JSObject res = new JSObject();
        if (deviceId != null && !deviceId.isEmpty()) {
            res.put("deviceId", deviceId.toUpperCase(Locale.ROOT));
        }
        if (name != null && !name.isEmpty()) {
            res.put("name", name);
        }
        if (rssi != null) {
            res.put("rssi", rssi);
        }
        if (rawAdvBase64 != null) {
            res.put("rawAdvertisementBase64", rawAdvBase64);
        }
        if (associationId != null) {
            res.put("associationId", associationId);
        }
        res.put("transport", transport);
        active.resolve(res);
    }

    @SuppressWarnings("deprecation")
    @Nullable
    private Parcelable getExtraDeviceParcelable(@NonNull Intent data) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            try {
                return data.getParcelableExtra(CompanionDeviceManager.EXTRA_DEVICE, Parcelable.class);
            } catch (RuntimeException ignored) {
                // Fallback ci-dessous
            }
        }
        return data.getParcelableExtra(CompanionDeviceManager.EXTRA_DEVICE);
    }

    private boolean hasCompanionSupport() {
        if (getContext() == null) return false;
        PackageManager pm = getContext().getPackageManager();
        if (pm == null || !pm.hasSystemFeature(PackageManager.FEATURE_COMPANION_DEVICE_SETUP)) {
            return false;
        }
        return getCompanionDeviceManager() != null;
    }

    @Nullable
    private CompanionDeviceManager getCompanionDeviceManager() {
        if (getContext() == null) return null;
        return getContext().getSystemService(CompanionDeviceManager.class);
    }
}
