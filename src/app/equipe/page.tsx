"use client";

import { useEffect, useState, type FormEvent } from "react";

type Membre = {
  id: string;
  userId: string;
  role: string;
  fullName: string | null;
  avatarUrl: string | null;
  isCurrentUser: boolean;
};

type Invitation = {
  token: string;
  email: string;
  role: string;
  expires_at: string;
};

const ROLES: Record<string, string> = {
  owner: "Propriétaire",
  admin: "Administrateur",
  manager: "Gestionnaire",
  accountant: "Comptable",
  collaborator: "Collaborateur",
};

const ROLES_INVITABLES = [
  { value: "admin", label: "Administrateur" },
  { value: "manager", label: "Gestionnaire" },
  { value: "accountant", label: "Comptable" },
  { value: "collaborateur", label: "Collaborateur" },
];

const COULEURS_ROLE: Record<string, string> = {
  owner: "bg-[#173D3A] text-white",
  admin: "bg-[#2D5F3F] text-white",
  manager: "bg-[#4A7C59] text-white",
  accountant: "bg-[#7B9E87] text-white",
  collaborator: "bg-[#C5D5C0] text-[#2C3E2D]",
};

function initiales(nom: string | null): string {
  if (!nom) return "?";
  return nom.trim().split(/\s+/).slice(0, 2).map((m) => m[0].toUpperCase()).join("");
}

async function appelApi<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const json = await r.json() as T & { error?: string };
  if (!r.ok) throw new Error(json.error ?? "Une erreur est survenue.");
  return json;
}

