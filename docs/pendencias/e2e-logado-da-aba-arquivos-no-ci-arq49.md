# ARQ-49 — E2E logado da aba Arquivos no CI

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 06 · **Seção**: 3.1 Arquivos — redesign 50 etapas (01/10) e "Próximos passos"

## Descrição e origem

E2E logado da aba Arquivos no CI.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.1 Arquivos — redesign 50 etapas (01/10) e "Próximos passos").

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Spec no e2e-logado.yml com contato E2E seedado
- **Existe hoje** (evidência da auditoria): e2e/files-tab.spec.ts:113-120 test.skip(!CONJUNTO_LOCAL) — só roda com banco local; fixture de produção (migration 20261003182707) não é usada
- **Falta**: ~~Decidir: prova local obrigatória no portão (zapp-verify) ou job dedicado~~ — já roda hoje: `e2e/files-tab.spec.ts` tem uma 2ª suíte ("prova local autenticada", gate `CONJUNTO_LOCAL`) que fica sempre `true` no backend descartável do e2e-isolated (`scripts/e2e-isolated/stack.mjs` seta as envs sem condição); os 3 shards `authenticated-N-of-3` de `.github/workflows/e2e-logado.yml` semeiam o fixture e rodam a spec dentro do projeto `chromium-authenticated`. Confirmado em produção: run do workflow "E2E logado" (main, 09/12/2026, conclusion=success) com artefato do shard 2 cobrindo a aba Arquivos.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Regressão na aba pode passar no CI sem alarme

## Dependências

e2e-logado da main cancela 96,8% (PENDENCIAS_DO_DONO_2026-10-08.md:31)

## Critério de aceite

- Spec no e2e-logado.yml com contato E2E seedado
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
