# "Pode fechar" do cliente -> evento do kit de eventos

- **Estado**: PARCIAL — código pronto e testado; falta o registro do tipo no kit (outro repo).
- **Prioridade**: P2
- **Origem**: TAREFA do coordenador (mural 14/12/2026, linha 110) + K7 do manual; REPROVADO do
  coordenador em 15/12/2026 sobre a primeira versão.

## Regra de negócio

Venda fechada é sempre por e-mail, da conta corporativa do vendedor. WhatsApp não formaliza.
O Zapp detecta "pode fechar" e avisa quem formaliza — **sem criar pedido, sem enviar e-mail, sem
mexer em estágio**. Contrato completo em `docs/integracoes/pode-fechar-formalizacao.md`.

## Por que foi reprovado e o que mudou

A primeira versão (`origin/copilot/feat-pode-fechar-avisa-formalizacao-261215-0035`, tag
`arquivo/2026-12-15/`) fazia `POST` direto no Champions com `x-zapp-secret` e contrato próprio
`venda.pode_fechar.v1`, fora do registro de eventos, e ficava em silêncio quando falhava.

| Ponto do REPROVADO | Como ficou |
| --- | --- |
| Chamada direta fora do kit | Evento do kit: `eventos_publicar` (outbox, assinatura HMAC, idempotência por chave de negócio, backoff, fila de saúde) |
| "Fail-open" silencioso | Trilha `pode_fechar_sinais` com `publicado`/`sem_destino`/`falhou` + `evento_publicacao_falha` + `evento_fila_saude` |
| K7: robô nunca formaliza | O evento só cria tarefa para o vendedor da carteira (Champions); formalização segue por e-mail |
| Detecção por texto sem medida | Regra exata documentada + falso positivo medido em produção: 1/15 = 6,7% |

## O que entrou

- `supabase/functions/_shared/pode-fechar.ts` — `detectarPodeFechar`, `chaveDeNegocio`,
  `montarPublicacao`, `publicarSinalPodeFechar` (nunca lança).
- `supabase/functions/whatsapp-webhook/index.ts` — hook após `ingest_inbound_message` publica o
  evento e grava a trilha, com `EdgeRuntime.waitUntil`.
- `supabase/migrations/20261215021000_promo_eventos.sql` — modelo do kit de eventos (verbatim).
- `supabase/migrations/20261215021100_promo_eventos_despachante_cron.sql` — cron 1/min do
  `eventos-despachante` com guardas de Vault.
- `supabase/migrations/20261215021200_pode_fechar_sinais.sql` — trilha, view dos pendentes, RLS,
  revoke de `anon`/`authenticated`.
- `supabase/functions/eventos-despachante/` + `_shared/promo-tarefas/` — vendorizado do kit
  0.19.5 (`.promo-tarefas.lock`).
- `supabase/config.toml` — `[functions.eventos-despachante] verify_jwt = false`.
- `docs/integracoes/pode-fechar-formalizacao.md` + `docs/DEPLOYMENT.md`.

## Evidência

- `deno test` — `_shared/__tests__/pode-fechar.test.ts` 11/11 e
  `whatsapp-webhook/index.test.ts` 13/13 (casos `(j)` e `(k)` cobrem publicar e não publicar).
- Medição em produção (90 dias, project `tnnnlkbymytvtqngbbqh`): 57.365 mensagens de cliente,
  15 casaram os gatilhos, 1 condicional — 6,7% de falso positivo, tratado pela regra
  `CONDICIONAIS`.

## Limites / próximo passo (outro repo)

Registrar `cliente.sinalizou_fechamento` em `contratos/registro.json` do kit (dono = Champions,
destino = `tarefas-inbox`) e criar o JSON Schema `v1`. Sem isso o publish grava `sem_destino` e a
falha aparece em `evento_fila_saude` — o fato não se perde.