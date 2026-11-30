# Contatos, CRM 360, SalesView, Journey e E-mail — revalidação 28/11/2026
Fontes lidas: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (anexo inteiro, cerca de 300 linhas de pendência); `docs/pendencias/*` da área (111 arquivos que citam o anexo 04, espelho do anexo); `PLANO_CONTATOS_POR_JORNADA_2026-10-08.md` (130, CT-001–CT-130); `PLANO_CONTATOS_REDESIGN_100_ETAPAS_2026-10-12.md` + `PLANO_CONTATOS_REDESIGN_REV2_2026-10-12.md` (100, RD-001–RD-100); `PROMPT_IMPLEMENTACAO_REDESIGN_CONTATOS_ZAPP_WEB_V2.md` (74 seções, tratado como 1 bloco); `PLANO_CORRECAO_CONTATOS_CABECALHO_FAB_60_ETAPAS_2026-10-20.md` (60); `PLANO_CONTATOS_CABECALHO_BOTAO_VERDE_50_ETAPAS_2026-09-30.md` (50); `PLANO_JOURNEY_HISTORICO_COMPLETO_100_ETAPAS_2026-10-07.md` (100 S + 11 K); `PLANO_SIDEBAR_CONTATO_3_SECOES_100_ETAPAS_2026-10-02.md` (100); `PLANO_SALESVIEW_JOURNEY_50_ETAPAS_2026-10-02.md` (50); `PLANO_EMAIL_NAVY_100_ETAPAS_2026-10-02.md` (80 critérios de aceite + 3 residuais); `PLANO_EMAIL_SIDEBAR_CONTATO_50_ETAPAS_2026-10-03.md` (50); `PLANO_EMAIL_ALERTAS_NAO_LIDO_12_ETAPAS_2026-10-07.md` (12); `PLANO_EMAIL_LINK_CONTATO_14_ETAPAS_2026-10-07.md` (14); `docs/crm-external-grants.md` (GATE C/F97); itens CRM-R*, LOV, DIF, PAR, Y14, Y24 e W4 do anexo 04 (36). Código: `src/components/{contacts,inbox/tabs,inbox/tabs/journey,inbox/contact-details,email,gmail,security}`, `src/hooks/{contacts,crm,chat/journey,gmail,security}`, `src/lib/journey`, `supabase/migrations` (> 20261010), `docs/contexto/supabase/*` (snapshot ao vivo), `.env.production`, `.github/workflows/crm-sync-worker.yml`.

Observação: o redesign do módulo foi entregue em #3325 (`d19cc8d0`, 22/11), que segue o plano `PLANO_CONTATOS_DESIGN_130_ETAPAS.md` (fases 0–M). **Esse plano não está no repositório.** Por isso os RD foram conferidos por artefato, não item a item.

## Placar
| Plano/fonte | Itens | Concluído | Parcial | Não impl. | Bloqueado | Não verif. | Cancelado |
|---|---|---|---|---|---|---|---|
| Contatos 100 etapas (29/09) | 100 | 97 | 2 | 0 | 1 | 0 | 0 |
| Contatos por jornada CT-001–CT-130 | 130 | 8 | 28 | 93 | 1 | 0 | 0 |
| Redesign RD-001–RD-100 (12/10 + rev2) | 100 | 45 | 5 | 0 | 0 | 50 | 0 |
| Prompt implementação redesign (bloco) | 1 | 0 | 0 | 0 | 0 | 0 | 1 |
| Correção cabeçalho/FAB 60 (20/10) | 60 | 0 | 0 | 0 | 0 | 0 | 60 |
| Cabeçalho botão verde 50 (30/09) | 50 | 0 | 0 | 0 | 0 | 0 | 50 |
| Sidebar contato 3 seções (02/10) | 100 | 62 | 1 | 9 | 0 | 28 | 0 |
| SalesView + Journey 50 (02/10) | 50 | 42 | 5 | 0 | 0 | 1 | 2 |
| Journey histórico S001–S100 | 100 | 65 | 17 | 16 | 0 | 2 | 0 |
| Journey fase K (K01–K11) | 11 | 3 | 0 | 8 | 0 | 0 | 0 |
| E-mail NAVY (80 critérios) | 80 | 78 | 0 | 0 | 2 | 0 | 0 |
| E-mail NAVY residuais (EN-025, EN-088, ADV-1) | 3 | 1 | 1 | 0 | 0 | 1 | 0 |
| E-mail sidebar ES-01–ES-50 | 50 | 42 | 4 | 2 | 2 | 0 | 0 |
| E-mail não lido U01–U12 | 12 | 6 | 0 | 1 | 0 | 5 | 0 |
| E-mail link do contato E01–E14 | 14 | 8 | 1 | 0 | 0 | 5 | 0 |
| CRM externo (R2, R3, R4, C-1, LOV-T3/T6, DIF-2, PAR-073/074, 3.5b) | 10 | 2 | 4 | 2 | 2 | 0 | 0 |
| Paridade e-mail PAR-081/082/083 | 3 | 0 | 1 | 2 | 0 | 0 | 0 |
| A11y Y14 | 11 | 2 | 2 | 0 | 0 | 7 | 0 |
| RLS Y24 | 9 | 4 | 2 | 0 | 0 | 3 | 0 |
| Performance W4 | 3 | 0 | 1 | 2 | 0 | 0 | 0 |
| **Total** | **897** | **465** | **74** | **135** | **8** | **102** | **113** |

