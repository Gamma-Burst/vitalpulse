#!/usr/bin/env node
/**
 * Official Google Play Android Developer API v3 publisher for FolloWeight (com.followeight.app).
 * Zero hardcoded secrets: reads the Service Account JSON from GOOGLE_PLAY_SERVICE_ACCOUNT_PATH
 * or falls back to the local workspace key outside git.
 *
 * Usage:
 *   node scripts/play-store-upload.mjs --upload-store-assets
 *   node scripts/play-store-upload.mjs --upload-aab release/followeight-release-signed.aab --track internal
 *   node scripts/play-store-upload.mjs --verify
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

const PACKAGE_NAME = "com.followeight.app";
const LANGUAGE = "fr-FR";
const DEFAULT_SA_PATHS = [
  process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_PATH,
  path.join(ROOT_DIR, "keystore", "google-play-service-account.json"),
  "D:/node animaze/node_app/ai-gb-chatbot-hnut-44ec7931e6c5.json",
].filter(Boolean);

const FALLBACK_LISTING = {
  title: "FolloWeight: Nutrition & Jeûne",
  shortDescription:
    "Coach IA connecté, scan repas photo & jeûne OMAD. 100 % privé, local, sans pub.",
  fullDescription: [
    "Reprenez le contrôle de votre poids, de vos repas et de votre énergie avec FolloWeight — le coach nutrition, jeûne intermittent et sport 100 % privé et sans publicité.",
    "",
    "POURQUOI CHOISIR FOLLOWEIGHT ?",
    "• Poids lissé scientifique (EMA) & Mensurations US Navy : fini la panique des variations d'eau sur la balance. Visualisez votre vraie tendance en 14 jours.",
    "• Scanner Plat & Frigo IA (Photo) + Code-Barres & Enseigne : photographiez votre assiette, scannez un code-barres par caméra/photo (FW+, avec détection du magasin/enseigne) ou recherchez manuellement un code EAN OpenFoodFacts (Nutri-Score & classification NOVA).",
    "• Jeûne Intermittent & OMAD (23:1, 16:8, 20:4, 5:2) : minuteur métabolique en direct avec alertes ouverture/fermeture de fenêtre et suivi d'hydratation.",
    "• 44 Exercices avec Coach 3D Articulé & 10 Disciplines : exécutez vos mouvements correctement grâce au mannequin 3D interactif et au ravitaillement sport automatique (ISSN).",
    "• Bilans Sanguins Éducatifs & Coach FW AI Connecté : importez vos marqueurs (HOMA-IR, TG/HDL, DFG, FIB-4) et posez vos questions à FW AI, connecté à vos chiffres du jour et à la recherche Web scientifique.",
    "",
    "CONFIDENTIALITÉ & SÉCURITÉ CLINIQUE",
    "• Zéro pub, zéro revente : vos pesées, mensurations et photos avant/après restent enregistrées localement sur votre appareil (IndexedDB).",
    "• Garde-fous santé intégrés : planchers caloriques protégés, blocage automatique du jeûne et du déficit chez les mineurs (< 18 ans) et durant la grossesse.",
    "",
    "VERSION GRATUITE À VIE & ABONNEMENT FW+",
    "La quasi-totalité de l'app (saisie manuelle code EAN, courbe EMA, jeûne OMAD, 44 exercices, bilan sanguin local) reste gratuite à vie.",
    "Passez à FolloWeight Plus (FW+) pour débloquer le Coach FW AI, les scans photo et le scan code-barres caméra/photo avec détection du magasin/enseigne (jusqu'à 80 analyses IA/jour partagées) : 7 jours d'essai gratuit puis 29,99 €/an (soit ~2,50 €/mois) ou 4,99 €/mois, résiliable en 2 clics depuis Google Play.",
    "",
    "FolloWeight est un outil d'éducation bien-être et ne remplace pas un avis médical.",
  ].join("\n"),
};

function resolveServiceAccountPath() {
  for (const candidate of DEFAULT_SA_PATHS) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(
    `Service Account JSON non trouvé. Définissez GOOGLE_PLAY_SERVICE_ACCOUNT_PATH.`
  );
}

async function getAccessToken(saPath) {
  const key = JSON.parse(fs.readFileSync(saPath, "utf8"));
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const claim = Buffer.from(
    JSON.stringify({
      iss: key.client_email,
      scope: "https://www.googleapis.com/auth/androidpublisher",
      aud: key.token_uri || "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })
  ).toString("base64url");
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(`${header}.${claim}`);
  const jwt = `${header}.${claim}.${signer.sign(key.private_key, "base64url")}`;

  const res = await fetch(key.token_uri || "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });
  const json = await res.json();
  if (!res.ok || !json.access_token) {
    throw new Error(`OAuth token error (${res.status}): ${JSON.stringify(json)}`);
  }
  return { accessToken: json.access_token, clientEmail: key.client_email };
}

async function apiFetch(token, url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(opts.headers || {}),
    },
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { ok: res.ok, status: res.status, data };
}

async function createEdit(token) {
  const r = await apiFetch(
    token,
    `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE_NAME}/edits`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    }
  );
  if (!r.ok || !r.data?.id) {
    throw new Error(`createEdit failed (${r.status}): ${JSON.stringify(r.data)}`);
  }
  return r.data.id;
}

async function deleteEdit(token, editId) {
  await apiFetch(
    token,
    `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE_NAME}/edits/${editId}`,
    { method: "DELETE" }
  );
}

async function validateAndCommitEdit(token, editId) {
  const v = await apiFetch(
    token,
    `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE_NAME}/edits/${editId}:validate`,
    { method: "POST" }
  );
  if (!v.ok) {
    console.warn(`Validate warning (${v.status}):`, JSON.stringify(v.data));
  }

  let c = await apiFetch(
    token,
    `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE_NAME}/edits/${editId}:commit`,
    { method: "POST" }
  );
  if (
    !c.ok &&
    c.status === 400 &&
    JSON.stringify(c.data).includes("changesNotSentForReview")
  ) {
    c = await apiFetch(
      token,
      `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE_NAME}/edits/${editId}:commit?changesNotSentForReview=true`,
      { method: "POST" }
    );
  }
  if (!c.ok) {
    throw new Error(`commit failed (${c.status}): ${JSON.stringify(c.data)}`);
  }
  return c.data;
}

async function uploadMediaImage(token, editId, imageType, filePath) {
  const buf = fs.readFileSync(filePath);
  const url = `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${PACKAGE_NAME}/edits/${editId}/listings/${LANGUAGE}/${imageType}?uploadType=media`;
  const r = await apiFetch(token, url, {
    method: "POST",
    headers: { "Content-Type": "image/png" },
    body: buf,
  });
  if (!r.ok) {
    throw new Error(`upload ${imageType} (${path.basename(filePath)}) failed (${r.status}): ${JSON.stringify(r.data)}`);
  }
  return r.data;
}

async function verifyListingImages(token) {
  const editId = await createEdit(token);
  try {
    const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE_NAME}/edits/${editId}/listings/${LANGUAGE}`;
    const listing = await apiFetch(token, base);
    const icon = await apiFetch(token, `${base}/icon`);
    const featureGraphic = await apiFetch(token, `${base}/featureGraphic`);
    const phoneScreenshots = await apiFetch(token, `${base}/phoneScreenshots`);
    return {
      listingStatus: listing.status,
      title: listing.data?.title,
      shortDescriptionLength: listing.data?.shortDescription?.length || 0,
      fullDescriptionLength: listing.data?.fullDescription?.length || 0,
      iconCount: icon.data?.images?.length || 0,
      featureGraphicCount: featureGraphic.data?.images?.length || 0,
      phoneScreenshotsCount: phoneScreenshots.data?.images?.length || 0,
    };
  } finally {
    await deleteEdit(token, editId);
  }
}

async function uploadStoreAssets(token) {
  const assetsDir = path.join(ROOT_DIR, "store-assets");
  const iconPath = path.join(assetsDir, "icon-512x512.png");
  const featurePath = path.join(assetsDir, "feature-graphic-1024x500.png");
  const screenshots = [
    "01-dashboard-nutrition.png",
    "02-scanner-assiette-ia.png",
    "03-jeune-omad-minuteur.png",
    "04-coach-3d-exercices.png",
    "05-coach-fw-ai-connecte.png",
    "06-themes-clair-sombre-bilans.png",
  ].map((f) => path.join(assetsDir, f));

  for (const p of [iconPath, featurePath, ...screenshots]) {
    if (!fs.existsSync(p)) {
      throw new Error(`Asset manquant: ${p}`);
    }
  }

  const editId = await createEdit(token);
  try {
    const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE_NAME}/edits/${editId}/listings/${LANGUAGE}`;
    const existing = await apiFetch(token, base);
    const cur = existing.data || {};
    if (!cur.title || !cur.shortDescription || !cur.fullDescription) {
      const merged = {
        language: LANGUAGE,
        title: cur.title || FALLBACK_LISTING.title,
        shortDescription: cur.shortDescription || FALLBACK_LISTING.shortDescription,
        fullDescription: cur.fullDescription || FALLBACK_LISTING.fullDescription,
      };
      const putRes = await apiFetch(token, base, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(merged),
      });
      if (!putRes.ok) {
        throw new Error(`Update listing text failed (${putRes.status}): ${JSON.stringify(putRes.data)}`);
      }
    }

    for (const type of ["icon", "featureGraphic", "phoneScreenshots"]) {
      await apiFetch(token, `${base}/${type}`, { method: "DELETE" });
    }

    await uploadMediaImage(token, editId, "icon", iconPath);
    await uploadMediaImage(token, editId, "featureGraphic", featurePath);
    for (const shot of screenshots) {
      await uploadMediaImage(token, editId, "phoneScreenshots", shot);
    }

    const committed = await validateAndCommitEdit(token, editId);
    const verified = await verifyListingImages(token);
    console.log(JSON.stringify({ ok: true, editId: committed.id, verified }, null, 2));
  } catch (err) {
    await deleteEdit(token, editId).catch(() => {});
    throw err;
  }
}

async function uploadAabRelease(token, aabPath, track = "internal", releaseNotesFr = "") {
  const absAab = path.resolve(ROOT_DIR, aabPath);
  if (!fs.existsSync(absAab)) {
    throw new Error(`AAB introuvable: ${absAab}`);
  }
  const editId = await createEdit(token);
  try {
    const buf = fs.readFileSync(absAab);
    const up = await apiFetch(
      token,
      `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${PACKAGE_NAME}/edits/${editId}/bundles?uploadType=media`,
      {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: buf,
      }
    );
    if (!up.ok || !up.data?.versionCode) {
      throw new Error(`Upload AAB failed (${up.status}): ${JSON.stringify(up.data)}`);
    }
    const versionCode = up.data.versionCode;
    const trackRes = await apiFetch(
      token,
      `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE_NAME}/edits/${editId}/tracks/${track}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          track,
          releases: [
            {
              versionCodes: [String(versionCode)],
              status: "completed",
              ...(releaseNotesFr
                ? { releaseNotes: [{ language: LANGUAGE, text: releaseNotesFr }] }
                : {}),
            },
          ],
        }),
      }
    );
    if (!trackRes.ok) {
      throw new Error(`Track update failed (${trackRes.status}): ${JSON.stringify(trackRes.data)}`);
    }
    const committed = await validateAndCommitEdit(token, editId);
    console.log(JSON.stringify({ ok: true, editId: committed.id, versionCode, track }, null, 2));
  } catch (err) {
    await deleteEdit(token, editId).catch(() => {});
    throw err;
  }
}

async function main() {
  const args = process.argv.slice(2);
  const saPath = resolveServiceAccountPath();
  const { accessToken, clientEmail } = await getAccessToken(saPath);

  if (args.includes("--upload-store-assets")) {
    await uploadStoreAssets(accessToken);
    return;
  }
  const aabIdx = args.indexOf("--upload-aab");
  if (aabIdx !== -1 && args[aabIdx + 1]) {
    const trackIdx = args.indexOf("--track");
    const track = trackIdx !== -1 && args[trackIdx + 1] ? args[trackIdx + 1] : "internal";
    await uploadAabRelease(accessToken, args[aabIdx + 1], track);
    return;
  }
  if (args.includes("--verify")) {
    const verified = await verifyListingImages(accessToken);
    console.log(JSON.stringify({ ok: true, clientEmail, verified }, null, 2));
    return;
  }
  console.log(
    "Usage: node scripts/play-store-upload.mjs [--upload-store-assets | --upload-aab <path> [--track internal|alpha] | --verify]"
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
