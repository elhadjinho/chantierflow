import { NextResponse } from "next/server";
import { createClient } from "../../../../lib/supabase/server";
import { getAuthContext, isResponse, jsonError } from "../../../../lib/api/context";
export async function GET() {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Session non authentifiée." },
        { status: 401 }
      );
    }

    const { data: memberships, error: membershipError } = await supabase
      .from("organization_members")
      .select("organization_id, role, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .limit(1);

    if (membershipError) {
      console.error(
        "Erreur de lecture des adhésions :",
        membershipError.code
      );

      return NextResponse.json(
        { error: "Impossible de récupérer l'entreprise." },
        { status: 500 }
      );
    }

    const membership = memberships?.[0];

    if (!membership) {
      return NextResponse.json(
        { error: "Aucune entreprise associée à ce compte." },
        { status: 404 }
      );
    }

    const { data: organization, error: organizationError } =
      await supabase
        .from("organizations")
        .select("id, name, sector")
        .eq("id", membership.organization_id)
        .maybeSingle();

    if (organizationError) {
      console.error(
        "Erreur de lecture de l'entreprise :",
        organizationError.code
      );

      return NextResponse.json(
        { error: "Impossible de récupérer les informations de l'entreprise." },
        { status: 500 }
      );
    }

    if (!organization) {
      return NextResponse.json(
        { error: "Entreprise introuvable ou accès non autorisé." },
        { status: 404 }
      );
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("full_name, avatar_url")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      console.error(
        "Erreur de lecture du profil :",
        profileError.code
      );

      return NextResponse.json(
        { error: "Impossible de récupérer le profil." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      organization: {
        id: organization.id,
        name: organization.name,
        sector: organization.sector,
      },
      member: {
        role: membership.role,
        fullName:
          profile?.full_name ??
          (typeof user.user_metadata?.full_name === "string"
            ? user.user_metadata.full_name
            : null),
        email: user.email ?? null,
        avatarUrl: profile?.avatar_url ?? null,
      },
      user: { id: user.id},
    });
  } catch (error) {
    console.error(
      "Erreur de récupération de l'espace :",
      error instanceof Error ? error.message : "Erreur inconnue"
    );

    return NextResponse.json(
      { error: "Une erreur serveur est survenue." },
      { status: 500 }
    );
  }
}