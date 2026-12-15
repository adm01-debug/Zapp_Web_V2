# IA-074 — Conferir promessas antes de sugerir

<<<<<<< HEAD
- **Estado**: PARCIAL (reverificado 12/12/2026)
=======
- **Estado**: IMPLEMENTADO (12/12/2026 — verificador de promessas ligado na Edge e aviso na inbox)
>>>>>>> af75fe5341e (feat(ia): restaura verificador de promessas do IA-074 (trabalho perdido em branch))
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Conferir promessas antes de sugerir.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Checar estoque/entrega/desconto
- **Existe hoje** (evidência da auditoria): Nada
- **Falta**: Verificador contra fontes
- **Verificação byte-a-byte** (12/12/2026): não havia nenhuma fonte de estoque, prazo
  de entrega ou desconto no sistema. A allowlist do IA-019 (`CONTATO_ALLOWLIST`) só
  autoriza `notes`, `custom_fields`, `birthdate` e `email` para `suggest_reply`, e
  `search_knowledge_base` é texto livre — não serve para confirmar um fato operacional.
  Conclusão: o verificador tem de ser **fail-closed** hoje; fica pronto para quando
  existir fonte autorizada.

## Implementado (12/12/2026)

- `supabase/functions/_shared/ai-verificador-promessas.ts` (novo): `TipoPromessa`
  (`estoque` · `entrega` · `desconto`), `PADROES` de detecção determinística (sem IA),
  `HEDGE` que desarma pergunta/hipótese ("vou ver se consigo"), `FONTES_QUE_CONFIRMAM`
  (vazio hoje), `conferirSugestoes` e `temPromessaNaoConfirmada`.
- `supabase/functions/ai-suggest-reply/index.ts`: confere as 3 sugestões e devolve
  `promises` no corpo, na ordem das sugestões, com `unverified` por sugestão.
- `src/components/inbox/AISuggestions.tsx`: bloco `data-testid="ia074-aviso-promessa"`
  no card da sugestão, listando os tipos não confirmados; resposta antiga sem o campo
  **não** vira "confirmado".
- Testes: `_shared/__tests__/ai-verificador-promessas.test.ts` (7 casos),
  `ai-suggest-reply/index.test.ts` (+2 casos, 24 no total),
  `src/components/inbox/__tests__/AISuggestions.ia074.test.tsx` (3 casos).
- Verificação: `deno test` 31/31 · `vitest run src/components/inbox` 2913/2913 ·
  `tsc -p tsconfig.app.json` limpo.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Sugestão promete o que a empresa não confirmou

## Dependências

IA-081

## Critério de aceite

- Checar estoque/entrega/desconto
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<<<<<<< HEAD
## Reverificação 12/12/2026

A importação de promessas foi entregue por outra rodada (IA-093):

- `src/components/inbox/contact-details/ImportarPromessasBanner.tsx` — banner que oferece a importação ao atendente.
- `src/hooks/crm/useSincronizarPromessas.ts:26` → RPC `sincronizar_promessas_da_memoria`; cada item vira `contact_notes` de categoria `promise`, e a promessa de origem humana nasce `confirmada` enquanto a de IA nasce sem confirmação (`:6-7`).
- Migration `supabase/migrations/20261209031600_ia093_sincronizar_promessas_para_atendente.sql`.

**Falta (escopo real)**: o verificador que confere estoque, prazo e desconto no catálogo *antes* de a IA sugerir a promessa. Hoje a promessa de IA entra no registro sem confirmação e o humano confirma — o que já impede promessa de IA virar fato consumado, mas não impede a sugestão em si.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: NÃO IMPLEMENTADO
<!-- origem 3970 --> - **Em andamento**: PR #3842 (trata deste item; conferir o estado antes de refazer)
=======
## Restaurado em 14/12/2026

O trabalho de 12/12/2026 ficou preso na branch `claude/feat-ia074-verificador-promessas-261212-0355` e nunca chegou à `main` — o card seguia aqui como `NÃO IMPLEMENTADO`. Restaurado byte a byte a partir dessa branch: o `supabase/deployment-manifest.json` regerado deu o mesmo `manifest_sha256` (`ee523cfe80885285c1960b08eaf07f8f26fc4c68fe45bc322fc1af21dd158ac8`) do original, o que prova que os arquivos são idênticos aos de 12/12. Verificado de novo: `deno test` 31/31, `vitest run src/components/inbox/__tests__/AISuggestions` 24/24 (6 arquivos), `tsc --noEmit` sem erro.
>>>>>>> af75fe5341e (feat(ia): restaura verificador de promessas do IA-074 (trabalho perdido em branch))
