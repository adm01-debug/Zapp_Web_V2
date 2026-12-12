# C-17 — Documentação dentro do app

- **Estado**: IMPLEMENTADO (01/12/2026) — PR 3520
  - "Carrinho de compras" e "Hook do carrinho" saíram do catálogo (`featuresSectionsData.ts`, seção 13): não existem no app.
  - Mantidos por existirem: CSAT 1-5 (`useCSAT.ts`) e "Agendar mensagem" — cron `dispatch-scheduled-messages` ativo em produção (SELECT em `cron.job`, 01/12/2026).
  - Fora: o envio automático da pesquisa CSAT ao cliente não tem emissor (nenhuma edge chama `claim_due_csat_surveys`); o catálogo não anuncia esse envio, então não foi mexido.
- **Prioridade**: P2
- **Anexo**: 08 · **Seção**: 5. Achados fora dos planos (varredura de código)

## Descrição e origem

Documentação dentro do app.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (5. Achados fora dos planos (varredura de código)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: —
- **Existe hoje** (evidência da auditoria): Ver divergência 18 (featuresSectionsData.ts:143-155,220,382-399)
- **Falta**: gates por estado real (já existe o padrão para push)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Usuário/gestor acredita em funcionalidade inexistente

## Dependências

Nenhuma registrada.

## Critério de aceite

- —
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).