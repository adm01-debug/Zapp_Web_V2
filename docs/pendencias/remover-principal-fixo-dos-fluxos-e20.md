# E20 — Remover 'PRINCIPAL' fixo dos fluxos

- **Estado**: IMPLEMENTADO · PARCIAL (consumidores migrados; remoção dos secrets globais fica na E21)
- **Prioridade**: P2
- **Anexo**: 05 · **Seção**: 3.7 Multi-conexão Evolution GO (50)

## Descrição e origem

Remover 'PRINCIPAL' fixo dos fluxos.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.7 Multi-conexão Evolution GO (50)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Entregue em 13/12/2026**: os call-sites de `evoFetch` que ainda mandavam só a key
  global (e portanto caiam na instância da credencial padrão) passaram a resolver o
  token da conexão com `resolveInstanceToken` antes da chamada:
  - `_shared/evolution-media.ts` — `persistMediaViaApi` (`/chat/getBase64FromMediaMessage`).
  - `_shared/evolution-webhook-messages.ts` — download de sticker (`handleStickerMedia`).
  - `_shared/evolution-sync-actions.ts` — `fetchEvolutionContacts` (sync-contacts e
    full-sync) e `setupWebhook`/`fullSync` (`/webhook/set`).
  - `evolution-sync/index.ts` — passa o token da conexão ao `setupWebhook`.
  - `recover-message-media/index.ts` — porta `fetchMedia` ganhou `instanceToken`.
  - `recover-corrupted-audios/index.ts` — `getMediaBase64` recebe o token da conexão.
  - `migrate-media-storage/index.ts` — `getBase64Fallback` recebe o token da conexão.
  - `talkx-send/index.ts` — envio de teste (`sendMedia`/`sendWhatsAppAudio`/`sendText`).
  - `webhook-diagnostic/index.ts` — `/instance/connectionState/{instancia}`.
- **Já estavam corretos** (verificados na varredura): `csat-dispatch`, `message-delivery`,
  `evolution-api`, `multiplix-send` (MX07), `talkx-send/process-recipient.ts`,
  `evolution-webhook-messages.ts:552/815/1397`.
- **Rotas de admin** (`/instance/fetchInstances`) seguem com a key global por desenho: a
  GO exige credencial admin para listagem, e a rota não é de instância.
- **Medido em 13/12/2026**: `deno check` OK nos 9 arquivos; `deno test` — 232 asserções da
  suíte `_shared/__tests__/evolution-*`, 36 de mídia (recover-message-media,
  recover-corrupted-audios, media-egress), 8 de `evolution-sync`, 105 de `talkx-send`,
  17 de `webhook-diagnostic`, 6 de `recover-corrupted-audios` — todas verdes.
- **Falta**: remover os secrets globais (`EVOLUTION_INSTANCE_TOKEN` /
  `EVOLUTION_INSTANCE_NAME`) e o fallback de `evolution-send.ts:58-87`. Isso é o escopo
  da **E21**, que depende de medição em produção (qual conexão ainda aparece sem token no
  Vault) — não pode ser feito só pelo código.

## Camadas afetadas

integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0).

## Raio de impacto

Envio/download de mídia, sincronização de contatos, configuração de webhook, envio de
teste do Talk X e diagnóstico de conexão — todos passam a usar a credencial da conexão
correta, em vez da instância padrão.

## Dependências

E16 (✅), E18 (✅), E21 (bloqueada por medição em produção)

## Critério de aceite

- [x] Nenhuma chamada de rota de instância sai sem o token da conexão correspondente.
- [x] `deno check` e as suítes de teste das functions tocadas verdes.
- [ ] Secrets globais removidos (E21).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Estado**: PARCIAL  <!-- main -->
- **Planejado**: —  <!-- main -->
- **Existe hoje** (evidência da auditoria): Fallbacks pelo nome padrão ainda existem (evolution-send.ts:66-68)  <!-- main -->
- **Falta**: Limpeza após E16/E18/E23 (reverificado 10/12/2026 — confirmado PARCIAL: fallback para a instância PRINCIPAL ainda existe em evolution-send.ts:58-87 (comentário no próprio código confirma que é temporário até E21). Dependências E16/E23 já ✅ JÁ PRONTO; E18 (message-delivery) já corrigido (#2496), mas grep em evoFetch( mostra ~11 outros call-sites que ainda não passam instanceToken (webhook-messages, sync-actions, multiplix-send, workers de mídia, diagnostic, health). Decisão do dono: ordem/escopo de migração dos consumidores restantes antes de remover os secrets globais — remover agora sem auditar cada um quebra envios ativos pela conexão PRINCIPAL em produção (mesmo risco que o próprio E21 descreve como BLOCKED_TECHNICAL).)  <!-- main -->
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).  <!-- main -->
- [main] Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
- [main] —
- [main] E16
- —  <!-- main -->
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).  <!-- main -->

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: PARCIAL
<!-- origem 3942 --> - **Planejado**: —
<!-- origem 3942 --> - **Existe hoje** (evidência da auditoria): Fallbacks pelo nome padrão ainda existem (evolution-send.ts:66-68)
<!-- origem 3942 --> - **Falta**: Limpeza após E16/E18/E23 (reverificado 10/12/2026 — confirmado PARCIAL: fallback para a instância PRINCIPAL ainda existe em evolution-send.ts:58-87 (comentário no próprio código confirma que é temporário até E21). Dependências E16/E23 já ✅ JÁ PRONTO; E18 (message-delivery) já corrigido (#2496), mas grep em evoFetch( mostra ~11 outros call-sites que ainda não passam instanceToken (webhook-messages, sync-actions, multiplix-send, workers de mídia, diagnostic, health). Decisão do dono: ordem/escopo de migração dos consumidores restantes antes de remover os secrets globais — remover agora sem auditar cada um quebra envios ativos pela conexão PRINCIPAL em produção (mesmo risco que o próprio E21 descreve como BLOCKED_TECHNICAL).)
<!-- origem 3942 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3942 --> Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
<!-- origem 3942 --> —
<!-- origem 3942 --> E16
<!-- origem 3942 --> - —
<!-- origem 3942 --> - Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
<!-- origem 3970 --> - **Em andamento**: PR #3909 (trata deste item; conferir o estado antes de refazer)
