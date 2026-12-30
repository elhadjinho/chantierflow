-- =============================================================================
-- ChantierFlow — Journal d'activité : alimentation des événements déclenchés
-- côté base de données (signature publique d'un devis ou d'une facture,
-- création automatique d'une facture depuis un devis accepté).
-- =============================================================================
-- Ces trois fonctions sont `security definer` et s'exécutent donc sans session
-- utilisateur (signature publique) ou en cascade d'une autre fonction déjà
-- `security definer` (création de facture) : la politique RLS "membres
-- peuvent insérer" sur activity_logs ne s'applique de toute façon pas à ces
-- fonctions (elles tournent avec les droits du propriétaire), donc l'écriture
-- est volontairement faite ici en SQL plutôt que depuis les routes Next.js
-- publiques qui n'ont pas de session authentifiée pour porter organization_id.
set search_path = public, extensions;

create or replace function public.signer_devis(p_token text, p_nom text, p_ip text default '')
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare d public.devis%rowtype;
begin
  if coalesce(p_token, '') = '' then raise exception 'Lien invalide ou devis introuvable'; end if;
  if char_length(trim(coalesce(p_nom, ''))) < 2 then raise exception 'Votre nom complet est requis pour signer'; end if;

  select * into d from public.devis where signature_token = p_token for update;
  if not found then raise exception 'Lien invalide ou devis introuvable'; end if;
  if d.lien_expire_le < now() then raise exception 'Ce lien a expiré. Demandez un nouveau lien à l''entreprise'; end if;
  if d.statut = 'Refusé' then raise exception 'Ce devis a été refusé et ne peut plus être signé'; end if;
  if d.signe_le is not null then
    raise exception 'Ce devis a déjà été signé le %', to_char(d.signe_le at time zone 'Europe/Paris', 'DD/MM/YYYY HH24:MI');
  end if;
  if d.statut not in ('Brouillon', 'Envoyé') then
    raise exception 'Ce devis ne peut plus être signé (statut : %)', d.statut;
  end if;

  update public.devis
  set signe_le = now(), signature_nom = left(trim(p_nom), 100), signature_ip = left(p_ip, 45), statut = 'Accepté'
  where id = d.id;

  perform public.creer_facture_depuis_devis(d.id);

  insert into public.activity_logs (organization_id, user_name, action, entity_type, entity_id, entity_label, meta)
  values (d.organization_id, left(trim(p_nom), 100), 'devis.signe', 'devis', d.id::text, d.numero,
          jsonb_build_object('signatureClient', true));

  return jsonb_build_object('devisId', d.id, 'numero', d.numero, 'signeLe', now());
end $$;

create or replace function public.signer_facture(p_token text, p_nom text, p_ip text default '')
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare f public.factures%rowtype;
begin
  if coalesce(p_token, '') = '' then raise exception 'Lien invalide ou facture introuvable'; end if;
  if char_length(trim(coalesce(p_nom, ''))) < 2 then raise exception 'Votre nom complet est requis pour signer'; end if;

  select * into f from public.factures where signature_token = p_token for update;
  if not found then raise exception 'Lien invalide ou facture introuvable'; end if;
  if f.lien_expire_le is not null and f.lien_expire_le < now() then
    raise exception 'Ce lien a expiré. Demandez un nouveau lien à l''entreprise';
  end if;
  if f.signe_le is not null then
    raise exception 'Cette facture a déjà été signée le %', to_char(f.signe_le at time zone 'Europe/Paris', 'DD/MM/YYYY HH24:MI');
  end if;

  update public.factures
  set signe_le = now(), signature_nom = left(trim(p_nom), 100), signature_ip = left(p_ip, 45)
  where id = f.id;

  insert into public.activity_logs (organization_id, user_name, action, entity_type, entity_id, entity_label, meta)
  values (f.organization_id, left(trim(p_nom), 100), 'facture.signee', 'facture', f.id::text, f.numero,
          jsonb_build_object('signatureClient', true));

  return jsonb_build_object('factureId', f.id, 'numero', f.numero, 'signeLe', now());
end $$;

create or replace function public.creer_facture_depuis_devis(p_devis_id uuid) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare d public.devis%rowtype; v_id uuid; v_client text;
begin
  select * into d from public.devis where id = p_devis_id for update;
  if not found then raise exception 'Devis introuvable'; end if;

  select id into v_id from public.factures where devis_id = d.id;
  if found then return v_id; end if;

  select coalesce(nullif(trim(c.entreprise), ''), c.nom) into v_client
  from public.clients c where c.id = d.client_id;

  insert into public.factures
    (organization_id, numero, devis_id, devis_numero, client_id, client_nom,
     chantier_id, chantier_nom, date, montant, statut, lignes)
  values
    (d.organization_id, public._next_document_number(d.organization_id, 'FAC'),
     d.id, d.numero, d.client_id, coalesce(v_client, 'Client inconnu'),
     d.chantier_id, coalesce(d.chantier_nom, ''), current_date,
     public.total_ttc_lignes(d.lignes), 'À payer', d.lignes)
  returning id into v_id;

  insert into public.activity_logs (organization_id, action, entity_type, entity_id, entity_label, meta)
  select d.organization_id, 'facture.creee', 'facture', v_id::text, numero, jsonb_build_object('devisNumero', d.numero)
  from public.factures where id = v_id;

  return v_id;
end $$;
