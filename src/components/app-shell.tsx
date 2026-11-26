"use client";
 
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect, type ReactNode } from "react";
 
type EspaceTravail = {
  organization: {
    id: string;
    name: string;
    sector: string;
  };
  member: {
    role: string;
    fullName: string | null;
    email: string | null;
    avatarUrl: string | null;
  };
};
 
const ROLES: Record<string, string> = {
  owner: "Propriétaire",
  admin: "Administrateur",
  manager: "Gestionnaire",
  accountant: "Comptable",
  collaborator: "Collaborateur",
};
 
function initiales(nom: string): string {
  const mots = nom.trim().split(/\s+/).filter(Boolean);
  if (mots.length === 0) return "EN";
  return mots
    .slice(0, 2)
    .map((mot) => mot.charAt(0).toUpperCase())
    .join("");
}
 
const navigation = [
  { href: "/dashboard", label: "Tableau de bord", icon: "🏠" },
  { href: "/clients", label: "Clients", icon: "🤝" },
  { href: "/chantiers", label: "Chantiers", icon: "🏗️" },
  { href: "/depenses", label: "Dépenses", icon: "💸" },
  { href: "/devis", label: "Devis", icon: "📋" },
  { href: "/factures", label: "Factures", icon: "🧾" },
  { href: "/avoirs", label: "Avoirs", icon: "↩️" },
  { href: "/paiements", label: "Paiements", icon: "💳" },
  { href: "/stocks", label: "Stocks", icon: "📦" },
  { href: "/rapports", label: "Rapports financiers", icon: "📊" },
  { href: "/equipe", label: "Équipe", icon: "👥" },
  { href: "/abonnement", label: "Abonnement", icon: "🔑" },
  { href: "/parametres", label: "Paramètres", icon: "⚙️" },
  { href: "/planning", label: "Planning", icon: "📅" },
  { href: "/pointage", label: "Pointage", icon: "⏱️" },
  { href: "/demarrage", label: "Guide de démarrage", icon: "🚀" },
  { href: "/diagnostic",  label: "Diagnostic",          icon: "🔧" },

];
 
