"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type EtapeId =
  | "entreprise"
  | "client"
  | "chantier"
  | "devis"
  | "equipe";

type Etape = {
  id: EtapeId;
  titre: string;
  description: string;
  icone: string;
  lien: string;
  labelBouton: string;
  obligatoire: boolean;
};

type Progression = {
  aParametres: boolean;
  aClients: boolean;
  aChantiers: boolean;
  aDevis: boolean;
  aEquipe: boolean;
};

const ETAPES: Etape[] = [
  {
    id: "entreprise",
    titre: "Configurez votre entreprise",
    description:
      "Renseignez votre SIRET, assurance décennale, coordonnées bancaires et logo. Ces informations apparaissent sur vos devis et factures.",
    icone: "🏢",
    lien: "/parametres",
    labelBouton: "Configurer →",
    obligatoire: true,
  },
  {
    id: "client",
    titre: "Ajoutez votre premier client",
    description:
      "Créez la fiche d'un client pour pouvoir lui associer des chantiers et lui envoyer des devis.",
    icone: "👤",
    lien: "/clients",
    labelBouton: "Ajouter un client →",
    obligatoire: true,
  },
  {
    id: "chantier",
    titre: "Créez votre premier chantier",
    description:
      "Associez un chantier à un client, définissez son budget et suivez son avancement.",
    icone: "🏗️",
    lien: "/chantiers",
    labelBouton: "Créer un chantier →",
    obligatoire: true,
  },
  {
    id: "devis",
    titre: "Rédigez votre premier devis",
    description:
      "Créez un devis avec vos lignes de travaux, la TVA et envoyez-le à votre client par e-mail pour signature.",
    icone: "📄",
    lien: "/devis",
    labelBouton: "Créer un devis →",
    obligatoire: true,
  },
  {
    id: "equipe",
    titre: "Invitez votre équipe",
    description:
      "Ajoutez votre comptable, assistante ou chef d'équipe. Chaque membre a ses propres droits d'accès.",
    icone: "👥",
    lien: "/equipe",
    labelBouton: "Inviter →",
    obligatoire: false,
  },
];

async function appelApi<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: "no-store" });
  const json = await r.json() as T & { error?: string };
  if (!r.ok) throw new Error(json.error ?? "Erreur.");
  return json;
}

