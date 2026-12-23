# Objetos de banco sem caminho até a tela

- **Estado**: ABERTO
- **Prioridade**: P2
- **Medido em**: 21/12/2026, no banco oficial `tnnnlkbymytvtqngbbqh` (só leitura) e na `main`

## Descrição e origem

Varredura completa de tudo que o app pode ler em `public`: **346 funções** com `EXECUTE`
para `authenticated` e **246 tabelas/views** com `SELECT` para `authenticated`. Cada nome
foi cruzado com quatro caminhos possíveis até a interface:

1. uso literal em `src/`, descartando `__tests__`, `types.ts` e linhas de comentário;
2. leitura por alguma função do banco (`pg_get_functiondef`);
3. leitura por alguma view (`pg_views.definition`);
4. uso por algum trigger vivo (`pg_get_triggerdef`).

O cruzamento por uso literal sozinho é otimista: 3 tabelas que pareciam ter front
(`reminders`, `tarefa_config`, `talkx_engine_health`) só apareciam em teste ou comentário —
o caminho real delas é uma RPC. Por isso a conclusão abaixo usa os quatro critérios juntos.

**Funções**: nenhuma das 346 ficou sem caminho. As 6 sem uso no front se explicam —
`goals_configurations_historico` é trigger; `notify_due_tasks` e `notify_sla_violations`
rodam por cron ativo (`tasks-notify-due`, `sla-escalation-notify`);
`apply_client_wallet` é chamada por edge; `talkx_segment_library_month` é consumida por
`talkx_segment_library_stats`, que já tem tela (`src/components/talkx/TalkXSegments.tsx`);
`tarefas_feriados_do_espelho` vive no vendor imutável.

**Tabelas e views**: 21 ficaram sem nenhum dos quatro caminhos. A lista abaixo separa o que
é lacuna de tela do que não é — porque tabela vazia de feature que ninguém escreve não é
tela faltando, é feature que nunca existiu.

## Lacuna de tela com backend pronto

