-- =============================================================================
-- ChantierFlow — accès public par jeton (sans compte)
--
-- Les pages /signer et /client/chantier sont ouvertes à des clients non connectés.
-- Avec RLS, le rôle `anon` ne peut rien lire directement. Plutôt que d'ouvrir les
-- tables `devis` / `chantiers` à tout le monde (ce qui permettrait de les lister),
-- on expose deux fonctions qui ne renvoient QUE la ligne correspondant au jeton.
--
-- ⚠ Il faut adapter deux routes pour les utiliser :
--     src/app/api/devis/public/route.ts     → supabase.rpc("get_devis_public",   { p_token })
--     src/app/api/client/chantier/route.ts  → supabase.rpc("get_chantier_public", { p_token })
-- (ou bien y utiliser le client service_role côté serveur).
-- =============================================================================

create or replace function public.get_devis_public(p_token text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id',             d.id,
    'numero',         d.numero,
    'date',           d.date,
    'statut',         d.statut,
    'lignes',         d.lignes,
    'signature_nom',  d.signature_nom,
    'signe_le',       d.signe_le,
    'lien_expire_le', d.lien_expire_le,
    'client', jsonb_build_object(
      'nom', c.nom, 'entreprise', c.entreprise, 'email', c.email,
      'telephone', c.telephone, 'adresse', c.adresse
    ),
    'entreprise', jsonb_build_object(
      'nom',               coalesce(nullif(s.nom, ''), o.name),
      'adresse',           s.adresse,
      'ville',             s.ville,
      'telephone',         s.telephone,
      'email',             s.email,
      'couleur',           coalesce(s.couleur, '#0F172A'),
      'identifiant_legal', s.identifiant_legal,
      'numero_tva',        s.numero_tva
    )
  )
  from public.devis d
  join public.clients c on c.id = d.client_id
  join public.organizations o on o.id = d.organization_id
  left join public.organization_settings s on s.organization_id = d.organization_id
  where p_token is not null and p_token <> '' and d.signature_token = p_token;
$$;

create or replace function public.get_chantier_public(p_token text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id',                 ch.id,
    'nom',                ch.nom,
    'adresse',            ch.adresse,
    'date_debut',         ch.date_debut,
    'date_fin',           ch.date_fin,
    'budget',             ch.budget,
    'avancement',         ch.avancement,
    'statut',             ch.statut,
    'description',        ch.description,
    'partage_client',     ch.partage_client,
    'partage_avancement', ch.partage_avancement,
    'partage_factures',   ch.partage_factures,
    'client', jsonb_build_object('nom', c.nom, 'entreprise', c.entreprise),
    'entreprise', jsonb_build_object(
      'nom',       coalesce(nullif(s.nom, ''), o.name),
      'telephone', s.telephone,
      'email',     s.email,
      'couleur',   coalesce(s.couleur, '#0F172A'),
      'adresse',   s.adresse,
      'ville',     s.ville
    ),
    'factures', case when ch.partage_factures then coalesce((
        select jsonb_agg(
                 jsonb_build_object('numero', f.numero, 'date', f.date, 'montant', f.montant, 'statut', f.statut)
                 order by f.date desc)
        from public.factures f where f.chantier_id = ch.id
      ), '[]'::jsonb) else '[]'::jsonb end,
    'pointages', coalesce((
        select jsonb_agg(to_jsonb(x))
        from (
          select p.date, p.heures, p.description, p.user_nom
          from public.pointages p
          where p.chantier_id = ch.id
          order by p.date desc
          limit 50
        ) x
      ), '[]'::jsonb)
  )
  from public.chantiers ch
  left join public.clients c on c.id = ch.client_id
  join public.organizations o on o.id = ch.organization_id
  left join public.organization_settings s on s.organization_id = ch.organization_id
  where p_token is not null and p_token <> '' and ch.token_client = p_token and ch.partage_client;
$$;

revoke execute on function public.get_devis_public(text), public.get_chantier_public(text) from public;
grant execute on function public.get_devis_public(text), public.get_chantier_public(text) to anon, authenticated;
