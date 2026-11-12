"use client";

import { useEffect, useState, useMemo, type FormEvent } from "react";

type Chantier = {
  id: string;
  nom: string;
  clientNom: string;
  statut: string;
};

type Membre = {
  id: string;
  userId: string;
  fullName: string | null;
  role: string;
  isCurrentUser: boolean;
};

type Pointage = {
  id: string;
  chantierId: string;
  chantierNom: string;
  userId: string;
  userNom: string;
  date: string;
  heures: number;
  tauxHoraire: number;
  description: string;
};

const euro = (n: number) =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 2,
  }).format(n);

const heure = (n: number) => `${n}h`;

async function appelApi<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const json = await r.json() as T & { error?: string };
  if (!r.ok) throw new Error(json.error ?? "Erreur.");
  return json;
}

function dateAujourdhui(): string {
  return new Date().toISOString().slice(0, 10);
}

function debutSemaine(): string {
  const d = new Date();
  const jour = d.getDay();
  const diff = jour === 0 ? -6 : 1 - jour;
  d.setDate(d.getDate() + diff);
  return d.toISOString().slice(0, 10);
}

function finSemaine(): string {
  const d = new Date(debutSemaine());
  d.setDate(d.getDate() + 6);
  return d.toISOString().slice(0, 10);
}