export default function AppShell({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [espace, setEspace] = useState<EspaceTravail | null>(null);
  const [chargementEspace, setChargementEspace] = useState(true);
  const [erreurEspace, setErreurEspace] = useState("");
  const [essai, setEssai] = useState<{ joursRestants: number } | null>(null);
 
  // Chargement de l'espace de travail
  useEffect(() => {
    if (pathname === "/" || pathname === "/connexion" || pathname === "/inscription" || pathname.startsWith("/mentions-legales") || pathname.startsWith("/confidentialite") || pathname.startsWith("/cgv")) return;
    let actif = true;
 
    async function chargerEspace() {
      try {
        const res = await fetch("/api/organizations/current", { cache: "no-store" });
        if (!res.ok) {
          setErreurEspace("Impossible de charger l'espace de travail.");
          return;
        }
        const data = await res.json() as EspaceTravail;
        if (actif) setEspace(data);
      } catch {
        if (actif) setErreurEspace("Erreur de connexion.");
      } finally {
        if (actif) setChargementEspace(false);
      }
    }
 
    void chargerEspace();
 
    return () => {
      actif = false;
    };
  }, [pathname]);
 
  // Chargement de l'essai — une seule fois au montage
  useEffect(() => {
    if (pathname === "/" || pathname === "/connexion" || pathname === "/inscription" || pathname.startsWith("/mentions-legales") || pathname.startsWith("/confidentialite") || pathname.startsWith("/cgv")) return;
    let actif = true;
 
    async function chargerEssai() {
      try {
        const res = await fetch("/api/abonnement", { cache: "no-store" });
        if (!res.ok) return;
 
        const data = await res.json() as {
          essaiExpire: boolean;
          joursEssaiRestants: number;
          plan: string;
        };
 
        if (
          actif &&
          !data.essaiExpire &&
          data.plan === "Gratuit" &&
          data.joursEssaiRestants <= 7
        ) {
          setEssai({ joursRestants: data.joursEssaiRestants });
        }
      } catch (error) {
        console.error("Erreur chargement essai :", error);
      }
    }
 
    void chargerEssai();
 
    return () => {
      actif = false;
    };
  }, [pathname]);
 
  if (pathname === "/" || pathname === "/connexion" || pathname === "/inscription" || pathname.startsWith("/mentions-legales") || pathname.startsWith("/confidentialite") || pathname.startsWith("/cgv")) return <>{children}</>;
 
  const nomEntreprise = espace?.organization.name ?? "";
  const nomUtilisateur =
    espace?.member.fullName || espace?.member.email || "Utilisateur";
  const roleUtilisateur = espace
    ? (ROLES[espace.member.role] ?? espace.member.role)
    : "";
  const avatarEntreprise = nomEntreprise ? initiales(nomEntreprise) : "EN";
  const avatarUtilisateur = initiales(nomUtilisateur);
 
  const pageActuelle =
    navigation.find((item) =>
      pathname === item.href || pathname.startsWith(`${item.href}/`)
    )?.label ?? "Espace de gestion";
 
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link
          href="/dashboard"
          className="brand"
          aria-label="Enit, tableau de bord"
        >
          <span className="brand-mark">E</span>
          <span>
            Enit
          </span>
        </Link>
 
        <p className="workspace-label">ESPACE DE TRAVAIL</p>
 
        <div
          className="workspace"
          title={erreurEspace || nomEntreprise}
        >
          <div className="workspace-avatar">
            {chargementEspace ? "…" : avatarEntreprise}
          </div>
          <div className="min-w-0">
            <strong className="block truncate">
              {chargementEspace
                ? "Chargement…"
                : nomEntreprise || "Espace indisponible"}
            </strong>
            <small className="block truncate">
              {espace?.organization.sector || "Espace professionnel"}
            </small>
          </div>
          <span className="chevron" aria-hidden="true">
            ›
          </span>
        </div>
 
        {erreurEspace && (
          <p className="mx-2 mt-2 text-xs text-red-700" role="status">
            {erreurEspace}
          </p>
        )}
 
        <nav className="navigation" aria-label="Navigation principale">
          {navigation.map((item) => {
            const actif =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
 
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={actif ? "page" : undefined}
                className={`nav-link${actif ? " active" : ""}`}
              >
                <span aria-hidden="true">{item.icon}</span>
                <span>{item.label}</span>
                {actif && (
                  <span className="nav-indicator" aria-hidden="true" />
                )}
              </Link>
            );
          })}
        </nav>
 
        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon" aria-hidden="true">
              💡
            </div>
            <strong>Bienvenue sur Enit</strong>
            <p>
              Gérez vos clients, vos devis, vos factures et vos
              encaissements depuis un seul espace.
            </p>
            <span className="version-badge">… Version bêta</span>
          </div>
 
          <a href="/profil" className="profile" style={{ textDecoration: "none"}}>
            <div className="profile-info min-w-0">
              <div className="profile-avatar">{avatarUtilisateur}</div>
              <div className="min-w-0">
                <strong className="block truncate">
                  {chargementEspace ? "Chargement…" : nomUtilisateur}
                </strong>
                <small className="block truncate">
                  {roleUtilisateur || "Compte connecté"}
                </small>
              </div>
              <span className="profile-menu" aria-hidden="true">...</span>
            </div>
          </a>
        </div>
      </aside>
 
      <div className="main-content">
        <header className="topbar">
          <div className="topbar-left">
            <p className="breadcrumb">
              <span style={{ fontWeight: 700, color: "var(--primary)" }}>Enit</span>
              <span aria-hidden="true"> / </span>
              <strong>{pageActuelle}</strong>
            </p>
          </div>
 
          <div className="topbar-actions">
            <div className="demo-pill">
              <span aria-hidden="true" />
              {chargementEspace
                ? "Connexion…"
                : espace
                  ? "Espace professionnel"
                  : "Espace indisponible"}
            </div>
 
            <div
              className="top-avatar"
              title={nomUtilisateur}
              aria-label={nomUtilisateur}
            >
              {avatarUtilisateur}
            </div>
          </div>
        </header>
 
        {essai !== null && (
          <div className="flex items-center justify-between gap-4 bg-[#0F172A] px-6 py-3 text-sm text-white">
            <span>
              🎁 Essai gratuit —{" "}
              {essai.joursRestants} jour{essai.joursRestants > 1 ? "s" : ""} restant{essai.joursRestants > 1 ? "s" : ""}.
              Passez à Pro pour conserver tous vos accès.
            </span>
            <a
              href="/abonnement"
              className="shrink-0 rounded-lg bg-white px-4 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
            >
              Voir les plans →
            </a>
          </div>
        )}
 
        <main className="page-content">{children}</main>
 
        <footer className="page-footer">
          <span>Gestion de chantier simplifiée</span>
        </footer>
      </div>
    </div>
  );
}