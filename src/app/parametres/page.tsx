
"use client";

import React, {
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

import {
  Building2,
  Settings2,
  Landmark,
  FileText,
  HardHat,
  Check,
} from "lucide-react";
import { CheckCircle2 } from "lucide-react";

async function appelApi<T>(url: string, init?: RequestInit): Promise<T> {
  const reponse = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });

  const resultat = (await reponse.json().catch(() => ({}))) as T & {
    error?: string;
  };

  if (!reponse.ok) {
    throw new Error(resultat.error || "Une erreur est survenue.");
  }

  return resultat;
}

type ParametresEntreprise = {
  nom: string;
  responsable: string;
  adresse: string;
  codePostal: string;
  ville: string;
  pays: string;
  telephone: string;
  email: string;
  siteWeb: string;
  identifiantLegal: string;
  numeroTVA: string;
  devise: string;
  formatDate: string;
  couleur: string;
  banque: string;
  iban: string;
  bic: string;
  delaiPaiement: string;
  conditionsPaiement: string;
  mentionsLegales: string;
  // BTP
  assuranceNom: string;
  assuranceNumero: string;
  assuranceAssureur: string;
  formeJuridique: string;
  capitalSocial: string;
  rcsVille: string;
  rcsNumero: string;
  tauxPenalites: string;
  indemnitéRecouvrement: string;
  mentionAutoliquidation: string;
  relancesAutoActivees: string;
};
const PARAMETRES_PAR_DEFAUT: ParametresEntreprise = {
  nom: "",
  responsable: "",
  adresse: "",
  codePostal: "",
  ville: "",
  pays: "France",
  telephone: "",
  email: "",
  siteWeb: "",
  identifiantLegal: "",
  numeroTVA: "",
  devise: "EUR",
  formatDate: "DD/MM/YYYY",
  couleur: "#0F172A",
  banque: "",
  iban: "",
  bic: "",
  delaiPaiement: "30",
  conditionsPaiement: "Paiement par virement bancaire.",
  mentionsLegales: "",
  assuranceNom: "",
  assuranceNumero: "",
  assuranceAssureur: "",
  formeJuridique: "",
  capitalSocial: "",
  rcsVille: "",
  rcsNumero: "",
  tauxPenalites: "3 fois le taux légal",
  indemnitéRecouvrement: "40",
  mentionAutoliquidation:
    "TVA non applicable — autoliquidation par le preneur conformément à l'article 283-2 nonies du CGI.",
  relancesAutoActivees: "false",
};



const COULEURS = [
  { nom: "Noir premium", valeur: "#0F172A" },
  { nom: "Vert sauge", valeur: "#64866D" },
  { nom: "Bleu professionnel", valeur: "#315A81" },
  { nom: "Terracotta", valeur: "#C77B51" },
  { nom: "Gris ardoise", valeur: "#475569" },
  { nom: "Bordeaux", valeur: "#843C4B" },
];

const DEVISES = [
  { valeur: "EUR", label: "Euro (€)" },
  { valeur: "XOF", label: "Franc CFA BCEAO (FCFA)" },
  { valeur: "XAF", label: "Franc CFA BEAC (FCFA)" },
  { valeur: "USD", label: "Dollar américain ($)" },
  { valeur: "GBP", label: "Livre sterling (£)" },
  { valeur: "MAD", label: "Dirham marocain (DH)" },
  { valeur: "DZD", label: "Dinar algérien (DA)" },
];
const inputClass =
  "w-full rounded-xl border border-[#E5E5DF] bg-white px-4 py-3 text-sm outline-none focus:border-[#64866D]";
type Section = "entreprise" | "commercial" | "bancaire" | "documents" | "btp";
function Champ({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  required = false,
  help,
  children,
  className = "",
}: {
  label: string;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  type?: string;
  required?: boolean;
  help?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="mb-2 block text-sm font-medium text-[#37413D]">
        {label}
        {required && <span className="text-red-500"> *</span>}
      </label>

      {children ?? (
        <input
          type={type}
          value={value ?? ""}
          onChange={(e) => onChange?.(e.target.value)}
          placeholder={placeholder}
          required={required}
          className={inputClass}
        />
      )}

      {help && (
        <p className="mt-1 text-xs text-[#858A84]">
          {help}
        </p>
      )}
    </div>
  );
}

