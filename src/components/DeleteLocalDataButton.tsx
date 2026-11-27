"use client";

import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, Trash2, XCircle } from "lucide-react";
import { deleteVitalPulseDatabase } from "@/lib/storage-db";

export function DeleteLocalDataButton() {
  const [status, setStatus] = useState<"idle" | "working" | "done" | "blocked" | "error">("idle");
  const [details, setDetails] = useState<string | null>(null);

  async function handlePurgeAll() {
    setStatus("working");
    setDetails(null);
    const cleanedItems: string[] = [];
    let localStorageError: string | null = null;

    const idbResult = await deleteVitalPulseDatabase();
    if (idbResult.status === "confirmed") {
      cleanedItems.push("Base locale IndexedDB (vitalpulse_idb)");
    }

    try {
      if (typeof window !== "undefined" && window.localStorage) {
        const keysToRemove: string[] = [];
        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i);
          if (k && (k.startsWith("vitalpulse") || k.startsWith("followeight"))) {
            keysToRemove.push(k);
          }
        }
        for (const k of keysToRemove) {
          window.localStorage.removeItem(k);
        }
        cleanedItems.push(
          `Préférences locales (${keysToRemove.length} clé${keysToRemove.length > 1 ? "s" : ""})`
        );
      }
    } catch (err) {
      localStorageError =
        err instanceof Error
          ? err.message
          : "Impossible d'effacer localStorage dans ce navigateur.";
    }

    try {
      if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg?.pushManager) {
          const sub = await reg.pushManager.getSubscription();
          if (sub) {
            await sub.unsubscribe();
            cleanedItems.push("Abonnement notifications Push");
          }
        }
      }
    } catch {
      // Désabonnement Push optionnel si aucun service worker actif
    }

    if (idbResult.status === "blocked") {
      const partialNote =
        cleanedItems.length > 0 ? ` (${cleanedItems.join(", ")} effacés)` : "";
      setStatus("blocked");
      setDetails(`${idbResult.detailFr}${partialNote}`);
      return;
    }

    if (idbResult.status === "error" || localStorageError) {
      const errs = [
        idbResult.status === "error" ? idbResult.detailFr : null,
        localStorageError,
      ].filter(Boolean);
      setStatus("error");
      setDetails(
        `Échec de suppression confirmée : ${errs.join(" · ")}. Vous pouvez également vider les données du site dans les réglages de votre navigateur ou d'Android.`
      );
      return;
    }

    setStatus("done");
    setDetails(
      cleanedItems.length > 0
        ? `Supprimé et confirmé : ${cleanedItems.join(" · ")}.`
        : "Aucune donnée locale détectée sur cet appareil."
    );
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        disabled={status === "working"}
        onClick={() => void handlePurgeAll()}
        className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-slate-950 hover:bg-rose-400 disabled:opacity-50"
      >
        <Trash2 className="h-4 w-4" />
        {status === "working"
          ? "Suppression en cours..."
          : status === "blocked" || status === "error"
            ? "Réessayer la suppression"
            : "Effacer immédiatement toutes mes données locales sur cet appareil"}
      </button>

      {status === "done" && details && (
        <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 p-3 text-xs text-emerald-100 flex items-start gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0 mt-0.5" />
          <span>{details}</span>
        </div>
      )}

      {status === "blocked" && details && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 p-3 text-xs text-amber-100 flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
          <span>{details}</span>
        </div>
      )}

      {status === "error" && details && (
        <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 p-3 text-xs text-rose-100 flex items-start gap-2">
          <XCircle className="h-4 w-4 text-rose-300 shrink-0 mt-0.5" />
          <span>{details}</span>
        </div>
      )}
    </div>
  );
}
