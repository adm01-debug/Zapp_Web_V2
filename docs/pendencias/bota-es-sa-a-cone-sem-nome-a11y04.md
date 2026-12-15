# A11Y-04 — Botões só ícone sem nome

- **Estado**: ENTREGUE — ✅ JÁ PRONTO (28/11/2026)
- **Prioridade**: P1
- **Evidência (28/11/2026)**: `SentimentAlertsDashboard.tsx:28` ganhou `aria-label="Atualizar dados"`.

- **Anexo**: 02 · **Seção**: 3.8 Resíduos/débitos do Dashboard e auditoria A11Y

## Descrição e origem

Botões só ícone sem nome.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.8 Resíduos/débitos do Dashboard e auditoria A11Y).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Nome acessível
- **Existe hoje** (evidência da auditoria): SentimentAlertsDashboard.tsx:29
- **Falta**: Rótulos
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Nome acessível
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

`src/components/dashboard/SentimentAlertsDashboard.tsx`: o botao de atualizar tem `aria-label="Atualizar dados"` na `main`.

Auditoria de 12/10/2026 desatualizada; conferencia no codigo da `main` em 13/12/2026. Nenhuma linha alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ JÁ PRONTO (28/11/2026)
