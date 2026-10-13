Especialista: iris

## O que mudou e por quê
- `src/lib/cnpjUtils.ts` (novo): porta o validador de CNPJ por dígito verificador da V3 (`isValidCnpj`), que aceita o
  número com ou sem máscara (a normalização de máscara/dígitos é o `replace(/\D/g,'')` interno) e recusa sequências
  repetidas que passariam no cálculo. A V2 não tinha validador nenhum.
- `src/components/crm360/CompanyFormDialog.tsx`: o submit passa a barrar CNPJ informado com dígito verificador inválido
  com o toast 'CNPJ inválido — confira os dígitos verificadores.' (mesma mensagem da V3). O campo continua opcional
  (vazio grava `cnpj: null`). Enquanto digita, mostra o aviso em texto com `aria-invalid`/`aria-describedby`, sem
  bloquear a digitação nem o submit (o gate é no submit).
- `src/components/crm360/CRM360StatsCards.tsx`: cada cartão passa a mostrar '—' (mesmo cinza do texto secundário, com
  `title="Métrica indisponível neste ambiente"`) quando `isError` ou quando não há `meta` — o que cobre consulta com
  erro, tabela ausente e integração desligada. Contagem real, inclusive zero real do banco, continua sendo exibida
  como número; acaba o '0' falso.

## Prova
- verde depois: `npx vitest run src/lib/__tests__/cnpjUtils.test.ts src/components/crm360/__tests__/CompanyFormDialog.cnpj.test.tsx src/components/crm360/__tests__/CRM360StatsCards.disponibilidade.test.tsx`
  → `Test Files 3 passed (3); Tests 12 passed (12)`.
- vermelho antes (mesmos testes contra o código ANTERIOR, restaurado depois): `Test Files 2 failed (2); Tests 3 failed | 5 passed (8)`
  — falharam: CNPJ inválido que gravava, aviso de digitação inexistente e o cartão mostrando '0' em erro (esperado '—').
- `src/lib/__tests__/cnpjUtils.test.ts`: copiado da V3 (válidos com/sem máscara, dígito incorreto, sequências
  repetidas, tamanho/vazio).
- `CompanyFormDialog.cnpj.test.tsx`: renderiza o componente REAL e caminha form → useExternalMutation →
  callCRMIntegration → supabase.functions.invoke (só o cliente Supabase e o toast dublados). Cobre inválido barrado
  sem chamar o gateway, válido com máscara, válido sem máscara, vazio (opcional) e o aviso de digitação.
- `CRM360StatsCards.disponibilidade.test.tsx`: renderiza o componente REAL com o gate da integração ligado (só o
  cliente Supabase e `useCRMIntegrationEnabled` dublados). Cobre sucesso com contagem real, zero real e erro → 6
  cartões com '—' + tooltip e nenhum '0'.

## O que NÃO fiz e por quê
- Não criei máscara automática no input nem alterei o valor gravado (`cnpj` continua gravado como digitado, igual à
  V3): o cartão pede validação e normalização na validação. Mudar o formato gravado seria regra a mais do que o título.
- Não acrescentei `meta.unavailable` (a V3 usa um sinal de indisponibilidade que a V2 não tem): o cartão pediu
  `isError`/sem `meta`, que é o que a fonte de dados da V2 expõe.
