import type { FwAiWebSource } from "@/types/vitalpulse";

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

export interface GeminiHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

export interface GeminiJsonCallOptions {
  systemPrompt: string;
  userPrompt: string;
  history?: GeminiHistoryMessage[];
  imageDataUrl?: string;
  audioDataUrl?: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  model?: string;
}

export interface GeminiSearchCallOptions {
  systemPrompt: string;
  userPrompt: string;
  history?: GeminiHistoryMessage[];
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  model?: string;
}

export interface GeminiSearchCallResult {
  text: string;
  sources: FwAiWebSource[];
  webSearchUsed: boolean;
}

export function getGeminiApiKey(): string {
  return (
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim() ||
    ""
  );
}

export function getGeminiModelName(override?: string): string {
  return (
    override?.trim() ||
    process.env.GEMINI_MODEL?.trim() ||
    DEFAULT_GEMINI_MODEL
  );
}

/**
 * Extrait le mime-type et la charge Base64 brute d'un Data URL raster.
 */
export function parseRasterDataUrl(
  dataUrl?: string
): { mimeType: string; data: string } | null {
  if (!dataUrl || typeof dataUrl !== "string") return null;
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,(.+)$/i);
  if (!match) return null;
  const rawMime = match[1].toLowerCase();
  return {
    mimeType: rawMime === "image/jpg" ? "image/jpeg" : rawMime,
    data: match[2],
  };
}

/**
 * Extrait le mime-type et la charge Base64 brute d'un Data URL audio (Safari/iOS MediaRecorder).
 */
export function parseAudioDataUrl(
  dataUrl?: string
): { mimeType: string; data: string } | null {
  if (!dataUrl || typeof dataUrl !== "string") return null;
  const match = dataUrl.match(
    /^data:(audio\/(?:webm|mp4|mpeg|mp3|ogg|wav|aac|x-m4a))(?:;[^;,]*)?;base64,(.+)$/i
  );
  if (!match) return null;
  const rawMime = match[1].toLowerCase();
  const data = match[2];
  if (!data || data.length > 6_500_000) return null;
  const mimeType =
    rawMime === "audio/mp3"
      ? "audio/mpeg"
      : rawMime === "audio/x-m4a"
        ? "audio/mp4"
        : rawMime;
  return { mimeType, data };
}

/**
 * Nettoie d'éventuelles balises markdown ```json ... ``` puis parse le JSON renvoyé par Gemini.
 */
export function parseGeminiJsonSafe<T = Record<string, unknown>>(
  rawText: string
): T | null {
  if (!rawText || typeof rawText !== "string") return null;
  let cleaned = rawText.trim();
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    cleaned = fenced[1].trim();
  }
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

/**
 * Extrait et déduplique les sources Web Google Search renvoyées dans groundingMetadata.
 */
