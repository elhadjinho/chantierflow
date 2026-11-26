import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Enit – Gestion de chantier",
    short_name: "Enit",
    description: "Gérez vos chantiers, clients, devis, factures et dépenses avec Enit.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#0B0D12",
    theme_color: "#0B0D12",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
