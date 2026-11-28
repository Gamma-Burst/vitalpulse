import { describe, expect, it } from "vitest";
import {
  extractGeminiGroundingSources,
  parseGeminiJsonSafe,
  parseRasterDataUrl,
} from "@/lib/gemini-client";

describe("gemini-client helpers", () => {
  it("parse proprement du JSON entouré de balises markdown", () => {
    const raw = '```json\n{"replyFr": "Super séance !", "quickActions": ["Voir bilan", "Boire 300 ml"]}\n```';
    const parsed = parseGeminiJsonSafe<{ replyFr: string; quickActions: string[] }>(raw);
    expect(parsed?.replyFr).toBe("Super séance !");
    expect(parsed?.quickActions).toHaveLength(2);
  });

  it("extrait et normalise un Data URL image JPEG/PNG", () => {
    const res = parseRasterDataUrl("data:image/jpg;base64,AAAA1234");
    expect(res).toEqual({ mimeType: "image/jpeg", data: "AAAA1234" });
    expect(parseRasterDataUrl("not-an-image")).toBeNull();
  });

  it("déduplique et filtre les sources Web depuis groundingMetadata", () => {
    const sources = extractGeminiGroundingSources({
      groundingMetadata: {
        groundingChunks: [
          { web: { uri: "https://www.anses.fr/fr/content/ciqual", title: "ANSES Ciqual" } },
          { web: { uri: "https://www.anses.fr/fr/content/ciqual", title: "Doublon" } },
          { web: { uri: "https://pubmed.ncbi.nlm.nih.gov/123456/", title: "PubMed Étude" } },
          { web: { uri: "javascript:alert(1)", title: "Invalide" } },
        ],
      },
    });
    expect(sources).toHaveLength(2);
    expect(sources[0]).toEqual({
      title: "ANSES Ciqual",
      url: "https://www.anses.fr/fr/content/ciqual",
      domain: "anses.fr",
    });
    expect(sources[1].domain).toBe("pubmed.ncbi.nlm.nih.gov");
  });
});
