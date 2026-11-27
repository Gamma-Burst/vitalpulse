import { describe, expect, it } from "vitest";
import {
  analyzeMealDeterministically,
  applyFoodSuggestionToDraft,
  getQuickMealStarters,
  searchCiqualSuggestions,
} from "@/data/ciqual-reference";

describe("Live French food autocomplete & ligature matching", () => {
  it("finds accent-insensitive & ligature-insensitive Ciqual suggestions while typing", () => {
    const pou = searchCiqualSuggestions("pou", 5);
    expect(pou.some((s) => s.shortLabel.toLowerCase().includes("poulet"))).toBe(true);

    const saum = searchCiqualSuggestions("saum", 5);
    expect(saum.some((s) => s.shortLabel.toLowerCase().includes("saumon"))).toBe(true);

    const oeufLig = searchCiqualSuggestions("œuf", 5);
    const oeufAscii = searchCiqualSuggestions("oeuf", 5);
    expect(oeufLig.some((s) => s.id === "ciq-oeuf")).toBe(true);
    expect(oeufAscii.some((s) => s.id === "ciq-oeuf")).toBe(true);

    const multi = searchCiqualSuggestions("café au lait, sau", 5);
    expect(multi.some((s) => s.shortLabel.toLowerCase().includes("saumon"))).toBe(true);

    expect(searchCiqualSuggestions("p", 5)).toEqual([]);
  });

  it("replaces only the trailing food fragment and preserves prior items or typed quantities", () => {
    const chicken = searchCiqualSuggestions("poulet", 3)[0];
    expect(chicken).toBeDefined();

    const appended = applyFoodSuggestionToDraft("café au lait, pou", chicken);
    expect(appended).toBe(`café au lait, ${chicken.insertText}, `);

    const withQty = applyFoodSuggestionToDraft("salade verte 100 g, 150 g de pou", chicken);
    expect(withQty).toBe(`salade verte 100 g, 150 g de ${chicken.shortLabel}, `);
  });

  it("returns 5 starters for each meal slot", () => {
    for (const slot of ["breakfast", "lunch", "snack", "dinner"] as const) {
      const starters = getQuickMealStarters(slot);
      expect(starters.length).toBe(5);
      expect(starters[0].servingKcal).toBeGreaterThan(0);
    }
  });

  it("recognizes French œ ligature in deterministic meal estimation", () => {
    const est = analyzeMealDeterministically({
      userNotes: "deux œufs durs et pain complet",
      mealType: "breakfast",
      plateDiameterCm: 26,
      portionEatenPct: 100,
    });
    expect(est.items.some((i) => i.name.toLowerCase().includes("œuf"))).toBe(true);
    expect(est.caloriesCentral).toBeGreaterThan(200);
  });
});