function Zone({
  titre,
  description,
  children,
}: {
  titre: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-[#E8E7DF] bg-white p-5 shadow-sm sm:p-7">
      <div className="mb-6 border-b border-[#F0EFE9] pb-5">
        <h2 className="text-lg font-semibold text-[#0F172A]">{titre}</h2>
        <p className="mt-1 text-sm text-[#858A84]">{description}</p>
      </div>
      {children}
    </section>
  );
}

export default function ParametresPage() {
  const [form, setForm] = useState<ParametresEntreprise>(
    PARAMETRES_PAR_DEFAUT
  );

  const [sectionActive, setSectionActive] = useState<Section>("entreprise");
  const [charge, setCharge] = useState(false);
  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState("");
  const [enregistrement, setEnregistrement] = useState(false);
  const [organisationExiste, setOrganisationExiste] = useState<boolean | null>(null);

  // Une première visite peut précéder la création de l'entreprise.
  // Dans ce cas, le formulaire reste disponible avec des valeurs par défaut.
  useEffect(() => {
    let actif = true;

    async function charger() {
      try {
        const organisationResponse = await fetch("/api/organizations/current", {
          cache: "no-store",
        });
        const organisationResultat = await organisationResponse.json().catch(() => ({}));

        if (!organisationResponse.ok) {
          if (organisationResponse.status === 404) {
            if (actif) {
              setOrganisationExiste(false);
              setForm(PARAMETRES_PAR_DEFAUT);
            }
            return;
          }
          throw new Error(
            organisationResultat.error || "Impossible de vérifier votre entreprise."
          );
        }

        if (actif) setOrganisationExiste(true);

        const { parametres } = await appelApi<{
          parametres: Partial<ParametresEntreprise>;
        }>("/api/parametres");

        if (actif) {
          setForm({ ...PARAMETRES_PAR_DEFAUT, ...parametres });
        }
      } catch (error) {
        console.error("Erreur lors du chargement des paramètres :", error);
        if (actif) {
          setErreur(
            error instanceof Error
              ? error.message
              : "Impossible de charger les paramètres enregistrés."
          );
        }
      } finally {
        if (actif) setCharge(true);
      }
    }

    void charger();

    return () => {
      actif = false;
    };
  }, []);

  function modifier(
    champ: keyof ParametresEntreprise,
    valeur: string
  ) {
    setForm((precedent) => ({
      ...precedent,
      [champ]: valeur,
    }));

    setMessage("");
    setErreur("");
  }

  async function enregistrer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (enregistrement) return;

    setEnregistrement(true);

    try {
      // Création de l'entreprise au premier enregistrement.
      if (organisationExiste === false) {
        if (form.nom.trim().length < 2) {
          throw new Error("Saisissez le nom de votre entreprise (2 caractères minimum).");
        }

        await appelApi<{ organizationId: string }>("/api/organizations", {
          method: "POST",
          body: JSON.stringify({
            name: form.nom.trim(),
            sector: "construction",
          }),
        });
        setOrganisationExiste(true);
      }

      const { parametres } = await appelApi<{
        parametres: Partial<ParametresEntreprise>;
      }>("/api/parametres", {
        method: "PUT",
        // relancesAutoActivees est stocké côté client comme "true"/"false"
        // (comme le reste du formulaire), mais l'API attend un vrai booléen.
        body: JSON.stringify({
          ...form,
          relancesAutoActivees: form.relancesAutoActivees === "true",
        }),
      });

      setForm({ ...PARAMETRES_PAR_DEFAUT, ...parametres });
      setMessage("Votre entreprise et ses paramètres ont été enregistrés avec succès.");
      setErreur("");
    } catch (error) {
      console.error("Erreur lors de la sauvegarde :", error);
      setErreur(
        error instanceof Error
          ? error.message
          : "La sauvegarde a échouée."
      );
      setMessage("");
    } finally {
      setEnregistrement(false);
    }
  }

  async function reinitialiser() {
    const confirme = window.confirm(
      "Voulez-vous vraiment réinitialiser tous les paramètres de l'entreprise ?"
    );

    if (!confirme) return;

    try {
      await appelApi("/api/parametres", { method: "DELETE" });
      setForm(PARAMETRES_PAR_DEFAUT);
      setMessage("Les paramètres ont été réinitialisés.");
      setErreur("");
    } catch (error) {
      console.error("Erreur lors de la réinitialisation :", error);
      setErreur(
        error instanceof Error
          ? error.message
          : "Impossible de réinitialiser les paramètres."
      );
    }
  }

  const navigation: {
    id: Section;
    titre: string;
    description: string;
    icone: React.ElementType;
  }[] = [
    {
      id: "entreprise",
      titre: "Entreprise",
      description: "Identité et coordonnées",
      icone: Building2,
    },
    {
      id: "commercial",
      titre: "Préférences",
      description: "Devise et apparence",
      icone: Settings2,
    },
    {
      id: "bancaire",
      titre: "Coordonnées bancaires",
      description: "Informations de réglement",
      icone: Landmark,
    },
    {
      id: "documents",
      titre: "Documents",
      description: "Conditions et mentions",
      icone: FileText,
    },
    {
      id: "btp",
      titre: "BTP & Légal",
      description: "Assurance, RCS, mentions",
      icone: HardHat,
    },
  ];

  if (!charge) {
    return (
      <main className="min-h-screen bg-[#F7F5EF] p-8">
        <div className="mx-auto max-w-5xl animate-pulse">
          <div className="h-8 w-56 rounded-lg bg-[#E5E5DF]" />
          <div className="mt-6 h-64 rounded-2xl bg-white" />
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F7F5EF] px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-6xl">
        {/* En-tête */}
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="mb-2 text-sm font-medium text-[#64866D]">
              CONFIGURATION
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-[#0F172A]">
              Paramètres
            </h1>

            <p className="mt-2 text-sm text-[#777D76]">
              Personnalisez Enit selon les besoins de votre entreprise.
            </p>
          </div>

          <button
            type="button"
            onClick={reinitialiser}
            className="rounded-xl border border-[#E1DFD6] bg-white px-4 py-3 text-sm font-medium text-[#6B716B] transition hover:border-red-200 hover:text-red-600"
          >
            Réinitialiser
          </button>
        </div>

        {/* Aperçu de l'entreprise */}
        <div
          className="mb-7 overflow-hidden rounded-2xl p-6 text-white sm:p-8"
          style={{ backgroundColor: form.couleur }}
        >
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <div>
              <div className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-white/65">
                Votre espace professionnel
              </div>

              <h2 className="text-2xl font-bold sm:text-3xl">
                {form.nom.trim() || "Nom de votre entreprise"}
              </h2>

              <p className="mt-2 text-sm text-white/75">
                {form.ville || "Votre ville"}
                {form.pays ? `, ${form.pays}` : ""}
              </p>
            </div>

            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-2xl font-bold">
              {form.nom.trim()
                ? form.nom.trim().charAt(0).toUpperCase()
                : "C"}
            </div>
          </div>

          <div className="mt-7 flex flex-wrap gap-x-6 gap-y-2 border-t border-white/15 pt-5 text-sm text-white/80">
            <span>{form.email || "Adresse e-mail"}</span>
            <span>{form.telephone || "Téléphone"}</span>
          </div>
        </div>

        {/* Notifications */}
        {message && (
          <div
            role="status"
            className="mb-5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800"
          >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 size={18} />
            {message}
          </span>
          </div>
        )}

        {erreur && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {erreur}
          </div>
        )}

        <div className="grid items-start gap-6 lg:grid-cols-[250px_minmax(0,1fr)]">
          {/* Navigation secondaire */}
          <aside className="rounded-2xl border border-[#E8E7DF] bg-white p-3 shadow-sm">
            <p className="px-3 pb-3 pt-2 text-xs font-semibold uppercase tracking-wider text-[#999D96]">
              CONFIGURATION
            </p>

            <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
              {navigation.map((item) => {
                const actif = sectionActive === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSectionActive(item.id)}
                    className={`flex items-start gap-3 rounded-xl p-3 text-left transition ${
                      actif
                        ? "bg-[#F1F5F9] text-[#0F172A]"
                        : "text-[#737A73] hover:bg-[#F7F5EF]"
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-lg ${
                        actif
                          ? "bg-[#0F172A] text-white"
                          : "bg-[#F3F2EC] text-[#737A73]"
                      }`}
                    >
                      <item.icone size={20} strokeWidth={1.8} />
                    </span>

                    <span>
                      <span className="block text-sm font-semibold">
                        {item.titre}
                      </span>
                      <span className="mt-1 hidden text-xs text-[#858A84] sm:block">
                        {item.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Formulaire */}
          <form onSubmit={enregistrer} className="space-y-6">
            {sectionActive === "entreprise" && (
              <Zone
                titre="Identité de l'entreprise"
                description="Ces informations serviront à identifier votre entreprise dans Enit."
              >
                <div className="grid gap-5 sm:grid-cols-2">
                  <Champ
                    label="Nom de l'entreprise"
                    value={form.nom}
                    onChange={(v) => modifier("nom", v)}
                    placeholder="Ex. Bâtiment Solutions"
                    required
                  />

                  <Champ
                    label="Responsable"
                    value={form.responsable}
                    onChange={(v) => modifier("responsable", v)}
                    placeholder="Nom du responsable"
                  />

                  <Champ
                    label="Adresse e-mail"
                    type="email"
                    value={form.email}
                    onChange={(v) => modifier("email", v)}
                    placeholder="contact@entreprise.fr"
                  />

                  <Champ
                    label="Téléphone"
                    type="tel"
                    value={form.telephone}
                    onChange={(v) => modifier("telephone", v)}
                    placeholder="+33 6 00 00 00 00"
                  />

                  <Champ
                    label="Adresse"
                    value={form.adresse}
                    onChange={(v) => modifier("adresse", v)}
                    placeholder="Numéro et nom de rue"
                  />

                  <Champ
                    label="Site web"
                    value={form.siteWeb}
                    onChange={(v) => modifier("siteWeb", v)}
                    placeholder="https://www.entreprise.fr"
                  />

                  <Champ
                    label="Code postal"
                    value={form.codePostal}
                    onChange={(v) => modifier("codePostal", v)}
                    placeholder="75001"
                  />

                  <Champ
                    label="Ville"
                    value={form.ville}
                    onChange={(v) => modifier("ville", v)}
                    placeholder="Paris"
                  />

                  <Champ
                    label="Pays"
                    value={form.pays}
                    onChange={(v) => modifier("pays", v)}
                    placeholder="France"
                  />

                  <Champ
                    label="SIRET ou identifiant légal"
                    value={form.identifiantLegal}
                    onChange={(v) => modifier("identifiantLegal", v)}
                    placeholder="Numéro d'identification"
                  />

                  <Champ
                    label="Numéro de TVA"
                    value={form.numeroTVA}
                    onChange={(v) => modifier("numeroTVA", v)}
                    placeholder="FR..."
                    help="Laissez vide si non applicable."
                  />
                </div>
              </Zone>
            )}

            {sectionActive === "commercial" && (
              <Zone
                titre="Préférences générales"
                description="Configurez l'affichage des montants et l'identité visuelle."
              >
                <div className="space-y-7">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-[#37413D]">
                      Devise de l&apos;entreprise
                    </label>

                    <select
                      value={form.devise}
                      onChange={(e) => modifier("devise", e.target.value)}
                      className="w-full rounded-xl border border-[#E5E5DF] bg-white px-4 py-3 text-sm outline-none focus:border-[#64866D] sm:max-w-md"
                    >
                      {DEVISES.map((devise) => (
                        <option key={devise.valeur} value={devise.valeur}>
                          {devise.label}
                        </option>
                      ))}
                    </select>

                    <p className="mt-2 text-xs text-[#858A84]">
                      Cette préférence sera utilisée par les prochains écrans
                      qui intégreront le formatage des montants.
                    </p>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-[#37413D]">
                      Format de date
                    </label>

                    <select
                      value={form.formatDate}
                      onChange={(e) =>
                        modifier("formatDate", e.target.value)
                      }
                      className="w-full rounded-xl border border-[#E5E5DF] bg-white px-4 py-3 text-sm outline-none focus:border-[#64866D] sm:max-w-md"
                    >
                      <option value="DD/MM/YYYY">JJ/MM/AAAA</option>
                      <option value="YYYY-MM-DD">AAAA-MM-JJ</option>
                      <option value="MM/DD/YYYY">MM/JJ/AAAA</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-3 block text-sm font-medium text-[#37413D]">
                      Couleur principale
                    </label>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {COULEURS.map((couleur) => {
                        const actif = form.couleur === couleur.valeur;

                        return (
                          <button
                            key={couleur.valeur}
                            type="button"
                            onClick={() => modifier("couleur", couleur.valeur)}
                            className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
                              actif
                                ? "border-[#0F172A] bg-[#F1F5F9] ring-1 ring-[#0F172A]"
                                : "border-[#E8E7DF] hover:bg-[#FAF9F5]"
                            }`}
                          >
                            <span
                              className="h-8 w-8 shrink-0 rounded-lg"
                              style={{ backgroundColor: couleur.valeur }}
                            />

                            <span className="text-sm font-medium text-[#37413D]">
                              {couleur.nom}
                            </span>

                            {actif && (
                             <Check
                                size={18}
                                strokeWidth={2.5}
                                className="ml-auto text-[#0F172A]"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#E8E7DF] p-4">
                    <p className="mb-3 text-sm font-semibold text-[#37413D]">
                      Aperçu du thème
                    </p>

                    <div className="flex flex-wrap items-center gap-3">
                      <span
                        className="rounded-lg px-4 py-2 text-sm font-semibold text-white"
                        style={{ backgroundColor: form.couleur }}
                      >
                        Bouton principal
                      </span>

                      <span
                        className="rounded-lg border px-4 py-2 text-sm font-semibold"
                        style={{
                          color: form.couleur,
                          borderColor: form.couleur,
                        }}
                      >
                        Action secondaire
                      </span>
                    </div>
                  </div>
                </div>
              </Zone>
            )}

            {sectionActive === "bancaire" && (
              <Zone
                titre="Coordonnées bancaires"
                description="Renseignez les informations qui pourront apparaître sur vos factures."
              >
                <div className="space-y-5">
                  <Champ
                    label="Nom de la banque"
                    value={form.banque}
                    onChange={(v) => modifier("banque", v)}
                    placeholder="Ex. Banque de France"
                  />

                  <Champ
                    label="IBAN"
                    value={form.iban}
                    onChange={(v) => modifier("iban", v.toUpperCase())}
                    placeholder="FR76 XXXX XXXX XXXX XXXX XXXX XXX"
                    help="Vérifiez les coordonnées avant de les utiliser pour des réglements."
                  />

                  <Champ
                    label="BIC / SWIFT"
                    value={form.bic}
                    onChange={(v) => modifier("bic", v.toUpperCase())}
                    placeholder="XXXXXXXX"
                  />

                  <div className="rounded-xl bg-[#F7F5EF] p-4 text-sm leading-6 text-[#6B716B]">
                    <strong className="text-[#0F172A]">
                      Confidentialité :
                    </strong>{" "}
                    ces informations sont enregistrées dans le stockage local
                    de ce navigateur. Elles ne sont pas envoyées vers un
                    serveur par cette page.
                  </div>
                </div>
              </Zone>
            )}

            {sectionActive === "documents" && (
              <Zone
                titre="Conditions commerciales"
                description="Préparez les informations à réutiliser dans vos futurs devis et factures."
              >
                <div className="space-y-6">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-[#37413D]">
                      Délai de paiement
                    </label>

                    <select
                      value={form.delaiPaiement}
                      onChange={(e) =>
                        modifier("delaiPaiement", e.target.value)
                      }
                      className="w-full rounded-xl border border-[#E5E5DF] bg-white px-4 py-3 text-sm outline-none focus:border-[#64866D] sm:max-w-md"
                    >
                      <option value="Comptant">Paiement comptant</option>
                      <option value="15">15 jours</option>
                      <option value="30">30 jours</option>
                      <option value="45">45 jours</option>
                      <option value="60">60 jours</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-[#37413D]">
                      Conditions de paiement
                    </label>

                    <textarea
                      rows={4}
                      value={form.conditionsPaiement}
                      onChange={(e) =>
                        modifier("conditionsPaiement", e.target.value)
                      }
                      placeholder="Décrivez les conditions de réglement..."
                      className="w-full resize-y rounded-xl border border-[#E5E5DF] bg-white px-4 py-3 text-sm outline-none focus:border-[#64866D]"
                    />
                  </div>

                  <div className="rounded-xl border border-[#E5E5DF] bg-[#FAFAF7] p-4">
                    <label className="flex cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        checked={form.relancesAutoActivees === "true"}
                        onChange={(e) =>
                          modifier(
                            "relancesAutoActivees",
                            e.target.checked ? "true" : "false",
                          )
                        }
                        className="mt-1 h-4 w-4 rounded border-[#D5DED4] text-[#64866D] focus:ring-[#64866D]"
                      />
                      <span>
                        <span className="block text-sm font-medium text-[#37413D]">
                          Relances automatiques par e-mail
                        </span>
                        <span className="mt-1 block text-sm text-[#6B716B]">
                          Une relance sera envoyée automatiquement au client dès
                          qu&apos;une facture dépasse son échéance, puis au
                          maximum une fois par semaine tant qu&apos;elle
                          n&apos;est pas réglée. Vous pouvez aussi relancer
                          manuellement à tout moment depuis la page Factures.
                        </span>
                      </span>
                    </label>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-[#37413D]">
                      Mentions légales et informations complémentaires
                    </label>

                    <textarea
                      rows={5}
                      value={form.mentionsLegales}
                      onChange={(e) =>
                        modifier("mentionsLegales", e.target.value)
                      }
                      placeholder="Renseignez les mentions adaptées à votre entreprise..."
                      className="w-full resize-y rounded-xl border border-[#E5E5DF] bg-white px-4 py-3 text-sm outline-none focus:border-[#64866D]"
                    />

                    <p className="mt-2 text-xs leading-5 text-[#858A84]">
                      Les mentions requises dépendent notamment de votre pays,
                      de votre statut et du type de document. Vérifiez-les avant
                      d&apos;émettre des documents commerciaux.
                    </p>
                  </div>
                </div>
              </Zone>
            )}
            {sectionActive === "btp" && (
                <Zone
                  titre="BTP & Mentions légales"
                  description="Ces informations apparaissent sur vos devis et factures conformément à la réglementation."
                >
                  <div className="space-y-6">
                    {/* Assurance décennale */}
                    <div>
                      <p className="mb-3 text-sm font-semibold text-[#37413D]">
                        Assurance décennale
                      </p>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Champ label="Nom du contrat / Police">
                          <input
                            type="text"
                            value={form.assuranceNom}
                            onChange={(e) => modifier("assuranceNom", e.target.value)}
                            placeholder="ex. RC Pro Décennale 2024"
                            className={inputClass}
                          />
                        </Champ>
                        <Champ label="Numéro de police">
                          <input
                            type="text"
                            value={form.assuranceNumero}
                            onChange={(e) => modifier("assuranceNumero", e.target.value)}
                            placeholder="ex. 123456789"
                            className={inputClass}
                          />
                        </Champ>
                        <Champ label="Assureur" className="sm:col-span-2">
                          <input
                            type="text"
                            value={form.assuranceAssureur}
                            onChange={(e) => modifier("assuranceAssureur", e.target.value)}
                            placeholder="ex. Allianz, AXA..."
                            className={inputClass}
                          />
                        </Champ>
                      </div>
                    </div>

                    {/* Identité juridique */}
                    <div>
                      <p className="mb-3 text-sm font-semibold text-[#37413D]">
                        Identité juridique
                      </p>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Champ label="Forme juridique">
                          <input
                            type="text"
                            value={form.formeJuridique}
                            onChange={(e) => modifier("formeJuridique", e.target.value)}
                            placeholder="ex. SAS, SARL, Auto-entrepreneur..."
                            className={inputClass}
                          />
                        </Champ>
                        <Champ label="Capital social">
                          <input
                            type="text"
                            value={form.capitalSocial}
                            onChange={(e) => modifier("capitalSocial", e.target.value)}
                            placeholder="ex. 10 000 €"
                            className={inputClass}
                          />
                        </Champ>
                        <Champ label="Ville d'immatriculation RCS">
                          <input
                            type="text"
                            value={form.rcsVille}
                            onChange={(e) => modifier("rcsVille", e.target.value)}
                            placeholder="ex. Paris"
                            className={inputClass}
                          />
                        </Champ>
                        <Champ label="Numéro RCS">
                          <input
                            type="text"
                            value={form.rcsNumero}
                            onChange={(e) => modifier("rcsNumero", e.target.value)}
                            placeholder="ex. 123 456 789"
                            className={inputClass}
                          />
                        </Champ>
                      </div>
                    </div>

                    {/* Pénalités et recouvrement */}
                    <div>
                      <p className="mb-3 text-sm font-semibold text-[#37413D]">
                        Pénalités et recouvrement
                      </p>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Champ label="Taux de pénalités de retard">
                          <input
                            type="text"
                            value={form.tauxPenalites}
                            onChange={(e) => modifier("tauxPenalites", e.target.value)}
                            placeholder="ex. 3 fois le taux légal"
                            className={inputClass}
                          />
                        </Champ>
                        <Champ label="Indemnité forfaitaire de recouvrement (€)">
                          <input
                            type="text"
                            value={form.indemnitéRecouvrement}
                            onChange={(e) => modifier("indemnitéRecouvrement", e.target.value)}
                            placeholder="40"
                            className={inputClass}
                          />
                        </Champ>
                      </div>
                      <p className="mt-2 text-xs text-[#858A84]">
                        Obligatoires sur les factures B2B (art. L441-10 du Code de commerce).
                        Les valeurs par défaut correspondent au minimum légal.
                      </p>
                    </div>

                    {/* Autoliquidation TVA */}
                    <div>
                      <label className="mb-2 block text-sm font-semibold text-[#37413D]">
                        Mention autoliquidation TVA (sous-traitance)
                      </label>
                      <textarea
                        rows={3}
                        value={form.mentionAutoliquidation}
                        onChange={(e) => modifier("mentionAutoliquidation", e.target.value)}
                        className="w-full resize-y rounded-xl border border-[#E5E5DF] bg-white px-4 py-3 text-sm outline-none focus:border-[#64866D]"
                      />
                      <p className="mt-2 text-xs text-[#858A84]">
                        Apparaît sur les lignes à taux 0 % (autoliquidation). Modifiez si
                        votre situation fiscale est différente.
                      </p>
                    </div>
                  </div>
                </Zone>
            )}
            

            {/* Actions */}
            <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E8E7DF] bg-white p-4 sm:flex-row sm:items-center sm:px-6">
              <p className="text-xs text-[#858A84]">
                Les paramètres sont sauvegardés dans ce navigateur.
              </p>

              <button
                type="submit"
                className="rounded-xl bg-[#0F172A] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#24534D] focus:outline-none focus:ring-2 focus:ring-[#64866D] focus:ring-offset-2"
              >
                Enregistrer les paramètres
              </button>
            </div>
          </form>
        </div>

        <p className="mt-8 text-center text-xs text-[#A0A49F]">
          Enit · Configuration de votre espace professionnel
        </p>
      </div>
    </main>
  );
}
