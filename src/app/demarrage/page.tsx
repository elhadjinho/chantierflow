"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../lib/supabase/client";

const secteurs = [
  { value: "general", label: "Activité générale" },
  { value: "construction", label: "Bâtiment et construction" },
  { value: "services", label: "Services et conseil" },
  { value: "commerce", label: "Commerce et distribution" },
  { value: "maintenance", label: "Maintenance et interventions" },
  { value: "technology", label: "Technologie et numérique" },
  { value: "other", label: "Autre activité" },
];

export default function DemarragePage() {
  const router = useRouter();

  const [nom, setNom] = useState("");
  const [secteur, setSecteur] = useState("general");
  const [erreur, setErreur] = useState("");
  const [chargement, setChargement] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (chargement) return;

    setErreur("");

    const nomEntreprise = nom.trim();

    if (nomEntreprise.length < 2 || nomEntreprise.length > 150) {
      setErreur(
        "Le nom de l'entreprise doit contenir entre 2 et 150 caractères."
      );
      return;
    }

    if (!secteurs.some((item) => item.value === secteur)) {
      setErreur("Sélectionne un secteur d'activité valide.");
      return;
    }

    setChargement(true);

    try {
      const supabase = createClient();

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        router.replace("/connexion");
        return;
      }

      const response = await fetch("/api/organizations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: nomEntreprise,
          sector: secteur,
        }),
      });

      const result = (await response.json()) as {
        organizationId?: string;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(
          result.error || "Impossible de créer l'espace professionnel."
        );
      }

      if (!result.organizationId) {
        throw new Error(
          "L'entreprise a été traitée, mais son identifiant est manquant."
        );
      }

      router.replace("/");
      router.refresh();
    } catch (error) {
      setErreur(
        error instanceof Error
          ? error.message
          : "Une erreur est survenue. Réessaie."
      );
    } finally {
      setChargement(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <span className="auth-brand">ChantierFlow</span>

        <h1>Créons ton espace professionnel</h1>

        <p className="auth-description">
          Choisis le nom de ton entreprise et son secteur d’activité.
          Tu pourras configurer le reste ensuite.
        </p>

        <form onSubmit={handleSubmit} className="auth-form">
          <label htmlFor="nomEntreprise">
            Nom de l’entreprise
          </label>

          <input
            id="nomEntreprise"
            name="nomEntreprise"
            autoComplete="organization"
            value={nom}
            onChange={(event) => setNom(event.target.value)}
            required
            minLength={2}
            maxLength={150}
            placeholder="Ex. : Ma société"
            disabled={chargement}
          />

          <label htmlFor="secteur">
            Secteur d’activité
          </label>

          <select
            id="secteur"
            name="secteur"
            value={secteur}
            onChange={(event) => setSecteur(event.target.value)}
            disabled={chargement}
          >
            {secteurs.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>

          {erreur && (
            <p className="auth-error" role="alert">
              {erreur}
            </p>
          )}

          <button type="submit" disabled={chargement}>
            {chargement ? "Création en cours..." : "Créer mon espace"}
          </button>
        </form>
      </section>
    </main>
  );
}