## Pendências (não implementadas ou parciais, bloqueadas, não verificáveis)
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|

### Contatos 100 etapas
| C100-11 | Desligar as edges sicoob-bridge | BLOQUEADO (admin do Supabase) | BLOQUEADO | `supabase/deployment-manifest.json:15` `orphan_allowlist: ["sicoob-bridge","sicoob-bridge-reply"]`; vault ainda tem `sicoob_service_role_key` (`docs/contexto/supabase/vault.md`) | Apagar as 2 edges do projeto, tirar da allowlist e remover o segredo do vault | P2 |
| C100-94 | Seção "Contatos" nas regras do agente | PARCIAL | PARCIAL | `CLAUDE.md` agora é só `@AGENTS.md`; as regras de domínio estão em `docs/agentes/regras-dominio.md` (as 4 linhas pedidas não foram conferidas) | Pôr em `regras-dominio.md`: 6 tipos, Sicoob, `delete_contact`, `contactTypeConfig.tsx` | P3 |
| C100-95 | Receitas SQL do runbook testadas | PARCIAL | DIVERGENTE | `docs/runbooks/contatos-exclusao-e-legados.md` existe; nenhum registro de execução | Rodar as 2 receitas no Postgres descartável e registrar a saída | P3 |

### Contatos por jornada (CT)
| CT-001 | Medição inicial de cliques/segundos | NÃO IMPLEMENTADO | NÃO | ausente: nenhum doc de medição J1 | Medir a linha de base | P2 |
| CT-003 | 150+ contatos de teste locais | PARCIAL | NÃO | `scripts/db/seed-contatos-redesign-local.sql` + `.sh` + `scripts/ci/seed-contatos-redesign-local.unit.mjs` (semente do RD-009) | Confirmar que tem 150+ contatos variados e vários vendedores (não contado) | P2 |
| CT-004 | Fixtures Singu canônicas | PARCIAL | PARCIAL | `src/services/crm/singu-adapter.mock.ts` (amostra) | Fixtures completo/incompleto/longo | P3 |
| CT-006/CT-007 | Card e lista com os 9 campos Singu | NÃO IMPLEMENTADO | NÃO | `src/hooks/contacts/useContactsV2Flags.ts:19` "as telas v2 ainda não existem"; o card redesenhado (#3325) não tem cargo, RFM nem último pedido | Campos comerciais do Singu no card, na lista e na tabela | P1 |
| CT-009 | Barra em 1 linha no celular | PARCIAL | NÃO | `ContactToolbar.tsx:101` (`flex-wrap`, design `zc-tools`) | Prova a 390 px de que o 1º contato aparece sem rolar | P3 |
| CT-010 | Estados de erro e de Singu indisponível | PARCIAL | NÃO | `ContactEmptyState.tsx:8` tem `error`/`unavailable`, mas `ContactContentArea.tsx:126-136` nunca os passa (erro vira "nenhum contato") | Ligar `error` de `useContactsSearch.ts:120` ao estado de erro | P2 |
| CT-011 | Busca na 1ª letra | PARCIAL | PARCIAL | `ContactToolbar.tsx:97-105` usa `useContactSearchV2` só com `contacts.v2.toolbar` ligado (padrão desligado) | Ligar a sub-chave em produção ou tornar o padrão | P3 |
| CT-012–CT-017 | Filtros do Singu (banco, Edge, painel, cargo/depto, opções) | NÃO IMPLEMENTADO | NÃO | `ContactAdvancedFilters.tsx` só com filtros locais | RPC por telefones + ação na `crm-integration` + interface | P1 |
| CT-018 | Filtros salvos completos | PARCIAL | PARCIAL | `FilterPresets.tsx:45,53` (só localStorage) | Renomear, atualizar, padrão e guardar no servidor | P3 |
| CT-019 | Ordenação comercial | PARCIAL | PARCIAL | `ContactToolbar.tsx:25-29` (5 ordenações por nome/data) | Último pedido, tempo sem comprar e RFM | P2 |
| CT-020 | Abas por tipo legíveis no celular | PARCIAL | PARCIAL | `ContactTypeTabs.tsx` (refeito em #3325) | Confirmar o aviso de rolagem a 390 px | P3 |
| CT-021 | Vendedor vê só os próprios contatos | NÃO IMPLEMENTADO | NÃO | `docs/contexto/supabase/functions/public/can_edit_contact__ae23cf1720d1d7b1.sql:13-18`: quem é membro da fila (`queue_members`) ainda vê o contato | Migration da regra por papel + decisão sobre contatos sem dono | P1 |
| CT-023/CT-024 | Lote Singu com campos novos | NÃO IMPLEMENTADO | PARCIAL | `useExternalContact360Batch.ts` (8 campos) | Cargo, depto, apelido, último pedido e ativo no lote | P2 |
| CT-026/CT-027 | Teclado e a11y da J1 | PARCIAL | NÃO | setas/Home/End em `ContactContentArea.tsx:115-119`; `ContactViewsKeyboard.test.tsx` | Atalhos de buscar/abrir; leitor de tela ponta a ponta | P3 |
| CT-028, CT-030 | Orçamento de desempenho e E2E da J1 (3 cliques/5 s) | NÃO IMPLEMENTADO | NÃO | ausente | Medição e spec | P2 |
| CT-029 | Roteiro visual reutilizável | PARCIAL | NÃO | `e2e/contacts-snapshots.spec.ts` e 8 PNG em `docs/audits/CONTATOS_REDESIGN_BASELINE_2026-10-12.md` | Estender para ficha, diálogos e celular | P3 |
| CT-031 | Ficha em seções | PARCIAL | NÃO | `ContactDetailPanel.tsx:196-199` abas Visão geral/Perfil Singu/Histórico/Anotações | Seções Profissional e Comercial com dados do Singu | P2 |
| CT-032/CT-033/CT-035 | Dados profissionais, comerciais e hook único | NÃO IMPLEMENTADO | NÃO | a ficha não tem bloco comercial do Singu | Seções + hook único | P2 |
| CT-036 | Ficha 360 completa | PARCIAL | PARCIAL | `ExternalContact360Panel` montado só no inbox (`src/components/inbox/ContactDetails.tsx:151`) | Levar para a ficha do módulo | P3 |
| CT-037/CT-038 | Resumo de interações e briefing | PARCIAL | NÃO | `ContactIntelligencePanel` montado no inbox (`ContactDetails.tsx:133`); não está na ficha do módulo | Resumo na ficha do módulo | P3 |
| CT-039/CT-040 | Aniversário/redes; contato sem vínculo | PARCIAL | PARCIAL | `ContactDetailPanel.tsx` SinguTab "não encontrado" + "Buscar no CRM" (linhas 314-340) | Aviso de aniversário no mês na ficha | P3 |
| CT-041–CT-050 | Ficha da empresa (contrato, Edge, tela, compras, E2E) | NÃO IMPLEMENTADO | NÃO | ausente fora do painel de e-mail | Edge + tela só de consulta | P2 |
| CT-051 | KPIs filtram ao clicar | NÃO IMPLEMENTADO | NÃO | `ContactStatsCards.tsx`/`ContactKpiCard.tsx`: nenhum `onClick` | `onClick` que aplica o filtro | P3 |
| CT-052 | Avatar com cor estável | PARCIAL | PARCIAL | `ContactPortrait.tsx` (novo) | Confirmar a cor estável por pessoa | P3 |
| CT-053–CT-056, CT-058–CT-060 | Telefone único, tempo sem comprar, RFM, selo ativo, endereço→mapa, qualidade, revisão J2 | NÃO IMPLEMENTADO | NÃO | dependem do CT-023 | — | P2 |
| CT-057 | Mapa/analytics sob controle | PARCIAL | PARCIAL | `ContactViewSwitcher.tsx` "Mais" | Teto de custo do Mapbox | P3 |
| CT-061 | Conversar com um toque | PARCIAL | PARCIAL | ação no card/lista (`ContactCard.tsx`) | Medir na ficha | P3 |
| CT-062–CT-065 | Agir sem revelar e sem copiar | NÃO IMPLEMENTADO | NÃO | copiar ativo em `sidebar/SidebarRow.tsx:30,80` e `EmailContactPanel.tsx:89` (#3006 até reforçou o aviso de cópia); `emailTo` na URL (`EmailChatInbox.tsx:31`) | Tirar os botões de copiar e o e-mail da URL | P1 |
| CT-066–CT-070 | Menu, estados, atalhos, recentes, E2E J3 | NÃO IMPLEMENTADO | NÃO | ausente | — | P3 |
| CT-071–CT-080 | Edição com aprovação no Singu | NÃO IMPLEMENTADO | NÃO | a edição ainda grava direto em `contacts` | Fluxo completo | P2 |
| CT-081 | Filtro de tags e/ou/sem | PARCIAL | PARCIAL | filtro de 1 tag em `ContactAdvancedFilters.tsx` | e/ou/"sem a tag" | P3 |
| CT-082 | Trocar responsável com histórico | PARCIAL | PARCIAL | `BulkActionsBar.tsx:123` atribui em massa, sem histórico | 1 a 1 + histórico | P2 |
| CT-083 | Detectar duplicados | PARCIAL | PARCIAL | checagem só no formulário | Detecção na base | P3 |
| CT-085 | Mesclar 2–3 com prévia | PARCIAL | PARCIAL | `merge_contacts_atomic` ainda apaga de verdade os secundários (`20261114120500_merge_contacts_phone_secundario_unique.sql:132`) | Limite de 3 + lixeira em vez de apagar | P3 |
| CT-086/CT-087 | Lixeira 30 dias + telas | PARCIAL | PARCIAL | soft delete existe; `restore_contact` ausente (grep vazio); `/admin/auditoria-contatos` (`AppRoutes.tsx:162`) só lista exclusões e bloqueios | RPC de restaurar/apagar de vez + tela | P2 |
| CT-088/CT-089 | Tirar a edição em massa; seleção ≤ 3 | NÃO IMPLEMENTADO | NÃO | `BulkActionsBar` montada (`ContactsView.tsx:368`) com tag/atribuir/tipo em massa | Remover e limitar a seleção | P2 |
| CT-090 | E2E J4 | NÃO IMPLEMENTADO | NÃO | ausente | — | P3 |
| CT-092 | Bloqueio lê a política do servidor | NÃO IMPLEMENTADO | NÃO | `useMyContactProtectionPolicy` só é usado no próprio painel admin (`ContactProtectionPolicyPanel.tsx:218`) | Aplicar a política nas telas de contato | P1 |
| CT-093 | Bloquear copiar/imprimir/arrastar | PARCIAL | NÃO | só o retrato: `draggable` + menu do botão direito (`__tests__/ContactPortrait.protecao.test.tsx:43`) | Bloqueio nas áreas de dados, guiado pela política | P1 |
| CT-094–CT-100 | Marca d'água, máscara no servidor, registro de revelação, limite 100/h, alerta | NÃO IMPLEMENTADO | NÃO | grep `reveal`/`contact_access`/`watermark` sem resultado em `src/` e `supabase/migrations` | Tudo | P1 |
| CT-101 | Painel de acessos | PARCIAL | NÃO | `ContactAuditTrailPanel.tsx` (trilha de exclusão/bloqueio, #3412), não de acessos | Painel de quem viu/revelou | P2 |
| CT-102–CT-110 | Regra única de copiar, chat, anexos, logs sem PII, guarda de CI, ataque, revisão, docs | NÃO IMPLEMENTADO | NÃO | ausente | — | P2 |
| CT-111/CT-112 | Documentos "Pedido ao Singu" | NÃO IMPLEMENTADO | NÃO | só citados em `src/types/contactSingu.ts:6` | Escrever os 2 pedidos | P1 |
| CT-113 | Testes de contrato Singu | NÃO IMPLEMENTADO | NÃO | — | — | P3 |
| CT-114 | Validação com dados reais | BLOQUEADO (Singu entregar dados) | BLOQUEADO | — | — | P2 |
| CT-115–CT-120 | Liberação, telemetria, medição final, a11y, docs, limpeza | NÃO IMPLEMENTADO | NÃO | as sub-chaves `contacts.v2` existem, mas nenhuma tela v2 | — | P3 |
| CT-121–CT-130 | Visibilidade por tipo e por atendimento | NÃO IMPLEMENTADO | NÃO | ausente | Depende do CT-021 + decisão | P2 |

### Redesign RD-001–RD-100
| RD-003, 019, 030, 040, 050, 060, 070, 080, 090 | Guia de composição e revisões visuais por fase | NÃO VERIFICÁVEL | — (plano novo) | visual feito em #3325; não há registro de revisão por fase | Revisão do designer com os PNG `contatos-*-{dark,light}.png` | P3 |
| RD-015–018, 022, 023, 025–029, 031–039, 043, 044, 054–059, 064–067, 079, 084, 089, 093–095, 099 | Composição, toolbar, abas, card, tabela, celular, a11y, desempenho, limpeza | NÃO VERIFICÁVEL | — | arquivos refeitos em #3325 (66 arquivos); o plano de 130 etapas que o PR segue não está no repo | Conferência item a item no navegador (390/768/1280/1672) | P3 |
| RD-010 | Roteiro de captura + fecho da Fase A | PARCIAL | — | baseline em `docs/audits/CONTATOS_REDESIGN_BASELINE_2026-10-12.md`; os PNG de 1672 px passam de 300 KB e o script sai com EXIT=1 (#3325) | Comprimir os PNG | P3 |
| RD-020 | Fidelidade contra `design-medidas.json` | PARCIAL | — | `docs/design/contatos-redesign-2026-10-12/design-medidas.json`; sobram +23/+25 px em 768–1672 (#3325) | Decidir se a linha tags+completude fica | P3 |
| RD-047 | Erro e Singu indisponível na lista | PARCIAL | — | ver CT-010 | Ligar o estado de erro | P2 |
| RD-096 | E2E do módulo redesenhado | PARCIAL | — | só `chromium-a11y` 17/17 citado em #3325 | E2E funcional nos 3 navegadores | P3 |
| RD-100 | Documentação/revisão final | PARCIAL | — | seção no `FEATURE_REGISTRY.md` | Revisão final contra o design | P3 |

### Sidebar do contato 3 seções
| SB-01/85/87 | Capturas antes/depois/celular | NÃO IMPLEMENTADO | NÃO | `docs/design/evidence/sidebar-3-secoes/` só tem `orfaos.md` | PNG | P3 |
| SB-03 | Script de cobertura Singu | NÃO IMPLEMENTADO | NÃO | ausente: `scripts/db-audit/singu-sidebar-coverage.sql` | — | P3 |
| SB-07 | Registrar decisões D1–D7 | NÃO IMPLEMENTADO | NÃO | plano sem mudança desde 12/10 | — | P3 |
| SB-08–SB-23 | RPC `get_contact_sidebar_by_phone` no Singu | NÃO VERIFICÁVEL | NV | fica em outro repo/banco | Confirmar no Singu | P1 |
| SB-92 | Smoke da edge em produção | PARCIAL | PARCIAL | — | Smoke autenticado | P2 |
| SB-93 | Mapa de impacto da flag | NÃO IMPLEMENTADO | NÃO | ausente: `flag-impacto.md` | — | P3 |
| SB-94–SB-96 | Verificar com contatos reais | NÃO VERIFICÁVEL | BLOQUEADO | flag do build ligada (`.env.production:15`) | Conferir logado em produção | P2 |
| SB-97/SB-99/SB-100 | Docs técnicos, PAINEL, relatório §9 | NÃO IMPLEMENTADO | NÃO | `docs/CRM360_TECHNICAL_DOCS.md` sem mudança desde 12/10 | Atualizar | P3 |
| SB-02/04/06/32/82–84/86/89 | Medições e deploy | NÃO VERIFICÁVEL | NV | — | — | P3 |

### SalesView + Journey 50
| S15 | Teste negativo do "+ Novo" | PARCIAL | PARCIAL | `SalesViewTab.test.tsx:57-90` só tem casos positivos | Caso de erro de insert | P3 |
| S41/S42/S43 | Console limpo, prints escuros, contraste medido | PARCIAL | PARCIAL | sem evidência nova | Remedir | P3 |
| S46 | Lição "não reintroduzir %" | PARCIAL | PARCIAL | `docs/agentes/regras-dominio.md:36` ainda proíbe, e o Journey já mostra % real (`JourneyTab.tsx` `trendOf`) | Corrigir o texto da regra | P3 |
| S50 | Documentação | NÃO VERIFICÁVEL | NV | — | — | P3 |

### Journey S001–S100 e K
| S004–S008 | Provas (limites, seed, autor de e-mail, event_types) | NÃO IMPLEMENTADO | NÃO | §8 do plano continua "A preencher" | — | P3 |
| S025 | Gravação da ligação como alvo do clique | PARCIAL | NÃO | mapeador existe; o clique em ligação cai no aviso (`JourneyTab.tsx` `onOpen`) | Abrir o `RecordingPlayer` | P2 |
| S031–S042 | Autor e "De→Para" de notas, tarefas, transferências e propostas | PARCIAL | NÃO | colunas lidas (`useJourneyTimeline.ts:100-101`), mas `mapJourneyEvents` é chamado **sem `names`** (`useJourneyTimeline.ts:728`) e o mapeador põe o **UUID cru** no lugar (`mappers.ts:292-293,760-761,856-859,979`) | Resolver id → nome (`useJourneyActors.ts` existe sem consumidor) | P1 |
| S049 | Guardar o período escolhido | NÃO VERIFICÁVEL | NÃO | `JourneyTab.tsx` só usa `useState` | Confirmar se a etapa pede persistir | P3 |
| S053 | Filtro de usuário com foto e nome | PARCIAL | NÃO | `JourneyTab.tsx` `usuarios`: só o logado tem nome; os outros viram "Atendente" | Mesmo resolvedor de nomes | P2 |
| S063 | Foto e nome de quem agiu | PARCIAL | NÃO | `JourneyTimeline.tsx:94-105` sem `names`/`resolve` vindos da aba | Ligar `useJourneyActors` | P2 |
| S087–S094 | Clique abre e-mail, ligação, nota, tarefa, arquivo, proposta e evento | NÃO IMPLEMENTADO | NÃO | `JourneyTab.tsx` `onOpen`: só mensagem abre; o resto mostra toast "ainda não abre" | J14–J17 | P2 |
| S095 | Teste "nada sai do sistema" | NÃO IMPLEMENTADO | NÃO | grep `Exportar|download|copiar` sem resultado nos testes do Journey | Teste | P3 |
| S096 | Paginação por rolagem | PARCIAL | PARCIAL | botão "Carregar mais" (`JourneyTab.tsx` fim) | Rolagem infinita | P3 |
| S097 | Teclado e leitor | PARCIAL | NÃO | cartão é `<button>` com `aria-label` (`JourneyEventCard.tsx:19-21,209`); Enter só abre mensagem | Depende do S087+ | P3 |
| S098 | E2E `e2e/journey.spec.ts` | NÃO IMPLEMENTADO | NÃO | ausente em `e2e/` | Spec | P3 |
| S099 | Orçamento de bundle | NÃO VERIFICÁVEL | NÃO | — | Medir | P3 |
| S100 | Documentação | NÃO IMPLEMENTADO | NÃO | plano §8 vazio | — | P3 |
| K01–K04, K07, K08, K10, K11 | Marcos, separador de silêncio, setas/borda, filtros fixos, balões, folha no celular, E2E, docs | NÃO IMPLEMENTADO | NÃO | grep `sticky|dias sem|Sheet` sem resultado em `src/components/inbox/tabs/journey/` | — | P3 |

### E-mail
| AC-002/AC-010 | Certificação visual contra a referência | BLOQUEADO (dono fornecer o PNG) | BLOQUEADO | `01_EMAIL_DIRECAO_VISUAL.png` ausente em `docs/` | PNG | P3 |
| EN-088 | Memória/GPU em navegador real | PARCIAL | PARCIAL | só medição em jsdom | Playwright | P3 |
| ADV-1 | Advisors do backend de e-mail | NÃO VERIFICÁVEL | NV | — | Rodar os advisors | P2 |
| ES-03 | Dicionário Singu vivo | BLOQUEADO (admin Singu) | BLOQUEADO | — | — | P2 |
| ES-04/ES-27/ES-45 | Matriz com atendente real, transportadora isolada, dados reais | PARCIAL | PARCIAL | sem mudança | Testes reais | P3 |
| ES-30 | "Abrir no CRM" | PARCIAL | PARCIAL | grep `Abrir no CRM` sem resultado; só "Vincular" em `EmailContactPanel.tsx:268` | Decidir (regra "nada sai") ou levar à aba CRM interna | P3 |
| ES-40/ES-50 | Custo das consultas; fechamento do checklist | NÃO IMPLEMENTADO | NÃO | plano sem mudança desde 12/10 | — | P3 |
| ES-49 | Smoke autenticado | BLOQUEADO (deploy + flag) | BLOQUEADO | — | Smoke | P2 |
| U07–U11 | Verificações reais (sobe/desce, 99+, 390 px) | NÃO VERIFICÁVEL | NV/NÃO | testes unitários cobrem (`useContactUnreadEmails.realtime.test.tsx`) | Conferir logado | P3 |
| U12 | Fechamento | NÃO IMPLEMENTADO | NÃO | plano §7 "A preencher" | — | P3 |
| E06 | Testes adversariais do saneamento | PARCIAL | PARCIAL | `useNavigationHistory.navigateToViewParams.test.ts:51,65` (só UUID/254) | `javascript:`, Unicode, 5k caracteres | P3 |
| E10–E14 | Verificações finais | NÃO VERIFICÁVEL | NV | — | — | P3 |

### CRM externo, paridade, auditorias
| CRM-R2 | Worker outbox → CRM | BLOQUEADO (dono criar os 2 segredos no vault) | PARCIAL | cron pg_cron criado (`20261016011302_crm_sync_outbox_cron.sql`, funções no snapshot `docs/contexto/supabase/functions.md:116,507`), mas o gate exige `crm_sync_outbox_url`/`crm_sync_outbox_cron_secret`, **ausentes** em `docs/contexto/supabase/vault.md`; workflow manual (`crm-sync-worker.yml`, W93: 474 pendentes) | Criar os 2 segredos no vault → o job drena sozinho | P1 |
| CRM-R4 / GATE C | Revogar `anon` das 5 RPCs do CRM e rotacionar a chave | BLOQUEADO (admin CRM `pgxfvjmuubtbowutlide`) | BLOQUEADO | `docs/crm-external-grants.md:23` "GATE C — pendente" (sem mudança desde 12/10) | Ler o corpo das funções e revogar | P0 |
| GATE C-1 | Guard F22 (HMAC) na crm-integration | PARCIAL | PARCIAL | HMAC existe só em `multiplix-audience/index.ts` | Guard na `crm-integration` | P2 |
| LOV-T3 | Busca CRM no GlobalSearch/CommandPalette | PARCIAL | NÃO | `useGlobalSearchData.ts:302` (só supervisor, ≥ 3 caracteres); `CommandPalette.tsx` sem CRM | Palette | P3 |
| LOV-T6 | Indicador CRM na lista de conversas | NÃO IMPLEMENTADO | NÃO | os selos existem só no cabeçalho (`CrmBadges.tsx`, #3247); a lista não chama o lote | Lote na lista | P3 |
| PAR-073 | Segmentos dinâmicos | PARCIAL | PARCIAL | só no Talk X | Segmento de contatos | P3 |
| PAR-074 | CRM plugável | NÃO IMPLEMENTADO | NÃO | grep `crm_sync_config` sem resultado | — | P3 |
| 3.5b | Enriquecimento empresa/cargo | PARCIAL | PARCIAL | leitura via vínculo | — | P2 |
| PAR-081/082 | Outlook/Graph; tracking pixel | NÃO IMPLEMENTADO | NÃO | ausente | Decisão do dono | P3 |
| PAR-083 | Templates/assinaturas de e-mail | PARCIAL | PARCIAL | tabela `20261012115237_email_signatures.sql`; grep `email_signatures` em `src/` sem resultado (fora de `types.ts`) | Tela de assinatura + uso no envio | P3 |
| A11Y-CRM-01 | Nome nos botões de ícone | PARCIAL | PARCIAL | notas corrigidas (`ContactNotes.tsx:249,272,349`); o "fechar" da ficha nova não foi conferido | Conferir `ContactDetailPanel.tsx` | P2 |
| A11Y-CRM-03 | Selects dos filtros | PARCIAL | NÃO | `ContactAdvancedFilters.tsx`: 0 `aria-label`, 12 `Label`/`htmlFor`/`SelectTrigger` | Confirmar a associação Label↔Trigger | P2 |
| A11Y-CRM-05..11 | Contraste, alvos, títulos etc. | NÃO VERIFICÁVEL | NV | redesign trouxe `ContactViewsM.contrato.test.tsx` (AA, 44 px) | Reconferir 1 a 1 | P3 |
| SEC-01 | Mensagem de entrada forjável | PARCIAL | NÃO | INSERT agora exige `sender='agent'` (`docs/contexto/supabase/policies.md:259`); o UPDATE (`:260`) não fixa a origem | WITH CHECK no UPDATE | P1 |
| SEC-05 | Privilégios `anon` em 17 tabelas | PARCIAL | NÃO | `20261011003020_revoke_anon_privileges_contact_messages.sql` (só parte) | Conferir as 17 em `grants.md` | P2 |
| SEC-07..09 | Policies sem `TO authenticated` etc. | NÃO VERIFICÁVEL | NÃO | `20261011003022_harden_policy_roles_and_message_reactions_clause.sql` | Conferir no snapshot | P3 |
| W4-1 | Inlinar o predicado em `search_contacts` | PARCIAL | PARCIAL | `docs/contexto/supabase/functions/public/search_contacts__*.sql` ainda chama `can_edit_contact` | Migration | P2 |
| W4-4/W4-6 | `COUNT(*) OVER` em 100k; benchmarks | NÃO IMPLEMENTADO | NÃO | mesmo arquivo, linha 14 `COUNT(*) OVER ()` | Decisão + medição | P3 |

## Fechados desde 11/10
| ID | Funcionalidade | Evidência | Commit/PR se souber |
|---|---|---|---|
| CRM-R3 / SB-91 | Liga `VITE_CRM_INTEGRATION_ENABLED` no build | `.env.production:15` `=true`; `externalClient.ts:12-14` (o deploy publicado não foi conferido) | #1919 |
| CT-008 | Letra e contraste do módulo | `ContactViewsM.contrato.test.tsx` (AA, piso de 10 px); `contraste-contatos.mjs --check` 0 pares | #3325 |
| CT-025 | Contagem + anúncio por voz | `ContactsView.tsx:278` `role="status" aria-live="polite"` | #3325 |
| CT-034 | Perfil Singu na ficha do módulo | `ContactDetailPanel.tsx:197,299-340` (aba SinguTab) | #3325 |
| CT-084 | Comparar até 3 | `ContactCompareDialog.tsx:19,56` `MAX_CONTATOS = 3` | #3325 |
| CT-091 | Política de proteção no servidor + tela admin | `20261015225226_ct091_contact_protection_policy.sql`; `AppRoutes.tsx:170` `/admin/protecao-contatos` | #3413 |
| RD-001/002/004–009/011–014/021/024/041/042/045/046/048/051–053/061–063/068/071–078/081–083/085–088/091/092/097/098 (45) | Redesign: tokens, retrato com proteção, selo de tipo, título com "Origem dos dados", KPI, abas, resumo, vazio, esqueleto, card, lista, tabela, teclado, ficha com 4 abas e anterior/próximo, carrossel Explore, comparar/mesclar, diálogos, tema claro, contraste, snapshots, contrato | `ContactsTitleBar.tsx:15,59,68`; `useContactSource.ts`; `ContactPortrait.tsx`; `ContactTypeBadge.tsx`; `ContactExploreRail.tsx` (montado `ContactsView.tsx:330`); `ContactDetailPanel.tsx:196-199,445-450`; `scripts/db/seed-contatos-redesign-local.sql`; `e2e/__screenshots__/contacts-*` | #3325 |
| SB-98 | Painéis antes órfãos agora montados | `src/components/inbox/ContactDetails.tsx:133,151` | NÃO VERIFICADO |
| S14, S18 | Rótulo e teste de compras | CANCELADO: compras saíram do sistema por decisão do dono (regras.md §8, 03/11); `CommercialSummaryStrip.tsx` mostra só Propostas/Em aberto | #2690 |
| S019–S024, S026–S030 | Ligações e e-mails no Journey | `useJourneyTimeline.ts:44-45,65-66,697-698` | #3429/#3435 |
| S043–S048, S050 | Período com o calendário da IA | `JourneyFilters.tsx:40,85-94`; `useJourneyTimeline.ts:52` | #3435 |
| S051, S052, S054–S060 | Filtros de tipo (com e-mail/telefone), vários usuários, contagens, etiquetas | `JourneyFilters.tsx:242,270,375,387` | #3435 |
| S061, S062, S064–S072 | Cartão colorido, selo, detalhes, datas e textos seguros | `JourneyEventCard.tsx:10-21,233-241`; aba nova em `JourneyTab.tsx` (o antigo `useConversationHistoryTimeline` ficou sem consumidor) | #3435 |
| S073–S084 | Estatísticas e `JourneyStatsHero` montado | `JourneyTab.tsx` (`computeJourneyStats` + `<JourneyStatsHero>`) | #3435 |
| S085, S086 | Clique em mensagem abre a conversa | `JourneyTab.tsx` `onOpen` → `navigation.openMessage` | #3435 |
| K05, K06, K09 | Faixa de saúde; esqueleto/vazio/erro; dica com data/hora | `JourneyHealthChip.tsx` montado; `JourneyTimeline.tsx:116-140`; `JourneyEventCard.tsx:162-176` | #3435 |
| U03, U04, U05, U06 | Chip "E-mail (n)" nas abas, selo no ícone, testes, documentação | `ConversationTabs.tsx:143-145` + `RealtimeInboxView.tsx:225,419`; `ContactActionButtons.tsx:143-146,190`; `EmailUnreadChip.a11y.test.tsx`; `docs/design/EMAIL_NAO_LIDO_ALERTAS.md` | NÃO VERIFICADO |
| E07, E08, E09 | A11y do ícone, E2E (4+ cenários), documentação | `ContactActionButtons.email-a11y.test.tsx`; `e2e/email-link-contato.spec.ts:277-345`; `docs/design/EMAIL_LINK_CONTATO.md` | NÃO VERIFICADO |
| EN-025 | Tela legada do Gmail paginada | `GmailInboxView.tsx:47` (OTH-005) + `GmailInboxView.paginacao.test.tsx` | NÃO VERIFICADO |
| DIF-2 | "Ver no CRM" no Resumo comercial | `SalesViewTab.tsx:32` → aba CRM 360° (interna) | #2690 / lote 16/10 |
| A11Y-CRM-02 | Abas da conversa com nome | `ConversationTabs.tsx` `aria-label={tab.label}` | NÃO VERIFICADO |
| A11Y-CRM-04 | Botões de ícone do CRM 360° | `src/components/crm360/DataExplorerTable.tsx` (5 `aria-label`) | NÃO VERIFICADO |
| SEC-02, SEC-03 | Oráculos de UUID | `require_contact_edit_permission__0d066d155db16327.sql:33-40` (erro único); `functions.md:66` (`can_delete_contacts` sem linha) | NÃO VERIFICADO |
| SEC-04, SEC-06 | Reações amarradas a `user_id`; tarefas com visibilidade | `20261011003021_message_reactions_user_id_amarrado.sql`, `20261107170000_fix_message_reactions_rls.sql`; `20261016030109_tasks_contact_visibility.sql` | #2778 |
| FAB 60 + Botão verde 50 + Prompt redesign | Cabeçalho/FAB de Contatos | CANCELADO/SUBSTITUÍDO: o cabeçalho com "Novo contato" e "CRM 360°" voltou pela prévia aprovada (REV2 achado 6: "RD-011/013/014/017 reutilizam o PageHeader"; `ContactsTitleBar.tsx:59,68`) | #3325 |

## Fachadas e promessas visíveis que não funcionam
- **Proteção de contatos (`/admin/protecao-contatos`)**: o admin liga "bloquear cópia/impressão, marca d'água, mascarar contato, limite 100 fichas/h" e vê a política salva. Na prática **nenhuma tela aplica nada**: `useMyContactProtectionPolicy` só é chamado pelo próprio painel (`ContactProtectionPolicyPanel.tsx:218`). Os botões copiar seguem ativos (`sidebar/SidebarRow.tsx:30,80`; `EmailContactPanel.tsx:89`) e o telefone aparece inteiro.
- **Journey, transferências/tarefas/propostas**: "De/Para", "Responsável", "Criador" e filas mostram **UUID cru**, porque `mapJourneyEvents(fontes, { now })` vai sem `names` (`useJourneyTimeline.ts:728`) e o mapeador devolve o id (`mappers.ts:292-293,856-859`). Atendentes aparecem como "Atendente" no cartão e no filtro (`JourneyTab.tsx` `usuarios`).
- **Journey, clique no episódio**: todo cartão é botão, mas só mensagem abre. E-mail, ligação, nota, tarefa e arquivo mostram o toast "Este episódio ainda não abre na tela" (`JourneyTab.tsx` `onOpen`).
- **Lista de contatos com a busca caindo**: aparece "nenhum contato", porque `ContactContentArea.tsx:126-136` não recebe o `error` de `useContactsSearch.ts:120`. O estado `error` de `ContactEmptyState.tsx:8,133` nunca é usado.
- **Sincronização com o CRM**: o job pg_cron `crm-sync-outbox` existe, mas é inócuo sem os segredos do vault (`vault.md` sem `crm_sync_outbox_*`). Atendimentos encerrados continuam parados no outbox.
- **Busca instantânea v2 e "telas v2"**: estão atrás de `contacts.v2.*`, desligado por padrão (`ContactToolbar.tsx:97-105`; `useContactsV2Flags.ts:19`).
- **Código morto**: `src/hooks/chat/useConversationHistoryTimeline.ts`, `src/components/inbox/tabs/ContactStatsStrip.tsx` e `src/hooks/chat/journey/useJourneyActors.ts` estão sem consumidor de produção.
