"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function RejoindreEntrepriseContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get("token") ?? "";

  const [statut, setStatut] = useState<"attente" | "succes" | "erreur">("attente");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) {
      setStatut("erreur");
      setMessage("Lien d'invitation invalide ou manquant.");
      return;
    }

    async function accepter() {
      try {
        const reponse = await fetch("/api/invitations/accepter", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });

        const resultat = await reponse.json() as { error?: string };

        if (!reponse.ok) {
          setStatut("erreur");
          setMessage(resultat.error ?? "Invitation invalide ou expirée.");
          return;
        }

        setStatut("succes");
        setTimeout(() => router.push("/"), 2500);
      } catch {
        setStatut("erreur");
        setMessage("Une erreur est survenue. Réessaie plus tard.");
      }
    }

    void accepter();
  }, [token, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F5F6F0] px-4">
      <div className="w-full max-w-md rounded-3xl border border-[#E6E8DF] bg-white p-10 text-center shadow-sm">
        {statut === "attente" && (
          <>
            <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F1F5F9]">
              <span className="text-3xl">⏳</span>
            </div>
            <h1 className="text-xl font-bold text-[#1E2D29]">
              Validation de l&apos;invitation…
            </h1>
            <p className="mt-2 text-sm text-[#687771]">
              Quelques secondes.
            </p>
          </>
        )}

        {statut === "succes" && (
          <>
            <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#D4EDDA]">
              <span className="text-3xl">✅</span>
            </div>
            <h1 className="text-xl font-bold text-[#1E2D29]">
              Bienvenue dans l&apos;équipe !
            </h1>
            <p className="mt-2 text-sm text-[#687771]">
              Vous allez être redirigé vers votre tableau de bord…
            </p>
          </>
        )}

        {statut === "erreur" && (
          <>
            <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FDECEA]">
              <span className="text-3xl">❌</span>
            </div>
            <h1 className="text-xl font-bold text-[#1E2D29]">
              Invitation invalide
            </h1>
            <p className="mt-3 text-sm text-[#687771]">{message}</p>
            <a
              href="/connexion"
              className="mt-6 inline-block rounded-xl bg-[#0F172A] px-6 py-3 text-sm font-semibold text-white hover:bg-[#24564D]"
            >
              Aller à la connexion
            </a>
          </>
        )}
      </div>
    </div>
  );
}
export default function RejoindreEntreprise() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F5F6F0]">
          <p className="text-sm text-[#687771]">Chargement...</p>
        </div>
      }
    >
      <RejoindreEntrepriseContent />
    </Suspense>
  );
}