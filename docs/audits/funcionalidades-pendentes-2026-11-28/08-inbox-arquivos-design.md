# Inbox / Chat / Arquivos e mídia / Volume / Talk Me / Inbox 360 / Layout / Skins / Design System / Tipografia — revalidação 28/11/2026

Fontes lidas: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (inventário de 11/10, ~25 planos, ~110 itens pendentes); `docs/plans/PLANO_VOLUME_DIAL_2026-10-11.md` (2 cartões); `PLANO_LOGIN_V3_FUNDO_TEXTOS_2026-10-11.md` (6); `PLANO_BADGE_ARQUIVADAS_2026-10-11.md` (2); `PLANO_ARQUIVAR_E_CONTADORES_2026-10-11.md` (5); `PLANO_CONTADORES_ACOMPANHAM_FILTROS_2026-10-11.md` (2); `PLANO_ORDEM_BANNER_SUPERIOR_20_ETAPAS_2026-09-30.md` (20); `PLANO_95_POR_CENTO_2026-10-08.md` (processo dos agentes Hermes, não é funcionalidade de produto, fica fora do placar); `docs/pendencias/*.md` da área 06 (~85 arquivos, espelham o inventário); lista de commits desde 11/10 (`commits_desde_1011.txt`, 866); código em `src/components/inbox/**`, `src/hooks/{chat,inbox}/**`, `src/features/talk-me/**`, `src/components/{ui,layout,notifications,auth}/**`, `src/lib/**`, `e2e/**`, `playwright.config.ts`, `.github/workflows/ci.yml`, `supabase/migrations/**`, `docs/contexto/supabase/**` (snapshot do banco ao vivo de 25/11/2026 10:53 UTC).
Nada foi executado contra o banco nem em produção. O único comando de produto rodado foi `node scripts/ui-audit/layout-guard.mjs` (estático), que retornou "0 violations across 53 view files".

## Placar
| Plano/fonte | Itens | Concluído | Parcial | Não impl. | Bloqueado | Não verif. | Cancelado |
|---|---|---|---|---|---|---|---|
| Arquivos: redesign 50 etapas (01/10) | 50 | 45 | 3 | 1 | 0 | 1 | 0 |
| Arquivos: "Próximos passos" do mesmo plano | 4 | 1 | 0 | 3 | 0 | 0 | 0 |
| Arquivos: plano Codex 50 (substituído) | 50 | 0 | 0 | 0 | 0 | 0 | 50 |
| Cartão de arquivo igual ao mockup (60) | 60 | 48 | 3 | 4 | 0 | 3 | 2 |
| Miniaturas e figurinhas (M01–M07) | 7 | 7 | 0 | 0 | 0 | 0 | 0 |
| Filtro por data (F01–F08, F10) | 9 | 8 | 0 | 0 | 0 | 1 | 0 |
| Janela de arquivo menor (V01–V02) | 2 | 1 | 0 | 0 | 0 | 1 | 0 |
| Play de áudio no cartão (A01–A06) | 6 | 6 | 0 | 0 | 0 | 0 | 0 |
| A06b: nome acessível do play | 1 | 1 | 0 | 0 | 0 | 0 | 0 |
| A07: área de toque (A07a/b) | 2 | 1 | 0 | 0 | 0 | 1 | 0 |
| Remover colunas 6/8 (C01–C04) → Restaurar | 5 | 1 | 0 | 0 | 0 | 0 | 4 |
| Consistência de design (Z01–Z03) | 3 | 1 | 1 | 1 | 0 | 0 | 0 |
| Controles de volume da sidebar (S01–S50) | 50 | 42 | 5 | 0 | 0 | 3 | 0 |
| Volume de mídia (E01–E50) | 50 | 48 | 1 | 0 | 0 | 1 | 0 |
| Talk Me 100 | 100 | 74 | 15 | 0 | 6 | 4 | 1 |
| Talk Me refinamento 50 | 50 | 40 | 7 | 0 | 0 | 3 | 0 |
| Skins Opera GX 100 | 100 | 82 | 8 | 0 | 2 | 6 | 2 |
| Inbox 360 (58) | 58 | 42 | 1 | 0 | 1 | 0 | 14 |
| Inbox Fidelidade Carvão (58) | 58 | 52 | 4 | 1 | 1 | 0 | 0 |
| Painel direito com abas (20, substituído) | 20 | 0 | 0 | 0 | 0 | 0 | 20 |
| Coluna + Header (2 partes) | 2 | 1 | 0 | 0 | 0 | 0 | 1 |
| Correção de layout (30) | 30 | 19 | 7 | 1 | 0 | 1 | 2 |
| Auditoria de fontes (100) | 100 | 51 | 22 | 7 | 3 | 13 | 4 |
| Paridade tipográfica (9) + Tipografia PG (50) | 59 | 0 | 0 | 0 | 0 | 0 | 59 |
| Design System Promo Gifts (CP0–CP12) | 13 | 8 | 2 | 2 | 0 | 1 | 0 |
| Reauditoria Inbox R2-INB (64) | 64 | 62 | 1 | 0 | 0 | 0 | 1 |
| Segunda leva SL (recorte da área, 29) | 29 | 9 | 7 | 5 | 4 | 4 | 0 |
| NOVO 11/10: Volume em dial (V1–V2) | 2 | 2 | 0 | 0 | 0 | 0 | 0 |
| NOVO 11/10: Login V3, fundo e textos (L1–L4, T1, K1) | 6 | 5 | 0 | 0 | 0 | 1 | 0 |
| NOVO 11/10: Badge Arquivadas (B1–B2) | 2 | 2 | 0 | 0 | 0 | 0 | 0 |
| NOVO 11/10: Arquivar de verdade e contadores (E1, E2, H1, I1, W1) | 5 | 5 | 0 | 0 | 0 | 0 | 0 |
| NOVO 11/10: Contadores acompanham filtros (G1–G2) | 2 | 2 | 0 | 0 | 0 | 0 | 0 |
| Ordem das abas superiores (20, 30/09) | 20 | 19 | 0 | 0 | 0 | 1 | 0 |
| **Total** | **1019** | **685** | **87** | **25** | **17** | **45** | **160** |

