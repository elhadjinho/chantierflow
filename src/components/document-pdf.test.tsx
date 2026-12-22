// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PNG } from "pngjs";
import jsQR from "jsqr";
import DocumentPDF from "./document-pdf";

const IBAN = "FR14 2004 1010 0505 0001 3M02 606";
const PARAMETRES = {
  nom: "Maçonnerie Awa SARL", devise: "EUR", iban: IBAN, bic: "BNPAFRPP",
  tauxPenalites: "3 fois le taux légal", indemnitéRecouvrement: "40", delaiPaiement: "30",
};
const LIGNES = [{ id: 1, designation: "Toiture", quantite: 1, prixUnitaire: 1000, tauxTVA: 20 }];

let ecrit: string[];

function preparer(parametres: Record<string, unknown> = PARAMETRES) {
  ecrit = [];
  vi.spyOn(window, "open").mockReturnValue({
    document: { open: vi.fn(), write: (h: string) => ecrit.push(h), close: vi.fn() },
    focus: vi.fn(), close: vi.fn(),
  } as unknown as Window);
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ parametres }) }) as Response));
}

async function exporter(props: Partial<React.ComponentProps<typeof DocumentPDF>> = {}) {
  render(
    <DocumentPDF type="facture" numero="FAC-2026-0001" date="2026-03-01" clientNom="SARL Dupont"
      lignes={LIGNES} statut="À payer" resteAPayer={1200} montantPaye={0} {...props} />,
  );
  await userEvent.setup().click(screen.getByRole("button", { name: /Exporter/ }));
  await waitFor(() => expect(ecrit.length).toBeGreaterThan(0));
  return ecrit[0];
}

const decoderQr = (html: string) => {
  const url = html.match(/src="(data:image\/png;base64,[^"]+)"/)![1];
  const png = PNG.sync.read(Buffer.from(url.split(",")[1], "base64"));
  return jsQR(new Uint8ClampedArray(png.data), png.width, png.height)!.data;
};

beforeEach(() => preparer());
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("PDF d'une facture", () => {
  it("contient un QR code de virement lisible, pour le reste à payer", async () => {
    const html = await exporter({ resteAPayer: 700, montantPaye: 500 });
    expect(html).toContain('alt="QR code de virement"');
    expect(html).toContain("Payez par virement en un scan");
    const contenu = decoderQr(html);
    expect(contenu).toContain("EUR700.00");
    expect(contenu).toContain("FR1420041010050500013M02606");
    expect(contenu).toContain("Maçonnerie Awa SARL");
    expect(contenu).toContain("Facture FAC-2026-0001");
  });

  it("affiche le déjà réglé et le reste à payer", async () => {
    const html = (await exporter({ resteAPayer: 700, montantPaye: 500 })).replace(/[\u00a0\u202f]/g, " ");
    expect(html).toContain("Déjà réglé");
    expect(html).toContain("RESTE À PAYER");
    expect(html).toContain("500,00 €");
    expect(html).toContain("700,00 €");
  });

  it("imprime les pénalités de retard et l'indemnité de recouvrement", async () => {
    const html = await exporter();
    expect(html).toContain("Pénalités de retard : 3 fois le taux légal.");
    expect(html).toContain("Indemnité forfaitaire pour frais de recouvrement en cas de retard de paiement : 40 €.");
  });

  it("n'imprime pas de QR code quand tout est payé", async () => {
    const html = await exporter({ resteAPayer: 0, montantPaye: 1200 });
    expect(html).not.toContain("QR code de virement");
    expect(html).toContain("RESTE À PAYER");
  });

  it("génère le document sans QR si l'IBAN est invalide", async () => {
    preparer({ ...PARAMETRES, iban: "FR14 2004 1010 0505 0001 3M02 607" });
    const html = await exporter();
    expect(html).not.toContain("QR code de virement");
    expect(html).toContain("FACTURE");
  });

  it("génère le document sans QR si l'IBAN n'est pas renseigné", async () => {
    preparer({ ...PARAMETRES, iban: "" });
    expect(await exporter()).not.toContain("QR code de virement");
  });

  it("n'imprime pas de QR hors euro (le virement SEPA est en euros)", async () => {
    preparer({ ...PARAMETRES, devise: "XOF" });
    expect(await exporter()).not.toContain("QR code de virement");
  });

  it("neutralise le HTML saisi dans le nom du client", async () => {
    const html = await exporter({ clientNom: "<img src=x onerror=alert(1)>" });
    expect(html).not.toContain("<img src=x onerror");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
  });
});

describe("PDF d'un acompte (titre imposé)", () => {
  it("garde le titre et le libellé du virement", async () => {
    const html = await exporter({ titre: "FACTURE D'ACOMPTE", numero: "AC-2026-0001", resteAPayer: 360, montantPaye: 0 });
    expect(html).toContain("FACTURE D&#039;ACOMPTE");
    expect(decoderQr(html)).toContain("Facture d'acompte AC-2026-0001");
    expect(decoderQr(html)).toContain("EUR360.00");
  });
});

describe("PDF d'un devis", () => {
  it("n'a ni QR code ni mentions de paiement des factures", async () => {
    const html = await exporter({ type: "devis", resteAPayer: undefined, montantPaye: undefined });
    expect(html).not.toContain("QR code de virement");
    expect(html).not.toContain("Pénalités de retard");
    expect(html).not.toContain("RESTE À PAYER");
  });
});
