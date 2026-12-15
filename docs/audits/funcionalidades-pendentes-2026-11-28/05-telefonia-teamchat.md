# Telefonia (VoIP, gravações, ligações WhatsApp, voz) + Team Chat — revalidação 28/11/2026

Fontes lidas:
- `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (base; §3 tem 95 linhas de pendência, §2 placar de 9 planos)
- `docs/design/PLANO_TELEFONIA_FINALIZACAO_100_ETAPAS_2026-09-29.md` (T01–T100; hoje 78 caixas `[x]`, só T92 foi marcado depois de 12/10)
- `docs/plans/PLANO_TELEFONIA_FINALIZACAO_100_ETAPAS_2026-09-29.md` (cópia desatualizada do mesmo plano, 100 — não somada)
- `docs/design/PLANO_MELHORIAS_TELEFONIA_100_ETAPAS.md` + `docs/design/TELEFONIA_STATUS.md` (v1.0, 100 — substituídos pelo T01–T100)
- `docs/audits/ZAPP_WEB_V2_TELEFONIA_AUDITORIA_E_60_MELHORIAS.md` (TEL-001–060; 6 sem dono no plano vivo)
- `docs/design/ANALISE_LIGACOES_WHATSAPP_2026-10-07.md` (caminhos A/B/B'/C) + `docs/adr/ADR-008-motor-de-chamadas-whatsapp.md`
- `docs/plans/PLANO_LIGACOES_WHATSAPP_MEOWCALLER_100_ETAPAS_2026-10-07.md` (E001–E100; 4 marcadas "✅ feito" em 16/10)
- `docs/telefonia/{CAPACIDADES,CONTRATO,HOMOLOGACAO}.md`
- `docs/plans/SEGUNDA_LEVA_CARTOES_2026-10-08.tsv` (23 cartões Telefonia, 6 Team Chat, 4 voz)
- `docs/audits/PLANO_TEAM_CHAT_FINALIZACAO_100_ETAPAS_2026-09-29.md` (F01–F100, 0 caixas marcadas)
- `docs/team-chat/PLANO_IMPLEMENTACAO_TEAM_CHAT_100.md` (TC-01–TC-100, 0 marcadas; estado derivado do F por `docs/reconciliation/evidence/team_chat_f_tc_crosswalk.json`)
- `docs/audits/PLANO_TEAM_CHAT_REMEDIACAO_100_ETAPAS_2026-09-28.md`, `PLANO_TEAM_CHAT_V3_PARITY_100_ETAPAS_2026-09-27.md`, `docs/team-chat/AUDITORIA_TEAM_CHAT_2026-09-29.md` (substituídos/histórico)
- `docs/pendencias/*.md` do anexo 03 (101 arquivos; **nenhum** atualizado desde 20/11 — vários já fechados no código continuam "NÃO IMPLEMENTADO")
- Código: `src/components/{calls,team-chat}`, `src/hooks/{calls,team-chat,communication,chat}`, `src/lib/calls`, `src/providers/CallSessionProvider.tsx`, `src/components/layout/{Sidebar,AppShell}.tsx`, `src/pages/Index.tsx`, `supabase/functions/{get-sip-password,sync-call-records,get-call-recording,_shared/*}`, 31 migrations de team chat/telefonia criadas após 12/10, `e2e/{telefonia,team-chat}.spec.ts`, `playwright.config.ts`, workflows.
- Banco ao vivo (só leitura, via snapshot gerado): `docs/contexto/supabase/{functions,indexes,policies,stats,cron}.md` (coleta 25/11 10:53Z), `scripts/db-audit/pg-cron-jobs-baseline.json`, `inventario/estado/edges.json` (14/11).

Observação de método: o histórico git local começa em `233ec85e` (12/10). "Fechado desde 11/10" = ausente/errado no anexo de 11/10 e presente hoje; a maior parte entrou no lote `025d0258`/`9c0a82cf` ("lote 880 cartões", 16/10).

## Placar
| Plano/fonte | Itens | Concluído | Parcial | Não impl. | Bloqueado | Não verif. | Cancelado |
|---|---|---|---|---|---|---|---|
| Telefonia T01–T100 (plano vivo) | 100 | 81 | 5 | 7 | 4 | 3 | 0 |
| Telefonia — extras fora do T01–T100 (OP-01, OP-02, SL-018, SL-246, TEL-047/048/049/050/051/058) | 10 | 1 | 0 | 7 | 2 | 0 | 0 |
| Telefonia v1.0 (`PLANO_MELHORIAS…` + `TELEFONIA_STATUS`) | 100 | — | — | — | — | — | 100 (substituído pelo T01–T100) |
| Cartões 2ª leva — Telefonia (SL-002…SL-251) | 23 | 11 | 4 | 6 | 1 | 1 | 0 |
| Ligações WhatsApp `meowcaller` E001–E100 | 100 | 4 | 6 | 0 | 90 | 0 | 0 |
| Ligações WhatsApp — pedido do dono (WA-00, WA-A) | 2 | 0 | 0 | 1 | 1 | 0 | 0 |
| Voz IA Bloco 13 (IA-121–130) | 10 | 1 | 4 | 1 | 0 | 4 | 0 |
| Team Chat F01–F100 (ledger de fato) | 100 | 44 (22 não revalidados, já concluídos em 11/10) | 29 | 23 | 2 | 2 | 0 |
| Team Chat TC-01–TC-100 (derivado do F pelo crosswalk; **não somado**) | 100 | 38 | 38 | 17 | 5 | 1 | 1 (TC-13) |
| Cartões 2ª leva — Team Chat (SL-016/043/072/081/082/084) | 6 | 3 | 3 | 0 | 0 | 0 | 0 |
| Team Chat — achados fora do plano (A2, B8) | 2 | 1 | 0 | 1 | 0 | 0 | 0 |
| Team Chat Remediação 28/09 + Paridade V3 27/09 | 200 | — | — | — | — | — | 200 (substituídos) |
| **Total (sem TC e sem planos substituídos)** | **353** | **146** | **51** | **46** | **100** | **10** | **0** |

Cartões 2ª leva repetem T/F (mesmo trabalho, outra numeração); o total os inclui porque são a fonte que os agentes usam.

Respostas diretas pedidas:
- **Ligação WhatsApp com áudio existe? NÃO.** `WhatsAppCallAdapter.dial` ainda lança `NotSupportedError` (`src/lib/calls/WhatsAppCallAdapter.ts:63-69`); o provider disca sempre `channel:'voip'` (`src/providers/CallSessionProvider.tsx:405,520,531`). O que entrou: só o contrato do motor (`src/lib/calls/WhatsAppCallEngine.ts:56`, `MediaTransport.ts:67`, "nenhuma implementação real", `WhatsAppCallEngine.ts:13-14`) e o ADR-008 (status "Proposto"). Nenhum código de Meta Calling API (grep `calling` em `supabase/functions` só acha texto em `bitrix-api`/IA).
- **Gravação de ligação tem fonte/cron? NÃO.** `sync-call-records` aparece em `sem_chamador_no_repo` (`inventario/estado/edges.json:1`, 14/11), não há job dele no `scripts/db-audit/pg-cron-jobs-baseline.json` (28 jobs, nenhum de gravação) e a flag do front segue `SERVICO_DE_GRAVACAO_ATIVO = true` (`src/hooks/calls/useCallRecording.ts:13`) sem dado. Produção tem ~20 linhas em `calls` (`docs/contexto/supabase/stats.md:52`) — praticamente o mesmo que em 12/10 (22): a Telefonia não é usada.
- **Team Chat:** "lido" FUNCIONA (view `team_message_read_state`, `src/hooks/team-chat/useTeamReadState.ts:78` + `useTeamMessages.ts:93`); busca no servidor FUNCIONA (`src/components/team-chat/useTeamChatPanel.ts:288`); gestão de departamento e aceitar convite seguem INALCANÇÁVEIS; fixar/arquivar DESABILITADOS; renomear/sair/transferir propriedade SEM TELA; transferir de departamento FUNCIONA para admin/supervisor.

## Pendências (não implementadas ou parciais, bloqueadas, não verificáveis)

### Telefonia — plano vivo T01–T100 e itens operacionais
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| OP-01 (T15/T96) | Linha VoIP funcionando em produção | BLOQUEADO (dono: secret `SIP_PASSWORD` no painel Supabase) | BLOQUEADO | `supabase/functions/get-sip-password/index.ts:74-78` devolve 503 `SIP_NOT_CONFIGURED` sem o secret; único secret lido = `SIP_PASSWORD` (`inventario/estado/edges.json:1`); E2E trata 503 como "lacuna de ambiente" (`e2e/navegacao-modulos.spec.ts:221-247`); `calls` ~20 linhas (`docs/contexto/supabase/stats.md:52`) | Conferir/configurar `SIP_PASSWORD` e fazer 1 ligação real | P0 |
| OP-02 (T72/T73) | Gravação e duração oficial (Bitrix24) | BLOQUEADO (dono: `BITRIX_WEBHOOK_URL` + agendador) | BLOQUEADO | `sync-call-records` sem chamador (`inventario/estado/edges.json:1`); sem job em `scripts/db-audit/pg-cron-jobs-baseline.json`; flag `useCallRecording.ts:13` ligada | Secret + agendar `sync-call-records` (pg_cron ou N8N) e verificar `recording_url` preenchido | P1 |
| T11 | Persistência real da chamada SIP (`provider_call_id`/`end_reason`) | BLOQUEADO | BLOQUEADO | Código pronto (`src/lib/calls/persistence.ts`); sem ligação real (stats.md:52) | Depende de OP-01 | P1 |
| T06 | Screenshot "antes" + console | PARCIAL | PARCIAL | plano `:52` ainda `[ ]`; só `qa/tel/0{6,7,8}-after.png` | Registrar como obsoleto (tela já mudou) | P3 |
| T75 | Motion sob reduced-motion | PARCIAL | PARCIAL | Feito em `ActiveCallPanel.tsx:48` e `CallKpiCard.tsx:27` (`useReducedMotion`) + teste `__tests__/telefoniaMotion.test.tsx`; resto: `CallDialog.tsx:343,364,386,397` `whileTap scale 0.9` sem reduced-motion | Aplicar a regra no `CallDialog` e marcar | P3 |
| T76/T84 | Acessibilidade axe em navegador real | PARCIAL | PARCIAL | axe só em jsdom (`__tests__/TelefoniaView.a11y.test.tsx`); `e2e/telefonia.spec.ts` sem axe (grep vazio) | Rodar axe no spec E2E (tela ociosa + chamada ativa) | P2 |
| T77 | Responsivo <1280 (`Sheet`, `CallRowMobile`) | NÃO IMPLEMENTADO | NÃO INICIADO | `TelefoniaView.tsx:230` só `xl:grid-cols`; grep `Sheet\|CallRowMobile` em `src/components/calls` vazio | Implementar painel em Sheet e linha mobile | P2 |
| T80/T88 | Fechamentos das fases 8 e 9 | NÃO IMPLEMENTADO | NÃO INICIADO | plano `:200`, `:212` `[ ]` | Fechar após T75–T87 | P3 |
| T81–T83 | Scripts QA measure/colors/func | NÃO IMPLEMENTADO | NÃO INICIADO | `ls scripts` sem script de Telefonia além de `db-audit/telefonia-snapshot.*` | Escrever ou trocar por testes no repo | P3 |
| T85 | Cobertura do motor SIP | PARCIAL | PARCIAL | `src/components/calls/__tests__/calls-access.test.ts:259,263` ainda `it.todo` | Converter os 2 `todo` e medir cobertura | P3 |
| T89 | Gates completos + bundle do chunk `calls` | NÃO VERIFICÁVEL | NÃO VERIFICÁVEL | Não rodado nesta revalidação | Rodar `tsc`/ratchets/bundle-budget e registrar | P3 |
| T93 | Snapshot final do banco | BLOQUEADO (produção) | BLOQUEADO | `docs/design/telefonia-baseline-2026-09-29/` tem `contraste.md` e `pos-fase-0.json`, sem `final.json`; script existe `scripts/db-audit/telefonia-snapshot.mjs` | Rodar o snapshot com acesso de produção | P3 |
| T94/T95 | Deploy das edges e verificação em produção | NÃO VERIFICÁVEL | BLOQUEADO | Deploy automático por `deploy-functions.yml`; não conferido run/versão | Conferir run do deploy + `curl` nas 3 edges | P2 |
| T96 | Homologação de áudio (9 cenários) | BLOQUEADO (dono/agente real) | BLOQUEADO | `docs/telefonia/HOMOLOGACAO.md:65-74` tabela vazia; cenário 8 exige linha `wpp2` (`:19,60`) que não existe (`docs/telefonia/CAPACIDADES.md:29`) | Executar com agente real; tirar `wpp2` do roteiro | P0 |
| T97 | Zero chamadas presas em `ringing` | BLOQUEADO (homologação) — mecanismo PARCIAL | BLOQUEADO | Novo varredor `close_stale_calls` (`supabase/migrations/20261014014129_close_stale_calls.sql:72-80`, existe ao vivo `docs/contexto/supabase/functions.md:87`) agendado `*/5` (`scripts/db-audit/pg-cron-jobs-baseline.json`, job `close-stale-calls`) | Rodar a reconciliação após T96 | P2 |
| T99 | Seção "Telefonia" nas regras dos agentes | NÃO IMPLEMENTADO | NÃO INICIADO | `AGENTS.md` e `docs/agentes/*.md` sem seção Telefonia (grep) | Escrever `docs/agentes/telefonia.md` (SIP, secret, RPCs, `notes`×`agent_notes`) | P3 |
| SL-018 | Espera, transferência, conferência | NÃO IMPLEMENTADO | NÃO INICIADO | `calls-access.test.ts:263` `it.todo`; grep `hold\|refer(` em `src/lib/calls` vazio | Decisão do dono + provedor | P2 |
| SL-247 | Seleção de canal ao discar | NÃO IMPLEMENTADO | NÃO INICIADO | `CallSessionProvider.tsx:405` fixa `voip` | Só faz sentido com motor WhatsApp (E067) | P3 |
| TEL-047 | Contexto de empresa na chamada | NÃO IMPLEMENTADO | NÃO INICIADO | sem etapa/código | Planejar | P3 |
| TEL-048 | Retorno vinculado a tarefa | NÃO IMPLEMENTADO | NÃO INICIADO | sem etapa/código | Planejar | P3 |
| TEL-049 | Histórico igual no contato e na Telefonia | IMPLEMENTADO | CONCLUÍDO | `src/hooks/communication/useCalls.ts:86-97` lê `calls` direto, sem a tradução de `useMyCalls` | Usar a mesma RPC/tradução | P2 |
| TEL-050 | Exportação de ligações | NÃO IMPLEMENTADO (conflita com regra "nada sai do sistema") | NÃO INICIADO | sem código | Decisão do dono | P3 |
| TEL-051 | Credencial SIP por usuário | NÃO IMPLEMENTADO | NÃO INICIADO | ramal único `get-sip-password/index.ts:13-14` (`SIP_USER` default `phone1`) | Decisão D1 + provedor | P2 |
| TEL-058 | Diagnóstico correlacionado | NÃO IMPLEMENTADO | NÃO INICIADO | sem código | Planejar | P3 |

### TEL-049 — como foi fechado (04/12/2026)

O histórico do contato já lia a tabela `calls` certa (`useJourneyCalls`), mas **traduzia o
desfecho por conta própria**: `src/lib/journey/mappers.ts` decidia "atendida" por status
(`answered`/`completed`) e, para `ended`, pelo tempo falado; `src/lib/journey/stats.ts` repetia a
regra. A tela de ligações usa o dono canônico `toResult` (`src/lib/calls/callStatus.ts`), que fecha
`ended` pelo `answered_at` gravado. Resultado da divergência para o MESMO registro: `ended` com
`answered_at` aparecia "Concluída" na Telefonia e "Sem resposta" no contato; `busy`, `failed`,
`declined` e `no_answer` apareciam todos como "Sem resposta".

Correção: `mappers.ts` (`mapCalls`) e `stats.ts` (`isAnsweredCall`) passaram a usar `toResult` e o
rótulo/tom canônicos (`RESULT_LABEL`/`RESULT_TONE`). Título e selo do episódio saem do mesmo
vocabulário da coluna "Resultado" da Telefonia. `StatsCallRow` ganhou `answeredAt`/`endedAt`
(opcionais) preenchidos por `useJourneyTimeline`.

Não foi preciso RPC nova: `search_my_calls` não filtra por contato porque a Telefonia nunca lista
"ligações de um contato" — quem faz isso é o histórico, com consulta própria. A igualdade que o
item pede é a do **desfecho**, agora compartilhada.

Evidência: `src/lib/journey/__tests__/mappers.test.ts` (casos "TEL-049: `ended` com `answered_at`
é atendida mesmo sem `talk_seconds`" e "desfechos crus saem com o rótulo canônico"),
`src/lib/journey/__tests__/stats.test.ts`; 754 testes verdes em `src/lib/journey`,
`src/hooks/chat/journey` e `src/components/inbox/tabs`.

### Cartões 2ª leva — Telefonia (só os não fechados)
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| SL-019 | Homologação + presas em ringing | BLOQUEADO | BLOQUEADO | = T96/T97 | idem T96 | P1 |
| SL-106 | Sheet <1280 / CallRowMobile | NÃO IMPLEMENTADO | NÃO IMPL. | = T77 | idem | P2 |
| SL-110 | A11y completa | PARCIAL | PARCIAL | = T76 | idem | P2 |
| SL-111 | Testes do motor SIP | PARCIAL | PARCIAL | = T85 | idem | P3 |
| SL-239 | Fechamentos fases 8/9 | NÃO IMPLEMENTADO | NÃO IMPL. | = T80/T88 | idem | P3 |
| SL-240 | Scripts measure/colors/func/axe | NÃO IMPLEMENTADO | NÃO IMPL. | = T81–T84 | idem | P3 |
| SL-242 | CAPACIDADES/CONTRATO + `final.json` | PARCIAL | NÃO IMPL. | CAPACIDADES corrigido (`docs/telefonia/CAPACIDADES.md:25`); `final.json` ausente | T93 | P3 |
| SL-244 | Seção Telefonia nas regras | NÃO IMPLEMENTADO | NÃO IMPL. | = T99 | idem | P3 |
| SL-249 | Gates + bundle `calls` | NÃO VERIFICÁVEL | NÃO VERIF. | = T89 | idem | P3 |
| SL-250 | Motion | PARCIAL | PARCIAL | = T75 | idem | P3 |
| SL-018/SL-247 | ver acima | — | — | — | — | — |

### Ligações pelo WhatsApp — `meowcaller` E001–E100 e caminho oficial
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| WA-00 | Fazer/atender ligação WhatsApp com áudio | NÃO IMPLEMENTADO | NÃO INICIADO | `WhatsAppCallAdapter.ts:63-69`; `CallSessionProvider.tsx:405,433` | Escolher caminho (dono) e executar | P0 |
| WA-A | Caminho A — Meta Calling API (recomendado) | BLOQUEADO (dono, Business Manager) | NÃO INICIADO | ADR-008 §"Decisão recomendada" item 4 exige limite ≥2.000, migração do número e tarifa BRL; nenhum código/plano de Cloud API | Dono confirmar os 3 pontos; escrever plano do caminho A | P0 |
| E001–E003, E006, E009, E010 | Governança G0 (número reserva, aceite de risco, parecer, VPS, papéis, gate) | BLOQUEADO (dono) | BLOQUEADO | Plano `:74-83` sem "feito" nesses IDs | Decisões escritas do dono | P0 |
| E011–E022 | Laboratório F1 + G1 | BLOQUEADO (G0) | BLOQUEADO | grep `meowcaller\|wavoip` em `src/ supabase/` vazio (só docs) | Após G0 | P1 |
| E023–E044 | Motor/infra e gateway `wa-call-gateway` | BLOQUEADO (G1) | BLOQUEADO | grep `wa-call-gateway` vazio | Após G1 | P1 |
| E045–E050, E053–E054 | `whatsapp_call_policy`, `call_recordings`, edge `whatsapp-call` | BLOQUEADO (G1) | BLOQUEADO | grep vazio em `supabase/` | Após G1 | P1 |
| E051/E052 | Webhook CALL completo + mapa de motivos | PARCIAL | PARCIAL | `supabase/functions/_shared/evolution-webhook-handlers.ts:424-474` grava pela RPC `record_incoming_call_event`, sem mapa de `end_reason` | Mapa de término + reenvio | P2 |
| E055–E066 | Ponte de áudio no navegador | BLOQUEADO (G1) | BLOQUEADO | contrato `MediaTransport.ts:67` sem implementação | Após G1 | P1 |
| E067–E070, E074, E078 | Canal no provider, adapter com motor, estados | BLOQUEADO (G1) | BLOQUEADO | `CallSessionProvider.tsx:405` | Após G1 | P1 |
| E071, E073, E075, E076 | Alerta, menu por capacidade, persistência/histórico com canal | PARCIAL | PARCIAL | `IncomingCallAlert` com selo/"Ignorar" (`WhatsAppCallAdapter.ts:56`); `useCallChannels` | Ligar ao motor real | P2 |
| E077, E079–E096 | Barra ativa, conformidade (limites, kill-switch, LGPD), testes | BLOQUEADO (G1–G3) | BLOQUEADO | nada | Após G1 | P1 |
| E097–E100 | Piloto e decisão G4 | BLOQUEADO (dono) | BLOQUEADO | nada | Após G3 | P1 |

### Voz / ElevenLabs (fronteira com a frente IA)
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| IA-123 | Transcrição revisável (original + correção) | NÃO IMPLEMENTADO | NÃO INICIADO | grep `original_transcript\|transcription_corrections` vazio | Modelo de dados + UI | P2 |
| IA-125/126 | Reprodução/streaming e confirmação do áudio enviado | PARCIAL | PARCIAL | não revalidado em profundidade (frente IA) | Fechar aceite | P2 |
| IA-129 / SL-015 | Comandos de voz autenticados por papel | PARCIAL | PARCIAL | edge `voice-copilot-action` está em `sem_chamador_no_repo` (`inventario/estado/edges.json:1`) — a checagem de papel existe mas nada chama a edge | Ligar ou apagar a edge | P2 |
| IA-130 | Comandos realmente executados | PARCIAL | PARCIAL | `src/components/layout/VoiceActionBridge.tsx` só navega | Buscar/filtrar ligados ao estado | P3 |
| IA-121/122/124/128 | Contrato STT, limites, transcrição automática, STS/efeitos | NÃO VERIFICÁVEL | NÃO VERIFICÁVEL | Fronteira IA; commit `#3343` (fallback STT OpenRouter) não auditado aqui | Revalidar na frente IA | P2 |

### Team Chat — plano F (com TC e achados)
| ID (F / TC) | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| F62 / TC-69..74 / TC-005 | Gestão de departamento (membros, convites, WhatsApp, auditoria) | PARCIAL — **inalcançável** | NÃO INICIADO/PARCIAL | `TeamChatView.tsx:122-128` não passa `canManageDepartments`; botão e diálogo só com ele (`TeamConversationList.tsx:228,248-254`); dentro: convite por RPC (`useDepartmentManagement.ts:136`) e WhatsApp por RPC (`:253`) OK, mas membros por UPDATE direto em `profiles` (`:179,203`), revogar convite por DELETE (`:157`) e auditoria inserida pelo front (`:159,183,207`) | Passar `canManageDepartments` (via `is_admin_or_supervisor`) e migrar membros/revogação para RPC | P1 |
| F79 / TC-73 | "Entrar via código" no canal bloqueado | PARCIAL (componente pronto, sem montar) | NÃO INICIADO | `EnterDepartmentByCode.tsx:26` sem importador (grep); hook `useRedeemDepartmentInvite.ts:44` chama `accept_department_invite`; tela bloqueada só diz "Solicite um convite" (`TeamChatPanel.tsx:91`) | Montar `<EnterDepartmentByCode/>` no early-return de `TeamChatPanel.tsx:78-97` | P1 |
| F80 | Admin/supervisor abre qualquer canal | NÃO IMPLEMENTADO | NÃO INICIADO | `TeamChatPanel.tsx:28` compara só `department_id` | Incluir `is_admin_or_supervisor` | P1 |
| F81 / F47 | `set_profile_department`, `notify_team_mentions`; `request_department_access` | PARCIAL | NÃO INICIADO | `request_department_access` existe no banco (`docs/contexto/supabase/functions.md:359`, migration `20261011131142`) sem chamador no front; as outras 2 RPCs ausentes (grep) | Criar 2 RPCs e ligar pedido de acesso na tela bloqueada | P2 |
| F76 | Lista de convites (status, uso, revogar=status) | PARCIAL | NÃO INICIADO | erro≠vazio corrigido (#3282, `department-management/DepartmentInvitesView.tsx`); revogação = DELETE (`useDepartmentManagement.ts:157`) | `status='revoked'` por RPC | P2 |
| F77 | WhatsApp do departamento (config sem segredo) | PARCIAL | NÃO INICIADO | salva por `set_department_whatsapp_config` (`useDepartmentManagement.ts:253`); lê só o modo (`:122` `get_department_whatsapp_mode`); erro≠"Nenhum" (#3283) | Ler `get_department_whatsapp_config` (instance_id, has_api_key) | P2 |
| F78 | DROP `department_invites` | NÃO IMPLEMENTADO | NÃO INICIADO | tabela ainda no banco (`docs/contexto/supabase/tables.md`); escrita já fechada | Dropar após conferir 0 linhas | P3 |
| F66 / TC-59 | Cabeçalho: fixar, arquivar, renomear, sair, transferir propriedade | PARCIAL | NÃO INICIADO | Fixar/Arquivar `disabled` (`TeamChatHeader.tsx:290-296`) apesar de `is_pinned/is_archived` + `set_team_member_pref` no banco; Panel não passa `onRenameGroup/onLeaveGroup/onTransfer/onToggleStats` (`TeamChatPanel.tsx:101-107`), então os itens de `TeamChatHeader.tsx:241-262` nunca aparecem; mutações criadas sem UI (`useTeamChatPanel.ts:113-116`) | Ligar os 5 callbacks e habilitar Fixar/Arquivar via `set_team_member_pref` | P1 |
| F71 / TC-64 | Gestão de grupo (renomear, remover, sair, excluir) | NÃO IMPLEMENTADO | NÃO INICIADO | `GroupManagementDialog.tsx:50` sem importador | Montar em `TeamMemberDetails` | P2 |
| F46 / TC-38 / TC-004 | Sair/remover com promoção de dono | PARCIAL | PARCIAL (quebrado) | RPCs corrigidas para `member_role` (`20261006170426_fix_member_role_leave_remove_rpcs.sql`; ao vivo `functions/public/leave_team_group__*.sql:22-40`); front segue DELETE direto (`useTeamChatMutations.ts:176,202`) e sem tela | Trocar por `leave_team_group`/`remove_team_member` + UI (F66/F71) | P2 |
| F75 / TC-67 | Estatísticas | PARCIAL | NÃO INICIADO | `TeamPerformancePanel` montado (`TeamChatPanel.tsx:125`, pacote 4 #3063); `ParticipantStatsGraph.tsx:17` sem importador e `onToggleStats` não passado | Ligar o gráfico de participantes | P3 |
| F73 / TC-66 | Presença real | NÃO IMPLEMENTADO | NÃO INICIADO | "Online/Offline" = `is_active` (`TeamMemberProfileHeader.tsx:73,80-81`, `TeamMemberDetails.tsx:87`); `useTeamPresence.ts` órfão | Usar presença de agente | P2 |
| F85 / TC-78 | "Digitando…" | PARCIAL (hook órfão) | PARCIAL | `useTeamTyping.ts` sem consumidor (grep); `TeamChatInputArea.tsx` sem typing | Consumir no input/cabeçalho | P3 |
| F86 / TC-79 | Menções com notificação | PARCIAL | PARCIAL | `TeamChatInputArea.tsx:10,138` usa autocomplete do inbox; `notify_team_mentions` inexistente | RPC + lista de membros | P2 |
| F87 / TC-68, TC-80 | Push → abre conversa | PARCIAL | BLOQUEADO/NÃO INIC. | `?cid=` feito (`TeamChatView.tsx:14-106`, #3046) e notificação in-app navega com cid (`useTeamChatNotifications.ts:243,274`); sem `notificationclick` no SW (push desligado por decisão) | Só se o dono religar push | P3 |
| F74 | Voz do TTS persiste | NÃO IMPLEMENTADO | NÃO INICIADO | Panel passa `s.tts.setVoiceId` (`TeamChatPanel.tsx:83,106`); `handleVoiceChange` que grava `user_settings` (`useTeamChatPanel.ts:153-160`) sem uso | Trocar o callback (2 linhas) | P3 |
| F70 / TC-63 | Lista de conversas (Arquivadas, aria-setsize, ⌘F, debounce) | PARCIAL | NÃO INICIADO | skeleton e `role="list"` corrigidos (`TeamConversationList.tsx:136-177`); sem chip Arquivadas/aria-setsize/⌘F/debounce (grep) | Implementar | P3 |
| F64 / TC-57 | Painel com ErrorBoundary | PARCIAL | PARCIAL | sem `ErrorBoundary` em `TeamChatPanel.tsx` | Envolver o painel | P3 |
| F65 / TC-58 | Item de mensagem: tokens + "Mensagem apagada" | NÃO IMPLEMENTADO | NÃO INICIADO | `TeamMessageItem.tsx:145,187` `bg-white/10`; sem "Mensagem apagada" | Tokens `chat-sent/received` | P3 |
| F67 / TC-60 | Tokens/contraste do módulo | NÃO IMPLEMENTADO | NÃO INICIADO | 13 ocorrências `bg-black\|bg-card\|bg-background` em `src/components/team-chat` | Trocar tokens | P3 |
| F58 / TC-52 | Mutações (sonner, RPCs) | PARCIAL | PARCIAL | `useTeamChatMutations.ts:4` ainda `use-toast`; leave/remove por DELETE | Terminar | P3 |
| F59 | Reações só por realtime | PARCIAL | NÃO INICIADO | toggle por RPC (`useTeamMessageReactions.ts:116`), mas leitura ainda `from('team_message_reactions')` (`:57`) | Vir da página da RPC | P3 |
| F43 / TC-37 | Contrato da reação | PARCIAL (sem decisão) | PARCIAL | front adotou o `jsonb {action,emoji}` da RPC; F (boolean) × TC (`{reacted}`) não decididos | Registrar decisão | P3 |
| F42 / TC-35 | Busca com trecho (`snippet`) | PARCIAL | NÃO INICIADO | `search_team_messages` em uso; sem `snippet`/`ts_headline` (`docs/contexto/supabase/functions/public/search_team_messages__*.sql`) | Trecho no resultado | P3 |
| F38 | Índice keyset `(cid, created_at, id)` | NÃO IMPLEMENTADO | NÃO INICIADO | ao vivo só `idx_team_messages_conv_created (conversation_id, created_at)` (`docs/contexto/supabase/indexes.md:740`) | Criar índice e dropar o antigo | P3 |
| F08 | Dropar índices duplicados | NÃO IMPLEMENTADO | (não citado) | `idx_team_messages_conv_created` e `_reply_to` seguem (`indexes.md:740-741`) | Junto com F38 | P3 |
| F09 / TC-18 / R5 | Vocabulário único de auditoria | PARCIAL | PARCIAL | 8 verbos canônicos (`20261007012808`) e depois reabertos os legados (`20261030143745_team_chat_audit_actions_legacy_compat.sql:1-6`); front grava `delete_invite`/`add_member` | Migrar front para RPCs canônicas e fechar o CHECK | P3 |
| F12 / R9 | Autorização por `is_admin_or_supervisor` | PARCIAL | PARCIAL | banco: `create_department_invite` usa `is_admin` (`20261108090000:26`); front: `canTransfer` lê `profile.role` (`useTeamChatPanel.ts:128-131`) | Usar `useUserRole`/`user_roles` no front | P2 |
| F16 / F17 / TC-17, TC-28 | Convite com papel/e-mail; aceite valida e-mail | PARCIAL | NÃO INICIADO | assinatura sem `p_role/p_email` (`20261108090000:11`); aceite tem `already_member` (`20261114121000:38`) mas não valida e-mail | Decidir se convite por e-mail entra | P3 |
| F21 / TC-09 | Contrato RLS no CI com 3 papéis | PARCIAL | PARCIAL | 14 testes SQL em `scripts/db-audit/team-*.test.sh`; `src/hooks/team-chat/__tests__/rls-contract.test.ts:171` ainda `it.todo` | Converter o `todo` | P2 |
| F22 / F23 / TC-10 | Fixtures E2E reais; `team-chat-local-gates.sh` | NÃO IMPLEMENTADO | NÃO INICIADO | sem `e2e/fixtures/team-chat.ts` e sem o script | Escrever | P3 |
| F94 / TC-88 | E2E Team Chat | PARCIAL | NÃO INICIADO | `e2e/team-chat.spec.ts` existe, **mockado** (cabeçalho `:8-12`), roda só em `chromium-authenticated` (`playwright.config.ts:134` não o ignora) | 3 navegadores + fixtures F22 | P2 |
| F89–F91, F93 / SL-084 | Testes do módulo e baseline ESLint | PARCIAL | PARCIAL | 0 `expect(true).toBe(true)`; 0 `it.todo` em `team-chat-exhaustive-audit.test.ts`; restam `it.todo` em `rls-contract.test.ts:171` e `team-chat-comprehensive.test.ts`; RTL de Header (6 ações) e InvitesView ausentes; 14 linhas `team-chat` em `scripts/ci/eslint-baseline.json` | Zerar o restante | P3 |
| F92 / TC-86 | Faxina de órfãos | PARCIAL | NÃO INICIADO | validador movido p/ `scripts/team-chat/` com teste no CI (`ci.yml:182`); seguem órfãos `src/i18n/team-chat.ts`, `TeamChatA11y.tsx`, `src/styles/team-chat-tokens.css`, `TransferConversationDialog.tsx`, `GroupManagementDialog.tsx`, `ParticipantStatsGraph.tsx`, `useTeamTyping.ts`, `useTeamPresence.ts`, `useTeamMessageSearch.ts` (duplica a busca do Panel) | Ligar ou apagar | P3 |
| F96 / TC-90 | DROP das RPCs deprecated | PARCIAL (desbloqueado) | NÃO INICIADO | front não usa mais (`useTeamConversations.ts:25` = `get_team_inbox`); RPCs seguem no banco (`functions.md:200,204`) | Migration de DROP | P3 |
| F13, F14, F20, F36, F48, F63, F82 | Trava por holder, snapshots e fechamentos de bloco | NÃO IMPLEMENTADO (F13 provavelmente obsoleto) | NÃO INIC./PARCIAL | sem `team-chat-snapshot` em `scripts/db-audit` | Fechar ou declarar obsoletos | P3 |
| F24, F25, F49 / TC-08, TC-98 | Decisões §10 e regras de agente | PARCIAL (F25) / NÃO IMPL. (F24, F49) | NÃO INICIADO | §10 do plano F "(preencher na F24)" (`:175-177`); `docs/agentes/regras-dominio.md:23-27` cobre só convites | Preencher §10 e ratificar F como ledger | P2 |
| F95, F99 / TC-91, TC-93..96 | Medição em produção e teste com 2 usuários reais | BLOQUEADO (dono/produção) | BLOQUEADO | nada | Executar | P1 |
| F98, F100 / TC-97, TC-99, TC-100 | Paridade final e encerramento | NÃO IMPLEMENTADO | NÃO INICIADO | — | Depois do resto | P3 |
| F01, F97 | Congelar sessão paralela; reservas | NÃO VERIFICÁVEL | NÃO VERIFICÁVEL | histórico/produção | — | P3 |
| SL-043 | Badge, digitando, menções, push, realtime | PARCIAL | PARCIAL | badge/realtime/cid feitos; digitando e menções não | F85/F86 | P2 |
| SL-082 | Painel completo (header, gestão, presença, TTS, estatísticas) | PARCIAL | PARCIAL | busca/paginação/performance feitas; ver F66/F71/F73/F74/F75 | idem | P1 |
| B8 / SL-016 | DM sem consentimento do alvo | NÃO IMPLEMENTADO | NÃO INICIADO | nenhuma regra nova em `find_or_create_direct_conversation` (ao vivo) | Decisão do dono | P3 |

## Fechados desde 11/10
| ID | Funcionalidade | Evidência | Commit/PR se souber |
|---|---|---|---|
| T78 / SL-238 | Contraste WCAG nos 3 temas | `docs/design/telefonia-baseline-2026-09-29/contraste.md` + `src/components/calls/__tests__/telefoniaContraste.test.tsx` | lote 880 (`9c0a82cf`/#1976, `025d0258`) |
| T86 / SL-107 | E2E Telefonia no CI, 3 navegadores | `playwright.config.ts:116,362,368`; `.github/workflows/e2e-logado.yml:64`, `e2e-logado-isolado.yml:166` (verde não conferido) | lote 880; #3079/#3080 |
| T92 | CAPACIDADES/CONTRATO revisados | `docs/telefonia/CAPACIDADES.md:25` (defaults na Edge); plano `[x] T92` | lote 880 |
| SL-246 / ACH-2 | Escolha de saída de áudio | `src/components/calls/CallDialog.tsx:85-94,218` (`setSinkId`), montado via `OutboundCallDialog` em `src/App.tsx:117` | já presente em 12/10 (`233ec85e`); o anexo de 11/10 o dava NÃO INICIADO |
| — (T97 parcial) | Varredor de chamadas presas | `supabase/migrations/20261014014129_close_stale_calls.sql:72-80`; job `close-stale-calls` `*/5` em `scripts/db-audit/pg-cron-jobs-baseline.json` | lote 880 |
| E004 | ADR do motor de chamadas WhatsApp | `docs/adr/ADR-008-motor-de-chamadas-whatsapp.md` (status Proposto) | lote 880 |
| E005 | Contrato `WhatsAppCallEngine`/`MediaTransport` + testes | `src/lib/calls/WhatsAppCallEngine.ts:56`, `MediaTransport.ts:67`, `src/lib/calls/__tests__/{WhatsAppCallEngine,MediaTransport}.contrato.test.ts` | lote 880 |
| E007 / E008 | Métricas de sucesso; registro de riscos com dono | ADR-008 §"Métricas de sucesso (E007)"; plano `:230-247` | lote 880 |
| IA-127 / SL-008 | Lista fechada de vozes/modelos TTS | `supabase/functions/_shared/schemas.ts:216-246,291` (`ELEVENLABS_VOICE_IDS`, `refine(isAllowedElevenLabsVoiceId)`) | lote 880 |
| F06 / TC-12 / R1 | Anexos: ler/apagar os próprios (storage por `current_profile_id`) | `supabase/migrations/20261011010002_bucket_limits_e_team_chat_files_identidade.sql:37-62` (+ ACL `20261013235908`) | lote 880 |
| F15 | Contrato do código de convite (8 chars, status canônico, uso ≤ máx.) | `20261007012808_department_invite_contract_audit_vocabulary.sql`; geração 8 chars `20261108090000:34` | lote 880; #2827 |
| F17 (parte) | Aceite com `already_member` | ao vivo `docs/contexto/supabase/functions/public/accept_department_invite__*.sql`; `20261114121000:38` | pacote 6 (#3113) |
| F18, F32 / TC-009 / A7c | Recibos e reações com `conversation_id` forçado | `20261009193246_team_receipts_reactions_conversation_id_forced.sql`, `20261026210300_reconcile_team_reactions_force_conversation_id_trig.sql`; recibo em conversa alheia barrado | lote 880; #2222; #3225 |
| F29 / TC-002 | Conversa direta sem duplicar | `20261006152414_team_chat_direct_conversation_race_guard.sql`; ao vivo `ON CONFLICT (direct_member_a, direct_member_b)` (`functions/public/find_or_create_direct_conversation__*.sql:60`) | lote 880 |
| F35 | Escrita/leitura de `department_invites` só admin | `20261102012200_department_invites_restringe_escrita.sql`, `20261114121000_department_invites_restringe_select.sql` | #2570, #2764, pacote 6 |
| F39 / F40 / F41 | Página por cursor com desempate, marcar lida em lote, view de leitura | `20261010064729_team_messages_page_cursor_tiebreak_and_min_limit.sql`; `useTeamMessages.ts:72,176`; `useTeamReadState.ts:78` | lote 880 |
| F50 / F51 / F52 / SL-081 | README de canais, tipos derivados, fábrica de queryKeys | `src/hooks/team-chat/README.md` (validado por `__tests__/contratosModulo.test.ts`), `teamChatTypes.ts:1-20`, `queryKeys.ts` | lote 880 |
| F53 / F54 / F55 / F60 / SL-016 | Camada de dados nas RPCs novas + tick "lido" real | `useTeamConversations.ts:25` (`get_team_inbox`), `useTeamMessages.ts:72,93,176`, `useTeamMessageReactions.ts:116` | lote 880 |
| F61 | Rascunho: teste de colar imagem | `src/hooks/chat/__tests__/useTeamChatDraft.colar-imagem.test.tsx` | lote 880 |
| F69 / TC-62 | Busca no servidor (acha fora das carregadas) | `useTeamChatPanel.ts:256-368` (`search_team_messages`, mín. 2 chars, erro/retry); testes `useTeamChatPanel.search-antigas.test.tsx` | lote 880 |
| F72 | Transferir conversa de departamento | `MoveDepartmentDialog.tsx` aberto em `TeamChatHeader.tsx:247-249,302-305`; RPC `transfer_team_conversation_department` (`useTeamChatMutations.ts:265`) | lote 880 |
| F83 / TC-76 | Badge "Teams" na barra lateral | `src/pages/Index.tsx:101,125` → `AppShell.tsx:113` → `Sidebar.tsx:151` | lote 880 |
| F88 / TC-81 | Realtime robusto (log `CHANNEL_ERROR` + refetch na reinscrição) | `useTeamMessages.ts:143-150`; também em `useTeamConversations.ts`, `useTeamMessageReactions.ts` | #2127 |
| F89 | Testes de hooks com Supabase mockado | `src/hooks/team-chat/__tests__/{useTeamConversations.inbox,useTeamMessages,useTeamReadState,useTeamMessageReactions.toggle-rpc}.test.tsx` | lote 880 |
| A2 | Membro comum não inscreve terceiros | `supabase/migrations/20261030160000_tcm_insert_member_conversation_authorization.sql`; ao vivo `tcm_insert_member` usa `can_insert_team_conversation_member` (`docs/contexto/supabase/policies.md:447`) | #2386 |
| SL-072 | Áudio do chat interno em mp4/m4a no Safari | `useTeamChatPanel.ts:31-40`; `useAudioRecorder.ts:13-19` | já presente em 12/10 |
| TC-13 | (CANCELADO/SUBSTITUÍDO) abrir credenciais a `authenticated` | Banco seguiu F10 (`get/set_department_whatsapp_config`, credencial só `service_role`) — não executar | decisão de fato no banco |

## Fachadas e promessas visíveis que não funcionam
- **"Enviar toque no WhatsApp"** (Telefonia, canal WhatsApp): o botão aparece (`src/components/calls/NewCallPanel.tsx:238-241`, `OfferCallButton.tsx:41-45`), mas a produção usa Evolution GO e a rota `call/offerCall` não existe lá — passa intacta e a GO responde 404 (`supabase/functions/_shared/evolution-go-routes.ts:360-366`; o próprio componente admite, `OfferCallButton.tsx:14`). Usuário vê sempre o erro.
- **Gravação "Ouvir"**: flag `SERVICO_DE_GRAVACAO_ATIVO = true` (`src/hooks/calls/useCallRecording.ts:13`), sem nenhuma fonte de `recording_url` (sync sem chamador/cron).
- **Discador VoIP**: tela completa, mas sem `SIP_PASSWORD` o boot da linha cai em 503 (`get-sip-password/index.ts:74-78`); ~20 ligações em produção no total (`docs/contexto/supabase/stats.md:52`).
- **"Online/Offline" no perfil do colega** do Team Chat vem de conta ativa, não de presença (`src/components/team-chat/TeamMemberProfileHeader.tsx:80-81`; bolinha verde `:73`, `TeamMemberDetails.tsx:87`).
- **Canal de departamento bloqueado**: "Solicite um convite ao administrador" (`TeamChatPanel.tsx:91`) — não há como pedir acesso nem digitar código (componente `EnterDepartmentByCode` pronto e não montado; `request_department_access` sem chamador), e o próprio admin também fica bloqueado (`:28`).
- **Gestão de departamento**: diálogo inteiro (membros, convites, WhatsApp, auditoria) e as correções de #3282/#3283 existem, mas ninguém consegue abrir (`TeamChatView.tsx:122-128` sem `canManageDepartments`).
- **Fixar conversa / Arquivar**: itens visíveis e desabilitados no menu (`TeamChatHeader.tsx:290-296`) embora o banco já suporte (`is_pinned`, `is_archived`, `set_team_member_pref`).
- **Voz do TTS no Team Chat**: o seletor muda a voz, mas não salva — volta ao padrão no reload (`TeamChatPanel.tsx:106` usa `s.tts.setVoiceId`, não `handleVoiceChange`).
- **`docs/pendencias/` do anexo 03**: 101 arquivos com estado de 11/10; ~30 já fechados no código seguem "NÃO IMPLEMENTADO" (ex.: `badge-teams-na-barra-lateral-f83.md`, `busca-no-servidor-f69.md`, `anexos-ler-e-apagar-os-pra-prios-arquivos-storag-f06.md`).
