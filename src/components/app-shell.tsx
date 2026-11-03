"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect, type ReactNode } from "react";
type EspaceTravail ={
  organization: {
    id: string
    name: string
    sector : string
  };
  member: {
    role : string;
    fullName: string | null;
    email: string | null;
    avatarUrl: string | null;
  };

};
const ROLES: Record<string,string> = {
  owner: "Propriétaire",
  admin : "Administrateur",
  manager: "Gestionnaire",
  accountant: "Comptable",
  collaborateur: "Collaborateur",
};
function initiales(nom : string): string {
  const mots = nom.trim().split(/\s+/).filter(Boolean);
  if (mots.length === 0) return "CF";
  return mots
    .slice(0,2)
    .map((mot) =>mot.charAt(0).toUpperCase())
    .join("");
};
const navigation = [
  { href: "/", label: "Tableau de bord", icon: "▦" },
  { href: "/clients", label: "Clients", icon: "♙" },
  { href: "/chantiers", label: "Chantiers", icon: "⌂" },
  { href: "/depenses", label: "Dépenses", icon: "↗" },
  { href: "/devis", label: "Devis", icon: "▤" },
  { href: "/factures", label: "Factures", icon: "▧" },
  { href: "/paiements", label: "Paiements", icon: "€" },
  { href: "/rapports", label: "Rapports financiers", icon: "▥" },
  { href: "/parametres", label: "Paramètres", icon: "⚙" },
];

export default function AppShell({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [espace, setEspace] = useState<EspaceTravail | null>(null);
  const [chargementEspace,setChargementEspace] = useState(true);
  const [erreurEspace, setErreurEspace] = useState("");

  useEffect(()=> {
    let actif = true;
    
    async function chargerEspace(){
      try{
        const response = await fetch("/api/organizations/current",{cache: "no-store"});
        const result = await response.json();

        if(!response.ok){
          throw new Error(
            result.error || "Impossible de charger ton espace."
          );
        
        }
        if(actif){
          setEspace(result as EspaceTravail)
          setErreurEspace("");
        }
      }catch(error){
        if(actif){
          setErreurEspace(
            error instanceof Error
            ? error.message : "Erreur de chargement."
          );
        }
      }finally{
        if(actif){
          setChargementEspace(false);
        }
      }
    }
    chargerEspace();
    return()=>{
      actif = false;
    };
  },[]);
  const nomEntreprise = espace?.organization.name ?? "";
  const nomUtilisateur =
    espace?.member.fullName ||
    espace?.member.email ||
    "Utilisateur";
  const roleUtilisateur = espace
    ? ROLES[espace.member.role] ?? espace.member.role
    :"";
  const avatarEntreprise = nomEntreprise
    ? initiales(nomEntreprise)
    : "CF";
  const avatarUtilisateur = initiales(nomUtilisateur);
  

  // Initialise l'année après le montage pour éviter les erreurs de pré-rendu.
  //const [annee, setAnnee] = useState<number | null>(null);
 


  const pageActuelle =
    navigation.find((item) =>
      item.href === "/"
        ? pathname === "/"
        : pathname === item.href ||
          pathname.startsWith(`${item.href}/`)
    )?.label ?? "Espace de gestion";

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link
          href="/"
          className="brand"
          aria-label="ChantierFlow, tableau de bord"
        >
          <span className="brand-mark">C</span>
          <span>
            Chantier<span className="brand-dot">Flow</span>
          </span>
        </Link>

        <p className="workspace-label">ESPACE DE TRAVAIL</p>

        <div 
          className="workspace"
          title={erreurEspace ||nomEntreprise}>
          <div className="workspace-avatar">{chargementEspace ?"..." : avatarEntreprise}</div>
          <div className="min-w-0">
            <strong className="block truncate">
              {chargementEspace
                ? "Chargement..."
                :nomEntreprise || "Espace indisponible"
              }
            </strong>
            <small className="block truncate">
              {espace?.organization.sector ||"Espace professionnel"}

            </small>
          </div>

          <span className="chevron" aria-hidden="true">
            ▾
          </span>
        </div>
        {erreurEspace && (
          <p 
          className="mx-2 mt-2 text-xs text-red-700"
          role="status">
            {erreurEspace}
          </p>
        )}

        <nav
          className="navigation"
          aria-label="Navigation principale"
        >
          {navigation.map((item) => {
            const actif =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);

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
                  <span
                    className="nav-indicator"
                    aria-hidden="true"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon" aria-hidden="true">
              ✦
            </div>

            <strong>Bienvenue sur ChantierFlow</strong>

            <p>
              Gérez vos clients, vos devis, vos factures et vos
              encaissements depuis un seul espace.
            </p>

            <span className="version-badge">
              ● Version locale · MVP
            </span>
          </div>

          <div className="profile">
            <div className="profile-avatar">CF</div>

            <div className="profile-info">
              <div className="profile-avatar">
                {avatarUtilisateur}
              </div>
              <div className="profile-info min-w-0">
                <strong className="block truncate">
                  {chargementEspace
                    ? "Chargement..."
                    : nomUtilisateur
                  }
                </strong>
                <small className="block truncate">
                  {roleUtilisateur || "Compte connecté"}
                </small>
              </div>
                          <span className="profile-menu" aria-hidden="true">
              ⋯
            </span>
            </div>
          </div>
        </div>
      </aside>

      <div className="main-content">
        <header className="topbar">
          <div className="topbar-left">
            <p className="breadcrumb">
              ChantierFlow
              <span aria-hidden="true">/</span>
              <strong>{pageActuelle}</strong>
            </p>
          </div>

          <div className="topbar-actions">
            <div className="demo-pill">
              <span aria-hidden="true" />
              {chargementEspace
                ?"Connexion..."
              :espace
                ? "Espace professionnel"
                : "Espace indisponible"}
            </div>

            <div
              className="top-avatar"
              title="Compte administrateur"
              aria-label="Compte administrateur"
            >
              CF
            </div>
          </div>
        </header>

        <main className="page-content">{children}</main>

        <footer className="page-footer">
          
          <span>Gestion de chantier simplifiée</span>
        </footer>
      </div>
    </div>
  );
}