Notas sobre a contagem: nas linhas grandes (Talk Me, Skins, Fontes, Inbox 360/Fidelidade, Layout), as etapas que não mudaram desde 11/10 mantêm a contagem do inventário, e aqui só foram ajustados os itens revalidados abaixo. A linha "Segunda leva SL" é aproximada, porque vários cartões SL se sobrepõem a IDs de outros planos. Nas Skins, CP8 e CP9 contam como concluídos no código porque hoje existe um E2E com o shell simulado (`e2e/skins-e2e.spec.ts`). A execução desse E2E no CI não foi verificada.

## Pendências (não implementadas ou parciais, bloqueadas, não verificáveis)

### Arquivos: redesign 50 etapas e "Próximos passos"
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| ARQ-NP4 | Encaminhar para **grupos** a partir do chat | NÃO IMPLEMENTADO (fachada) | NÃO IMPL. | `src/components/inbox/chat/useChatPanelHandlers.ts:429-430` responde a todo destino "Encaminhamento para grupos ainda não é suportado."; `src/components/inbox/chat/ChatDialogs.tsx:71` monta `ForwardMessageDialog` sem `targets`, e o padrão `targets='all'` (`ForwardMessageDialog.tsx:47-50`) mostra a aba Grupos | Opção 1: criar o transporte para `whatsapp_groups` (a RPC `enqueue_outbound_message` só aceita contato). Opção 2: passar `targets="contacts"` no ChatDialogs.tsx:71, como a aba Arquivos já faz (`FilesTab.tsx:659`) | P1 |
| ARQ-NP3 | Política D2 ("arquivo só dentro do ZAPP") nas bolhas do chat | NÃO IMPLEMENTADO | NÃO IMPL. | `src/components/inbox/MediaPreview.tsx:82-83`: `window.open(resolvedUrl,'_blank')` abre a URL assinada fora do sistema | Abrir o documento no visualizador interno (MediaPreviewDialog) em vez de nova aba | P2 |
| ARQ-39 | Prova autenticada da cópia na Storage e da leitura de mídia recebida | PARCIAL | PARCIAL | A policy `20261003142707_whatsapp_media_recebida_select_via_messages` consta no ledger ao vivo (`docs/contexto/supabase/migrations.md`, 1 ocorrência). Ausente: nenhum teste com `storage.copy` em `e2e/` nem em `tests/` | Teste autenticado (banco local) de copy permitido e negado e dos 4 prefixos de mídia recebida | P2 |
| ARQ-49 | E2E logado da aba Arquivos no CI | PARCIAL | PARCIAL | `e2e/files-tab.spec.ts:117,137,258`: `test.skip(!CONJUNTO_LOCAL)`, só roda com banco local | Job no CI com o conjunto local, ou inclusão no portão `zapp-verify` | P2 |
| ARQ-50 | Homologação visual e relatório final do redesign | NÃO IMPLEMENTADO | NÃO IMPL. | `docs/design/` não tem `RELATORIO_REDESIGN_ARQUIVOS_*` | Capturar no banco local as 4 combinações × 3 modos × 4/6/8 colunas, em claro e escuro | P3 |
| ARQ-47 | Checklist de teclado gravado | PARCIAL | PARCIAL | `docs/design/evidence/arquivos-chat-2026-10/` só tem `diagnostico.md` e `matriz-preservacao.md` | Executar o fluxo só com teclado e registrar | P3 |
| ARQ-NP2 | Seletor "Layout" único em Contatos e Arquivos | NÃO IMPLEMENTADO | NÃO IMPL. | Dois componentes: `src/components/contacts/ContactViewSwitcher.tsx` e `src/components/inbox/tabs/FilesLayoutPopover.tsx` | Unificar em um componente | P3 |
| ARQ-01 | Diagnóstico ao vivo G1–G5 | NÃO VERIFICÁVEL | BLOQUEADO | Os bugs G1–G5 foram corrigidos só no código. A prova observada nunca foi feita (`diagnostico.md:9-10`) | Registrar como superado, ou rodar no banco local | P3 |

