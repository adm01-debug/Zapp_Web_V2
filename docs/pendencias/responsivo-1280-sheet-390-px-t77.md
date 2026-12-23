# T77 — Responsivo (<1280 Sheet, 390 px)

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3517
  - Abaixo de 1280px o detalhe da ligação abre num Sheet (`TelefoniaView.tsx`); fechar pelo botão, Esc ou clique fora limpa o `?call`. O slot empilhado fica com o discador/ligação ativa. A partir de 1280px nada muda.
  - Abaixo de 640px o histórico vira lista de `CallRowMobile` (seleção, Esc e setas como na tabela). Hook novo `src/hooks/ui/useMediaQuery.ts`. KPIs em 2 colunas já existiam (`CallsKpiGrid.tsx`).
  - Provas: `TelefoniaView.responsivo.test.tsx`, `CallRowMobile.test.tsx` (com axe) e `useMediaQuery.test.ts`. Fora: conferência visual em navegador e E2E em viewport estreito — NÃO VERIFICADO.
- **Prioridade**: P2
- **Anexo**: 03 · **Seção**: 3.1 Telefonia — plano vivo T01–T100 (+ itens operacionais)

## Descrição e origem

Responsivo (<1280 Sheet, 390 px).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.1 Telefonia — plano vivo T01–T100 (+ itens operacionais)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Painel vira Sheet, CallRowMobile, KPIs 2 col
- **Existe hoje** (evidência da auditoria): Nada (grep Sheet|CallRowMobile src/components/calls vazio)
- **Falta**: Implementar layouts
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Telefonia ruim em notebook pequeno/celular

## Dependências

SL-106

## Critério de aceite

- Painel vira Sheet, CallRowMobile, KPIs 2 col
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026
Censo automatico do ledger contra a `main`: a PR citada no estado (#3517) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3517
<!-- origem 4062 -->   - Abaixo de 1280px o detalhe da ligação abre num Sheet (`TelefoniaView.tsx`); fechar pelo botão, Esc ou clique fora limpa o `écall`. O slot empilhado fica com o discador/ligação ativa. A partir de 1280px nada muda.