export default function PointagePage() {
  const [pointages, setPointages]   = useState<Pointage[]>([]);
  const [chantiers, setChantiers]   = useState<Chantier[]>([]);
  const [membres, setMembres]       = useState<Membre[]>([]);
  const [monUserId, setMonUserId]   = useState("");
  const [monRole, setMonRole]       = useState("");
  const [charge, setCharge]         = useState(false);
  const [erreurGlobale, setErreurGlobale] = useState("");

  // Formulaire
  const [chantierId, setChantierId]   = useState("");
  const [userId, setUserId]           = useState("");
  const [date, setDate]               = useState(dateAujourdhui());
  const [heures, setHeures]           = useState("");
  const [tauxHoraire, setTauxHoraire] = useState("");
  const [description, setDescription] = useState("");
  const [erreur, setErreur]           = useState("");
  const [envoi, setEnvoi]             = useState(false);
  const [editionId, setEditionId]     = useState<string | null>(null);

  // Filtres
  const [filtrePeriode, setFiltrePeriode] = useState<"semaine" | "mois" | "tout">("semaine");
  const [filtreChantier, setFiltreChantier] = useState("");
  const [filtreMembre, setFiltreMembre]     = useState("");

  useEffect(() => {
    let actif = true;

    async function charger() {
      try {
        const [resPointages, resChantiers, resEquipe, resCurrent] =
          await Promise.all([
            appelApi<{ pointages: Pointage[] }>("/api/pointages"),
            appelApi<{ chantiers: Chantier[] }>("/api/chantiers"),
            appelApi<{ membres: Membre[] }>("/api/equipe"),
            appelApi<{ member: { role: string }; user: { id: string } }>(
              "/api/organizations/current"
            ),
          ]);

        if (!actif) return;

        setPointages(resPointages.pointages);
        setChantiers(resChantiers.chantiers.filter((c) => c.statut !== "Annuler"));
        setMembres(resEquipe.membres);
        setMonUserId(resCurrent.user?.id ?? "");
        setMonRole(resCurrent.member.role);
        setUserId(resCurrent.user?.id ?? "");
      } catch (e) {
        if (actif) setErreurGlobale(e instanceof Error ? e.message : "Erreur de chargement.");
      } finally {
        if (actif) setCharge(true);
      }
    }

    void charger();
    return () => { actif = false; };
  }, []);

  const peutGererEquipe = ["owner", "admin", "manager"].includes(monRole);

  // Pointages filtrés
  const pointagesFiltres = useMemo(() => {
    let liste = [...pointages];

    if (filtrePeriode === "semaine") {
      const debut = debutSemaine();
      const fin   = finSemaine();
      liste = liste.filter((p) => p.date >= debut && p.date <= fin);
    } else if (filtrePeriode === "mois") {
      const prefixe = new Date().toISOString().slice(0, 7);
      liste = liste.filter((p) => p.date.startsWith(prefixe));
    }

    if (filtreChantier) liste = liste.filter((p) => p.chantierId === filtreChantier);
    if (filtreMembre)   liste = liste.filter((p) => p.userId    === filtreMembre);

    return liste.sort((a, b) => b.date.localeCompare(a.date));
  }, [pointages, filtrePeriode, filtreChantier, filtreMembre]);

  // Statistiques de la sélection
  const stats = useMemo(() => {
    const totalHeures = pointagesFiltres.reduce((s, p) => s + p.heures, 0);
    const totalCout   = pointagesFiltres.reduce((s, p) => s + p.heures * p.tauxHoraire, 0);

    const parChantier = new Map<string, { nom: string; heures: number; cout: number }>();
    for (const p of pointagesFiltres) {
      const ancien = parChantier.get(p.chantierId) ?? { nom: p.chantierNom, heures: 0, cout: 0 };
      parChantier.set(p.chantierId, {
        nom:    p.chantierNom,
        heures: ancien.heures + p.heures,
        cout:   ancien.cout   + p.heures * p.tauxHoraire,
      });
    }

    return {
      totalHeures,
      totalCout,
      parChantier: Array.from(parChantier.values()).sort((a, b) => b.heures - a.heures),
    };
  }, [pointagesFiltres]);

  function ouvrirEdition(p: Pointage) {
    setEditionId(p.id);
    setChantierId(p.chantierId);
    setUserId(p.userId);
    setDate(p.date);
    setHeures(String(p.heures));
    setTauxHoraire(String(p.tauxHoraire));
    setDescription(p.description);
    setErreur("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function annulerEdition() {
    setEditionId(null);
    setChantierId("");
    setUserId(monUserId);
    setDate(dateAujourdhui());
    setHeures("");
    setTauxHoraire("");
    setDescription("");
    setErreur("");
  }

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    if (envoi) return;
    setErreur("");

    const heuresNum = Number(heures);
    const tauxNum   = Number(tauxHoraire || "0");

    if (!chantierId)                                              { setErreur("Sélectionne un chantier."); return; }
    if (!heures || !Number.isFinite(heuresNum) || heuresNum <= 0 || heuresNum > 24) {
      setErreur("Les heures doivent être entre 0 et 24."); return;
    }
    if (!Number.isFinite(tauxNum) || tauxNum < 0)                 { setErreur("Le taux horaire est invalide."); return; }
    if (!date)                                                    { setErreur("La date est obligatoire."); return; }

    setEnvoi(true);

    const payload = {
      chantierId,
      userId,
      date,
      heures:      heuresNum,
      tauxHoraire: tauxNum,
      description: description.trim(),
    };

    try {
      if (editionId) {
        const { pointage } = await appelApi<{ pointage: Pointage }>(
          `/api/pointages/${editionId}`,
          { method: "PATCH", body: JSON.stringify(payload) },
        );
        setPointages((anciens) =>
          anciens.map((p) => (p.id === editionId ? pointage : p))
        );
      } else {
        const { pointage } = await appelApi<{ pointage: Pointage }>(
          "/api/pointages",
          { method: "POST", body: JSON.stringify(payload) },
        );
        setPointages((anciens) => [pointage, ...anciens]);
      }

      annulerEdition();
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Impossible d'enregistrer.");
    } finally {
      setEnvoi(false);
    }
  }

  async function supprimer(p: Pointage) {
    if (!window.confirm(`Supprimer ce pointage (${p.heures}h le ${new Date(p.date).toLocaleDateString("fr-FR")}) ?`)) return;

    try {
      await appelApi(`/api/pointages/${p.id}`, { method: "DELETE" });
      setPointages((anciens) => anciens.filter((x) => x.id !== p.id));
      setErreurGlobale("");
    } catch (err) {
      setErreurGlobale(err instanceof Error ? err.message : "Impossible de supprimer.");
    }
  }

  const inputClass =
    "w-full rounded-xl border border-[#DCE3DA] bg-white px-4 py-3 text-sm text-[#203B38] outline-none focus:border-[#71947C] focus:ring-4 focus:ring-[#B8D0B7]/30";

  if (!charge) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6F0]">
        <p className="text-sm text-[#687771]">Chargement…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6F0] p-4 sm:p-8">
      <div className="mx-auto max-w-6xl space-y-6">

        {/* En-tête */}
        <div>
          <h1 className="text-2xl font-bold text-[#1A2E28]">Pointage des heures</h1>
          <p className="mt-1 text-sm text-[#5A6E65]">
            Enregistrez les heures passées sur chaque chantier.
          </p>
        </div>

        {erreurGlobale && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {erreurGlobale}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[1fr_380px]">

          {/* Colonne gauche : stats + liste */}
          <div className="space-y-6">

            {/* Statistiques */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-[#E6E8DF] bg-white p-5">
                <p className="text-xs text-[#9AA8A2]">Heures</p>
                <p className="mt-2 text-2xl font-bold text-[#1A2E28]">
                  {heure(stats.totalHeures)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E6E8DF] bg-white p-5">
                <p className="text-xs text-[#9AA8A2]">Coût main-d'œuvre</p>
                <p className="mt-2 text-2xl font-bold text-[#1A2E28]">
                  {euro(stats.totalCout)}
                </p>
              </div>
              <div className="col-span-2 rounded-2xl border border-[#E6E8DF] bg-white p-5 sm:col-span-1">
                <p className="text-xs text-[#9AA8A2]">Pointages</p>
                <p className="mt-2 text-2xl font-bold text-[#1A2E28]">
                  {pointagesFiltres.length}
                </p>
              </div>
            </div>

            {/* Répartition par chantier */}
            {stats.parChantier.length > 0 && (
              <div className="rounded-2xl border border-[#E6E8DF] bg-white p-5">
                <h2 className="mb-4 text-sm font-bold text-[#1A2E28]">Heures par chantier</h2>
                <div className="space-y-3">
                  {stats.parChantier.map((c) => {
                    const pct = stats.totalHeures > 0 ? (c.heures / stats.totalHeures) * 100 : 0;
                    return (
                      <div key={c.nom}>
                        <div className="mb-1 flex justify-between text-sm">
                          <span className="truncate text-[#304D45]">{c.nom}</span>
                          <span className="ml-4 shrink-0 font-semibold text-[#1A2E28]">
                            {heure(c.heures)}
                            {c.cout > 0 && <span className="ml-2 font-normal text-[#9AA8A2]">({euro(c.cout)})</span>}
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-[#EBF0E8]">
                          <div
                            className="h-full rounded-full bg-[#173D3A]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Filtres */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex rounded-xl border border-[#DCE3DA] bg-white p-1 gap-1">
                {(["semaine", "mois", "tout"] as const).map((p) => (
                  <button
                    key={p}
                    onClick={() => setFiltrePeriode(p)}
                    className={`rounded-lg px-4 py-2 text-xs font-semibold transition capitalize ${
                      filtrePeriode === p
                        ? "bg-[#173D3A] text-white"
                        : "text-[#5A6E65] hover:bg-[#EBF0E8]"
                    }`}
                  >
                    {p === "semaine" ? "Cette semaine" : p === "mois" ? "Ce mois" : "Tout"}
                  </button>
                ))}
              </div>

              <select
                value={filtreChantier}
                onChange={(e) => setFiltreChantier(e.target.value)}
                className="rounded-xl border border-[#DCE3DA] bg-white px-3 py-2 text-sm text-[#304D45] outline-none focus:border-[#71947C]"
              >
                <option value="">Tous les chantiers</option>
                {chantiers.map((c) => (
                  <option key={c.id} value={c.id}>{c.nom}</option>
                ))}
              </select>

              {peutGererEquipe && (
                <select
                  value={filtreMembre}
                  onChange={(e) => setFiltreMembre(e.target.value)}
                  className="rounded-xl border border-[#DCE3DA] bg-white px-3 py-2 text-sm text-[#304D45] outline-none focus:border-[#71947C]"
                >
                  <option value="">Tous les membres</option>
                  {membres.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.fullName ?? "Sans nom"}{m.isCurrentUser ? " (moi)" : ""}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Liste des pointages */}
            <div className="rounded-2xl border border-[#E6E8DF] bg-white overflow-hidden">
              {pointagesFiltres.length === 0 ? (
                <div className="p-12 text-center text-sm text-[#687771]">
                  Aucun pointage pour cette période.
                </div>
              ) : (
                <ul className="divide-y divide-[#F0F2ED]">
                  {pointagesFiltres.map((p) => {
                    const peutModifier =
                      p.userId === monUserId || peutGererEquipe;
                    return (
                      <li
                        key={p.id}
                        className="flex items-start gap-4 px-5 py-4 hover:bg-[#FAFAF8]"
                      >
                        {/* Date */}
                        <div className="shrink-0 w-14 text-center">
                          <div className="text-lg font-bold text-[#1A2E28]">
                            {new Date(p.date).toLocaleDateString("fr-FR", { day: "2-digit" })}
                          </div>
                          <div className="text-xs text-[#9AA8A2] capitalize">
                            {new Date(p.date).toLocaleDateString("fr-FR", { month: "short" })}
                          </div>
                        </div>

                        {/* Infos */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm text-[#1A2E28]">
                              {p.chantierNom}
                            </span>
                            <span className="rounded-full bg-[#EBF0E8] px-2 py-0.5 text-xs font-bold text-[#2C4A3E]">
                              {heure(p.heures)}
                            </span>
                            {p.tauxHoraire > 0 && (
                              <span className="text-xs text-[#9AA8A2]">
                                {euro(p.heures * p.tauxHoraire)}
                              </span>
                            )}
                          </div>
                          {p.description && (
                            <p className="mt-0.5 text-xs text-[#5A6E65]">{p.description}</p>
                          )}
                          <p className="mt-0.5 text-xs text-[#9AA8A2]">
                            {p.userNom}
                            {p.tauxHoraire > 0 && ` · ${euro(p.tauxHoraire)}/h`}
                          </p>
                        </div>

                        {/* Actions */}
                        {peutModifier && (
                          <div className="flex shrink-0 gap-2">
                            <button
                              onClick={() => ouvrirEdition(p)}
                              className="rounded-lg border border-[#DCE3DA] bg-white px-3 py-1.5 text-xs font-medium text-[#304D45] hover:bg-[#EBF0E8]"
                            >
                              Modifier
                            </button>
                            <button
                              onClick={() => void supprimer(p)}
                              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
                            >
                              Supprimer
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          {/* Colonne droite : formulaire */}
          <div className="lg:sticky lg:top-6 lg:self-start">
            <div className="rounded-2xl border border-[#E6E8DF] bg-white p-6">
              <h2 className="mb-5 text-base font-bold text-[#1A2E28]">
                {editionId ? "Modifier le pointage" : "Nouveau pointage"}
              </h2>

              {erreur && (
                <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                  {erreur}
                </div>
              )}

              <form onSubmit={enregistrer} className="space-y-4">
                {/* Chantier */}
                <div>
                  <label className="mb-2 block text-sm font-semibold text-[#304D45]">
                    Chantier <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={chantierId}
                    onChange={(e) => setChantierId(e.target.value)}
                    className={inputClass}
                  >
                    <option value="">— Sélectionner —</option>
                    {chantiers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nom} · {c.clientNom}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Membre (si manager+) */}
                {peutGererEquipe && (
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-[#304D45]">
                      Membre
                    </label>
                    <select
                      value={userId}
                      onChange={(e) => setUserId(e.target.value)}
                      className={inputClass}
                    >
                      {membres.map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {m.fullName ?? "Sans nom"}{m.isCurrentUser ? " (moi)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Date */}
                <div>
                  <label className="mb-2 block text-sm font-semibold text-[#304D45]">
                    Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className={inputClass}
                  />
                </div>

                {/* Heures */}
                <div>
                  <label className="mb-2 block text-sm font-semibold text-[#304D45]">
                    Heures travaillées <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min="0.25"
                    max="24"
                    step="0.25"
                    value={heures}
                    onChange={(e) => setHeures(e.target.value)}
                    placeholder="ex. 7.5"
                    className={inputClass}
                  />
                  <p className="mt-1 text-xs text-[#9AA8A2]">Pas de 0,25h (15 min)</p>
                </div>

                {/* Taux horaire */}
                <div>
                  <label className="mb-2 block text-sm font-semibold text-[#304D45]">
                    Taux horaire (€/h)
                    <span className="ml-2 text-xs font-normal text-[#9AA8A2]">optionnel</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={tauxHoraire}
                    onChange={(e) => setTauxHoraire(e.target.value)}
                    placeholder="ex. 45"
                    className={inputClass}
                  />
                  {heures && tauxHoraire && Number(heures) > 0 && Number(tauxHoraire) > 0 && (
                    <p className="mt-1 text-xs text-[#5A6E65]">
                      Coût : {euro(Number(heures) * Number(tauxHoraire))}
                    </p>
                  )}
                </div>

                {/* Description */}
                <div>
                  <label className="mb-2 block text-sm font-semibold text-[#304D45]">
                    Description
                    <span className="ml-2 text-xs font-normal text-[#9AA8A2]">optionnel</span>
                  </label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Travaux effectués ce jour…"
                    className={`${inputClass} resize-none`}
                  />
                </div>

                {/* Boutons */}
                <div className="flex gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={envoi}
                    className="flex-1 rounded-xl bg-[#173D3A] py-3 text-sm font-bold text-white hover:bg-[#24564D] disabled:opacity-60"
                  >
                    {envoi
                      ? "Enregistrement…"
                      : editionId
                      ? "Enregistrer"
                      : "Pointer les heures"}
                  </button>

                  {editionId && (
                    <button
                      type="button"
                      onClick={annulerEdition}
                      className="rounded-xl border border-[#DCE3DA] bg-white px-4 py-3 text-sm font-semibold text-[#304D45] hover:bg-[#EBF0E8]"
                    >
                      Annuler
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}