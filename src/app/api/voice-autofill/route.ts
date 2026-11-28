import { NextRequest, NextResponse } from "next/server";
import { detectFwAiOffTopicQuestion } from "@/lib/fw-ai-engine";
import {
  callGeminiJson,
  getGeminiApiKey,
  parseAudioDataUrl,
  parseGeminiJsonSafe,
} from "@/lib/gemini-client";
import {
  parseVoiceAutofillDeterministically,
  sanitizeVoiceAutofillActions,
  type VoiceAutofillResult,
} from "@/lib/voice-autofill-engine";

export const runtime = "nodejs";
export const maxDuration = 30;

const VOICE_AUTOFILL_SYSTEM_PROMPT = `Tu es l'extracteur structuré "Journal Vocal IA" de l'application santé/sport FolloWeight (followeight.com).
L'utilisateur te parle en français naturel (par texte transcrit ou fichier audio joint) pour remplir automatiquement son journal du jour.

PÉRIMÈTRE STRICT :
- Accepte UNIQUEMENT les actions de suivi FolloWeight : repas/aliments, eau/hydratation, poids/tour de taille, nombre de pas, séance de sport/exercice, prise de médicament ou complément pour le pilulier local, et contrôle du jeûne.
- Si l'utilisateur demande autre chose sans rapport avec FolloWeight (code informatique, devoirs, email, météo, crypto, blague, etc.), renvoie { "offTopicBlocked": true, "transcript": "...", "summaryFr": "Le Journal Vocal IA sert uniquement à remplir votre suivi FolloWeight (repas, eau, poids, pas, sport, jeûne ou pilulier).", "actions": [] }.
- Ne donne JAMAIS de conseil médical et ne modifie jamais une ordonnance.

SCHÉMA JSON STRICT ATTENDU :
{
  "transcript": "transcription française exacte et propre de ce que l'utilisateur a dit",
  "offTopicBlocked": false,
  "summaryFr": "résumé court en 1 phrase des éléments extraits",
  "actions": [
    // Chaque objet a "kind" parmi :
    // 1) "meal": { "kind": "meal", "mealType": "breakfast"|"lunch"|"snack"|"dinner", "description": "aliments précis", "dishTitle": "titre court", "estimatedKcal": number, "proteinG": number, "carbsG": number, "fatG": number, "fiberG": number, "sodiumMg": number }
    // 2) "water": { "kind": "water", "mode": "add"|"set", "milliliters": number }
    // 3) "weight": { "kind": "weight", "weightKg": number, "waistCm"?: number }
    // 4) "steps": { "kind": "steps", "mode": "add"|"set", "steps": number }
    // 5) "workout": { "kind": "workout", "title": "nom séance", "sportTag"?: "muay_thai"|"boxing_english"|"kickboxing_k1"|"mma"|"bjj_grappling"|"judo"|"karate_taekwondo"|"wrestling"|"combat_boxing"|"football_team"|"basketball"|"handball"|"volleyball"|"rugby"|"tennis"|"racket_padel"|"badminton_squash"|"gym_hypertrophy"|"calisthenics"|"crossfit_hiit"|"climbing"|"running_trail"|"cycling"|"swimming"|"rowing"|"triathlon"|"walking_hiking"|"dance_fitness"|"gymnastics"|"yoga_pilates", "durationMinutes": number, "met": number, "estimatedKcal": number, "rpe": number }
    // 6) "medication_toggle": { "kind": "medication_toggle", "nameHint": "nom évoqué ex: magnésium", "category": "supplement"|"medication" }
    // 7) "fasting": { "kind": "fasting", "action": "start_fast"|"end_fast"|"day_off" }
  ]
}
N'invente aucune information absente du message.`;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      transcript?: unknown;
      audioDataUrl?: unknown;
      weightKg?: unknown;
      isMinor?: unknown;
      isPregnant?: unknown;
    };

    const transcript =
      typeof body.transcript === "string" ? body.transcript.trim() : "";
    const audioDataUrl =
      typeof body.audioDataUrl === "string" ? body.audioDataUrl.trim() : "";
    const validAudio = parseAudioDataUrl(audioDataUrl);

    if (!transcript && !validAudio) {
      return NextResponse.json(
        { error: "Dictez ou saisissez une phrase pour analyser votre journal." },
        { status: 400 }
      );
    }

    const weightKg =
      typeof body.weightKg === "number" &&
      Number.isFinite(body.weightKg) &&
      body.weightKg >= 30 &&
      body.weightKg <= 280
        ? body.weightKg
        : 78;
    const isMinor = Boolean(body.isMinor);
    const isPregnant = Boolean(body.isPregnant);

    // Bloqueur hors-sujet déterministe AVANT tout appel IA payant
    if (transcript && detectFwAiOffTopicQuestion(transcript)) {
      return NextResponse.json({
        transcript,
        summaryFr:
          "Le Journal Vocal IA est exclusivement dédié au suivi FolloWeight (repas, eau, poids, pas, séances de sport, jeûne et pilulier).",
        actions: [],
        provider: "deterministic-voice-autofill",
        offTopicBlocked: true,
      } satisfies VoiceAutofillResult);
    }

    const geminiKey = getGeminiApiKey();
    if (geminiKey) {
      try {
        const userPrompt = transcript
          ? `Poids utilisateur de référence : ${weightKg} kg.\nMessage vocal utilisateur : "${transcript}"\nExtrais toutes les actions FolloWeight en JSON strict.`
          : `Poids utilisateur de référence : ${weightKg} kg.\nÉcoute l'audio français joint, transcris-le exactement dans "transcript", puis extrais toutes les actions FolloWeight en JSON strict.`;

        const rawJson = await callGeminiJson({
          systemPrompt: VOICE_AUTOFILL_SYSTEM_PROMPT,
          userPrompt,
          audioDataUrl: validAudio ? audioDataUrl : undefined,
          temperature: 0.15,
          maxOutputTokens: 1600,
          timeoutMs: 18000,
        });

        if (rawJson) {
          const parsed = parseGeminiJsonSafe<{
            transcript?: unknown;
            offTopicBlocked?: unknown;
            summaryFr?: unknown;
            actions?: unknown;
          }>(rawJson);

          if (parsed) {
            const resolvedTranscript =
              typeof parsed.transcript === "string" && parsed.transcript.trim()
                ? parsed.transcript.trim()
                : transcript;

            if (
              parsed.offTopicBlocked === true ||
              (resolvedTranscript && detectFwAiOffTopicQuestion(resolvedTranscript))
            ) {
              return NextResponse.json({
                transcript: resolvedTranscript,
                summaryFr:
                  typeof parsed.summaryFr === "string" && parsed.summaryFr.trim()
                    ? parsed.summaryFr.trim()
                    : "Le Journal Vocal IA sert uniquement à remplir votre suivi FolloWeight.",
                actions: [],
                provider: "gemini-voice-autofill",
                offTopicBlocked: true,
              } satisfies VoiceAutofillResult);
            }

            const { actions, warningsFr } = sanitizeVoiceAutofillActions(
              parsed.actions,
              { weightKg, isMinor, isPregnant }
            );

            if (actions.length > 0) {
              const summaryFr =
                typeof parsed.summaryFr === "string" && parsed.summaryFr.trim()
                  ? parsed.summaryFr.trim()
                  : `${actions.length} action${actions.length > 1 ? "s" : ""} prête${actions.length > 1 ? "s" : ""} à enregistrer.`;
              return NextResponse.json({
                transcript: resolvedTranscript,
                summaryFr,
                actions,
                provider: "gemini-voice-autofill",
                ...(warningsFr.length > 0 ? { warningsFr } : {}),
              } satisfies VoiceAutofillResult);
            }
          }
        }
      } catch (err) {
        console.warn("voice-autofill Gemini fallback triggered:", err);
      }
    }

    // Secours déterministe si Gemini indisponible ou texte court sans match LLM
    const fallback = parseVoiceAutofillDeterministically({
      transcript,
      weightKg,
      isMinor,
      isPregnant,
    });
    return NextResponse.json(fallback);
  } catch (error) {
    console.error("voice-autofill error:", error);
    return NextResponse.json(
      { error: "Impossible d'analyser votre dictée pour le moment." },
      { status: 400 }
    );
  }
}
