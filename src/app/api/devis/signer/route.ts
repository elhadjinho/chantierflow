import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "../../../../lib/supabase/server";

export async function POST (request: NextRequest){
    let body: unknown
    try {
        body = await request.json();        
    } catch {
       return NextResponse.json({ error: "Données invalides."}, {status: 400}); 
    }

    const b = body as Record<string,unknown>;
    const token = typeof b.token === "string" ? b.token.trim(): "";
    const nom = typeof b.nom ==="string" ? b.nom.trim() : "";

    if(!token){
        return NextResponse.json({error: "Token manquant."}, {status: 400});

    }
    if(!nom || nom.length < 2){
        return NextResponse.json(
            {error: "Votre nom complet est requis pour signer."},
            {status: 400},
        );

    }

    const ip =
        request.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
        request.headers.get("x-real-ip") ??
        "";
    const supabase = await createClient();

    const { data,error} = await supabase.rpc("signer_devis", {
        p_token: token,
        p_nom: nom,
        p_ip: ip,

    });
    if(error){
        console.error("Erreur signature devis :", error.message);
        return NextResponse.json(
            {error: error.message ?? "Impossible de signer ce devis."},
            {status: 400},
        );
    }

    return NextResponse.json({succes: true, ...data});
}