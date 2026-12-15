# S46 — Lição no CLAUDE.md

- **Estado**: ✅ IMPLEMENTADO (13/12/2026)
- **Prioridade**: P3
- **Anexo**: 04 · **Seção**: 3.4 SalesView + Journey 50 (02/10)

## Descrição e origem

Lição no CLAUDE.md.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.4 SalesView + Journey 50 (02/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Lição correta
- **Existe hoje** (evidência da auditoria): CLAUDE.md "Lição de UI (2026-10-02)" diz "sem série histórica — não reintroduzir %", mas #1640 já usa % real
- **Falta**: Atualizar texto — ~~fechado~~

## Conferido em 13/12/2026 (main)

A lição existe hoje em `docs/agentes/regras-dominio.md:44` e **já traz a condição que faltava**: "Estatísticas de contato não têm série histórica → não reintroduzir % de variação **sem query real**". O texto original proibia % incondicionalmente; o vigente permite quando há query real — que é o caso do #1640 (`4ff779380437`, "estatísticas com variação real").

O `CLAUDE.md` deixou de ser o dono desse texto: virou ponteiro `@AGENTS.md` no commit `effd6b0bb987` (07/11/2026, #2762, "instruções enxutas para agentes"), que reduziu o arquivo de 380 para 1 linha. Não há mais nenhuma ocorrência da lição "sem série histórica → não reintroduzir %" no `CLAUDE.md`, e a versão vigente do texto não engana agente nenhum.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Agentes podem remover % legítimo

## Dependências

Joaquim (arquivo protegido)

## Critério de aceite

- Lição correta
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3844 --> - **Falta**: Atualizar texto