export default function EquipePage() {
  const [membres, setMembres] = useState<Membre[]>([]);
  const [charge, setCharge] = useState(false);
  const [erreur, setErreur] = useState("");
  const [succes, setSucces] = useState("");

  // Formulaire invitation
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("collaborateurr");
  const [envoi, setEnvoi] = useState(false);
  const [lienInvitation, setLienInvitation] = useState("");

  // RÃ´le de l'utilisateur courant
  const [monRole, setMonRole] = useState("");

  useEffect(() => {
    let actif = true;

    async function charger() {
      try {
        const [resEquipe, resCurrent] = await Promise.all([
          appelApi<{ membres: Membre[] }>("/api/equipe"),
          appelApi<{ member: { role: string } }>("/api/organizations/current"),
        ]);

        if (!actif) return;
        setMembres(resEquipe.membres);
        setMonRole(resCurrent.member.role);
      } catch (error) {
        if (actif) setErreur(error instanceof Error ? error.message : "Erreur de chargement.");
      } finally {
        if (actif) setCharge(true);
      }
    }

    void charger();
    return () => { actif = false; };
  }, []);

  const peutGerer = ["owner", "admin"].includes(monRole);

  async function inviter(e: FormEvent) {
    e.preventDefault();
    if (envoi) return;
    setErreur(""); setSucces(""); setLienInvitation("");
    setEnvoi(true);

    try {
      const { lien,warning } = await appelApi<{
        success: Boolean;
        lien: string;
        warning?: string;
      }>("/api/email/invitation",{
        method: "POST",
        body: JSON.stringify({email, role}),
      });

      setLienInvitation(lien);

      if (warning) {
        setSucces(`Invitation créée. ${warning}`);
      } else {
        setSucces(`E-mail envoyé à ${email}. Le lien est aussi disponible ci-dessous.`);
      }

      const resEquipe = await appelApi<{ membres: Membre[]}>("/api/equipe");
      setMembres(resEquipe.membres);

      setEmail(""); setRole("collaborateur");
    } catch (error){
      setErreur(error instanceof Error ? error. message : "Impossible d'inviter ce membre.");
    } finally {
      setEnvoi(false);
    }
     
  }

  async function changerRole(membre: Membre, nouveauRole: string) {
    try {
      await appelApi(`/api/equipe/${membre.id}`, {
        method: "PATCH",
        body: JSON.stringify({ role: nouveauRole }),
      });
      setMembres((anciens) =>
        anciens.map((m) => m.id === membre.id ? { ...m, role: nouveauRole } : m)
      );
      setSucces("Role modifié.");
    } catch (error) {
      setErreur(error instanceof Error ? error.message : "Impossible de modifier le role.");
    }
  }

  async function retirerMembre(membre: Membre) {
    if (!window.confirm(`Retirer ${membre.fullName ?? "ce membre"} de l'équipe ?`)) return;
    try {
      await appelApi(`/api/equipe/${membre.id}`, { method: "DELETE" });
      setMembres((anciens) => anciens.filter((m) => m.id !== membre.id));
      setSucces("Membre retirÃ©.");
    } catch (error) {
      setErreur(error instanceof Error ? error.message : "Impossible de retirer ce membre.");
    }
  }

  const inputClass = "w-full rounded-xl border border-[#DCE3DA] bg-white px-4 py-3 text-sm text-[#203B38] outline-none transition focus:border-[#71947C] focus:ring-4 focus:ring-[#B8D0B7]/30";

  return (
    <div className="min-h-screen bg-[#F4F6F0] p-4 sm:p-8">
      <div className="mx-auto max-w-3xl space-y-8">

        {/* En-tÃªte */}
        <div>
          <h1 className="text-2xl font-bold text-[#1A2E28]">Equipe</h1>
          <p className="mt-1 text-sm text-[#5A6E65]">
            Gérez les membres de votre entreprise et leurs accès.
          </p>
        </div>

        {/* Alertes */}
        {erreur && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {erreur}
          </div>
        )}
        {succes && (
          <div className="rounded-2xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">
            {succes}
          </div>
        )}

        {/* Lien d'invitation gÃ©nÃ©rÃ© */}
        {lienInvitation && (
          <div className="rounded-2xl border border-[#B8D0B7] bg-[#EBF0E8] p-5">
            <p className="mb-2 text-sm font-semibold text-[#1A2E28]">
              Lien d'invitation (valable 7 jours)
            </p>
            <p className="mb-3 break-all rounded-xl bg-white px-4 py-3 font-mono text-xs text-[#2C4A3E]">
              {lienInvitation}
            </p>
            <button
              onClick={() => { void navigator.clipboard.writeText(lienInvitation); setSucces("Lien copiÃ© !"); }}
              className="rounded-xl bg-[#173D3A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#24564D]"
            >
              Copier le lien
            </button>
            <p className="mt-2 text-xs text-[#5A6E65]">
              Envoie ce lien par e-mail ou SMS à la personne que tu invites.
              Elle devra se connecter (ou créer un compte) avec l'adresse {" "}
              <strong>{email || "indiquÃ©e"}</strong>.
            </p>
          </div>
        )}

        {/* Formulaire invitation */}
        {peutGerer && (
          <section className="rounded-2xl border border-[#E6E8DF] bg-white p-6">
            <h2 className="mb-4 text-base font-semibold text-[#1A2E28]">
              Inviter un membre
            </h2>
            <form onSubmit={inviter} className="flex flex-col gap-4 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label className="mb-2 block text-sm font-medium text-[#304D45]">
                  Adresse e-mail
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="collaborateur@exemple.com"
                  className={inputClass}
                />
              </div>
              <div className="w-full sm:w-48">
                <label className="mb-2 block text-sm font-medium text-[#304D45]">
                  Role
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className={inputClass}
                >
                  {ROLES_INVITABLES.map((r) => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={envoi}
                className="rounded-xl bg-[#173D3A] px-6 py-3 text-sm font-semibold text-white hover:bg-[#24564D] disabled:opacity-60"
              >
                {envoi ? "Envoiâ¦" : "Inviter â"}
              </button>
            </form>
          </section>
        )}

        {/* Liste des membres */}
        <section className="rounded-2xl border border-[#E6E8DF] bg-white">
          <div className="border-b border-[#E6E8DF] px-6 py-4">
            <h2 className="text-base font-semibold text-[#1A2E28]">
              Membres ({membres.length})
            </h2>
          </div>

          {!charge ? (
            <div className="p-8 text-center text-sm text-[#687771]">Chargement...</div>
          ) : membres.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#687771]">Aucun membre.</div>
          ) : (
            <ul className="divide-y divide-[#F0F2ED]">
              {membres.map((m) => (
                <li key={m.id} className="flex items-center gap-4 px-6 py-4">
                  {/* Avatar */}
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#D4E5D0] text-sm font-bold text-[#2C4A3E]">
                    {initiales(m.fullName)}
                  </div>

                  {/* Infos */}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#1A2E28]">
                      {m.fullName ?? "Nom inconnu"}
                      {m.isCurrentUser && (
                        <span className="ml-2 text-xs font-normal text-[#687771]">(vous)</span>
                      )}
                    </p>
                    <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${COULEURS_ROLE[m.role] ?? "bg-gray-100 text-gray-600"}`}>
                      {ROLES[m.role] ?? m.role}
                    </span>
                  </div>

                  {/* Actions */}
                  {peutGerer && !m.isCurrentUser && m.role !== "owner" && (
                    <div className="flex shrink-0 items-center gap-2">
                      <select
                        value={m.role}
                        onChange={(e) => void changerRole(m, e.target.value)}
                        className="rounded-lg border border-[#DCE3DA] bg-white px-3 py-1.5 text-xs text-[#203B38] outline-none focus:border-[#71947C]"
                      >
                        {ROLES_INVITABLES.map((r) => (
                          <option key={r.value} value={r.value}>{r.label}</option>
                        ))}
                      </select>
                      <button
                        onClick={() => void retirerMembre(m)}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
                      >
                        Retirer
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Explication des rÃ´les */}
        <section className="rounded-2xl border border-[#E6E8DF] bg-white p-6">
          <h2 className="mb-4 text-base font-semibold text-[#1A2E28]">RÃ´les et permissions</h2>
          <div className="space-y-3 text-sm">
            {[
              { role: "Propriétaire", desc: "Accès total. Peut supprimer l'entreprise." },
              { role: "Administrateur", desc: "Mêmes droits que le propriétaire, sauf suppression." },
              { role: "Gestionnaire", desc: "Gère clients, chantiers, devis, factures, dépenses et stocks." },
              { role: "Comptable", desc: "Consulte tout. Gère factures, paiements et dépenses." },
              { role: "Collaborateur", desc: "Crée et modifie clients, chantiers, devis, dépenses et stocks." },
            ].map((item) => (
              <div key={item.role} className="flex gap-3">
                <span className="w-28 shrink-0 font-medium text-[#2C4A3E]">{item.role}</span>
                <span className="text-[#5A6E65]">{item.desc}</span>
              </div>
            ))}
          </div>
        </section>

      </div>
    </div>
  );
}