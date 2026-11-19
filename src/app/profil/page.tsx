"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type Profil = {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  createdAt: string;
};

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

function initiales(nom: string, email: string): string {
  const source = nom.trim() || email;
  const mots = source.trim().split(/\s+/).filter(Boolean);
  if (mots.length === 0) return "?";
  return mots.slice(0, 2).map((m) => m[0].toUpperCase()).join("");
}

export default function ProfilPage() {
  const router = useRouter();
  const [profil, setProfil]   = useState<Profil | null>(null);
  const [charge, setCharge]   = useState(false);
  const [erreurGlobale, setErreurGlobale] = useState("");

  // Section nom
  const [fullName, setFullName]   = useState("");
  const [envoiNom, setEnvoiNom]   = useState(false);
  const [succesNom, setSuccesNom] = useState("");
  const [erreurNom, setErreurNom] = useState("");

  // Section mot de passe
  const [mdp, setMdp]               = useState("");
  const [mdpConfirm, setMdpConfirm] = useState("");
  const [envoiMdp, setEnvoiMdp]     = useState(false);
  const [succesMdp, setSuccesMdp]   = useState("");
  const [erreurMdp, setErreurMdp]   = useState("");

  // Section suppression
  const [confirmSuppression, setConfirmSuppression] = useState("");
  const [envoiSuppression, setEnvoiSuppression]     = useState(false);
  const [erreurSuppression, setErreurSuppression]   = useState("");

  useEffect(() => {
    appelApi<{ profil: Profil }>("/api/profil")
      .then(({ profil: p }) => {
        setProfil(p);
        setFullName(p.fullName);
      })
      .catch((e: Error) => setErreurGlobale(e.message))
      .finally(() => setCharge(true));
  }, []);

  async function enregistrerNom(e: FormEvent) {
    e.preventDefault();
    if (envoiNom) return;
    setErreurNom(""); setSuccesNom("");

    if (!fullName.trim()) { setErreurNom("Le nom est obligatoire."); return; }

    setEnvoiNom(true);
    try {
      await appelApi("/api/profil", {
        method: "PATCH",
        body: JSON.stringify({ fullName: fullName.trim() }),
      });
      setProfil((p) => p ? { ...p, fullName: fullName.trim() } : p);
      setSuccesNom("Nom mis à jour.");
    } catch (err) {
      setErreurNom(err instanceof Error ? err.message : "Erreur.");
    } finally {
      setEnvoiNom(false);
    }
  }

  async function changerMotDePasse(e: FormEvent) {
    e.preventDefault();
    if (envoiMdp) return;
    setErreurMdp(""); setSuccesMdp("");

    if (mdp.length < 8) {
      setErreurMdp("Au moins 8 caractères."); return;
    }
    if (mdp !== mdpConfirm) {
      setErreurMdp("Les mots de passe ne correspondent pas."); return;
    }

    setEnvoiMdp(true);
    try {
      await appelApi("/api/profil/mot-de-passe", {
        method: "POST",
        body: JSON.stringify({ motDePasse: mdp }),
      });
      setSuccesMdp("Mot de passe modifié avec succès.");
      setMdp(""); setMdpConfirm("");
    } catch (err) {
      setErreurMdp(err instanceof Error ? err.message : "Erreur.");
    } finally {
      setEnvoiMdp(false);
    }
  }

  async function supprimerCompte(e: FormEvent) {
    e.preventDefault();
    if (envoiSuppression) return;
    setErreurSuppression("");

    if (confirmSuppression !== "SUPPRIMER") {
      setErreurSuppression("Tapez SUPPRIMER pour confirmer.");
      return;
    }

    const confirme = window.confirm(
      "Cette action est irréversible. Toutes vos données seront supprimées. Continuer ?"
    );
    if (!confirme) return;

    setEnvoiSuppression(true);
    try {
      await appelApi("/api/compte/supprimer", { method: "DELETE" });
      router.push("/connexion?compte=supprime");
    } catch (err) {
      setErreurSuppression(
        err instanceof Error ? err.message : "Impossible de supprimer le compte."
      );
      setEnvoiSuppression(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-[#DCE3DA] bg-white px-4 py-3 text-sm text-[#203B38] outline-none focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/30";

  if (!charge) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F5F7]">
        <p className="text-sm text-[#687771]">Chargement?</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F5F7] p-4 sm:p-8">
      <div className="mx-auto max-w-xl space-y-6">

        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">Mon profil</h1>
          <p className="mt-1 text-sm text-[#475569]">
            Gérez vos informations personnelles et votre sécurité.
          </p>
        </div>

        {erreurGlobale && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {erreurGlobale}
          </div>
        )}

        {/* Avatar + infos */}
        {profil && (
          <div className="flex items-center gap-5 rounded-2xl border border-[#E6E8DF] bg-white p-6">
            <div
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-xl font-bold text-white"
              style={{ background: "#0F172A" }}
            >
              {initiales(profil.fullName, profil.email)}
            </div>
            <div className="min-w-0">
              <p className="truncate text-base font-bold text-[#0F172A]">
                {profil.fullName || "Nom non renseigné"}
              </p>
              <p className="truncate text-sm text-[#475569]">{profil.email}</p>
              {profil.createdAt && (
                <p className="mt-1 text-xs text-[#94A3B8]">
                  Membre depuis{" "}
                  {new Date(profil.createdAt + "T12:00:00").toLocaleDateString(
                    "fr-FR",
                    { month: "long", year: "numeric" }
                  )}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Modifier le nom */}
        <section className="rounded-2xl border border-[#E6E8DF] bg-white p-6">
          <h2 className="mb-4 text-base font-bold text-[#0F172A]">
            Nom affiché
          </h2>

          {erreurNom && (
            <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              {erreurNom}
            </div>
          )}
          {succesNom && (
            <div className="mb-3 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800">
              {succesNom}
            </div>
          )}

          <form onSubmit={enregistrerNom} className="flex gap-3">
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Votre nom complet"
              maxLength={100}
              className={`${inputClass} flex-1`}
            />
            <button
              type="submit"
              disabled={envoiNom}
              className="rounded-xl bg-[#0F172A] px-5 py-3 text-sm font-bold text-white hover:bg-[#24564D] disabled:opacity-60"
            >
              {envoiNom ? "?" : "Enregistrer"}
            </button>
          </form>
        </section>

        {/* Changer le mot de passe */}
        <section className="rounded-2xl border border-[#E6E8DF] bg-white p-6">
          <h2 className="mb-4 text-base font-bold text-[#0F172A]">
            Mot de passe
          </h2>

          {erreurMdp && (
            <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              {erreurMdp}
            </div>
          )}
          {succesMdp && (
            <div className="mb-3 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800">
              {succesMdp}
            </div>
          )}

          <form onSubmit={changerMotDePasse} className="space-y-4">
            <div>
              <label className="mb-2 block text-sm font-semibold text-[#334155]">
                Nouveau mot de passe
              </label>
              <input
                type="password"
                value={mdp}
                onChange={(e) => setMdp(e.target.value)}
                placeholder="8 caractères minimum"
                minLength={8}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-2 block text-sm font-semibold text-[#334155]">
                Confirmer le mot de passe
              </label>
              <input
                type="password"
                value={mdpConfirm}
                onChange={(e) => setMdpConfirm(e.target.value)}
                placeholder="Répétez le mot de passe"
                className={inputClass}
              />
            </div>
            <button
              type="submit"
              disabled={envoiMdp}
              className="rounded-xl bg-[#0F172A] px-6 py-3 text-sm font-bold text-white hover:bg-[#24564D] disabled:opacity-60"
            >
              {envoiMdp ? "Modification?" : "Changer le mot de passe"}
            </button>
          </form>
        </section>

        {/* Zone de danger ? suppression */}
        <section className="rounded-2xl border border-rose-200 bg-white p-6">
          <h2 className="mb-2 text-base font-bold text-rose-700">
            Zone de danger
          </h2>
          <p className="mb-4 text-sm text-[#475569]">
            La suppression de votre compte est <strong>irréversible</strong>.
            Toutes vos données (entreprise, clients, chantiers, factures)
            seront définitivement effacées si vous êtes le seul propriétaire.
            Pensez à exporter votre FEC et vos rapports avant.
          </p>

          {erreurSuppression && (
            <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              {erreurSuppression}
            </div>
          )}

          <form onSubmit={supprimerCompte} className="space-y-3">
            <div>
              <label className="mb-2 block text-sm font-semibold text-[#334155]">
                Tapez <strong>SUPPRIMER</strong> pour confirmer
              </label>
              <input
                type="text"
                value={confirmSuppression}
                onChange={(e) => setConfirmSuppression(e.target.value)}
                placeholder="SUPPRIMER"
                className="w-full rounded-xl border border-rose-200 bg-white px-4 py-3 text-sm outline-none focus:border-rose-400 focus:ring-4 focus:ring-rose-100"
              />
            </div>
            <button
              type="submit"
              disabled={envoiSuppression || confirmSuppression !== "SUPPRIMER"}
              className="rounded-xl border border-rose-300 bg-rose-50 px-6 py-3 text-sm font-bold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {envoiSuppression ? "Suppression?" : "Supprimer définitivement mon compte"}
            </button>
          </form>
        </section>

      </div>
    </div>
  );
}