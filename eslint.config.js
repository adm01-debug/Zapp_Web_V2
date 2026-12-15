import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import noSecretCompare from "./scripts/eslint/no-secret-compare.js";

export default tseslint.config(
  // .claude/worktrees/: checkouts efêmeros do Agent tool (isolation: worktree) — são
  // criados/destruídos em paralelo por agentes em background; sem este ignore o lint do
  // pre-push varre esses diretórios e quebra com ENOENT quando um worktree é desmontado
  // no meio do scan (achado 2026-09-26, sessão de auditoria de 5 agentes).
  {
    // `analise-prs/` e arquivo morto: copias byte-exatas de trabalho de outros
    // agentes, gravadas pelo OID do blob original para que nenhuma branch feche
    // com perda. Nao e codigo em manutencao e nao entra em build, typecheck nem
    // suite -- lintar essas copias so gera divida que ninguem pode corrigir sem
    // alterar os bytes preservados.
    ignores: ["dist", ".claude/worktrees/**", "analise-prs/**"],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "@typescript-eslint/no-unused-vars": "off",
      // Debuggers must never reach first-party production code. Third-party
      // bundles are intentionally outside ESLint's source scope.
      "no-debugger": "error",
      "no-console": ["warn", { allow: ["warn", "error"] }],
    },
  },
  {
    // Camada de apresentacao nao fala com o Supabase direto: acesso a dados vive em
    // hooks/services/lib. Warn (nao error) porque ha ~180 arquivos legados; o
    // lint-ratchet congela esse numero e impede que cresca.
    files: ["src/components/**/*.{ts,tsx}", "src/pages/**/*.{ts,tsx}"],
    ignores: ["**/__tests__/**", "**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "warn",
        {
          patterns: [
            {
              group: ["**/integrations/supabase/client"],
              message: "Componentes e pages nao importam o client do Supabase: mova o acesso a dados para um hook em src/hooks ou um service em src/services.",
            },
          ],
        },
      ],
    },
  },
  {
    // `console` nao tem substituto nesses dois lugares, e trocar as chamadas
    // seria mudanca de codigo sem ganho: `src/lib/logger.ts` E a implementacao
    // do logger (o console e o transporte dele), e as edge functions rodam em
    // Deno, onde nao existe o logger do front — o log da funcao vai para o
    // function_logs do Supabase por console. A regra segue valendo no resto do
    // src/ (nenhum console.log solto em producao: ver lint-ratchet).
    files: ["src/lib/logger.ts", "supabase/functions/**/*.ts"],
    rules: { "no-console": "off" },
  },
  {
    // Z012 — timing-safe: === / !== direto em variável de credencial é bug de segurança.
    // Aplica em todo o TS do projeto (front + edge functions).
    files: ["**/*.{ts,tsx}", "supabase/functions/**/*.ts"],
    ignores: ["**/*.test.{ts,tsx}", "**/__tests__/**"],
    plugins: { local: { rules: { "no-secret-compare": noSecretCompare } } },
    rules: { "local/no-secret-compare": "error" },
  },
<<<<<<< HEAD
=======
  {
    // Vendor do kit de tarefas: supabase/functions/_shared/promo-tarefas/ e copia
    // byte-a-byte do pacote publicado (adm01-debug/promo-tarefas). A fonte da verdade e
    // o repo do kit e scripts/check-promo-tarefas.mjs reprova edicao local, entao lint
    // daqui viraria divida que ninguem pode corrigir sem quebrar o vendor. Mesmo
    // criterio que ja vale para o src/vendor/. O typecheck continua valendo.
    files: ['supabase/functions/_shared/promo-tarefas/**/*.ts'],
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
  {
    // Componentes do vendor do kit em src/vendor/promo-tarefas/: copia byte-a-byte do
    // pacote publicado, entao estas duas regras (que dependem do app consumidor, nao do
    // kit) nao podem ser corrigidas sem quebrar o vendor. O typecheck continua valendo.
    files: ['src/vendor/promo-tarefas/**/*.{ts,tsx}'],
    rules: {
      'react-hooks/set-state-in-effect': 'off',
      'react-refresh/only-export-components': 'off',
    },
  },
>>>>>>> 5538c252496 (feat(vendor): completar o vendor do kit 0.19.8 com 32 arquivos de src e as edges tarefas-api/tarefas-inbox)
);
