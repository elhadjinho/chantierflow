#!/usr/bin/env bash
# Reconstruit la base sur un PostgreSQL VIERGE puis lance les tests SQL :
#   1. faux schéma Supabase (rôles, auth)      2. baseline = état de la production
#   3. tests « avant » (les défauts existent)  4. migrations suivantes (alignement…)
#   5. tests « après »
# Usage : DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres supabase/tests/run.sh
# ATTENTION : la base visée est vidée (schémas public/auth/tests/extensions recréés).
# Ne jamais la lancer contre un vrai projet Supabase.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${DATABASE_URL:?Définis DATABASE_URL (base de test jetable)}"
PSQL=(psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q)

"${PSQL[@]}" -c "drop schema if exists public cascade; create schema public; drop schema if exists auth cascade; drop schema if exists tests cascade; drop schema if exists extensions cascade;"
"${PSQL[@]}" -f supabase/tests/stub_supabase.sql
"${PSQL[@]}" -f supabase/tests/helpers.sql

migrations=(supabase/migrations/*.sql)
echo "→ ${migrations[0]}"
"${PSQL[@]}" -f "${migrations[0]}"

echo "→ tests avant alignement"
"${PSQL[@]}" -f supabase/tests/pre_alignement_test.sql

for f in "${migrations[@]:1}"; do
  echo "→ $f"
  "${PSQL[@]}" -f "$f"
done

echo "→ tests après alignement"
"${PSQL[@]}" -f supabase/tests/schema_test.sql
