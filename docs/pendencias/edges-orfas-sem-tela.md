# Edges órfãs: quais são lacuna de tela e quais não são

- **Estado**: ABERTO
- **Prioridade**: P2
- **Medido em**: 21/12/2026, na `main` e no banco oficial `tnnnlkbymytvtqngbbqh` (só leitura)

## Por que esta ficha existe

O `ESTADO.md` lista as edges que existem em `supabase/functions/` e que nenhum ponto do
repositório dispara, com o aviso honesto de que "não comprovada no repositório" não quer dizer
"morta". O que a lista **não** diz é qual delas é lacuna de tela, qual é infraestrutura que não
tem tela nenhuma a ter, e qual já está sendo resolvida por PR aberta. Esta ficha responde isso,
para que a próxima varredura não refaça o trabalho.

Cada edge foi lida inteira, com o `index.ts` e o que ele importa. Toda afirmação aqui tem
`arquivo:linha`.

## Veredito

| edge | veredito | por quê |
|---|---|---|
| `voice-copilot-action` | **lacuna real, já endereçada** | 10 ações de leitura/escrita no banco do próprio Zapp (`index.ts:136,155,204,225,238,271,341,378,393,401`), sem provedor externo, sem segredo novo e sem DDL. A PR aberta **#4262** já a liga ao copiloto de voz (`src/hooks/voice/acaoDeEscritaDeVoz.ts:115` e `src/hooks/voice/consultaDeConversa.ts:114` chamam `/functions/v1/voice-copilot-action`). Estado da PR: `dirty` — precisa de rebase |
| `copilot-live` | caminho duplicado e pago | o copiloto ao vivo em produção **não** passa por esta edge: o gatilho `trg_copilot_tick_on_contact_message` enfileira `ai_jobs` do kind `copilot.tick`, consumido pelo worker (`supabase/functions/_shared/copilot-tick.ts:4,25`), onde `copilot-live` é só o rótulo de função para orçamento (`copilot-tick.ts:26`). Ligar uma tela nesta edge criaria um segundo caminho pago de sugestão sobre a mesma conversa |
| `send-email` | superada | o convite real passa por `invite-user` (`src/components/agents/InviteAgentDialog.tsx:49`); o template desta edge não manda link nem token. `docs/prod-readiness.md:250` recomenda remover. Apagar edge em produção é destrutivo — decisão do dono |
| `elevenlabs-agent-token` | precisa do dono | exige `ELEVENLABS_AGENT_ID` (`index.ts:38`, `requireEnv` — falha antes de chamar a ElevenLabs), que não aparece em nenhum workflow nem doc de segredo vivo, **e** um agente ConvAI configurado no painel da ElevenLabs, com custo por minuto de conversa |
| `external-db-bridge` | **aponta para um banco que não é este** | ver abaixo |
| `talkx-scheduler` | não é de tela | tick de um minuto do motor do Talk X; dispara `talkx-send` por cron, segredo do cron vem do Vault por RPC |
| `talkx-storage-purge` | não é de tela | drena `talkx_storage_purge_queue` apagando objeto órfão do bucket; consumidora do expurgo LGPD |
| `talkx-data-jobs` | não é de tela | projeta atributos do CRM externo em `talkx_contact_attributes` por cron |
| `send-rate-limit-alert` | não é de tela | grava bloqueio em `blocked_ips` e alerta admins; exige `INTERNAL_ALERT_SECRET` (`index.ts:62`), fail-closed |

## `external-db-bridge`: a allowlist inteira aponta para fora do banco oficial

A edge monta o cliente com `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` (`index.ts:158-159`),
ou seja, o **próprio** projeto, apesar do nome "external". A allowlist dela é
(`supabase/functions/external-db-bridge/index.ts:8-20`):

- tabelas: `evolution_contacts`, `evolution_messages`, `evolution_chats`, `clientes`, `promogifts_catalog`;
- RPCs: `search_external_contacts`, `get_external_message_count`.

Conferido ao vivo em `tnnnlkbymytvtqngbbqh` (`pg_class` e `pg_proc` do schema `public`):
**nenhuma das 5 tabelas e nenhuma das 2 RPCs existe**. Os nomes são do Evolution / AtomicaBR,
não deste banco. Logo a edge, hoje, só pode devolver erro — e ela roda com `service_role` para
quem é admin ou supervisor (`index.ts:181`). Não é lacuna de tela: é decisão do dono entre
apontar a ponte para o projeto certo ou remover a edge.

## O que isso fecha

Das 9 edges órfãs lidas, **nenhuma** é tela que falte escrever agora: uma já está em PR aberta
(#4262), quatro são cron/infraestrutura, duas são caminho duplicado ou superado, uma precisa de
provedor e segredo, e uma aponta para um banco que não é este.

## Como refazer a medição

Para cada nome da lista de órfãs do `ESTADO.md`: ler `supabase/functions/<nome>/index.ts`
inteiro, anotar as ações que ela expõe e os `Deno.env.get` que ela lê, confirmar que o literal
não aparece em `src/` fora de `__tests__` e de comentário, e então classificar em (a) consumidor
natural é pessoa na tela, (b) cron/webhook/outra edge, (c) depende de provedor, segredo ou DDL
que não existe.
