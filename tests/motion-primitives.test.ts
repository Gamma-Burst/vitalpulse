import { describe, expect, it } from "vitest";
import {
  computeBurstParticles,
  formatAnimatedNumber,
} from "@/components/ui/MotionPrimitives";

describe("motion-primitives helpers", () => {
  it("formats numbers cleanly in French with optional decimals, prefix and suffix", () => {
    // Normalize narrow non-breaking spaces that ICU fr-FR uses for thousands
    const thousand = formatAnimatedNumber(1850).replace(/\u202f|\u00a0/g, " ");
    expect(thousand).toBe("1 850");
    expect(formatAnimatedNumber(74.25, { decimals: 1, locale: "en-US" })).toBe("74.3");
    expect(formatAnimatedNumber(250, { suffix: " mL" })).toBe("250 mL");
    expect(formatAnimatedNumber(-42, { prefix: "Écart " })).toBe("Écart -42");
    expect(formatAnimatedNumber(-0.001, { decimals: 0 })).toBe("0");
    expect(formatAnimatedNumber(Number.NaN, { suffix: " kcal" })).toBe("0 kcal");
    expect(formatAnimatedNumber(Number.POSITIVE_INFINITY)).toBe("0");
  });

  it("distributes burst particles symmetrically around the center", () => {
    const empty = computeBurstParticles(0, 32);
    expect(empty).toEqual([]);
    expect(computeBurstParticles(-4, 32)).toEqual([]);

    const particles = computeBurstParticles(8, 40);
    expect(particles).toHaveLength(8);
    const sumDx = particles.reduce((acc, p) => acc + p.dx, 0);
    const sumDy = particles.reduce((acc, p) => acc + p.dy, 0);
    expect(Math.abs(sumDx)).toBeLessThan(0.05);
    expect(Math.abs(sumDy)).toBeLessThan(0.05);
    expect(particles.some((p) => p.dx > 35)).toBe(true);
    expect(particles.some((p) => p.dx < -35)).toBe(true);
  });
});
