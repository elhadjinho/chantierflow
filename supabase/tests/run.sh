#!/usr/bin/env bash
# Rejoue les migrations sur un PostgreSQL VIERGE puis lance les tests SQL.
# Usage : DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres supabase/tests/run.sh
# ATTENTION : la base est vidée (schémas public/auth/tests recréés). Ne jamais viser un vrai projet.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${DATABASE_URL:?Définis DATABASE_URL (base de test jetable)}"
PSQL=(psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q)

"${PSQL[@]}" -c "drop schema if exists public cascade; create schema public; drop schema if exists auth cascade; drop schema if exists tests cascade;"
"${PSQL[@]}" -f supabase/tests/stub_supabase.sql
for f in supabase/migrations/*.sql; do
  echo "→ $f"
  "${PSQL[@]}" -f "$f"
done
"${PSQL[@]}" -f supabase/tests/schema_test.sql
