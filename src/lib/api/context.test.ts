import { describe, expect, it } from "vitest";
import { isUuid, optionalText } from "./context";

describe("isUuid", () => {
  it("accepte un UUID, en minuscules comme en majuscules", () => {
    expect(isUuid("123e4567-e89b-12d3-a456-426614174000")).toBe(true);
    expect(isUuid("123E4567-E89B-12D3-A456-426614174000")).toBe(true);
  });

  it.each([
    "", "abc", "123e4567e89b12d3a456426614174000",
    "123e4567-e89b-12d3-a456-42661417400", "123e4567-e89b-12d3-a456-4266141740000",
    "123e4567-e89b-12d3-a456-42661417400g", " 123e4567-e89b-12d3-a456-426614174000",
    null, undefined, 42, {},
  ])("refuse %j", (valeur) => {
    expect(isUuid(valeur)).toBe(false);
  });
});

describe("optionalText", () => {
  it("renvoie undefined si la valeur est absente ou du mauvais type", () => {
    expect(optionalText(undefined)).toBeUndefined();
    expect(optionalText(42)).toBeUndefined();
  });

  it("renvoie null pour null ou une chaîne vide", () => {
    expect(optionalText(null)).toBeNull();
    expect(optionalText("   ")).toBeNull();
  });

  it("nettoie et tronque", () => {
    expect(optionalText("  salut  ")).toBe("salut");
    expect(optionalText("abcdef", 3)).toBe("abc");
  });
});
