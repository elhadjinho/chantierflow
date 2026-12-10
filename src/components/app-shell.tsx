"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import NotificationBell from "./NotificationBell";
import { Activity, BarChart3, CalendarDays, ClipboardList, CreditCard, FileText, HardHat, LayoutDashboard, Menu, Package, Percent, RotateCcw, TrendingUp, Settings, Users, Wallet, X, UserRound, Wrench, Clock3 } from "lucide-react";

type EspaceTravail = {
  organization: { id: string; name: string; sector: string };
  member: { role: string; fullName: string | null; email: string | null; avatarUrl: string | null };
};
const ROLES: Record<string, string> = { owner: "Propriétaire", admin: "Administrateur", manager: "Gestionnaire", accountant: "Comptable", collaborator: "Collaborateur" };
function initiales(nom: string): string {
  const mots = nom.trim().split(/\s+/).filter(Boolean);
  return mots.length ? mots.slice(0, 2).map((mot) => mot.charAt(0).toUpperCase()).join("") : "EN";
}
const navigation = [
  { href: "/dashboard", label: "Vue d’ensemble", icon: LayoutDashboard, group: "Activité" },
  { href: "/chantiers", label: "Chantiers", icon: HardHat, group: "Activité" },
  { href: "/planning", label: "Planning", icon: CalendarDays, group: "Activité" },
  { href: "/clients", label: "Clients", icon: Users, group: "Gestion" },
  { href: "/devis", label: "Devis", icon: ClipboardList, group: "Gestion" },
  { href: "/factures", label: "Factures", icon: FileText, group: "Gestion" },
  { href: "/acomptes", label: "Acomptes", icon: Percent, group: "Gestion" },
  { href: "/avoirs", label: "Avoirs", icon: RotateCcw, group: "Gestion" },
  { href: "/paiements", label: "Paiements", icon: CreditCard, group: "Gestion" },
  { href: "/depenses", label: "Dépenses", icon: Wallet, group: "Gestion" },
  { href: "/stocks", label: "Stocks", icon: Package, group: "Gestion" },
  { href: "/equipe", label: "Équipe", icon: UserRound, group: "Équipe" },
  { href: "/pointage", label: "Pointage", icon: Clock3, group: "Équipe" },
  { href: "/rentabilite", label: "Rentabilité", icon: TrendingUp, group: "Pilotage" },
  { href: "/rapports", label: "Rapports financiers", icon: BarChart3, group: "Pilotage" },
  { href: "/abonnement", label: "Abonnement", icon: CreditCard, group: "Compte" },
  { href: "/parametres", label: "Paramètres", icon: Settings, group: "Compte" },
  { href: "/diagnostic", label: "Diagnostic", icon: Activity, group: "Compte" },
  { href: "/demarrage", label: "Guide de démarrage", icon: Wrench, group: "Compte" },
];
const routesPubliques = (p: string) => p === "/" || p === "/connexion" || p === "/inscription" || p.startsWith("/mentions-legales") || p.startsWith("/confidentialite") || p.startsWith("/cgv");

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [espace, setEspace] = useState<EspaceTravail | null>(null);
  const [chargementEspace, setChargementEspace] = useState(true);
  const [erreurEspace, setErreurEspace] = useState("");
  const [essai, setEssai] = useState<{ joursRestants: number } | null>(null);
  const [menuOuvert, setMenuOuvert] = useState(false);

  useEffect(() => {
    if (routesPubliques(pathname)) return;
    let actif = true;
    async function chargerEspace() {
      try {
        const res = await fetch("/api/organizations/current", { cache: "no-store" });
        if (!res.ok) { if (actif) setErreurEspace("Impossible de charger l'espace de travail."); return; }
        const data = await res.json() as EspaceTravail;
        if (actif) setEspace(data);
      } catch {
        if (actif) setErreurEspace("Erreur de connexion.");
      } finally { if (actif) setChargementEspace(false); }
    }
    void chargerEspace();
    return () => { actif = false; };
  }, [pathname]);

  useEffect(() => {
    if (routesPubliques(pathname)) return;
    let actif = true;
    async function chargerEssai() {
      try {
        const res = await fetch("/api/abonnement", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json() as { essaiExpire: boolean; joursEssaiRestants: number; plan: string };
        if (actif && !data.essaiExpire && data.plan === "Gratuit" && data.joursEssaiRestants <= 7) setEssai({ joursRestants: data.joursEssaiRestants });
      } catch (error) { console.error("Erreur chargement essai :", error); }
    }
    void chargerEssai();
    return () => { actif = false; };
  }, [pathname]);

  useEffect(() => { setMenuOuvert(false); }, [pathname]);
  useEffect(() => {
    if (!menuOuvert) return;
    const fermer = (event: KeyboardEvent) => { if (event.key === "Escape") setMenuOuvert(false); };
    window.addEventListener("keydown", fermer);
    return () => window.removeEventListener("keydown", fermer);
  }, [menuOuvert]);

  if (routesPubliques(pathname)) return <>{children}</>;
  const nomEntreprise = espace?.organization.name ?? "";
  const nomUtilisateur = espace?.member.fullName || espace?.member.email || "Utilisateur";
  const roleUtilisateur = espace ? (ROLES[espace.member.role] ?? espace.member.role) : "";
  const peutVoirDiagnostic = espace ? ["owner", "admin"].includes(espace.member.role) : false;
  const navVisible = navigation.filter((item) => item.href !== "/diagnostic" || peutVoirDiagnostic);
  const pageActuelle = navigation.find((item) => pathname === item.href || pathname.startsWith(item.href + "/"))?.label ?? "Espace de gestion";

  return (
    <div className="app-shell">
      {menuOuvert && <button className="sidebar-backdrop" aria-label="Fermer le menu" onClick={() => setMenuOuvert(false)} />}
      <aside className={"sidebar" + (menuOuvert ? " sidebar-open" : "")} aria-label="Navigation principale">
        <div className="sidebar-brand-row">
          <Link href="/dashboard" className="brand" aria-label="Enit, tableau de bord"><span className="brand-mark">E</span><span>Enit</span></Link>
          <button className="mobile-menu-close" onClick={() => setMenuOuvert(false)} aria-label="Fermer le menu"><X size={20} /></button>
        </div>
        <p className="workspace-label">ESPACE DE TRAVAIL</p>
        <div className="workspace" title={erreurEspace || nomEntreprise}>
          <div className="workspace-avatar">{chargementEspace ? "…" : initiales(nomEntreprise)}</div>
          <div className="min-w-0"><strong className="block truncate">{chargementEspace ? "Chargement…" : nomEntreprise || "Mon espace"}</strong><small className="block truncate">{espace?.organization.sector || "Espace professionnel"}</small></div>
        </div>
        {erreurEspace && <p className="mx-2 mt-2 text-xs text-red-300" role="status">{erreurEspace}</p>}
        <nav className="navigation" aria-label="Navigation principale">
          {["Activité", "Gestion", "Équipe", "Pilotage", "Compte"].map((groupe) => (
            <div className="nav-group" key={groupe}>
              <p className="nav-group-label">{groupe}</p>
              {navVisible.filter((item) => item.group === groupe).map((item) => {
                const Icon = item.icon;
                const actif = pathname === item.href || pathname.startsWith(item.href + "/");
                return <Link key={item.href} href={item.href} aria-current={actif ? "page" : undefined} className={"nav-link" + (actif ? " active" : "")}><span className="nav-icon"><Icon size={17} strokeWidth={1.8} /></span><span>{item.label}</span>{actif && <span className="nav-indicator" aria-hidden="true" />}</Link>;
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-icon"><Activity size={17} /></div><strong>Votre activité, simplement.</strong><p>Clients, chantiers et finances réunis dans un seul espace.</p><span className="version-badge">ENIT · ESPACE PRO</span></div>
          <Link href="/profil" className="profile"><div className="profile-info min-w-0"><div className="profile-avatar">{initiales(nomUtilisateur)}</div><div className="min-w-0"><strong className="block truncate">{chargementEspace ? "Chargement…" : nomUtilisateur}</strong><small className="block truncate">{roleUtilisateur || "Compte connecté"}</small></div><span className="profile-menu" aria-hidden="true">···</span></div></Link>
        </div>
      </aside>
      <div className="main-content">
        <header className="topbar">
          <div className="topbar-left"><button className="mobile-menu-toggle" onClick={() => setMenuOuvert(true)} aria-label="Ouvrir le menu"><Menu size={21} /></button><p className="breadcrumb"><span className="breadcrumb-brand">Enit</span><span aria-hidden="true">/</span><strong>{pageActuelle}</strong></p></div>
          <div className="topbar-actions"><NotificationBell /><div className="demo-pill"><span aria-hidden="true" />{chargementEspace ? "Connexion…" : espace ? "Espace professionnel" : "Espace de gestion"}</div><div className="top-avatar" title={nomUtilisateur} aria-label={nomUtilisateur}>{initiales(nomUtilisateur)}</div></div>
        </header>
        {essai !== null && <div className="trial-banner"><span>Essai gratuit — {essai.joursRestants} jour{essai.joursRestants > 1 ? "s" : ""} restant{essai.joursRestants > 1 ? "s" : ""}.</span><Link href="/abonnement">Voir les offres <span aria-hidden="true">→</span></Link></div>}
        <main className="page-content">{children}</main>
        <footer className="page-footer"><span>Enit · La gestion de chantier, en toute simplicité.</span></footer>
      </div>
    </div>
  );
}