export function extractGeminiGroundingSources(
  candidate: Record<string, unknown> | undefined
): FwAiWebSource[] {
  if (!candidate) return [];
  const gm = candidate.groundingMetadata as
    | {
        groundingChunks?: Array<{
          web?: { uri?: string; title?: string };
        }>;
      }
    | undefined;
  const chunks = Array.isArray(gm?.groundingChunks) ? gm.groundingChunks : [];
  const seen = new Set<string>();
  const out: FwAiWebSource[] = [];

  for (const ch of chunks) {
    const uri = typeof ch?.web?.uri === "string" ? ch.web.uri.trim() : "";
    if (!uri || !/^https?:\/\//i.test(uri) || seen.has(uri)) continue;
    seen.add(uri);
    let domain = "";
    try {
      domain = new URL(uri).hostname.replace(/^www\./, "");
    } catch {
      domain = "";
    }
    const rawTitle = typeof ch?.web?.title === "string" ? ch.web.title.trim() : "";
    const cleanDomain =
      domain.includes("vertexaisearch.cloud.google.com") && rawTitle
        ? rawTitle.replace(/^https?:\/\//i, "").replace(/^www\./i, "")
        : domain || "web";
    out.push({
      title: rawTitle || cleanDomain || "Source Web",
      url: uri,
      domain: cleanDomain,
    });
    if (out.length >= 4) break;
  }
  return out;
}

function buildGeminiContents(
  userPrompt: string,
  history?: GeminiHistoryMessage[],
  imageDataUrl?: string,
  audioDataUrl?: string
) {
  const contents: Array<{
    role: "user" | "model";
    parts: Array<Record<string, unknown>>;
  }> = [];

  if (Array.isArray(history)) {
    for (const msg of history) {
      if (!msg?.content?.trim()) continue;
      contents.push({
        role: msg.role === "assistant" ? "model" : "user",
        parts: [{ text: msg.content }],
      });
    }
  }

  const userParts: Array<Record<string, unknown>> = [{ text: userPrompt }];
  const parsedImg = parseRasterDataUrl(imageDataUrl);
  if (parsedImg) {
    userParts.push({
      inlineData: {
        mimeType: parsedImg.mimeType,
        data: parsedImg.data,
      },
    });
  }
  const parsedAudio = parseAudioDataUrl(audioDataUrl);
  if (parsedAudio) {
    userParts.push({
      inlineData: {
        mimeType: parsedAudio.mimeType,
        data: parsedAudio.data,
      },
    });
  }

  contents.push({
    role: "user",
    parts: userParts,
  });

  return contents;
}

function extractGeminiCandidateText(
  candidate: Record<string, unknown> | undefined
): string {
  const content = candidate?.content as
    | { parts?: Array<{ text?: string }> }
    | undefined;
  const parts = Array.isArray(content?.parts) ? content.parts : [];
  return parts
    .map((p) => (typeof p?.text === "string" ? p.text : ""))
    .join("")
    .trim();
}

export async function callGeminiJson(
  opts: GeminiJsonCallOptions
): Promise<string | null> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;

  const model = getGeminiModelName(opts.model);
  const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: opts.systemPrompt }],
      },
      contents: buildGeminiContents(
        opts.userPrompt,
        opts.history,
        opts.imageDataUrl,
        opts.audioDataUrl
      ),
      generationConfig: {
        temperature: opts.temperature ?? 0.2,
        responseMimeType: "application/json",
        maxOutputTokens: opts.maxOutputTokens ?? 2048,
        thinkingConfig: { thinkingBudget: 0 },
      },
    }),
    signal: AbortSignal.timeout(opts.timeoutMs ?? 20000),
  });

  if (!res.ok) {
    throw new Error(`Gemini HTTP ${res.status}`);
  }

  const json = (await res.json()) as {
    candidates?: Array<Record<string, unknown>>;
  };
  const candidate = json?.candidates?.[0];
  const text = extractGeminiCandidateText(candidate);
  return text || null;
}

export async function callGeminiWithGoogleSearch(
  opts: GeminiSearchCallOptions
): Promise<GeminiSearchCallResult | null> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;

  const model = getGeminiModelName(opts.model);
  const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: opts.systemPrompt }],
      },
      contents: buildGeminiContents(opts.userPrompt, opts.history),
      tools: [{ google_search: {} }],
      generationConfig: {
        temperature: opts.temperature ?? 0.3,
        maxOutputTokens: opts.maxOutputTokens ?? 1400,
        thinkingConfig: { thinkingBudget: 0 },
      },
    }),
    signal: AbortSignal.timeout(opts.timeoutMs ?? 18000),
  });

  if (!res.ok) {
    throw new Error(`Gemini Search HTTP ${res.status}`);
  }

  const json = (await res.json()) as {
    candidates?: Array<Record<string, unknown>>;
  };
  const candidate = json?.candidates?.[0];
  const text = extractGeminiCandidateText(candidate);
  if (!text) return null;

  const sources = extractGeminiGroundingSources(candidate);
  return {
    text,
    sources,
    webSearchUsed: sources.length > 0,
  };
}
