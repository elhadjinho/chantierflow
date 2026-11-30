-- ChantierFlow — correction de la signature publique des devis
-- À exécuter dans Supabase SQL Editor après sauvegarde de la base.
-- La fonction reste SECURITY DEFINER et accessible à anon via son jeton secret.
-- Elle ne délègue plus la création de facture à changer_statut_devis/next_document_number,
-- qui exigent un membre connecté.

BEGIN;

CREATE OR REPLACE FUNCTION public.signer_devis(
  p_token text,
  p_nom text,
  p_ip text DEFAULT ''::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  d public.devis%rowtype;
  v_montant numeric(12,2);
  v_client text;
  v_year integer := extract(year from now())::integer;
  v_counter integer;
  v_numero text;
BEGIN
  IF p_token IS NULL OR length(trim(p_token)) = 0 OR length(p_token) > 512 THEN
    RAISE EXCEPTION 'Lien invalide ou devis introuvable';
  END IF;

  IF p_nom IS NULL OR length(trim(p_nom)) < 2 THEN
    RAISE EXCEPTION 'Le nom du signataire est obligatoire';
  END IF;

  SELECT *
    INTO d
    FROM public.devis
   WHERE signature_token = p_token
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lien invalide ou devis introuvable';
  END IF;

  IF d.lien_expire_le IS NOT NULL AND d.lien_expire_le < now() THEN
    RAISE EXCEPTION 'Ce lien a expiré. Demandez un nouveau lien à l''entreprise';
  END IF;

  IF d.statut = 'Refusé' THEN
    RAISE EXCEPTION 'Ce devis a été refusé et ne peut plus être signé';
  END IF;

  IF d.signe_le IS NOT NULL THEN
    RAISE EXCEPTION 'Ce devis a déjà été signé le %',
      to_char(d.signe_le AT TIME ZONE 'Europe/Paris', 'DD/MM/YYYY HH24:MI');
  END IF;

  IF d.statut NOT IN ('Brouillon', 'Envoyé') THEN
    RAISE EXCEPTION 'Ce devis ne peut plus être signé (statut : %)', d.statut;
  END IF;

  -- Enregistre la signature. Toute erreur ultérieure annule aussi cette mise à jour.
  UPDATE public.devis
     SET signe_le = now(),
         signature_nom = left(trim(p_nom), 100),
         signature_ip = left(coalesce(p_ip, ''), 45),
         statut = 'Accepté'
   WHERE id = d.id;

  -- Une facture ne doit être créée qu'une seule fois pour ce devis.
  IF NOT EXISTS (
    SELECT 1
      FROM public.factures f
     WHERE f.devis_id = d.id
  ) THEN
    SELECT coalesce(
             round(sum(
               (l ->> 'quantite')::numeric *
               (l ->> 'prixUnitaire')::numeric
             ), 2),
             0
           )
      INTO v_montant
      FROM jsonb_array_elements(coalesce(d.lignes, '[]'::jsonb)) AS l;

    SELECT coalesce(nullif(trim(c.entreprise), ''), c.nom)
      INTO v_client
      FROM public.clients c
     WHERE c.id = d.client_id;

    -- Incrémente le compteur atomiquement, dans le contexte SECURITY DEFINER
    -- de cette fonction. Le jeton de signature est l'autorisation de cette action publique.
    INSERT INTO public.document_counters
      (organization_id, kind, year, last_value)
    VALUES
      (d.organization_id, 'FAC', v_year, 1)
    ON CONFLICT (organization_id, kind, year)
    DO UPDATE
       SET last_value = public.document_counters.last_value + 1
    RETURNING last_value INTO v_counter;

    v_numero := 'FAC-' || v_year::text || '-' || lpad(v_counter::text, 4, '0');

    INSERT INTO public.factures
      (organization_id, numero, devis_id, devis_numero,
       client_id, client_nom, chantier_id, chantier_nom,
       date, montant, statut, lignes)
    VALUES
      (d.organization_id,
       v_numero,
       d.id,
       d.numero,
       d.client_id,
       coalesce(v_client, 'Client inconnu'),
       d.chantier_id,
       coalesce(d.chantier_nom, ''),
       current_date,
       v_montant,
       'À payer',
       d.lignes);
  END IF;

  RETURN jsonb_build_object(
    'devisId', d.id,
    'numero', d.numero,
    'signeLe', now()
  );
END;
$function$;

-- Autorise la signature sans compte. Ne pas accorder anon aux RPC internes.
GRANT EXECUTE ON FUNCTION public.signer_devis(text, text, text) TO anon, authenticated;

COMMIT;

-- Vérification : signer_devis doit rester accessible à anon.
SELECT
  has_function_privilege('anon', 'public.signer_devis(text,text,text)', 'EXECUTE')
    AS anon_can_sign,
  has_function_privilege('authenticated', 'public.signer_devis(text,text,text)', 'EXECUTE')
    AS authenticated_can_sign;
