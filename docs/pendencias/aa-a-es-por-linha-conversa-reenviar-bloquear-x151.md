# X151 — Ações por linha: conversa, reenviar, bloquear

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR <a abrir>
  - Reenviar (`retry_talkx_recipients`) e Bloquear (`talkx_block_recipient`) já existiam por linha em `src/components/talkx/tracking/TalkXRecipientRowActions.tsx`, ligados em `TalkXLiveMonitor.tsx`.
  - Corrigido "Abrir conversa": só disparava o evento `open-contact-chat` e, dentro do Talk X, a tela não mudava. Agora usa `openContactChat` (`src/lib/openContactChat.ts`), que leva ao inbox e reentrega o contato até a view montar.
  - Fora: ao voltar do inbox, o monitor do Talk X remonta e perde o filtro local (comportamento igual ao de Suppression/Multiplix). Não verificado em navegador com dado real.
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)

## Descrição e origem

Ações por linha: conversa, reenviar, bloquear.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Botões por destinatário
- **Existe hoje** (evidência da auditoria): retry_talkx_recipients (X031) existe sem botão
- **Falta**: Ligar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Operador não consegue reenviar falhas

## Dependências

X031

## Critério de aceite

- Botões por destinatário
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR <a abrir>
