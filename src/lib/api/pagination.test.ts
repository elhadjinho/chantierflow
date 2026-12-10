import { describe, expect, it, vi } from "vitest";
import { lireTout } from "./pagination";

const source = (total: number) =>
  vi.fn(async (debut: number, fin: number) => ({
    data: Array.from({ length: Math.max(0, Math.min(fin + 1, total) - debut) }, (_, i) => debut + i),
    error: null,
  }));

describe("lireTout", () => {
  it("lit toutes les lignes au-delà de la limite de 1 000", async () => {
    const page = source(2500);
    const { data, error } = await lireTout(page);
    expect(error).toBeNull();
    expect(data).toHaveLength(2500);
    expect(data[0]).toBe(0);
    expect(data[2499]).toBe(2499);
    expect(page).toHaveBeenCalledTimes(3);
  });

  it("ne refait pas d'appel inutile pour un petit résultat", async () => {
    const page = source(12);
    expect((await lireTout(page)).data).toHaveLength(12);
    expect(page).toHaveBeenCalledTimes(1);
  });

  it("gère un total qui tombe pile sur une page", async () => {
    const page = source(2000);
    expect((await lireTout(page)).data).toHaveLength(2000);
    expect(page).toHaveBeenCalledTimes(3);   // la 3e page, vide, confirme la fin
  });

  it("renvoie un résultat vide quand il n'y a rien", async () => {
    expect((await lireTout(source(0))).data).toEqual([]);
  });

  it("propage l'erreur sans résultat partiel", async () => {
    const page = vi.fn()
      .mockResolvedValueOnce({ data: new Array(1000).fill(1), error: null })
      .mockResolvedValueOnce({ data: null, error: { code: "XX000" } });
    expect(await lireTout(page)).toEqual({ data: [], error: { code: "XX000" } });
  });

  it("s'arrête à la limite de pages pour ne jamais boucler", async () => {
    const page = vi.fn(async () => ({ data: new Array(10).fill(1), error: null }));
    const { data } = await lireTout(page, 10, 4);
    expect(page).toHaveBeenCalledTimes(4);
    expect(data).toHaveLength(40);
  });
});
