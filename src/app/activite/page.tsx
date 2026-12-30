"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ClipboardList,
  FileText,
  Users,
  HardHat,
  CreditCard,
  Send,
  Trash2,
  PlusCircle,
  PenSquare,
  Activity,
  type LucideIcon,
} from "lucide-react";
import {
  libelleAction,
  categorieIcone,
  formatRelatif,
  filtrerActivite,
  grouperParJour,
  type EntreeActivite,
} from "../../lib/activite";

type Entree = EntreeActivite & { entityId: string | null; meta: Record<string, unknown> | null };

type Filtre = "tous" | "devis" | "facture" | "client" | "chantier";

const FILTRES: { valeur: Filtre; libelle: string }[] = [
  { valeur: "tous", libelle: "Tout" },
  { valeur: "devis", libelle: "Devis" },
  { valeur: "facture", libelle: "Factures" },
  { valeur: "client", libelle: "Clients" },
  { valeur: "chantier", libelle: "Chantiers" },
];

const ICONES_TYPE: Record<string, LucideIcon> = {
  devis: ClipboardList,
  facture: FileText,
  client: Users,
  chantier: HardHat,
};

const ICONES_CATEGORIE: Record<string, LucideIcon> = {
  signature: PenSquare,
  paiement: CreditCard,
  relance: Send,
  suppression: Trash2,
  creation: PlusCircle,
};

function icone(action: string, entityType: string | null): LucideIcon {
  const categorie = categorieIcone(action);
  if (categorie !== "type") return ICONES_CATEGORIE[categorie] ?? Activity;
  return (entityType && ICONES_TYPE[entityType]) || Activity;
}

export default function ActivitePage() {
  const [entrees, setEntrees] = useState<Entree[]>([]);
  const [charge, setCharge] = useState(true);
  const [erreur, setErreur] = useState("");
  const [filtre, setFiltre] = useState<Filtre>("tous");
  const [recherche, setRecherche] = useState("");

  // Pré-remplit la recherche depuis le lien envoyé par la palette de commandes (?q=...).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) setRecherche(q);
  }, []);

  useEffect(() => {
    let actif = true;
    fetch("/api/activite?limite=150", { cache: "no-store" })
      .then((r) => r.json())
      .then((data: {
        activite?: {
          id: string;
          user_name: string | null;
          action: string;
          entity_type: string | null;
          entity_id: string | null;
          entity_label: string | null;
          meta: Record<string, unknown> | null;
          created_at: string;
        }[];
        error?: string;
      }) => {
        if (!actif) return;
        if (data.error) { setErreur(data.error); return; }
        setEntrees(
          (data.activite ?? []).map((e) => ({
            id: e.id,
            userName: e.user_name,
            action: e.action,
            entityType: e.entity_type,
            entityId: e.entity_id,
            entityLabel: e.entity_label,
            meta: e.meta,
            createdAt: e.created_at,
          })),
        );
      })
      .catch(() => { if (actif) setErreur("Impossible de charger le journal d'activité."); })
      .finally(() => { if (actif) setCharge(false); });
    return () => { actif = false; };
  }, []);

  const entreesFiltrees = useMemo(
    () => filtrerActivite(entrees, filtre, recherche) as Entree[],
    [entrees, filtre, recherche],
  );

  const groupes = useMemo(
    () => grouperParJour(entreesFiltrees) as [string, Entree[]][],
    [entreesFiltrees],
  );

  return (
    <div className="min-h-screen bg-[#F7F5EF] px-4 py-6 text-[#203B38] sm:px-7 lg:px-10 lg:py-9">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#475569] transition hover:text-[#0F172A]"
          >
            <span aria-hidden="true">←</span>
            Retour au tableau de bord
          </Link>

          <div className="mt-6">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#D8E3D8] bg-white/70 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#557269]">
              <span className="h-2 w-2 rounded-full bg-[#71947C]" />
              Pilotage
            </div>
            <h1 className="text-2xl font-bold text-[#0F172A] sm:text-3xl">Journal d&apos;activité</h1>
            <p className="mt-1 text-sm text-[#475569]">
              L&apos;historique des actions importantes de votre entreprise : devis signés, factures payées,
              relances envoyées, et plus encore.
            </p>
          </div>
        </div>

        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {FILTRES.map((f) => (
              <button
                key={f.valeur}
                onClick={() => setFiltre(f.valeur)}
                className={
                  "rounded-full border px-3.5 py-1.5 text-sm font-semibold transition " +
                  (filtre === f.valeur
                    ? "border-[#203B38] bg-[#203B38] text-white"
                    : "border-[#DCE3DA] bg-white text-[#475569] hover:bg-[#F2F5EF]")
                }
              >
                {f.libelle}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-72">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg text-[#829087]"
            >
              ⌕
            </span>
            <input
              type="search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Rechercher (client, numéro, personne…)"
              aria-label="Rechercher dans le journal"
              className="min-h-10 w-full rounded-xl border border-[#E0E5DD] bg-[#FCFCFA] py-2 pl-11 pr-4 text-sm text-[#203B38] outline-none transition placeholder:text-[#9AA69E] focus:border-[#71947C] focus:bg-white focus:ring-4 focus:ring-[#94A3B8]/25"
            />
          </div>
        </div>

        {erreur && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{erreur}</div>
        )}

        {charge ? (
          <div className="animate-pulse space-y-3">
            {[1, 2, 3, 4, 5].map((i) => <div key={i} className="h-16 rounded-2xl bg-white" />)}
          </div>
        ) : groupes.length === 0 ? (
          <div className="rounded-2xl border border-[#E6E8DF] bg-white p-10 text-center">
            <p className="text-sm text-[#687771]">
              {entrees.length === 0
                ? "Aucune activité enregistrée pour le moment."
                : "Aucun résultat pour ces filtres."}
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {groupes.map(([jour, items]) => (
              <div key={jour}>
                <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">{jour}</p>
                <div className="overflow-hidden rounded-2xl border border-[#E6E8DF] bg-white">
                  {items.map((e, index) => {
                    const Icon = icone(e.action, e.entityType);
                    return (
                      <div
                        key={e.id}
                        className={
                          "flex items-start gap-3 px-4 py-3.5" +
                          (index < items.length - 1 ? " border-b border-[#F0F2ED]" : "")
                        }
                      >
                        <span className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-[#F4F5F7] text-[#557269]">
                          <Icon size={16} strokeWidth={1.8} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-[#0F172A]">
                            <strong className="font-semibold">{libelleAction(e.action)}</strong>
                            {e.entityLabel && <> — {e.entityLabel}</>}
                          </p>
                          <p className="mt-0.5 text-xs text-[#687771]">
                            {e.userName || "Système"} · {formatRelatif(e.createdAt)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
