# T06 — Screenshot "antes" + erros de console

- **Estado**: OBSOLETO
- **Prioridade**: P3
- **Anexo**: 03 · **Seção**: 3.1 Telefonia — plano vivo T01–T100 (+ itens operacionais)

## Descrição e origem

Screenshot "antes" + erros de console.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.1 Telefonia — plano vivo T01–T100 (+ itens operacionais)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: 00-before.png + consoleErrors
- **Existe hoje** (evidência da auditoria): Só qa/tel/06/07/08-after.png (git)
- **Falta**: "Antes" é inviável (tela já mudou); registrar como obsoleto
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Nenhum

## Dependências

Nenhuma registrada.

## Critério de aceite

- 00-before.png + consoleErrors
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Registro como obsoleto ? 14/12/2026

O proprio card pedia: "registrar como obsoleto" porque o "antes" era invi?vel (a tela ja
mudou). Feito.

- `qa/tel/` guarda `06/07/08-after.png`; nao existe `00-before.png` e nao ha como
  reproduzi-lo : a UI que serviria de "antes" nao esta mais no codigo.
- O que o card queria provar (0 erros de console na tela de telefonia) esta coberto pelos
  E2E de acessibilidade/console atuais (`e2e/a11y-telefonia.spec.ts`, cards T76/T84).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
