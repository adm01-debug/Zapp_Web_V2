# E98-B — Contraste no inbox (7 achados SERIOUS)

- **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 05 · **Seção**: 3.5 Mapa / Search Box — Finalização (100)

## Descrição e origem

Contraste no inbox (7 achados SERIOUS).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.5 Mapa / Search Box — Finalização (100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Medir com axe
- **Existe hoje** (evidência da auditoria): e2e/a11y-contraste.spec.ts mede só Contatos
- **Falta**: ~~Medir o inbox~~ — `e2e/inbox-contraste.spec.ts` (já existe, roda no projeto `chromium-authenticated` via `e2e-logado.yml`) mede `color-contrast`/`button-name` em `?view=inbox` com axe-core real, 0 violações exigidas. Confirmado verde nos últimos runs de `e2e-logado.yml` em main (10/12/2026). Correção aconteceu entre a auditoria de 28/11 ("NÃO VERIFICÁVEL") e a reverificação de 05/12/2026.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Baixa visão

## Dependências

Nenhuma registrada.

## Critério de aceite

- Medir com axe
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Falta**: ~~Medir o inbox~~ — `e2e/inbox-contraste.spec.ts` (já existe, roda no projeto `chromium-authenticated` via `e2e-logado.yml`) mede `color-contrast`/`button-name` em `éview=inbox` com axe-core real, 0 violações exigidas. Confirmado verde nos últimos runs de `e2e-logado.yml` em main (10/12/2026). Correção aconteceu entre a auditoria de 28/11 ("NÃO VERIFICÁVEL") e a reverificação de 05/12/2026.  <!-- r4062 -->
