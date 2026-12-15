# GO-04 — Sincronizar histórico da conexão

- **Estado**: ✅ ENTREGUE (conferido no código em 13/12/2026)
- **Estado**: IMPLEMENTADO (reverificado em 15/12/2026)
- **Prioridade**: P2
- **Anexo**: 05 · **Seção**: 3.8 Evolution GO — recursos da v2 sem equivalente na GO e botões que quebram

## Descrição e origem

Sincronizar histórico da conexão.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.8 Evolution GO — recursos da v2 sem equivalente na GO e botões que quebram).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: sync-all-messages → notSupported com HTTP 200 (supabase/functions/_shared/evolution-sync-actions.ts:158, 339-340)
- **Existe hoje** (evidência da auditoria): Sim. "Sincronizar Histórico" (ConnectionCard.tsx:151-153)
- **Falta**: nada no código — o comportamento é o esperado no provedor GO (histórico vem por webhook).
- **Verificado em 13/12/2026**: `src/components/connections/ConnectionsView.tsx` `handleSyncHistory`
  checa `data?.notSupported || data?.success === false` e mostra `toast.warning` explicando que o
  provedor é Evolution GO, em vez do antigo "Sincronização concluída! 0 mensagens"; `historyNotSupported`
  esconde a ação nos cartões. No backend, `goHistoryNotSupported` (`evolution-sync-actions.ts`) devolve
  `{ success: false, notSupported: true, message }` — é o contrato que a UI consome. O raio de impacto
  descrito no card (toast mentindo) não existe mais.
- **Falta**: — (comportamento planejado já em `main`; ver "Conferência de 15/12/2026")
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Conferência de 15/12/2026

- **Estado**: `IMPLEMENTADO` — o botão "Sincronizar Histórico" existe e, no sabor GO, responde
  `notSupported` com HTTP 200 em vez de quebrar.
- `supabase/functions/_shared/evolution-sync-actions.ts:107-115` — `goHistoryNotSupported()`
  devolve `{ success: false, notSupported: true, message }` via `jsonRes` **sem status**, ou
  seja, HTTP 200 (o `jsonResponse` de `_shared/validation.ts:170` tem `status = 200` por
  padrão), com mensagem explicando que o histórico na GO chega por webhook
  (`Message`/`HistorySync`) e que a consulta só existe no sabor `v2`.
- `:119` (`syncMessages`) e `:170` (`syncAllMessages`) chamam essa guarda quando
  `isGoFlavor()` — nenhum `evoFetch` é feito no sabor GO, então não há 404/500 nem retry cego.
- `src/components/connections/ConnectionCard.tsx` mantém o botão (a auditoria já registrava
  "Sincronizar Histórico" em `:151-153`); o card não muda a UI, apenas o comportamento da borda.

## Camadas afetadas

banco, functions, integrações, UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

O toast mostra "Sincronização concluída! 0 mensagens…" (src/components/connections/ConnectionsView.tsx:75) quando nada foi feito

## Dependências

Nenhuma registrada.

## Critério de aceite

- sync-all-messages → notSupported com HTTP 200 (supabase/functions/_shared/evolution-sync-actions.ts:158, 339-340)
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: DIVERGENTE
<!-- origem 3844 --> - **Falta**: —
<!-- origem 3844 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3963 --> - **Estado**: DIVERGENTE
<!-- origem 3963 --> - **Falta**: —
<!-- origem 4034 --> - **Estado**: ✅ ENTREGUE (conferido no código em 13/12/2026)
<!-- origem 4034 --> - **Falta**: nada no código — o comportamento é o esperado no provedor GO (histórico vem por webhook).
<!-- origem 4034 --> - **Verificado em 13/12/2026**: `src/components/connections/ConnectionsView.tsx` `handleSyncHistory`
<!-- origem 4034 -->   checa `data?.notSupported || data?.success === false` e mostra `toast.warning` explicando que o
<!-- origem 4034 -->   provedor é Evolution GO, em vez do antigo "Sincronização concluída! 0 mensagens"; `historyNotSupported`
<!-- origem 4034 -->   esconde a ação nos cartões. No backend, `goHistoryNotSupported` (`evolution-sync-actions.ts`) devolve
<!-- origem 4034 -->   `{ success: false, notSupported: true, message }` — é o contrato que a UI consome. O raio de impacto
<!-- origem 4034 -->   descrito no card (toast mentindo) não existe mais.
