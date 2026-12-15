# SV-001 — Rótulo "Compras concluídas"

- **Estado**: ✅ IMPLEMENTADO (13/12/2026)
- **Prioridade**: P3
- **Anexo**: 04 · **Seção**: 3.4 SalesView + Journey 50 (02/10)

## Descrição e origem

Rótulo "Compras concluídas".

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.4 SalesView + Journey 50 (02/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Tile diz o universo
- **Existe hoje** (evidência da auditoria): CommercialSummaryStrip.tsx:32 ainda "Compras (n)"; nota de escopo em :37
- **Falta**: Trocar rótulo
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Vendedor pode achar que compra pendente sumiu

## Dependências

Nenhuma registrada.

## Critério de aceite

- Tile diz o universo
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferência de 13/12/2026 — fechado

- `git grep -n "Compras" origin/main -- src/components/inbox/tabs/CommercialSummaryStrip.tsx` → **zero ocorrências**. O arquivo hoje tem 37 linhas e dois tiles: **"Propostas"** e **"Em aberto"** (linhas 33-34); não existe mais tile de compras.
- O módulo de compras/pedidos saiu da aba inteira: `git grep -n "Compras\|Pedidos" origin/main -- src/components/inbox/tabs/SalesViewTab.tsx` → **zero**.
- **Prova em teste**: `src/components/inbox/tabs/__tests__/SalesViewTab.test.tsx:57-69` (caso "estado vazio…") faz `expect(screen.queryByText(/compras/i)).not.toBeInTheDocument()` e `:82-88` (caso "nunca renderiza o texto Pedidos") faz o mesmo para `/pedidos?/i`. Se alguém reintroduzir o rótulo, o teste reprova.
- Mesmo achado para `SV-001`: mesmo arquivo, mesma prova.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: PARCIAL
