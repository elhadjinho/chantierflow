import { describe, expect, it } from "vitest";
import { PNG } from "pngjs";
import jsQR from "jsqr";
import { construireEpcQr, ibanValide, normaliserIban, qrVirementDataUrl } from "./qr-virement";

const IBAN = "FR14 2004 1010 0505 0001 3M02 606";   // IBAN d'exemple officiel (valide)

describe("ibanValide", () => {
  it.each([IBAN, "GB82 WEST 1234 5698 7654 32", "DE89370400440532013000", "fr1420041010050500013m02606"])(
    "accepte %s", (iban) => expect(ibanValide(iban)).toBe(true),
  );
  it.each([
    "FR14 2004 1010 0505 0001 3M02 607",   // clé modifiée
    "FR15 2004 1010 0505 0001 3M02 606",   // chiffre de contrôle faux
    "FR14",
    "",
    "1234567890123456",
    "FR14 2004 1010 0505 0001 3M02 60!",
  ])("refuse %j", (iban) => expect(ibanValide(iban)).toBe(false));

  it("normalise espaces et casse", () => {
    expect(normaliserIban(" fr14 2004\t1010 ")).toBe("FR1420041010");
  });
});

describe("construireEpcQr", () => {
  const base = { nom: "Maçonnerie Awa SARL", iban: IBAN, montant: 1310, reference: "Facture FAC-2026-0001" };

  it("respecte le format EPC (11 lignes, version 002, UTF-8)", () => {
    const lignes = construireEpcQr(base)!.split("\n");
    expect(lignes).toEqual([
      "BCD", "002", "1", "SCT", "", "Maçonnerie Awa SARL", "FR1420041010050500013M02606",
      "EUR1310.00", "", "", "Facture FAC-2026-0001",
    ]);
  });

  it("inclut le BIC quand il est valide et l'ignore sinon", () => {
    expect(construireEpcQr({ ...base, bic: "bnpafrpp" })!.split("\n")[4]).toBe("BNPAFRPP");
    expect(construireEpcQr({ ...base, bic: "n'importe quoi" })!.split("\n")[4]).toBe("");
  });

  it("arrondit le montant au centime", () => {
    expect(construireEpcQr({ ...base, montant: 99.999 })!.split("\n")[7]).toBe("EUR100.00");
    expect(construireEpcQr({ ...base, montant: 0.005 })!.split("\n")[7]).toBe("EUR0.01");
  });

  it.each([0, -5, Number.NaN, Infinity, 1_000_000_000])("refuse le montant %s", (montant) => {
    expect(construireEpcQr({ ...base, montant })).toBeNull();
  });

  it("refuse un IBAN invalide ou un bénéficiaire vide", () => {
    expect(construireEpcQr({ ...base, iban: "FR14 2004 1010 0505 0001 3M02 607" })).toBeNull();
    expect(construireEpcQr({ ...base, iban: "" })).toBeNull();
    expect(construireEpcQr({ ...base, nom: "   " })).toBeNull();
  });

  it("limite le nom à 70 caractères et le libellé à 140, sans saut de ligne", () => {
    const lignes = construireEpcQr({ ...base, nom: "N".repeat(100), reference: `ligne 1\nligne 2 ${"x".repeat(200)}` })!.split("\n");
    expect(lignes).toHaveLength(11);               // aucun saut de ligne parasite
    expect(lignes[5]).toHaveLength(70);
    expect(lignes[10].length).toBeLessThanOrEqual(140);
    expect(lignes[10]).toContain("ligne 1 ligne 2");
  });
});

// Le vrai test : le code généré est-il LISIBLE et dit-il bien la même chose ?
describe("qrVirementDataUrl", () => {
  it("produit une image PNG que l'on peut décoder et qui contient le virement", async () => {
    const contenu = construireEpcQr({ nom: "Maçonnerie Awa SARL", iban: IBAN, bic: "BNPAFRPP", montant: 1310.5, reference: "Facture FAC-2026-0001" })!;
    const url = await qrVirementDataUrl(contenu);
    expect(url.startsWith("data:image/png;base64,")).toBe(true);

    const png = PNG.sync.read(Buffer.from(url.split(",")[1], "base64"));
    const decode = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
    expect(decode).not.toBeNull();
    expect(decode!.data).toBe(contenu);
    expect(decode!.data).toContain("EUR1310.50");
    expect(decode!.data).toContain("FR1420041010050500013M02606");
  });
});
