# SL-225 - Camada de serviços

- **Estado**: PARCIAL (migração incremental; ver "Estado medido" abaixo)
- **Prioridade**: P3
- **Anexo**: 07 - **Seção**: 3.7 Segunda leva - CI/DevOps, Performance e seleção infra/segurança (status do TSV é de 07/10; abaixo o estado no código)

## Descrição e origem

Camada de serviços.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.7 Segunda leva - CI/DevOps, Performance e seleção infra/segurança).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: hooks sem Supabase direto
- **Existe hoje** (evidência da auditoria): src/services/.service.ts (12)
- **Falta**: Migrar hooks restantes

### Estado medido em 13/12/2026 (contra a `main`)

| Medida | Hoje | Auditoria (12/10) |
|---|---|---|
| Hooks totais (`src/hooks/**`, sem testes) | 598 | - |
| Hooks importando o client do Supabase direto | **338** | - |
| Hooks usando `supabaseHelpers` | 50 | - |
| Hooks consumindo `@/services/*` | 29 | - |
| Arquivos em `src/services/` | 18 (dos 12 `*.service.ts`) | 12 |

## Por que este card NÃO se fecha nesta rodada

Este card é **dívida de arquitetura**, não trabalho interrompido de outro agente:

1. **Não há entrega parcial parada.** Não existe `src/services/` pela metade, service sem consumidor nem tela esperando a camada. O código funciona com os hooks falando direto com o banco.
2. **O escopo real é reescrever a camada de dados de 338 hooks.** Isso é uma refatoração de sistema (não uma feature), mexe em cache do TanStack Query, `invalidateQueries`, realtime e permissões ao mesmo tempo — exatamente o tipo de "churn" que produz regressão em massa.
3. **Não há critério objetivo de "pronto".** Migrar 338 hooks um por um não tem como ser verificado em um passe; o valor aparece por área.

## Como isso deve ser retomado (proposta registrada)

- **Não** migrar hooks em massa. Migrar **por área**, com o mesmo padrão que já existe em `src/services/inbox.service.ts` e `src/services/contact.service.ts`: extrair a leitura/escrita para um `*.service.ts` com teste próprio (o serviço é onde o teste roda sem React), e o hook passa a ser só a camada de Query.
- Ordem sugerida por densidade de hooks com client direto: `integrations` (60), `chat` (37), `system` (23), `inbox` (23), `team-chat` (19).
- Cada área = 1 PR, com o hook antigo preservado até o service ter teste verde. A contagem acima é a métrica de progresso (deve cair monotonicamente).

## Camadas afetadas

UI

## Critério de aceite

- hooks sem Supabase direto - **em aberto**, com métrica medida acima.
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas da main preservadas na consolidacao (resgate 2026-12-19): -->
# SL-225 — Camada de serviços
- **Estado**: PARCIAL
- **Anexo**: 07 · **Seção**: 3.7 Segunda leva — CI/DevOps, Performance e seleção infra/segurança (status do TSV é de 07/10; abaixo o estado no código)
> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.7 Segunda leva — CI/DevOps, Performance e seleção infra/segurança (status do TSV é de 07/10; abaixo o estado no código)).
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
## Regras de negócio aplicáveis
Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
## Raio de impacto
—
## Dependências
Nenhuma registrada.
- hooks sem Supabase direto
