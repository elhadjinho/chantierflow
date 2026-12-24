
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "../../lib/supabase/client";

type Client = {
  id: string;
  organization_id: string;
  nom: string;
  entreprise: string;
  email: string;
  telephone: string;
};

type ClientForm = {
  nom: string;
  entreprise: string;
  email: string;
  telephone: string;
};

type OrganizationResponse = {
  organization?: {
    id: string;
    name: string;
    sector: string;
  };
  error?: string;
};

const supabase = createClient();

export default function ClientsPage() {
  const [clients, setClients] = useState<Client[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [organizationId, setOrganizationId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [nom, setNom] = useState("");
  const [entreprise, setEntreprise] = useState("");
  const [email, setEmail] = useState("");
  const [telephone, setTelephone] = useState("");
  const [recherche, setRecherche] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("nouveau") !== "1") return;
    ouvrirAjout();
    params.delete("nouveau");
    const query = params.toString();
    window.history.replaceState({}, "", query ? `${window.location.pathname}?${query}` : window.location.pathname);
    // Exécuté une seule fois au montage (lecture de ?nouveau=1) : ouvrirAjout n'est pas une dépendance voulue.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pré-remplit la recherche depuis le lien envoyé par la palette de commandes (?q=...).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) setRecherche(q);
  }, []);

  // Charger l'entreprise et ses clients depuis Supabase.
  useEffect(() => {
    let actif = true;

    async function chargerClients() {
      setIsLoaded(false);
      setErrorMessage("");

      try {
        const organizationResponse = await fetch("/api/organizations/current", {
          method: "GET",
          cache: "no-store",
        });

        const organizationResult =
          (await organizationResponse.json()) as OrganizationResponse;

        if (!organizationResponse.ok) {
          throw new Error(
            organizationResult.error ||
              "Impossible de récupérer votre entreprise.",
          );
        }

        const orgId = organizationResult.organization?.id;

        if (!orgId) {
          throw new Error(
            "Aucune entreprise n'est associée à ce compte.",
          );
        }

        if (!actif) return;

        setOrganizationId(orgId);

        const { data, error } = await supabase
          .from("clients")
          .select("id, organization_id, nom, entreprise, email, telephone")
          .eq("organization_id", orgId)
          .order("nom", { ascending: true });

        if (error) {
          console.error("Erreur de chargement des clients :", error.code);
          throw new Error(
            "Impossible de charger les clients. Vérifie les colonnes et les règles RLS de la table clients.",
          );
        }

        if (actif) {
          setClients((data ?? []) as Client[]);
        }
      } catch (error) {
        if (actif) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Une erreur est survenue lors du chargement.",
          );
        }
      } finally {
        if (actif) {
          setIsLoaded(true);
        }
      }
    }

    void chargerClients();

    return () => {
      actif = false;
    };
  }, []);

  function reinitialiserFormulaire() {
    setNom("");
    setEntreprise("");
    setEmail("");
    setTelephone("");
    setEditingId(null);
    setFormOpen(false);
  }

  function ouvrirAjout() {
    setErrorMessage("");
    reinitialiserFormulaire();
    setFormOpen(true);
  }

  // Préremplir le formulaire.
  function modifierClient(client: Client) {
    setErrorMessage("");
    setNom(client.nom);
    setEntreprise(client.entreprise);
    setEmail(client.email);
    setTelephone(client.telephone);
    setEditingId(client.id);
    setFormOpen(true);

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Ajouter ou modifier un client dans Supabase.
  async function enregistrerClient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!nom.trim()) {
      setErrorMessage("Le nom du contact est obligatoire.");
      return;
    }

    if (!organizationId) {
      setErrorMessage("Aucune entreprise active n'a été trouvée.");
      return;
    }

    setIsSaving(true);
    setErrorMessage("");

    const informations: ClientForm = {
      nom: nom.trim(),
      entreprise: entreprise.trim(),
      email: email.trim(),
      telephone: telephone.trim(),
    };

    try {
      if (editingId !== null) {
        const { data, error } = await supabase
          .from("clients")
          .update(informations)
          .eq("id", editingId)
          .eq("organization_id", organizationId)
          .select("id, organization_id, nom, entreprise, email, telephone")
          .single();

        if (error) {
          console.error("Erreur de modification du client :", error.code);
          throw new Error(
            "Impossible de modifier ce client. Vérifie les autorisations de la base.",
          );
        }

        setClients((anciens) =>
          anciens.map((client) =>
            client.id === editingId ? (data as Client) : client,
          ),
        );
      } else {
        const { data, error } = await supabase
          .from("clients")
          .insert({
            ...informations,
            organization_id: organizationId,
          })
          .select("id, organization_id, nom, entreprise, email, telephone")
          .single();

        if (error) {
          console.error("Erreur de création du client :", error.code);
          throw new Error(
            "Impossible d'ajouter ce client. Vérifie les colonnes et les autorisations de la base.",
          );
        }

        setClients((anciens) => [data as Client, ...anciens]);
      }

      reinitialiserFormulaire();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Une erreur est survenue lors de l'enregistrement.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  // Supprimer un client de Supabase.
  async function supprimerClient(id: string) {
    const client = clients.find((item) => item.id === id);

    if (!client || !organizationId || deletingId !== null) return;

    const confirmation = window.confirm(
      `Voulez-vous vraiment supprimer la fiche de ${client.nom} ?`,
    );

    if (!confirmation) return;

    setDeletingId(id);
    setErrorMessage("");

    try {
      const { error } = await supabase
        .from("clients")
        .delete()
        .eq("id", id)
        .eq("organization_id", organizationId);

      if (error) {
        console.error("Erreur de suppression du client :", error.code);
        throw new Error(
          "Impossible de supprimer ce client. Vérifie les autorisations de la base.",
        );
      }

      setClients((anciens) =>
        anciens.filter((item) => item.id !== id),
      );

      if (editingId === id) {
        reinitialiserFormulaire();
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Une erreur est survenue lors de la suppression.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  // Recherche par nom, entreprise, e-mail ou téléphone.
  const clientsFiltres = clients.filter((client) => {
    const terme = recherche.trim().toLocaleLowerCase("fr");

    const texte = [
      client.nom,
      client.entreprise,
      client.email,
      client.telephone,
    ]
      .join(" ")
      .toLocaleLowerCase("fr");

    return texte.includes(terme);
  });

  return (
    <main className="min-h-screen bg-[#F7F5EF] p-4 text-[#203330] sm:p-8">
      <div className="mx-auto max-w-6xl space-y-7">
        <header className="flex flex-col justify-between gap-5 rounded-3xl bg-[#0F172A] p-6 text-white shadow-sm sm:flex-row sm:items-center sm:p-8">
          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#94A3B8]">
              <span className="h-2 w-2 rounded-full bg-[#94A3B8]" />
              Enit · Gestion commerciale
            </div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Fiches clients
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-white/75 sm:text-base">
              Retrouvez vos contacts et gérez vos relations clients depuis un espace unique.
            </p>
          </div>

          <div className="flex items-center gap-4 rounded-2xl border border-white/15 bg-white/10 p-4 sm:min-w-44">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#94A3B8] text-xl font-bold text-[#0F172A]">
              {isLoaded ? clients.length : "…"}
            </div>
            <div>
              <p className="text-sm text-white/70">Votre portefeuille</p>
              <p className="font-semibold">
                {clients.length > 1 ? "clients" : "client"}
              </p>
            </div>
          </div>
        </header>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-2xl border border-[#E9D3C8] bg-[#FBEEE8] px-5 py-4 text-sm text-[#A95138]"
          >
            <div className="flex items-start justify-between gap-3">
              <p>{errorMessage}</p>
              <button
                type="button"
                onClick={() => setErrorMessage("")}
                aria-label="Fermer le message d'erreur"
                className="shrink-0 font-bold"
              >
                ×
              </button>
            </div>
          </div>
        )}

        <section className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#E4E5DC] bg-white p-5">
            <p className="text-sm text-[#697772]">Total des clients</p>
            <p className="mt-2 text-3xl font-bold tracking-tight text-[#0F172A]">
              {isLoaded ? clients.length : "…"}
            </p>
            <p className="mt-2 text-xs text-[#697772]">
              Contacts enregistrés dans votre espace
            </p>
          </div>

          <div className="rounded-2xl border border-[#E4E5DC] bg-white p-5">
            <p className="text-sm text-[#697772]">Entreprises renseignées</p>
            <p className="mt-2 text-3xl font-bold tracking-tight text-[#0F172A]">
              {isLoaded
                ? clients.filter((client) => client.entreprise.trim()).length
                : "…"}
            </p>
            <p className="mt-2 text-xs text-[#697772]">
              Fiches associées à une entreprise
            </p>
          </div>

          <div className="rounded-2xl border border-[#E4E5DC] bg-white p-5">
            <p className="text-sm text-[#697772]">Coordonnées complètes</p>
            <p className="mt-2 text-3xl font-bold tracking-tight text-[#0F172A]">
              {isLoaded
                ? clients.filter(
                    (client) =>
                      client.email.trim() && client.telephone.trim(),
                  ).length
                : "…"}
            </p>
            <p className="mt-2 text-xs text-[#697772]">
              E-mail et téléphone renseignés
            </p>
          </div>
        </section>

        {formOpen && (
          <section className="overflow-hidden rounded-3xl border border-[#E4E5DC] bg-white shadow-sm">
            <div className="border-b border-[#E8E9E2] bg-[#F1F3EC] px-5 py-5 sm:px-7">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#64816B]">
                {editingId !== null ? "Mise à jour" : "Nouveau contact"}
              </p>
              <h2 className="mt-1 text-xl font-bold text-[#0F172A]">
                {editingId !== null
                  ? "Modifier la fiche client"
                  : "Ajouter un client"}
              </h2>
              <p className="mt-1 text-sm text-[#697772]">
                Les champs marqués d’un astérisque sont obligatoires.
              </p>
            </div>

            <form
              onSubmit={enregistrerClient}
              className="grid gap-5 p-5 sm:grid-cols-2 sm:p-7"
            >
              <div className="sm:col-span-2">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#A67B3E]">Informations du contact</p>
                <p className="mt-1 text-sm text-[#697772]">Commencez par le nom, puis ajoutez les coordonnées utiles.</p>
              </div>
              <label className="text-sm font-semibold text-[#344640]">
                Nom du contact <span className="text-[#C77B51]">*</span>
                <input
                  required
                  autoFocus
                  autoComplete="name"
                  aria-required="true"
                  value={nom}
                  onChange={(event) => setNom(event.target.value)}
                  placeholder="Ex. Amadou Ndiaye"
                  className="mt-2 w-full rounded-xl border border-[#DDE2D9] bg-[#FCFCF9] px-4 py-3 font-normal outline-none transition placeholder:text-[#9AA49C] focus:border-[#64816B] focus:bg-white focus:ring-4 focus:ring-[#94A3B8]/30"
                />
              </label>

              <label className="text-sm font-semibold text-[#344640]">
                Entreprise
                <input
                  autoComplete="organization"
                  value={entreprise}
                  onChange={(event) => setEntreprise(event.target.value)}
                  placeholder="Ex. Ndiaye Bâtiment"
                  className="mt-2 w-full rounded-xl border border-[#DDE2D9] bg-[#FCFCF9] px-4 py-3 font-normal outline-none transition placeholder:text-[#9AA49C] focus:border-[#64816B] focus:bg-white focus:ring-4 focus:ring-[#94A3B8]/30"
                />
              </label>

              <label className="text-sm font-semibold text-[#344640]">
                Adresse e-mail
                <input
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="contact@entreprise.fr"
                  className="mt-2 w-full rounded-xl border border-[#DDE2D9] bg-[#FCFCF9] px-4 py-3 font-normal outline-none transition placeholder:text-[#9AA49C] focus:border-[#64816B] focus:bg-white focus:ring-4 focus:ring-[#94A3B8]/30"
                />
              </label>

              <label className="text-sm font-semibold text-[#344640]">
                Téléphone
                <input
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  value={telephone}
                  onChange={(event) => setTelephone(event.target.value)}
                  placeholder="06 00 00 00 00"
                  className="mt-2 w-full rounded-xl border border-[#DDE2D9] bg-[#FCFCF9] px-4 py-3 font-normal outline-none transition placeholder:text-[#9AA49C] focus:border-[#64816B] focus:bg-white focus:ring-4 focus:ring-[#94A3B8]/30"
                />
              </label>

              <div className="sticky bottom-0 -mx-5 -mb-5 flex flex-col-reverse gap-3 border-t border-[#E8E9E2] bg-white/95 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur sm:static sm:col-span-2 sm:mx-0 sm:mb-0 sm:flex-row sm:justify-end sm:bg-transparent sm:px-0 sm:pb-0 sm:pt-5">
                <button
                  type="button"
                  onClick={reinitialiserFormulaire}
                  disabled={isSaving}
                  className="min-h-12 rounded-xl border border-[#DDE2D9] px-5 py-3 text-sm font-semibold text-[#344640] transition hover:bg-[#F5F6F0] disabled:opacity-50 sm:min-w-28"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="min-h-12 rounded-xl bg-[#111318] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#292E38] disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus:ring-4 focus:ring-[#C89B55]/30 sm:min-w-48"
                >
                  {isSaving
                    ? "Enregistrement..."
                    : editingId !== null
                      ? "Enregistrer les modifications"
                      : "＋ Ajouter le client"}
                </button>
              </div>
            </form>
          </section>
        )}

        <section className="overflow-hidden rounded-3xl border border-[#E4E5DC] bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-4 border-b border-[#E8E9E2] p-5 sm:flex-row sm:items-center sm:p-6">
            <div>
              <h2 className="text-xl font-bold text-[#0F172A]">
                Répertoire clients
              </h2>
              <p className="mt-1 text-sm text-[#697772]">
                {isLoaded
                  ? `${clientsFiltres.length} résultat(s) sur ${clients.length}`
                  : "Chargement de vos contacts…"}
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#819087]">
                  ⌕
                </span>
                <input
                  value={recherche}
                  onChange={(event) => setRecherche(event.target.value)}
                  placeholder="Nom, entreprise, e-mail..."
                  aria-label="Rechercher un client"
                  className="w-full rounded-xl border border-[#DDE2D9] bg-[#FCFCF9] py-3 pl-9 pr-4 text-sm outline-none transition placeholder:text-[#9AA49C] focus:border-[#64816B] focus:bg-white focus:ring-4 focus:ring-[#94A3B8]/30 sm:w-64"
                />
              </div>

              <button
                type="button"
                onClick={ouvrirAjout}
                className="min-h-12 rounded-xl bg-[#111318] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#292E38] focus:outline-none focus:ring-4 focus:ring-[#C89B55]/30"
              >
                ＋ Ajouter un client
              </button>
            </div>
          </div>

          {!isLoaded ? (
            <div className="p-8 text-center text-sm text-[#697772]">
              Chargement des fiches clients…
            </div>
          ) : clientsFiltres.length === 0 ? (
            <div className="m-5 rounded-2xl border border-dashed border-[#CCD5C9] bg-[#FAFBF7] px-5 py-12 text-center sm:m-7">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EAF0E7] text-2xl text-[#42634B]">
                ♙
              </div>
              <h3 className="mt-4 font-bold text-[#0F172A]">
                {recherche.trim()
                  ? "Aucun résultat pour cette recherche"
                  : "Votre répertoire est encore vide"}
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#697772]">
                {recherche.trim()
                  ? "Essayez un autre nom, une autre entreprise ou une adresse e-mail."
                  : "Ajoutez votre premier client pour retrouver facilement ses coordonnées et préparer vos devis."}
              </p>
              {!recherche.trim() && (
                <button
                  type="button"
                  onClick={ouvrirAjout}
                  className="mt-5 rounded-xl bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#24534C]"
                >
                  Ajouter mon premier client
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[#EEF0E9]">
              {clientsFiltres.map((client) => (
                <article
                  key={client.id}
                  className="flex flex-col justify-between gap-5 p-5 transition hover:bg-[#FBFCF8] sm:flex-row sm:items-center sm:px-6"
                >
                  <div className="flex min-w-0 items-start gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EAF0E7] text-sm font-bold text-[#315B45]">
                      {client.nom
                        .trim()
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((partie) => partie[0]?.toUpperCase())
                        .join("")}
                    </div>

                    <div className="min-w-0">
                      <h3 className="font-bold text-[#203330]">
                        {client.nom}
                      </h3>
                      <p className="mt-1 text-sm text-[#697772]">
                        {client.entreprise || "Entreprise non renseignée"}
                      </p>

                      <div className="mt-3 flex flex-col gap-x-5 gap-y-2 text-sm text-[#697772] sm:flex-row sm:flex-wrap">
                        <span className="break-all">
                          <span className="mr-2 text-[#64816B]">✉</span>
                          {client.email || "E-mail non renseigné"}
                        </span>
                        <span>
                          <span className="mr-2 text-[#64816B]">☎</span>
                          {client.telephone || "Téléphone non renseigné"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 gap-2 sm:justify-end">
                    <button
                      type="button"
                      onClick={() => modifierClient(client)}
                      className="rounded-xl border border-[#D6E0D3] px-4 py-2.5 text-sm font-semibold text-[#315B45] transition hover:bg-[#EAF0E7]"
                    >
                      Modifier
                    </button>
                    <button
                      type="button"
                      onClick={() => supprimerClient(client.id)}
                      disabled={deletingId === client.id}
                      className="rounded-xl border border-[#E9D3C8] px-4 py-2.5 text-sm font-semibold text-[#A95138] transition hover:bg-[#FBEEE8] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {deletingId === client.id ? "Suppression..." : "Supprimer"}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <footer className="flex flex-col justify-between gap-2 px-1 text-xs text-[#89938B] sm:flex-row">
          <span>Enit · Répertoire clients</span>
          <span>Vos données sont enregistrées dans votre espace professionnel.</span>
        </footer>
      </div>
    </main>
  );
}
