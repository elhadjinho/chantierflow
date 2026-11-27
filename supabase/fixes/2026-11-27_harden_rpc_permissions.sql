-- ChantierFlow — durcissement des permissions RPC
-- À exécuter dans Supabase SQL Editor après sauvegarde.
-- Ce script ne touche pas à signer_devis : la signature publique par jeton doit rester accessible.
-- Il conserve les droits authenticated sur les RPC métier.

BEGIN;

-- Les RPC métier exigent une session authentifiée et contrôlent ensuite l'appartenance/les rôles.
REVOKE EXECUTE ON FUNCTION public.accepter_invitation(text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.changer_statut_devis(uuid, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.create_organization(text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.creer_acompte(uuid, text, text, numeric, numeric, numeric, date) FROM anon;
REVOKE EXECUTE ON FUNCTION public.enregistrer_mouvement_stock(uuid, text, numeric, date, uuid, text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.enregistrer_paiement(uuid, numeric, date, text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.inviter_membre(uuid, text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.next_document_number(uuid, text) FROM anon;

-- Ces helpers sont destinés aux politiques RLS et aux RPC authentifiées.
REVOKE EXECUTE ON FUNCTION public.has_org_role(uuid, text[]) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_org_member(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_organization_member(uuid) FROM anon;

-- Les fonctions de trigger ne sont pas des RPC applicatives.
-- PostgreSQL conserve les triggers existants après retrait des droits d'appel directs.
REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.chantierflow_set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.factures_only_statut_updatable() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

COMMIT;

-- Contrôle après exécution : signer_devis doit rester exécutable par anon ;
-- les RPC métier ci-dessus ne doivent plus l'être.
SELECT
  p.proname AS function_name,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_execute
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'accepter_invitation',
    'changer_statut_devis',
    'create_organization',
    'creer_acompte',
    'enregistrer_mouvement_stock',
    'enregistrer_paiement',
    'inviter_membre',
    'next_document_number',
    'has_org_role',
    'is_org_member',
    'is_organization_member',
    'signer_devis',
    'set_updated_at',
    'chantierflow_set_updated_at',
    'factures_only_statut_updatable',
    'handle_new_user'
  )
ORDER BY p.proname;
