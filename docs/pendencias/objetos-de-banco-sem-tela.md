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
| `multiplix_voice_assets`, `multiplix_voice_grants` | 0 | edge `supabase/functions/multiplix-voices/index.ts` inteira (`voices.list` e `assets.sign`), grants por papel/perfil com revogação nas duas pontas, bucket privado `multiplix-voice`, invalidação de ativo (F64/F65) | **nenhuma tela chama a edge**: faltam o cadastro da voz, a concessão/revogação do grant e a escolha da voz no envio. São três telas, não uma |

## Já endereçado nesta varredura

| objeto | situação |
|---|---|
| `external_channel_routing` | tela entregue (rota de canal dos sistemas externos) |
| `reconnection_logs` | tela entregue (quedas e religamentos da conexão) |
| `queue_alert_dismissals` | 0 linhas **porque a feature está quebrada**: `default_profile_id = auth.uid()` com FK para `profiles(id)`, e nenhum dos 11 perfis tem `id = user_id`; toda dispensa viola a FK. Corrigido pelas PRs abertas #4055 (migration + tela) e #3893 (só a migration) |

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

`campaign_ab_variants`, `sicoob_contact_mapping` e `copilot_usage` têm 0 linhas e **nenhuma
edge que as escreva** (confirmado em `supabase/functions/`). O A/B de campanha foi superado
por `talkx_template_variants`, que tem tela. Antes de qualquer tela aqui, a decisão é de
negócio: a feature vai existir ou as tabelas saem.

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