| objeto | linhas | o que já existe | o que falta |
|---|---|---|---|
| `multiplix_voice_assets`, `multiplix_voice_grants` | 0 | leitura inteira: `voices.list` e `assets.sign` em `supabase/functions/multiplix-voices/index.ts`, grants por papel/perfil, bucket privado `multiplix-voice`, invalidação de ativo (F45) | tela de leitura e prévia **entregue** (`src/components/multiplix/MultiplixVoicesPanel.tsx`, PR #4301) |

### Correção da medição anterior: as outras duas "telas" não são telas

A primeira leitura desta varredura disse que faltavam três telas (cadastro da voz,
concessão do grant e escolha da voz no envio). Conferido arquivo por arquivo, duas delas
não têm backend atrás:

- **Nada no repositório grava `multiplix_voice_assets` nem `multiplix_voice_grants`.** Os
  únicos acessos são de leitura: `supabase/functions/multiplix-send/index.ts:835` (resolve o
  arquivo na hora de enviar) e `supabase/functions/multiplix-voices/index.ts:173` (lista os
  ativos). Em produção as duas tabelas só têm policy de `SELECT` — conferido em
  `pg_policies`. O renderizador do F65 (o que chamaria o provedor de TTS, gravaria o áudio
  no bucket e criaria a linha do ativo) **nunca foi escrito**.
- **O envio de voz, esse sim, está pronto**: o bloco aceita `voice_ai` e `audio_recorded`
  com roteiro, `voice_id` e `personalization_mode`
  (`supabase/functions/multiplix-dispatch/actions/blocks.ts:44-72`) e o remetente resolve o
  ativo do bucket privado (`supabase/functions/multiplix-send/index.ts:825-852`). O front só
  cria bloco de texto: `upsertMultiplixTextBlock` manda `block_type: 'text'` fixo
  (`src/hooks/integrations/useMultiplixReview.ts:277-281`) e a revisão apenas **exibe** o
  rótulo do bloco de voz (`src/components/multiplix/MultiplixReviewPanel.tsx:296`).

Consequência prática: dar ao compositor a opção "bloco de voz" hoje produziria disparo que
**nunca sai** — sem ativo renderizado o item fica em `voicePending` e o envio o trata como
bloco vazio (`supabase/functions/multiplix-send/index.ts:829-858`). Por isso essa tela não
entra antes do renderizador.

**Decisão do dono, com custo:** o renderizador precisa de um provedor de TTS (qual, e quanto
custa por caractere — `multiplix_voice_assets.caracteres` existe justamente para cobrar isso)
e de quem pode cadastrar voz e conceder grant. Enquanto não houver essa definição, o módulo
de voz do Multiplix segue entregando só leitura e prévia.

## Já endereçado nesta varredura

| objeto | situação |
|---|---|
| `external_channel_routing` | tela entregue (rota de canal dos sistemas externos) |
| `reconnection_logs` | tela entregue (quedas e religamentos da conexão) |
| `queue_alert_dismissals` | 0 linhas **porque a feature está quebrada**: `profile_id` tem `default auth.uid()` e FK para `profiles(id)`, e nenhum dos 11 perfis tem `id = user_id`; toda dispensa viola a FK. Três PRs abertas tocam o mesmo fix — ver a medição abaixo |

### `queue_alert_dismissals`: qual das três PRs abertas resolve

Medido em 21/12/2026 no banco oficial (só leitura), **depois** da varredura original:

| fato | valor |
|---|---|
| `profile_id` default hoje | `auth.uid()` (errado) |
| FK | `queue_alert_dismissals_profile_id_fkey -> profiles(id)` |
| perfis com `id = user_id` | **0 de 11** |
| linhas na tabela | 0 |
| trigger de normalização | nenhum |
| `public.current_profile_id()` | **existe** (a migration do fix aplica limpa) |
| migrations aplicadas | só `20261212070000` (a que criou a tabela); o fix `20261213150000` não |

O SQL de `20261213150000_filaper_profile_id_aponta_para_profiles.sql` é **idêntico** nas PRs
#4055 e #3893 — só o comentário de cabeçalho muda. A diferença está no resto do diff:

- **#4055** (`copilot/feat-filaper-dispensa-persistida-resgate-261215-0205`): migration + hook
  `src/hooks/queues/useQueueAlertDismissals.ts` + `QueuesView.tsx` + testes. Estado:
  `CONFLICTING`, CI vermelha.
- **#3893** (`claude/fix-filaper-profile-id-fk-261212-2158`): **só** a migration. Estado:
  `MERGEABLE`, CI vermelha.
- **#4102**: também carrega o hook e o `QueuesView`, junto de outras seis entregas. Estado:
  `CONFLICTING`.

`src/hooks/queues/useQueueAlertDismissals.ts` **não existe na `main`** — o único lugar que cita
a tabela é `src/integrations/supabase/types.ts`. Logo, mergear a #3893 sozinha conserta o banco
e **não muda nada que o usuário veja**: ninguém escreve na tabela. Quem entrega a feature é a
#4055 (ou a #4102), e ambas precisam de rebase e de CI verde antes.


## Não é lacuna de tela

| objeto | linhas | por quê |
|---|---|---|
| `talkx_test_sends` | 0 | o envio de teste tem tela (`src/components/talkx/tracking/TalkXTestSendCard.tsx`); a auditoria é gravada pela edge com `service_role`. Vazia porque ninguém usou ainda |
| `knowledge_base_chunks` | 0 | derivado do RAG; a base tem tela por `knowledge_base_articles` |
| `mfa_sessions` | 0 | o MFA tem tela; a tabela é estado de sessão do fluxo |
| `department_invites` | 0 | legado — o convite vivo é `department_invitations`, com tela |
| `multiplix_audience_members` | 0 | parte da audiência salva, que tem tela (`MultiplixSavedAudiences.tsx`) |
| `contact_identity_map`, `query_telemetry`, `webhook_rate_limits`, `talkx_ai_requests` | 0 | infraestrutura escrita por edge; nada a operar na tela |
| `profiles_public`, `whatsapp_connections_agent`, `whatsapp_connections_public`, `gmail_accounts_safe` | 11, 2, 2, 1 | views "seguras" redundantes: o app lê a tabela ou a RPC equivalente (`get_own_gmail_accounts`, `whatsapp_connections`, `profiles`) |

## Backend que nunca existiu (dar tela seria inventar feature)

Além do renderizador de voz e do cadastro de grant descritos acima,
`campaign_ab_variants` e `sicoob_contact_mapping` têm 0 linhas e **nenhuma edge que as
escreva** (confirmado em `supabase/functions/`). O A/B de campanha foi superado por
`talkx_template_variants`, que tem tela; a integração Sicoob foi desligada pela decisão D2
de 29/09/2026 (migration `20260929380000`), e o próprio comentário da tabela registra isso.
Antes de qualquer tela aqui, a decisão é de negócio: a feature vai existir ou as tabelas saem.

### `copilot_usage` não é lacuna: a medição de custo do copiloto já tem tela

Esta tabela estava listada acima até 21/12/2026, por erro de leitura: ela tem 0 linhas, mas
a função que ela descreve **está entregue e visível**, por outro caminho. Medido em produção
(`tnnnlkbymytvtqngbbqh`) em 21/12/2026:

| o que `copilot_usage` guardaria | onde isso já está | número medido |
|---|---|---|
| `tokens` por chamada | `ai_usage_logs` (`function_name = 'copilot-live'`) | 38.369 chamadas, 32.017.527 tokens (11.194.831 de entrada + 20.822.696 de saída), de 16/11/2026 a 21/12/2026, modelo `deepseek-flash` |
| `estimated_cost_usd` | `ai_model_prices` + RPC `ai_usage_cost_summary` | **US$ 28,35** no período, com tarifa aplicada em 38.369 de 38.369 chamadas (nenhuma sem preço) |
| a tela que mostra os dois | `src/components/admin/AIUsageDashboard.tsx` | lê a tabela em `src/hooks/analytics/useAIUsageDashboard.ts:253` e o custo em `:227` |

O preço do `deepseek-flash` está cadastrado desde 15/09/2026 e sem `valid_to`
(entrada `0.00000030`, saída `0.00000120` USD por token), então a janela inteira de uso do
copiloto tem custo medido, sem buraco. `copilot_usage` é redundante: o que resta nela é uma
policy de INSERT aberta a `authenticated` sem nenhum consumidor — superfície de escrita que
só o dono pode mandar remover, porque `REVOKE`/`DROP` é destrutivo.

## A transcrição de áudio não entra na conta de custo

A mesma RPC que alimenta o painel devolve, no mesmo período, `ai-transcribe-audio` com
**8.259 chamadas e `custo_medido: null`**, `chamadas_com_tarifa: 0`. O motivo vem declarado
pela própria RPC, não inferido aqui:

> `ai_usage_logs` mede tokens; nao existe quantidade em caracteres nem em segundos para multiplicar

São 4.848 chamadas com unidade não medida e 3.418 sem quantidade registrada. A tela é honesta
— mostra essas contagens ao lado do total em vez de somar zero.

**A causa não é a tarifa: a transcrição não funciona.** Medido em 21/12/2026 sobre as mesmas
linhas de `ai_usage_logs`, `function_name = 'ai-transcribe-audio'`:

| provedor | chamadas | sucessos | HTTP | desde | última |
|---|---|---|---|---|---|
| `elevenlabs` (`scribe_v2`, `/v1/speech-to-text`) | 4.843 | **0** | 401 em 4.837 | 14/11/2026 | 19/12/2026 |
| `openrouter` (fallback, `google/gemini-3.8-flash`) | 3.418 | **0** | 401 em 3.418 | 23/11/2026 | 19/12/2026 |

**8.261 tentativas, 0 sucessos.** Não há custo porque não há consumo: as duas rotas são
recusadas por credencial. As duas telas que dependem disso ficam sem resposta — transcrever
o áudio que o cliente mandou (`src/components/inbox/AudioMessagePlayer.tsx`) e o ditado de voz
do copiloto (`src/hooks/copilot/useVoiceDictation.ts`).

A chave da ElevenLabs **não está vazia nem toda inválida**: `elevenlabs-scribe-token` teve
5 sucessos no mesmo período, o último em 04/12/2026. Ou seja, a conta responde para emitir
token de scribe e recusa a chamada direta de speech-to-text — perda de escopo ou mudança de
modelo de acesso do provedor, não chave ausente. A do OpenRouter é recusada em todas as
tentativas. Conserto = credencial de provedor, que por regra só o dono rotaciona.

Isso **já tem tela e já está aparecendo**: `AIProviderCredentialAlert`, montado em
`src/components/settings/SettingsView.tsx:322` (Configurações → Provedores de IA), lista as
chamadas recusadas dos últimos 30 dias filtrando `error_message` por 401/403
(`src/hooks/settings/useAIProviderCredentialAlert.ts:20`). As 8.255 linhas gravam
`error_message = 'elevenlabs_http_401'`, então casam no filtro e a última é de 19/12/2026,
dentro da janela. Não falta UI aqui — falta alguém abrir essa tela.

Para refazer esta medição:

```sql
select jsonb_pretty((public.ai_usage_cost_summary(now() - interval '35 days', now(), 5))::jsonb);
```

## Como refazer a medição

```sql
-- funções que o app pode chamar
select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prokind = 'f'
  and has_function_privilege('authenticated', p.oid, 'EXECUTE')
group by p.proname order by 1;

-- tabelas e views que o app pode ler
select c.relname, c.relkind from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r','v','m','p')
  and has_table_privilege('authenticated', c.oid, 'SELECT') order by 1;
```

Para cada nome, o uso real no front é a ocorrência do literal em `src/` fora de
`__tests__`, de `src/integrations/supabase/types.ts` e de linha de comentário.
