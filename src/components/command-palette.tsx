"use client";
import { useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  CornerDownLeft,
  Users,
  HardHat,
  ClipboardList,
  FileText,
  History,
} from "lucide-react";
import type { RecentItem } from "../lib/recents";

type NavItem = { href: string; label: string; group: string; icon: ComponentType<{ size?: number; strokeWidth?: number }> };

type ResultatRecherche = {
  type: "client" | "chantier" | "devis" | "facture";
  label: string;
  sousTitre: string;
  href: string;
};

type Entree = {
  key: string;
  href: string;
  label: string;
  sousTitre: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number }>;
};

const ICONES_TYPE: Record<ResultatRecherche["type"], Entree["icon"]> = {
  client: Users,
  chantier: HardHat,
  devis: ClipboardList,
  facture: FileText,
};

export default function CommandPalette({
  navigation,
  recents,
  onNavigate,
}: {
  navigation: NavItem[];
  recents: RecentItem[];
  onNavigate: (href: string, label: string) => void;
}) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [requete, setRequete] = useState("");
  const [resultats, setResultats] = useState<ResultatRecherche[]>([]);
  const [rechercheEnCours, setRechercheEnCours] = useState(false);
  const [selection, setSelection] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Raccourci global : Cmd+K (Mac) ou Ctrl+K (Windows/Linux) ouvre la palette
  // depuis n'importe quelle page, Échap la ferme.
  useEffect(() => {
    function surTouche(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOuvert((v) => !v);
        return;
      }
      if (e.key === "Escape") setOuvert(false);
    }
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, []);

  useEffect(() => {
    if (ouvert) {
      setRequete("");
      setSelection(0);
      // Laisse le temps au champ de s'afficher avant de lui donner le focus.
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [ouvert]);

  // Recherche live (clients, chantiers, devis, factures), avec un léger
  // anti-rebond pour ne pas interroger l'API à chaque frappe.
  useEffect(() => {
    if (!ouvert || requete.trim().length < 2) {
      setResultats([]);
      return;
    }
    let actif = true;
    setRechercheEnCours(true);
    const minuteur = setTimeout(() => {
      fetch(`/api/recherche?q=${encodeURIComponent(requete.trim())}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((data: { resultats?: ResultatRecherche[] }) => {
          if (actif) setResultats(data.resultats ?? []);
        })
        .catch(() => { if (actif) setResultats([]); })
        .finally(() => { if (actif) setRechercheEnCours(false); });
    }, 200);
    return () => { actif = false; clearTimeout(minuteur); };
  }, [requete, ouvert]);

  const pagesFiltrees = useMemo((): Entree[] => {
    const terme = requete.trim().toLowerCase();
    const items = terme
      ? navigation.filter((item) => item.label.toLowerCase().includes(terme))
      : navigation;
    return items.slice(0, terme ? 8 : 6).map((item) => ({
      key: `page:${item.href}`,
      href: item.href,
      label: item.label,
      sousTitre: item.group,
      icon: item.icon,
    }));
  }, [navigation, requete]);

  const recentsAffiches = useMemo((): Entree[] => {
    if (requete.trim()) return [];
    return recents.map((r) => ({
      key: `recent:${r.href}`,
      href: r.href,
      label: r.label,
      sousTitre: "Récemment consulté",
      icon: History,
    }));
  }, [recents, requete]);

  const resultatsAffiches = useMemo((): Entree[] => {
    return resultats.map((r) => ({
      key: `resultat:${r.type}:${r.href}`,
      href: r.href,
      label: r.label,
      sousTitre: r.sousTitre,
      icon: ICONES_TYPE[r.type],
    }));
  }, [resultats]);

  const entrees = useMemo(
    () => [...recentsAffiches, ...pagesFiltrees, ...resultatsAffiches],
    [recentsAffiches, pagesFiltrees, resultatsAffiches],
  );

  function activer(entree: Entree | undefined) {
    if (!entree) return;
    router.push(entree.href);
    onNavigate(entree.href, entree.label);
    setOuvert(false);
  }

  function surToucheListe(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelection((s) => Math.min(s + 1, Math.max(entrees.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelection((s) => Math.max(s - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      activer(entrees[selection]);
    }
  }

  if (!ouvert) {
    return (
      <button
        type="button"
        onClick={() => setOuvert(true)}
        className="command-trigger"
        aria-label="Ouvrir la recherche (Ctrl+K)"
      >
        <Search size={15} strokeWidth={2} />
        <span>Rechercher…</span>
        <kbd>Ctrl K</kbd>
      </button>
    );
  }

  return (
    <div className="command-overlay" role="presentation" onMouseDown={() => setOuvert(false)}>
      <div
        className="command-palette"
        role="dialog"
        aria-modal="true"
        aria-label="Palette de commandes"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="command-input-row">
          <Search size={17} strokeWidth={2} className="command-input-icon" />
          <input
            ref={inputRef}
            value={requete}
            onChange={(e) => { setRequete(e.target.value); setSelection(0); }}
            onKeyDown={surToucheListe}
            placeholder="Rechercher une page, un client, un devis, une facture…"
            aria-label="Rechercher"
            className="command-input"
          />
          {rechercheEnCours && <span className="command-loading" aria-hidden="true" />}
        </div>

        <ul className="command-list" role="listbox">
          {entrees.length === 0 ? (
            <li className="command-empty">
              {requete.trim().length >= 2 ? "Aucun résultat." : "Tapez pour rechercher, ou choisissez une page ci-dessous."}
            </li>
          ) : (
            entrees.map((entree, index) => {
              const Icon = entree.icon;
              return (
                <li key={entree.key} role="option" aria-selected={index === selection}>
                  <button
                    type="button"
                    className={"command-item" + (index === selection ? " active" : "")}
                    onMouseEnter={() => setSelection(index)}
                    onClick={() => activer(entree)}
                  >
                    <span className="command-item-icon"><Icon size={16} strokeWidth={1.8} /></span>
                    <span className="command-item-text">
                      <strong>{entree.label}</strong>
                      <small>{entree.sousTitre}</small>
                    </span>
                    {index === selection && <CornerDownLeft size={14} className="command-item-enter" aria-hidden="true" />}
                  </button>
                </li>
              );
            })
          )}
        </ul>

        <div className="command-footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> naviguer</span>
          <span><kbd>↵</kbd> ouvrir</span>
          <span><kbd>Échap</kbd> fermer</span>
        </div>
      </div>
    </div>
  );
}
