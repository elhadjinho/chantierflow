
"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "../../lib/supabase/client";

export default function InscriptionPage() {
  const router = useRouter();
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState("");
  const [message, setMessage] = useState("");
  const [chargement, setChargement] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErreur("");
    setMessage("");

    if (motDePasse.length < 8) {
      setErreur("Le mot de passe doit contenir au moins 8 caractères.");
      return;
    }

    setChargement(true);

    try {
      const supabase = createClient();

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password: motDePasse,
        options: {
          data: { full_name: nom.trim() },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/demarrage`,
        },
      });

      if (error) throw error;

      if (data.session) {
        router.push("/demarrage");
        router.refresh();
        return;
      }

      setMessage(
        "Compte créé. Consulte ta boîte e-mail pour confirmer ton adresse avant de te connecter."
      );
    } catch (error) {
      setErreur(
        error instanceof Error
          ? error.message
          : "Impossible de créer le compte."
      );
    } finally {
      setChargement(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <Link href="/" className="auth-brand">
          ChantierFlow
        </Link>

        <h1>Crée ton compte</h1>
        <p className="auth-description">
          Prépare ton espace professionnel et invite ton équipe ensuite.
        </p>

        <form onSubmit={handleSubmit} className="auth-form">
          <label htmlFor="nom">Nom complet</label>
          <input
            id="nom"
            autoComplete="name"
            value={nom}
            onChange={(event) => setNom(event.target.value)}
            required
            maxLength={120}
            placeholder="Ton nom"
          />

          <label htmlFor="email">Adresse e-mail</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            maxLength={254}
            placeholder="toi@entreprise.fr"
          />

          <label htmlFor="motDePasse">Mot de passe</label>
          <input
            id="motDePasse"
            type="password"
            autoComplete="new-password"
            value={motDePasse}
            onChange={(event) => setMotDePasse(event.target.value)}
            required
            minLength={8}
            maxLength={128}
            placeholder="8 caractères minimum"
          />

          {erreur && <p className="auth-error" role="alert">{erreur}</p>}
          {message && <p className="auth-success" role="status">{message}</p>}

          <button type="submit" disabled={chargement}>
            {chargement ? "Création en cours..." : "Créer mon compte"}
          </button>
        </form>

        <p className="auth-footer">
          Tu as déjà un compte ? <Link href="/connexion">Se connecter</Link>
        </p>
      </section>
    </main>
  );
}