export default function DemarragePage() {
  const router = useRouter();
  const [progression, setProgression] = useState<Progression>({
    aParametres: false,
    aClients:    false,
    aChantiers:  false,
    aDevis:      false,
    aEquipe:     false,
  });
  const [nomEntreprise, setNomEntreprise] = useState("");
  const [charge, setCharge] = useState(false);

  useEffect(() => {
    let actif = true;

    async function charger() {
      try {
        const [resOrg, resClients, resChantiers, resDevis, resEquipe, resParams] =
          await Promise.all([
            appelApi<{ organization: { name: string } }>("/api/organizations/current"),
            appelApi<{ clients: unknown[] }>("/api/clients"),
            appelApi<{ chantiers: unknown[] }>("/api/chantiers"),
            appelApi<{ devis: unknown[] }>("/api/devis"),
            appelApi<{ membres: unknown[] }>("/api/equipe"),
            appelApi<{ parametres: { nom: string; identifiantLegal: string } }>(
              "/api/parametres"
            ),
          ]);

        if (!actif) return;

        setNomEntreprise(resOrg.organization.name);

        setProgression({
          aParametres:
            !!resParams.parametres.identifiantLegal ||
            !!resParams.parametres.nom,
          aClients:   resClients.clients.length > 0,
          aChantiers: resChantiers.chantiers.length > 0,
          aDevis:     resDevis.devis.length > 0,
          aEquipe:    resEquipe.membres.length > 1,
        });
      } catch {
        // Silencieux : on affiche l'onboarding même si l'API échoue
      } finally {
        if (actif) setCharge(true);
      }
    }

    void charger();
    return () => { actif = false; };
  }, []);

  function estComplete(id: EtapeId): boolean {
    switch (id) {
      case "entreprise": return progression.aParametres;
      case "client":     return progression.aClients;
      case "chantier":   return progression.aChantiers;
      case "devis":      return progression.aDevis;
      case "equipe":     return progression.aEquipe;
    }
  }

  const etapesObligatoires = ETAPES.filter((e) => e.obligatoire);
  const etapesTerminees    = etapesObligatoires.filter((e) => estComplete(e.id));
  const pct = Math.round(
    (etapesTerminees.length / etapesObligatoires.length) * 100
  );
  const toutTermine = pct === 100;

  // Redirige vers le tableau de bord si tout est fait
  useEffect(() => {
    if (charge && toutTermine) {
      const timer = setTimeout(() => router.push("/"), 3000);
      return () => clearTimeout(timer);
    }
  }, [charge, toutTermine, router]);

  const prochaineEtape = ETAPES.find((e) => !estComplete(e.id));

  return (
    <div className="min-h-screen bg-[#F4F5F7] px-4 py-12">
      <div className="mx-auto max-w-2xl space-y-8">

        {/* En-tête */}
        <div className="text-center">
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#0F172A] text-3xl">
            🏗️
          </div>
          <h1 className="text-2xl font-bold text-[#0F172A]">
            {toutTermine
              ? "Vous êtes prêt !"
              : `Bienvenue${nomEntreprise ? ` sur ${nomEntreprise}` : ""} !`}
          </h1>
          <p className="mt-2 text-sm text-[#475569]">
            {toutTermine
              ? "Votre espace est configuré. Redirection vers le tableau de bord…"
              : "Suivez ces étapes pour configurer votre espace en moins de 10 minutes."}
          </p>
        </div>

        {/* Barre de progression */}
        <div className="rounded-2xl border border-[#E6E8DF] bg-white p-5">
          <div className="mb-3 flex items-center justify-between text-sm">
            <span className="font-semibold text-[#0F172A]">
              {etapesTerminees.length} / {etapesObligatoires.length} étapes obligatoires
            </span>
            <span className="font-bold text-[#0F172A]">{pct} %</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-[#F1F5F9]">
            <div
              className="h-full rounded-full bg-[#0F172A] transition-all duration-700"
              style={{ width: `${pct}%` }}
            />
          </div>
          {!toutTermine && prochaineEtape && (
            <p className="mt-3 text-xs text-[#94A3B8]">
              Prochaine étape : <strong className="text-[#334155]">{prochaineEtape.titre}</strong>
            </p>
          )}
        </div>

        {/* Liste des étapes */}
        <div className="space-y-3">
          {ETAPES.map((etape, index) => {
            const complete = estComplete(etape.id);
            const precedenteComplete =
              index === 0 || estComplete(ETAPES[index - 1].id);
            const accessible = precedenteComplete;

            return (
              <div
                key={etape.id}
                className={`rounded-2xl border bg-white p-5 transition-all ${
                  complete
                    ? "border-green-200 bg-green-50/30"
                    : accessible
                      ? "border-[#E6E8DF] shadow-sm"
                      : "border-[#E6E8DF] opacity-50"
                }`}
              >
                <div className="flex items-start gap-4">
                  {/* Icône statut */}
                  <div
                    className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg ${
                      complete
                        ? "bg-green-100"
                        : accessible
                          ? "bg-[#F1F5F9]"
                          : "bg-[#F4F5F7]"
                    }`}
                  >
                    {complete ? "✅" : etape.icone}
                  </div>

                  {/* Contenu */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2
                        className={`font-bold ${
                          complete ? "text-green-800" : "text-[#0F172A]"
                        }`}
                      >
                        {etape.titre}
                      </h2>
                      {!etape.obligatoire && (
                        <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-xs text-[#475569]">
                          Optionnel
                        </span>
                      )}
                      {complete && (
                        <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-700">
                          Fait ✓
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-[#475569]">
                      {etape.description}
                    </p>
                  </div>

                  {/* Bouton */}
                  {!complete && accessible && (
                    <Link
                      href={etape.lien}
                      className="shrink-0 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-bold text-white hover:bg-[#24564D]"
                    >
                      {etape.labelBouton}
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Lien tableau de bord */}
        {!toutTermine && (
          <div className="text-center">
            <Link
              href="/"
              className="text-sm text-[#475569] underline hover:text-[#0F172A]"
            >
              Passer et aller au tableau de bord →
            </Link>
            <p className="mt-2 text-xs text-[#94A3B8]">
              Vous pourrez toujours revenir ici depuis le menu.
            </p>
          </div>
        )}

        {toutTermine && (
          <div className="rounded-2xl border border-green-200 bg-green-50 p-6 text-center">
            <div className="text-3xl mb-3">🎉</div>
            <p className="font-bold text-green-800">
              Votre espace est entièrement configuré !
            </p>
            <p className="mt-1 text-sm text-green-700">
              Redirection automatique vers le tableau de bord dans 3 secondes…
            </p>
            <Link
              href="/"
              className="mt-4 inline-block rounded-xl bg-[#0F172A] px-6 py-3 text-sm font-bold text-white hover:bg-[#24564D]"
            >
              Aller au tableau de bord →
            </Link>
          </div>
        )}

      </div>
    </div>
  );
}