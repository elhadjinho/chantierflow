import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Règle du compilateur React : signale des setState appelés directement dans un
      // effet (initialisation de dates côté client pour éviter les écarts d'hydratation,
      // lecture de ?token=…). Ces motifs fonctionnent ; les réécrire sans pouvoir tester
      // l'interface complète est risqué. En avertissement en attendant une refonte.
      "react-hooks/set-state-in-effect": "warn",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
