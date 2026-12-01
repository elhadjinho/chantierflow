import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rateLimit } from "./rateLimit";

describe("rateLimit", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("autorise jusqu'à la limite puis bloque", () => {
    const cle = "test:limite";
    expect([1, 2, 3].map(() => rateLimit(cle, 3, 1000))).toEqual([true, true, true]);
    expect(rateLimit(cle, 3, 1000)).toBe(false);
  });

  it("repart de zéro après la fenêtre", () => {
    const cle = "test:fenetre";
    rateLimit(cle, 1, 1000);
    expect(rateLimit(cle, 1, 1000)).toBe(false);
    vi.advanceTimersByTime(1001);
    expect(rateLimit(cle, 1, 1000)).toBe(true);
  });

  it("compte chaque clé séparément", () => {
    rateLimit("test:a", 1, 1000);
    expect(rateLimit("test:a", 1, 1000)).toBe(false);
    expect(rateLimit("test:b", 1, 1000)).toBe(true);
  });
});