### Cartão de arquivo igual ao mockup (60)
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| R07/S51 | "Baixar" do menu ⋮ conforme a permissão (D06) | PARCIAL (inconsistente) | PARCIAL | O cartão e o painel respeitam a permissão (`FileCard.tsx:161-180`, `FileDetailPanel.tsx:166-187`, `FilesTab.tsx:153,443,579`), mas `FileActionsMenu.tsx:36-38` mostra sempre "Baixar · Bloqueado pela política de segurança", mesmo com permissão | Passar `downloadAllowed` ao `FileActionsMenu` e liberar o item | P2 |
| R05/S41, S43 | Play e duração do áudio **dentro da miniatura** | NÃO IMPLEMENTADO | NÃO IMPL. | `FileThumb.tsx:180-184`: o áudio mostra só o ícone `AudioLines`. A duração existe apenas para vídeo (`FileThumb.tsx:137-175`) | Círculo de play, onda e duração `0:15` na miniatura do áudio | P3 |
| R05/S42, S46 | Tocar sem abrir; testes do R05 | PARCIAL | PARCIAL | O play fica na linha de ações (`FileCard.tsx:152` `AudioPlayButton`), não na miniatura | Mover ou duplicar o play para a miniatura, com testes | P3 |
| R09/S57 | E2E `e2e/arquivos-cartao.spec.ts` | NÃO IMPLEMENTADO | NÃO IMPL. | Ausente: `ls e2e` não tem `*cartao*` | Criar o spec (autor com foto, data curta, ações) | P3 |
| R10/S60 | Documentação do cartão | NÃO IMPLEMENTADO | NÃO IMPL. | Ausente em `docs/design/` (existem só os docs de miniaturas, filtro e volume) | Escrever | P3 |
| 3 etapas visuais | Verificações visuais do mockup | NÃO VERIFICÁVEL | NÃO VERIF. | Sem registro em docs | Capturas no banco local | P3 |

### Arquivos: verificações visuais (filtro, janela, toque)
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| F08 / V02 / A07b | Pré-visualização visual do Claude | NÃO VERIFICÁVEL | NÃO VERIF. | Sem registro | Capturas | P3 |

### Consistência de design (Z01–Z03)
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| Z03 | Dicas "Nome: estado — ação" nos 6 controles | PARCIAL | PARCIAL | Cadeado e sino já seguem o padrão (`src/components/notifications/ScreenProtectionToggle.tsx:39-42`, `PushNotificationToggle.tsx:21`). O botão de tema ainda mostra "Modo claro"/"Modo escuro" (`src/components/layout/Sidebar.tsx:259,262`) | Trocar a dica do tema para "Tema: escuro — clique para claro" | P3 |
| Z02 | Ícones de categoria nas abas Tarefas, Notas e CRM 360° | NÃO IMPLEMENTADO | NÃO IMPL. | `CATEGORY_META` só aparece em `lib/journey/model.ts`, `JourneyTab.tsx`, `JourneyEventCard.tsx` e `useJourneyTimeline.ts` | Reusar o mapa nas outras 3 abas | P3 |

