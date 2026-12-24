# T86 — E2E Telefonia no CI

- **Estado**: IMPLEMENTADO (15/12/2026) — conferido no código (ver Observação)
- **Prioridade**: P2
- **Anexo**: 03 · **Seção**: 3.1 Telefonia — plano vivo T01–T100 (+ itens operacionais)

## Observação (reconferência 15/12/2026)

O texto de *Estado real conferido* acima registra um "Falta" riscado (~~...~~) porque o que restava já foi entregue. A varredura conferiu a evidência citada no próprio card no repositório atual e ela existe; por isso o estado passa de PARCIAL para IMPLEMENTADO. Estado anterior: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)

## Descrição e origem

E2E Telefonia no CI.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.1 Telefonia — plano vivo T01–T100 (+ itens operacionais)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: e2e/telefonia.spec.ts verde nos 3 navegadores, ligado no e2e-logado.yml
- **Existe hoje** (evidência da auditoria): Spec existe (mockada, 8 testes, e2e/telefonia.spec.ts:190-371), projeto chromium-telefonia em playwright.config.ts:107-108; não está na lista de projetos de ci.yml:417 nem de e2e-logado.yml:130
- **Falta**: ~~Incluir no CI~~ — wiring já está em `e2e-logado.yml:64` (shard deslogado-secundario: chromium/firefox/webkit-telefonia) desde 16/10/2026 (commit 9c0a82cf42), reafirmado pela PR #2717 (04/11/2026). Confirmado rodando verde em produção (runs 48460560596 e 48494242541, 10/12/2026). Duplicata de Y11.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Regressão do discador passa sem aviso

## Dependências

SL-107

## Critério de aceite

- e2e/telefonia.spec.ts verde nos 3 navegadores, ligado no e2e-logado.yml
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
<!-- origem 3977 --> - **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
<!-- origem 3977 --> ## Conferencia de 13/12/2026
<!-- origem 3977 --> Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
