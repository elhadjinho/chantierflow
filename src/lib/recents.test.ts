import { describe, expect, it } from "vitest";
import { ajouterRecent, parseRecents, MAX_RECENTS } from "./recents";

describe("ajouterRecent", () => {
  it("ajoute un élément en tête d'une liste vide", () => {
    const resultat = ajouterRecent([], { href: "/clients", label: "Clients" }, 1000);
    expect(resultat).toEqual([{ href: "/clients", label: "Clients", ts: 1000 }]);
  });

  it("place le nouvel élément en tête devant les anciens", () => {
    const depart = [{ href: "/devis", label: "Devis", ts: 500 }];
    const resultat = ajouterRecent(depart, { href: "/clients", label: "Clients" }, 1000);
    expect(resultat.map((r) => r.href)).toEqual(["/clients", "/devis"]);
  });

  it("remonte un élément déjà présent au lieu de le dupliquer", () => {
    const depart = [
      { href: "/clients", label: "Clients", ts: 100 },
      { href: "/devis", label: "Devis", ts: 50 },
    ];
    const resultat = ajouterRecent(depart, { href: "/clients", label: "Clients" }, 1000);
    expect(resultat).toEqual([
      { href: "/clients", label: "Clients", ts: 1000 },
      { href: "/devis", label: "Devis", ts: 50 },
    ]);
  });

  it("plafonne la liste à MAX_RECENTS éléments", () => {
    const depart = Array.from({ length: MAX_RECENTS }, (_, i) => ({
      href: `/page-${i}`,
      label: `Page ${i}`,
      ts: i,
    }));
    const resultat = ajouterRecent(depart, { href: "/nouvelle", label: "Nouvelle" }, 1000);
    expect(resultat).toHaveLength(MAX_RECENTS);
    expect(resultat[0].href).toBe("/nouvelle");
    expect(resultat.some((r) => r.href === `/page-${MAX_RECENTS - 1}`)).toBe(false);
  });

  it("ignore un élément sans href", () => {
    const depart = [{ href: "/clients", label: "Clients", ts: 1 }];
    const resultat = ajouterRecent(depart, { href: "", label: "Rien" }, 1000);
    expect(resultat).toBe(depart);
  });
});

describe("parseRecents", () => {
  it("retourne une liste vide pour une valeur qui n'est pas un tableau", () => {
    expect(parseRecents(null)).toEqual([]);
    expect(parseRecents(undefined)).toEqual([]);
    expect(parseRecents("texte")).toEqual([]);
    expect(parseRecents({})).toEqual([]);
  });

  it("filtre les éléments malformés", () => {
    const resultat = parseRecents([
      { href: "/clients", label: "Clients", ts: 10 },
      { href: "/sans-label" },
      "chaine",
      42,
      { href: 12, label: "Mauvais type" },
    ]);
    expect(resultat).toEqual([{ href: "/clients", label: "Clients", ts: 10 }]);
  });

  it("met ts à 0 si absent ou invalide", () => {
    const resultat = parseRecents([{ href: "/clients", label: "Clients" }]);
    expect(resultat).toEqual([{ href: "/clients", label: "Clients", ts: 0 }]);
  });

  it("plafonne à MAX_RECENTS éléments", () => {
    const valeur = Array.from({ length: MAX_RECENTS + 3 }, (_, i) => ({
      href: `/page-${i}`,
      label: `Page ${i}`,
      ts: i,
    }));
    expect(parseRecents(valeur)).toHaveLength(MAX_RECENTS);
  });
});
