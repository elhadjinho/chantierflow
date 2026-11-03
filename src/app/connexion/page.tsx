
"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "../../lib/supabase/client";

export default function ConnexionPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState("");
  const [chargement, setChargement] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErreur("");
    setChargement(true);

    try {
      const supabase = createClient();

      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: motDePasse,
      });

      if (error) throw error;

      router.replace("/demarrage");
      router.refresh();
    } catch {
      setErreur(
        "Connexion impossible. Vérifie tes identifiants et la confirmation de ton adresse e-mail."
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

        <h1>Bon retour</h1>
        <p className="auth-description">
          Connecte-toi pour accéder à ton espace professionnel.
        </p>

        <form onSubmit={handleSubmit} className="auth-form">
          <label htmlFor="email">Adresse e-mail</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            maxLength={254}
          />

          <label htmlFor="motDePasse">Mot de passe</label>
          <input
            id="motDePasse"
            type="password"
            autoComplete="current-password"
            value={motDePasse}
            onChange={(event) => setMotDePasse(event.target.value)}
            required
          />

          {erreur && <p className="auth-error" role="alert">{erreur}</p>}

          <button type="submit" disabled={chargement}>
            {chargement ? "Connexion..." : "Se connecter"}
          </button>
        </form>

        <p className="auth-footer">
          Pas encore de compte ? <Link href="/inscription">Créer un compte</Link>
        </p>
      </section>
    </main>
  );
}
