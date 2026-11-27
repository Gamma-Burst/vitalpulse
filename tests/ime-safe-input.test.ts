import { describe, expect, it } from "vitest";
import { normalizeFrenchText } from "@/components/ui/ImeSafeInput";
import { analyzeMealDeterministically } from "@/data/ciqual-reference";

describe("IME-safe French accented input handling", () => {
  it("preserves precomposed French accented characters without stripping anything", () => {
    const sample =
      "Café au lait, purée, pâtes, œufs, déjeuner, crème brûlée, çà et là, ÉÀÈÙÎÔ";
    expect(normalizeFrenchText(sample)).toBe(sample);
  });

  it("converts decomposed NFD combining diacritics into canonical NFC accented characters", () => {
    const nfdSamples: Array<[string, string]> = [
      ["cafe\u0301", "café"],
      ["de\u0301jeuner", "déjeuner"],
      ["e\u0302tre", "être"],
      ["a\u0300", "à"],
      ["c\u0327a", "ça"],
      ["E\u0301nergie", "Énergie"],
    ];

    for (const [decomposed, expected] of nfdSamples) {
      const normalized = normalizeFrenchText(decomposed);
      expect(normalized).toBe(expected);
      expect(normalized.length).toBe(expected.length);
    }
  });

  it("analyzes accented French meal descriptions accurately", () => {
    const coffeeEggs = analyzeMealDeterministically({
      userNotes: "café au lait, deux oeufs durs et pain complet",
      mealType: "breakfast",
      plateDiameterCm: 26,
      portionEatenPct: 100,
    });
    expect(coffeeEggs.caloriesCentral).toBeGreaterThan(150);
    expect(coffeeEggs.items.length).toBeGreaterThanOrEqual(2);

    const salmonPuree = analyzeMealDeterministically({
      userNotes: "purée et pavé de saumon grillé",
      mealType: "dinner",
      plateDiameterCm: 26,
      portionEatenPct: 100,
    });
    expect(salmonPuree.caloriesCentral).toBeGreaterThan(250);
    expect(salmonPuree.macros.proteinG).toBeGreaterThan(20);
  });
});
