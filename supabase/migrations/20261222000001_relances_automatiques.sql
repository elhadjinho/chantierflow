-- =============================================================================
-- ChantierFlow — Relances de paiement automatiques.
-- =============================================================================
-- Ajoute un interrupteur par organisation pour activer l'envoi automatique
-- (via un job planifié) des relances de factures en retard, en plus du bouton
-- de relance manuelle déjà existant.
set search_path = public, extensions;

alter table public.organization_settings
  add column relances_auto_activees boolean not null default false;