### Volume (sidebar S01–S50 e mídia E01–E50)
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| S05–S08 / SL-074 / E45 | Prova de som real (`audio.volume` em 5 players) | PARCIAL | NÃO IMPL. | `e2e/media-volume.spec.ts:191-204` mede o ganho 0,16 do elemento **só se** a conversa do fixture tiver áudio. Não houve reprodução real nem cobertura dos 5 players | Semear áudio e vídeo sintéticos no banco local e medir cada player | P2 |
| S46 / Q05 | E2E `quick-controls-volume.spec.ts` (B1–B5) | PARCIAL | PARCIAL | O spec existe, mas `e2e/quick-controls-volume.spec.ts:48-52` só roda com conjunto local | Rodar no CI com banco local | P3 |
| E49 | Prova audiovisual depois do deploy | PARCIAL | PARCIAL | Igual a S05–S08 | Igual a S05–S08 | P3 |
| E48 / 3 de S | Verificações de navegador | NÃO VERIFICÁVEL | NÃO VERIF. | — | Navegador logado | P3 |

### Talk Me (100 + refinamento 50)
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| TM 002/030/090/096/099 | Homologação humana, piloto e ampliação | BLOQUEADO (dono) | BLOQUEADO | Sem artefato de aceite | O dono homologa, ou decide o piloto | P2 |
| TM 097 | Janela de observação e métricas | BLOQUEADO (operação) | BLOQUEADO | Há telemetria (#2133), mas nenhuma janela definida | Definir a janela | P3 |
| TM 018/049/088 | p95 de leitura e de claim | PARCIAL | PARCIAL | Telemetria entrou em #2133 ("perf(talk-me): … telemetria"). Nenhum orçamento p95 medido em produção | Medir o p95 real | P3 |
| TM 035/068/098/100 + Ref. 004/005/009/035/041/049/050 | Economia em aba oculta, rascunho, ensaio de reversão, revisão autenticada | PARCIAL | PARCIAL | Relatórios históricos; sem revisão autenticada online | Evidências em navegador | P3 |
| 4 + 3 itens | Aceites visuais | NÃO VERIFICÁVEL | NÃO VERIF. | — | QA logado | P3 |

### Skins Opera GX (100)
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| 99/100 | Deploy e verificação em produção | BLOQUEADO | BLOQUEADO | Sem prova em produção | Assert em produção | P3 |
| CP8/CP9 (execução) | E2E das 19 skins rodando de fato | NÃO VERIFICÁVEL | BLOQUEADO | O spec existe com shell simulado (`e2e/skins-e2e.spec.ts:302,353,381,409`) e cai no projeto `chromium-authenticated` (`playwright.config.ts:133-134`), que depende do login de QA. Nenhuma execução verde foi verificada | Confirmar que roda verde no CI | P3 |
| 6/30/51/54/75/83/91/96 | QA parcial, grep de azul fixo, roving por setas, gates | PARCIAL | PARCIAL | Sem mudança | Testes de foco | P3 |

### Inbox 360, Fidelidade Carvão, Coluna/Header
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| Fid-45 / SL-200 | Cartão de produto dentro da mensagem | NÃO IMPLEMENTADO | NÃO IMPL. | Ausente: grep `ProductCard` em `src/components/inbox` não retorna nada | Componente de produto no balão | P3 |
| Fid-13 / SL-199 | Presença "Online" por contato na lista | BLOQUEADO (Evolution GO) | NÃO IMPL. | Ausente: grep `presence`/`isOnline` em `VirtualizedRealtimeList.tsx` não retorna nada | Fonte de presença na GO | P3 |
| Coluna-2 / Videochamada | Botão Vídeo | NÃO IMPLEMENTADO (atrás de flag) | NÃO IMPL. | `src/components/inbox/contact-details/ContactActionButtons.tsx:138` tem a flag `video_call=false`; `:181` mostra o toast "Videochamada estará disponível em breve." | Decidir o provedor, ou remover o botão | P3 |
| 360-resíduo / SL-207 | Composer nas outras abas | BLOQUEADO (dono) | BLOQUEADO | `src/components/inbox/chat/ConversationTabContent.tsx:133`: o chat fica `hidden` fora da aba Chat | Decisão de produto | P3 |
| 360-resíduo | Segmento, porte, CNPJ e ligações no CRM 360° | BLOQUEADO (dados) | BLOQUEADO | Campos omitidos por falta de dado | Fonte de dados | P3 |
| 360-51 / Fid-52 / SL-208 | Prints das 8 abas | BLOQUEADO → NÃO VERIFICÁVEL | BLOQUEADO | Só `ConversationTabs.cp8.test.tsx` | Capturas no banco local | P3 |
| 360-54 / Fid-53 / SL-077 | 18/22 checks funcionais por clique | PARCIAL | PARCIAL | Conferidos só por leitura de código | E2E | P3 |
| Fid-54/55 | Mobile 390 e claro com print | PARCIAL | PARCIAL | — | Capturas | P3 |

### Correção de layout (30) e tipografia (100)
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| SL-174 / L-CI | layout-guard rodando no CI sobre o repositório | NÃO IMPLEMENTADO | NÃO IMPL. | `.github/workflows/ci.yml:184` roda só `layout-guard.unit.mjs` (fixtures sintéticas, `layout-guard.unit.mjs:43-67`). O `layout-guard.mjs` sobre `src/` não está em workflow nenhum | Passo `node scripts/ui-audit/layout-guard.mjs` no ci.yml | P3 |
| L17 | Sidebar `h-full` | NÃO IMPLEMENTADO | NÃO IMPL. | `src/components/layout/Sidebar.tsx:102`: `h-screen supports-[height:100dvh]:h-[100dvh]` | Trocar por `h-full` | P3 |
| L6/L7/L9/L11/L20/L25/L30 | Padding e scroll duplos, header sticky, fechamento visual | PARCIAL | PARCIAL | Sem mudança | Medir e ajustar | P3 |
| T48–T51 | Literais de `components.css` → tokens | NÃO IMPLEMENTADO | NÃO IMPL. | `src/styles/components.css:270,274,357,377,393,407` (12/11/11/9/12/16 px) | Trocar por tokens | P3 |
| T90 | Trava para `text-[Npx]` abaixo de 12 px | NÃO IMPLEMENTADO | NÃO IMPL. | Restam 87 usos de `text-[9px]` em `.tsx` (eram 101); nenhuma trava em `scripts/` | Regra no guard de tipografia | P3 |
| T100 | Regra de tipografia no CLAUDE.md/AGENTS.md | NÃO IMPLEMENTADO | NÃO IMPL. | `AGENTS.md` não tem regra "tamanho e família só por token" | Escrever a regra | P3 |
| T35 | Medição renderizada antes/depois | NÃO IMPLEMENTADO | NÃO IMPL. | O medidor é estático | Criar | P3 |
| T33/T34/T39/T2/T3/T88/T89… (22) | 13/15 px, 9 px, baseline, guard de família | PARCIAL | PARCIAL | `text-[9px]` caiu de 101 para 87 | — | P3 |
| T43/T44/T76 | Tokens fluidos e piso de 11 px | BLOQUEADO (dono) | BLOQUEADO | — | Decisão | P3 |

### Design System Promo Gifts
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| CP2 / Fase 2 | AppHeader global (seção, busca ⌘K, pílula do usuário) | NÃO IMPLEMENTADO | NÃO IMPL. | Ausente: grep `AppHeader\|GlobalSearchTrigger` em `src/components/layout` não retorna nada | Implementar, ou o dono cancela | P3 |
| CP3 / SL-171 | BreadcrumbBar + "Teletransporte" | PARCIAL | NÃO IMPL. | A trilha voltou no `PageHeader` (`src/components/layout/PageHeader.tsx:5-7`, #2819). Ausente: grep `Teletransporte` não retorna nada | Barra sticky com voltar | P3 |
| CP6 / SL-172 | StarBackground | NÃO IMPLEMENTADO | NÃO IMPL. | Ausente: grep `StarBackground` não retorna nada | Dono decide cancelar | P3 |
| CP11 / CP12 | QA de fidelidade | PARCIAL / NÃO VERIF. | idem | Só 1440×900 | QA | P3 |

### Reauditoria R2-INB e Segunda leva SL
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| R2-INB-021 (resto) | "Adicionar tag" no header e os comandos /note e /tag | PARCIAL | NÃO IMPL. | Favoritar, fixar, responder depois e denunciar existem (ver Fechados). Tag e notas seguem removidas (`ChatPanelHeader.tsx:233`, `slashCommandsData.ts:31`) | Ligar a tag e a nota à conversa, se o negócio quiser | P3 |
| R2-INB-021 (apply) | RPC `remind_me_about_message` em produção | NÃO VERIFICÁVEL | — | Migration `supabase/migrations/20261126221500_remind_me_about_message.sql` (26/11) não consta no ledger do snapshot de 25/11 (`docs/contexto/supabase/migrations.md`, 0 ocorrências). `useRemindMessage.ts:46` chama a RPC | Confirmar o apply. Sem ele, "Responder depois" falha | P1 |
| SL-197 | Tentativas por mensagem (`message_attempts`) | PARCIAL | NÃO IMPL. | A tabela existe no banco (`docs/contexto/supabase/tables/public/message_attempts.md`) e a edge grava (`supabase/functions/message-delivery/index.ts`). A tela não lê o erro por tentativa (`src/components/inbox/chat/messageSendTimeline.ts:28-31`) | Ler `message_attempts` na timeline de envio | P3 |
| SL-201 | Recursos exclusivos da GO | PARCIAL | NÃO IMPL. | Enquete é enviada pela fila (`AdvancedMessageMenu.tsx:181-188`). Silenciar ou fixar chat, carrossel, comunidades e newsletter estão ausentes | Ações restantes; confirmar se a enquete chega à GO | P3 |
| SL-206 | Deep link `?contact=` / `?message=` na Inbox | PARCIAL | NÃO IMPL./PARCIAL | Presets entregues (#2224, `InboxSavedFiltersMenu.tsx`, `useInboxFilterPresets.ts`). Ausente: grep `get('contact')` em `components/inbox`, `hooks/inbox` e `pages` não retorna nada | Ler `?contact=` e abrir a conversa | P3 |
| SL-070 (servidor) | Fila quando o WhatsApp cai | BLOQUEADO (dono) | — | `docs/contexto/regras/07-REGRAS-DE-NEGOCIO.md:102,117`: decisão (A) falhar ou (B) fila, pendente do dono | Decisão | P2 |
| SL-017 | Banner da janela de bloqueio da Meta | NÃO VERIFICÁVEL | NÃO VERIF. | Não localizado em `src/components/inbox` | Conferir com a frente multi-conexão | P3 |

### Planos novos de 11/10 e ordem das abas
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| Login K1 | Seta do "Entrar" ao lado do texto e contraste do gradiente | NÃO VERIFICÁVEL | planejado | É visual; o código do login V3 existe (ver Fechados) | Captura em claro e escuro | P3 |
| Arquivar: ADR passo 4 | Preenchimento inicial de `waiting` em produção | NÃO VERIFICÁVEL (sem cartão) | planejado | `PLANO_ARQUIVAR_E_CONTADORES_2026-10-11.md`, seção Riscos: "cartão não criado, sem aprovação". Enquanto isso, "Aguardando" mostra 0 | O dono aprova o backfill | P2 |
| Banner 20 | Badge de SalesView com valor maior que 0 no navegador | NÃO VERIFICÁVEL | idem | `PLANO_ORDEM_BANNER_SUPERIOR_20_ETAPAS_2026-09-30.md:386` | QA com uma conversa que tenha compras | P3 |

## Fechados desde 11/10
| ID | Funcionalidade | Evidência | Commit/PR se souber |
|---|---|---|---|
| ARQ-19 | Encaminhar por item (cartão, lista, tabela, detalhes) | `FileCard.tsx:185-187` (`onClick={onForward}`); `FilesTab.tsx:582` (`onForward: (item) => openForward([item])`); `FileDetailPanel.tsx:190`; testes afirmam a ausência de "Disponível em breve" (`__tests__/FileCard.test.tsx:178`) | #3004 (13/11) |
| R01–R03 (S01–S27) | Autor, foto e data curta do arquivo | `FilesTab.tsx:6,152` (`useMediaSenderProfiles`); `FileCard.tsx:13,58,139` (`SenderAvatar`, `formatCardDate`) | "feat: foto e nome do remetente no cartão de arquivo (R01)" (28/10) |
| R04 | Layout do cartão (nome / tipo·tamanho / data / remetente; olho, baixar, encaminhar, ⋮) | `FileCard.tsx:8,139-195` | idem |
| R06 (S47, S48) | Lista e Tabela com foto e nome de quem enviou | `FilesListView.tsx:10,127`; `FilesTableView.tsx:13,169,231` ("Enviado por") | — |
| R07 (S49, S52) | Detalhes com "Enviado por" e foto, Baixar por permissão, Encaminhar habilitado | `FileDetailPanel.tsx:151-152,166-190` | — |
| R08 (S55, S56) | Subtítulo e filtro por remetente | `FilesTab.tsx:94-108` (`senderFilterKey`), `:459-460` ("Todos os arquivos, mídias e documentos desta conversa.") | — |
| R2-INB-060 | Prévia quebrada ao trocar de item nos detalhes | `FileDetailPanel.tsx:69-70`: o erro é guardado por URL (`failedUrl === displayUrl`) e reseta ao mudar | — |
| A06b | Nome acessível do play com o nome do arquivo | `AudioPlayButton.tsx:219,227,249` (`labeled(...)` acrescenta o nome) | — |
| M07 / F10 / S50 / Q07 | Docs da aba Arquivos, do filtro de data e dos controles de volume | `docs/design/ARQUIVOS_MINIATURAS_E_FIGURINHAS.md`, `ARQUIVOS_FILTRO_DATA.md`, `CONTROLES_VOLUME_SIDEBAR.md` | — |
| Z01 | Fonte única do cálculo de período | `src/lib/filesPeriod.ts:2-7` importa `@/lib/journey/periodRange` | — |
| E18 / SL-020 | Contraste do player e do slider | `src/components/inbox/__tests__/contrastePlayerSlider.test.tsx:2,33` (limiares 4,5:1 e 3:1). Execução não verificada | — |
| R2-INB-003 | Mensagens interativas (botões e listas) | `useChatPanelHandlers.ts:630-674`: lista e botões vão para a fila canônica (`media_meta->outbound_delivery_payload`); toast só depois do aceite | (confirmado também por outro agente) |
| R2-INB-021 (principal) | Favoritar, fixar, responder depois e denunciar mensagem | `MessageActionMenuItems.tsx:13-16,121-165`, montado em `MessageHoverToolbar.tsx:8`; tabelas em `20261011125915_message_favorites_pins_reports.sql`, presentes no banco ao vivo (`docs/contexto/supabase/tables/public/message_pins.md`) | #3395 (26/11) |
| SL-198 | Timeline / histórico de envio no balão | `MessageHoverToolbar.tsx:7,45` monta `MessageSendHistorySheet` | — |
| SL-070 (navegador) | Fila offline em IndexedDB com trava entre abas | `src/lib/offlineQueue.ts:130-198`, `src/lib/crossTabDrainLock.ts`, consumida em `src/services/outbound-message.service.ts:401-446` | #2333 (28/10) |
| SL-071 | Contador "Resolvidas" pelo status real | `src/hooks/inbox/chipCounts.ts:81-83`; `ConversationListSidebar.tsx:389-393` passa `chipCounts` (o cálculo antigo em `StatusChips.tsx:53` virou fallback sem uso nessa rota) | — |
| SL-206 (parte) | Presets de filtros salvos | `InboxSavedFiltersMenu.tsx`, `useInboxFilterPresets.ts` | #2224 (24/10) |
| L27 | layout-guard verde | `node scripts/ui-audit/layout-guard.mjs` → "0 violations across 53 view files" (rodado em 28/11) | — |
| TM 025/046/074/037 | Ler o histórico **antes** de aceitar | `src/features/talk-me/TalkMeView.tsx:411-423` (`fetchPendingMessages`), `:715` ("Ver histórico (N mensagens pendentes)") | #2130 (21/10) |
| TM 085 / Ref. 044 | E2E do Talk Me | `e2e/talk-me.spec.ts:282,321,331` (shell simulado) | #2132 (21/10) |
| Skins CP8/CP9 (18 etapas, código) | E2E das 19 skins (vars, claro, raio, sincronia entre abas) | `e2e/skins-e2e.spec.ts:302,353,381,409`. Execução no CI não verificada | — |
| Volume V1–V2 (novo) | Painel de volume em dial circular, ~30% menor | `src/components/ui/VolumeDial.tsx:3,125` (movimento reduzido), `:275-276` (gradiente por `--primary`, segue as skins); `VolumeSliderPopoverContent.tsx:6,121`; `SoundVolumeControl.tsx:195` `w-40` (160 px) | — |
| Login L1–L4, T1 (novo) | Login com fundo de mapa-múndi e textos V3 | `src/pages/Auth.tsx:9-14` (`HeroBenefits`, `SocialProof`, `hero-worldmap.webp`), `:70,76,102,187`; `src/components/auth/__tests__/HeroBenefits.test.tsx` | #3137 (WebP, 15/11) |
| Badge B1–B2 (novo) | Chip "Arquivadas" com contador e filtro | `StatusChips.tsx:11,72`; `useInboxFilters.ts:42,210` | — |
| Arquivar E1/E2/W1/H1/I1 (novo) | Arquivar grava `archived`, reabre em mensagem nova, aceita `waiting→archived`, contadores pela regra da lista | Migrations `20261014160000_ingest_inbound_message_reabre_conversa.sql` e `20261016010011_set_conversation_status_waiting_para_archived.sql`, ambas no ledger ao vivo (`docs/contexto/supabase/migrations.md`); `CloseConversationDialog.tsx:277` usa a RPC; `chipCounts.ts` | #3082/#3083/#3084 (14/11), #2813, #2459 |
| Contadores G1–G2 (novo) | Chips acompanham busca e filtros | `useInboxFilters.ts:244` (`chipCounts`); `ConversationListSidebar.tsx:389-393` | — |
| Banner 20 (19 etapas) | Ordem das 8 abas + semântica de tablist | Registro em `PLANO_ORDEM_BANNER_SUPERIOR_20_ETAPAS_2026-09-30.md:88-96` | #1257, #2120 (27/10) |

## Fachadas e promessas visíveis que não funcionam
- **Encaminhar para grupo pelo chat**: o diálogo mostra a aba Grupos (`ForwardMessageDialog.tsx:47-50`, chamado sem `targets` em `ChatDialogs.tsx:71`). Ao escolher um grupo, todo envio falha com "Encaminhamento para grupos ainda não é suportado." (`useChatPanelHandlers.ts:430`).
- **"Baixar" no menu ⋮ do arquivo**: aparece sempre como "Bloqueado pela política de segurança" (`FileActionsMenu.tsx:36-38`), inclusive para quem tem permissão e consegue baixar pelo botão do mesmo cartão (`FileCard.tsx:173-180`). A mensagem é falsa para esse perfil.
- **"Responder depois"**: o menu existe (`MessageActionMenuItems.tsx:137-144`) e chama a RPC `remind_me_about_message` (`useRemindMessage.ts:46`), cuja migration de 26/11 não aparece no ledger do snapshot de 25/11. Se não foi aplicada, o clique dá erro. NÃO VERIFICADO.
- **Videochamada**: atrás da flag `video_call` (desligada por padrão). Quando ligada, o botão só mostra o toast "Videochamada estará disponível em breve." (`ContactActionButtons.tsx:138,181`).
- **Documento aberto pelo chat sai do ZAPP**: `MediaPreview.tsx:83` abre a URL assinada em nova aba, contra a política D2 que a aba Arquivos cumpre.
- **"Aguardando" mostra 0**: é esperado pelo plano, porque falta o backfill de `waiting` (ADR passo 4) que o dono não aprovou. O atendente pode ler isso como "fila vazia" (`PLANO_ARQUIVAR_E_CONTADORES_2026-10-11.md`, Riscos).
- **Fora dos planos, ainda presentes**: `shadow-[0_0_…]` contra `docs/design-system/glows.md` em 3 arquivos (`TalkMeView.tsx`, `AIStatsWidget.tsx`, `TalkXCampaignWizard.tsx`); selo de canal legado com cores (instagram/telegram) em `VirtualizedRealtimeList.tsx:60-62`, contra a regra "sem selo de canal".
