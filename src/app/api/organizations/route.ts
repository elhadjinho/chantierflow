import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "../../../lib/supabase/server";

const secteursAutorises = new Set([
  "general",
  "construction",
  "services",
  "commerce",
  "maintenance",
  "technology",
  "other",
]);

export async function POST(request: NextRequest) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Corps de requête invalide." },
      { status: 400 }
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Données invalides." },
      { status: 400 }
    );
  }

  const { name, sector } = body as {
    name?: unknown;
    sector?: unknown;
  };

  if (
    typeof name !== "string" ||
    name.trim().length < 2 ||
    name.trim().length > 150
  ) {
    return NextResponse.json(
      {
        error:
          "Le nom doit contenir entre 2 et 150 caractères.",
      },
      { status: 400 }
    );
  }

  const secteurFinal = sector ?? "general";

  if (
    typeof secteurFinal !== "string" ||
    !secteursAutorises.has(secteurFinal)
  ) {
    return NextResponse.json(
      { error: "Secteur d'activité invalide." },
      { status: 400 }
    );
  }

  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Connexion requise." },
        { status: 401 }
      );
    }

    const { data, error } = await supabase.rpc("create_organization", {
      p_name: name.trim(),
      p_sector: secteurFinal,
    });

    if (error) {
      console.error("Échec create_organization :", error.code);

      return NextResponse.json(
        {
          error:
            "Impossible de créer l'entreprise. Vérifie la fonction SQL et les autorisations.",
        },
        { status: 400 }
      );
    }

    if (typeof data !== "string" || data.length === 0) {
      console.error("create_organization n'a pas retourné d'identifiant.");

      return NextResponse.json(
        { error: "La création n'a pas retourné d'identifiant valide." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { organizationId: data },
      { status: 201 }
    );
  } catch (error) {
    console.error(
      "Erreur serveur lors de la création de l'entreprise :",
      error instanceof Error ? error.message : "Erreur inconnue"
    );

    return NextResponse.json(
      { error: "Erreur serveur. Réessaie plus tard." },
      { status: 500 }
    );
  }
}