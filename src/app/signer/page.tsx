"use client";
import { useEffect, useState, Suspense, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";

type Ligne = {
    id : number;
    destination: string;
    quantite: number;
    prixUnitaire: number;
    tauxTVA?: number;
};

type DevisPublic = {
    id: string;
    numero: string;
    date: string;
    statut: string;
    lignes: Ligne[];
    signatureNom: string | null;
    signeLe: string | null;
    lienExpire: boolean;
    client: {nom : string; email: string; telephone: string; adresse: string;}

};

type Entreprise = {
    nom : string;
    adresse: string;
    ville: string;
    telephone: string;
    email: string;
    couleur: string;
    identifiantLegal: string;
    numeroTVA: string;
};

const euro = (n:number) =>
    new Intl.NumberFormat("fr-FR", {style: "currency", currency: "EUR"}).format(n);

function SignerDevisContent(){
    const searchParams = useSearchParams()
    const token = searchParams.get("token") ?? "";

    const [devis, setDevis] = useState<DevisPublic | null >(null) ;
    const [entreprise, setEntreprise] = useState<Entreprise | null >(null);
    const [ chargement,setChargement] = useState(true);
    const[erreurPage, setErreurPage] = useState("");

    const [nom, setNom] = useState("");
    const [envoi, setEnvoi] = useState(false);
    const [erreur,setErreur] = useState ("");
    const [signe, setSigne] = useState(false);

    useEffect (() => {
        if (!token){
            setErreurPage("Lien invalide.");
            setChargement(false);
            return;
        }

        fetch(`/api/devis/public?token=${token}`, {cache: "no-store"})
            .then((r) => r.json())
            .then((data: { devis?: DevisPublic; entreprise?: Entreprise; error?: string}) => {
                
                if (data.error) {setErreurPage(data.error); return ;}
                setDevis(data.devis ?? null);
                setEntreprise(data.entreprise ?? null);
            })
            .catch(()=> setErreurPage("Impossible de charger ce devis."))
            .finally(()=> setChargement(false));
    }, [token]);

    async function signer(e:FormEvent) {
        e.preventDefault();
        if( envoi) return;
        if (!nom.trim() || nom.trim().length < 2){
            setErreur("Votre nom complet est requis.");
            return;
        }

        setEnvoi(true);
        setErreur("");

        try {
            const r = await fetch("/api/devis/signer", {
                method: "POST",
                headers: {"Content-Type" : "application/json"},
                body: JSON.stringify({token, nom:nom.trim()},)
            });
            const data = await r.json() as {error ?: string};
            if(!r.ok) { setErreur(data.error ?? "Erreur lors de la signature."); return;}
            setSigne(true);
            setDevis((d) => d ? { ...d, statut: "Accepté", signatureNom: nom.trim(), signeLe: new Date().toISOString()} :d);


        } catch{
            setErreur("Une erreur est survenue. Réessayez.");
        } finally{
            setEnvoi(false);
        }
    }

    const couleur = entreprise?.couleur ?? "#0F172A";
    
    const totalHT = (devis?.lignes ?? []).reduce(
        (s, l) => s + l.quantite * l.prixUnitaire, 0
    );
    const totalTTC = (devis?.lignes ?? []).reduce(
        (s, l) => s + l.quantite * l.prixUnitaire * ( 1 + (l.tauxTVA ?? 20) /100), 0
    );
    const totalTVA = totalTTC - totalHT;

    if (chargement) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-[#F4F5F7]">
                <p className="text-sm text-[#687771]">Chargement du devis…</p>
            </div>
        );
    }
    if (erreurPage) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F5F7] p-4">
        <div className="w-full max-w-md rounded-3xl border border-rose-200 bg-white p-10 text-center">
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-3xl">❌</div>
          <h1 className="text-xl font-bold text-[#0F172A]">Lien invalide</h1>
          <p className="mt-3 text-sm text-[#687771]">{erreurPage}</p>
        </div>
      </div>
    );
    }

    if (!devis || !entreprise) return null;

    const dejaAccepte = devis.statut === "Accepté";
    const dejaRefuse = devis.statut === "Refusé";
    const expire = devis.lienExpire;

    return (
    <div className="min-h-screen bg-[#F4F5F7] p-4 py-10">
      <div className="mx-auto max-w-2xl space-y-6">

        {/* En-tête entreprise */}
        <div
          className="rounded-3xl p-6 text-white"
          style={{ background: couleur }}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest opacity-70">
                Devis
              </p>
              <h1 className="mt-1 text-2xl font-bold">{devis.numero}</h1>
              <p className="mt-1 text-sm opacity-75">
                Émis le {new Date(devis.date).toLocaleDateString("fr-FR")}
              </p>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold">{entreprise.nom}</p>
              {entreprise.adresse && (
                <p className="text-xs opacity-70">{entreprise.adresse}{entreprise.ville ? `, ${entreprise.ville}` : ""}</p>
              )}
              {entreprise.telephone && (
                <p className="text-xs opacity-70">{entreprise.telephone}</p>
              )}
            </div>
          </div>
        </div>

        {/* Destinataire */}
        <div className="rounded-2xl border border-[#E6E8DF] bg-white p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">Destinataire</p>
          <p className="mt-2 text-base font-bold text-[#0F172A]">{devis.client.nom || "Client"}</p>
          {devis.client.adresse && <p className="text-sm text-[#475569]">{devis.client.adresse}</p>}
          {devis.client.email    && <p className="text-sm text-[#475569]">{devis.client.email}</p>}
        </div>

        {/* Lignes du devis */}
        <div className="rounded-2xl border border-[#E6E8DF] bg-white overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E6E8DF] bg-[#F4F5F7]">
                <th className="px-4 py-3 text-left font-semibold text-[#334155]">Désignation</th>
                <th className="px-4 py-3 text-right font-semibold text-[#334155]">Qté</th>
                <th className="px-4 py-3 text-right font-semibold text-[#334155]">P.U. HT</th>
                <th className="px-4 py-3 text-right font-semibold text-[#334155]">TVA</th>
                <th className="px-4 py-3 text-right font-semibold text-[#334155]">Total HT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F2ED]">
              {devis.lignes.map((l, i) => (
                <tr key={l.id ?? i}>
                  <td className="px-4 py-3 text-[#0F172A]">{l.destination}</td>
                  <td className="px-4 py-3 text-right text-[#475569]">{l.quantite}</td>
                  <td className="px-4 py-3 text-right text-[#475569]">{euro(l.prixUnitaire)}</td>
                  <td className="px-4 py-3 text-right text-[#475569]">
                    {l.tauxTVA === 0 ? "Autoliq." : `${l.tauxTVA ?? 20} %`}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-[#0F172A]">
                    {euro(l.quantite * l.prixUnitaire)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="border-t border-[#E6E8DF] bg-[#F4F5F7] px-4 py-4 space-y-1">
            <div className="flex justify-between text-sm text-[#475569]">
              <span>Total HT</span><span>{euro(totalHT)}</span>
            </div>
            <div className="flex justify-between text-sm text-[#475569]">
              <span>TVA</span><span>{euro(totalTVA)}</span>
            </div>
            <div className="flex justify-between font-bold text-[#0F172A]">
              <span>Total TTC</span><span className="text-lg">{euro(totalTTC)}</span>
            </div>
          </div>
        </div>

        {/* Zone signature */}
        {signe || dejaAccepte ? (
          <div className="rounded-2xl border border-green-200 bg-green-50 p-6 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-green-100 text-2xl">✅</div>
            <h2 className="text-lg font-bold text-green-800">Devis accepté et signé</h2>
            {(devis.signatureNom || devis.signeLe) && (
              <p className="mt-2 text-sm text-green-700">
                Signé par <strong>{devis.signatureNom}</strong>
                {devis.signeLe && (
                  <> le {new Date(devis.signeLe).toLocaleDateString("fr-FR", {
                    day: "2-digit", month: "long", year: "numeric",
                    hour: "2-digit", minute: "2-digit",
                  })}</>
                )}
              </p>
            )}
            <p className="mt-3 text-xs text-green-600">
              Une facture a été générée. {entreprise.email && <>Contactez {entreprise.email} pour toute question.</>}
            </p>
          </div>
        ) : dejaRefuse ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
            <p className="font-semibold text-rose-800">Ce devis a été refusé.</p>
          </div>
        ) : expire ? (
          <div className="rounded-2xl border border-orange-200 bg-orange-50 p-6 text-center">
            <p className="font-semibold text-orange-800">Ce lien a expiré.</p>
            <p className="mt-1 text-sm text-orange-700">
              Contactez {entreprise.nom}{entreprise.email ? ` à ${entreprise.email}` : ""} pour obtenir un nouveau lien.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#E6E8DF] bg-white p-6">
            <h2 className="text-base font-bold text-[#0F172A]">Signer ce devis</h2>
            <p className="mt-1 text-sm text-[#475569]">
              En signant, vous acceptez le devis et autorisez {entreprise.nom} à commencer les travaux.
            </p>

            {erreur && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                {erreur}
              </div>
            )}

            <form onSubmit={signer} className="mt-5 space-y-4">
              <div>
                <label className="mb-2 block text-sm font-semibold text-[#334155]">
                  Votre nom complet <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={nom}
                  onChange={(e) => setNom(e.target.value)}
                  placeholder="Jean Dupont"
                  className="w-full rounded-xl border border-[#DCE3DA] bg-white px-4 py-3 text-sm outline-none focus:border-[#71947C] focus:ring-4 focus:ring-[#94A3B8]/30"
                />
              </div>

              <div className="rounded-xl bg-[#F4F5F7] p-4 text-xs text-[#687771] leading-relaxed">
                En cliquant sur « Accepter et signer », vous confirmez avoir lu et accepté
                ce devis n° <strong>{devis.numero}</strong> d&apos;un montant de{" "}
                <strong>{euro(totalTTC)} TTC</strong>. Cette signature électronique
                a valeur d&apos;accord contractuel (date, heure et adresse IP enregistrées).
              </div>

              <button
                type="submit"
                disabled={envoi}
                className="w-full rounded-xl py-4 text-sm font-bold text-white transition disabled:opacity-60"
                style={{ background: couleur }}
              >
                {envoi ? "Enregistrement…" : `✅ Accepter et signer le devis ${devis.numero}`}
              </button>
            </form>
          </div>
        )}

        {/* Footer */}
        <p className="text-center text-xs text-[#94A3B8]">
          Document généré par <strong>Enit</strong>
          {entreprise.identifiantLegal && ` · SIRET ${entreprise.identifiantLegal}`}
        </p>

      </div>
    </div>
  );


}

export default function SignerDevisPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F4F5F7]">
          <p className="text-sm text-[#687771]">
            Chargement du devis...
          </p>
        </div>
      }
    >
      <SignerDevisContent />
    </Suspense>
  );
}