# Auditoria de design — Zapp Web V2

Retrato do sistema no commit `e568a975`. O que fazer está em `PLANO-150.md`; as regras, em `PADRAO-ALVO.md`; o pedido original, em `BRIEFING.md`.

**Como foi feito.** Todo o código de tela foi lido e contado. As telas foram abertas na versão publicada em 375, 1366 e 1920 px, nos temas claro e escuro, com todas as respostas do servidor simuladas: nenhum dado real foi lido nem alterado. Por isso, quantidades e nomes que aparecem nas capturas são inventados; medidas, cores e cortes são reais.

## Resumo para o dono

O sistema é completo e a estrutura está certa. O que atrapalha é o acabamento: a parte mais importante da tela fica pequena, coberta ou lá embaixo, porque títulos, avisos e botões flutuantes ocupam o lugar dela. Em 1366 × 768, o Chat mostra 2 conversas inteiras na lista, e as sugestões da IA empurram o campo de resposta para fora da tela.

Quase tudo se corrige sem mudar o jeito de trabalhar. O menu, as funções e as cores da marca continuam iguais.

### Notas

De 0 a 10. A nota é julgamento da auditoria; o número ao lado é medido e serve para comparar depois.

| Dimensão | Nota | Número que sustenta |
|---|---|---|
| Espaços e quebras | 3 | 80 (87,9%) das 91 telas e subtelas abertas têm corte, sobreposição ou rolagem lateral no celular; 68 (74,7%) têm em 1366 px |
| Tamanho e proporção | 3 | o título de página vai de 16 a 60 px; só 22 de 54 telas (40,7%) usam 24 px |
| Letra | 5 | 1.820 de 7.245 textos (25,1%) têm menos de 12 px |
| Cor e contraste | 6 | 95,3% das cores vêm do padrão, mas em 25,6% dos usos a letra ou o ícone fica fraco demais sobre o fundo em pelo menos um dos temas |
| Espaçamento e forma | 5 | 80,9% dos espaços seguem a medida padrão; a ordem do que fica na frente do quê foi escolhida à mão em 202 lugares, sem regra única, e isso favorece as sobreposições |
| Componentes | 5 | 65,7% dos botões e 45,0% das tabelas usam a peça oficial |
| Retorno ao usuário | 5 | em 77 dos 248 pontos em que o sistema busca dados (31,0%), a falha não é avisada: a tela parece vazia quando na verdade falhou |
| Navegação | 5 | só 2 de 21 telas com abas (9,5%) guardam a aba aberta ao recarregar |
| Acessibilidade | 5 | 86,7% dos botões só de ícone têm nome; no toque, 5,1% dos botões feitos à mão chegam a 44 px |
| Celular | 3 | 335 de 540 campos (62,0%) têm letra que não força o zoom do iPhone; no Chat, os botões tomam o lugar do campo de mensagem |
| Textos e formatos | 6 | 99,8% dos textos têm acento certo; só 28,8% dos decimais usam vírgula |

Pelas 10 perguntas clássicas de usabilidade (Nielsen), a média é **4,6**. O detalhe está mais abaixo.

### Os 10 piores problemas

1. **O campo de resposta sai da tela no Chat.** Em 1366 × 768, as sugestões da IA empurram o campo para baixo, e sobram de 50 a 115 px para ler as mensagens. (E016)
2. **Botões do Chat cortados.** Resposta Rápida, Anexar, Agendar, Transferir e Mais aparecem com 8 a 10 px de altura. (E018)
3. **Poucas conversas por tela.** As pílulas de status ocupam várias linhas e empurram a lista para baixo; cabem 2 conversas inteiras. (E084, E085)
4. **Apagar para todos vale num clique.** Não há pergunta antes, e não dá para desfazer. Excluir contatos em massa também não pergunta. (E118, E119)
5. **Erro que parece "sem dados".** Em 77 pontos em que o sistema busca dados, a falha aparece como tela vazia, e a pessoa conclui que não há cliente, conversa ou número. (E121 a E124 tratam Chat, Contatos, CRM 360, Filas, Conexões, Dashboard e Teams; as demais telas estão no backlog)
6. **Configuração que pode ser gravada por cima.** Se a tela não carrega, o botão Salvar continua ativo em CSAT, Chatbot L1 e horário comercial. (E117)
7. **Preço errado para o cliente.** A proposta copiada sai "R$1234.50". (E138)
8. **Configurações não rola até o fim.** O que está embaixo não é alcançado. (E002)
9. **Botões flutuantes sobre o conteúdo.** Voz, "Novo", RADAR e avisos cobrem Enviar, Continuar e a última coluna das tabelas. (E006 a E012)
10. **Campanhas mostra pouco do que importa.** Título, abas e filtros tomam a primeira tela, e status e resultado ficam escondidos à direita. (E038, E040, E064, E100)

### O que muda para quem usa

- **Atendente:** campo de resposta sempre visível, mais conversas na lista, botões inteiros e pergunta antes de apagar.
- **Supervisor:** números sem corte, prioridades legíveis e filtros sem tomar a tela.
- **Administrador:** tabela de usuários com as ações à vista, configurações que rolam até o fim e não gravam por engano.
- **Todos:** letra nunca menor que 12 px, mesmo botão e mesmo título em toda tela, aviso claro quando algo falha e celular utilizável.

### Para você decidir

- **Pílulas de status do Chat.** Continuam com 44 px e letra de 15 px, como você pediu. A E084 as põe em uma linha só; hoje um teste do código exige que quebrem em várias.
- **Botões que tiram informação do sistema.** Já existem para exportar relatório, baixar arquivo do Teams e copiar ou baixar no envio de produto. Nenhuma etapa cria, retira ou muda o que eles fazem; a E046 só iguala a altura do botão de exportar de Relatórios e o reposiciona no celular. A lista está em "Fora de escopo".
- **Nomes no menu.** Só dois itens mudam de escrita, na E144: "Email" vira "E-mail", e na barra do celular "Equipe" vira "Teams", como já está no menu do computador. A ordem e o lugar dos itens não mudam. "War Room" em português ficou nas propostas.

## O que importa neste sistema

**Para que serve.** O Zapp Web é a central de atendimento e vendas da empresa: WhatsApp, e-mail, telefone e conversa interna num lugar só. A equipe responde clientes, manda produtos do catálogo, distribui conversas por fila e dispara campanhas.

**Onde o trabalho acontece.** No Chat. O banco tinha, em 09/11/2026, 53.466 mensagens, 4.345 contatos, 2.460 conversas de e-mail e 8.175 destinatários em 10 campanhas. Do outro lado: 22 ligações, 4 mensagens internas e nenhum registro em automações, fluxos de chatbot, NPS, base de conhecimento e mensagens agendadas (`inventario/estado/banco.json`).

**O que isso decide.** Chat, Contatos, Catálogo, E-mail, Dashboard, Supervisão e Campanhas vêm primeiro no plano. Quase tudo aqui é tela de trabalho: texto de 14 px, título de 24 px e muita informação visível de uma vez.

**Como foi medido.** Código da versão `e568a975` e capturas das telas abertas com sessão e dados simulados, em 1366×768, 375 e 1920 px. Nada tocou a produção.

### Quem usa

Fonte: `src/lib/appRole.ts` e regras de negócio do repositório. Quantidade de pessoas do documento do dono de 03/11/2026.

| Perfil | Pessoas | O que faz | O que só ele faz |
|---|---|---|---|
| Atendente (`agent`) | 4 | Atende as conversas próprias ou da fila; cria contato, tarefa, agendamento e rascunho de campanha | Nada exclusivo |
| Supervisor (`supervisor`) | 3 | Tudo do atendente em qualquer conversa; redistribui, acompanha prazos e relatórios, dispara campanha | Sussurro e fila de prioridade, junto com o administrador |
| Administrador (`admin`) | 4 | Tudo do supervisor | Conexões e código QR, usuários e papéis, exclusão em massa, auditoria |

Um quarto papel, `special_agent`, existe no código e não tem ninguém.

**O prazo que manda na tela:** a primeira resposta fica amarela em 15 minutos e vermelha em 30; a meta do procedimento da equipe é responder em menos de 2 minutos (`docs/POP-ATENDIMENTO-BASICO.md:15`). Por isso "quem está esperando" é a informação mais importante do sistema.

### As tarefas mais frequentes, passo a passo

A ordem é inferida do volume no banco, da posição no menu e do procedimento da equipe; não existe medição de uso por tela. O percurso de cada uma, com o que falha, está na Fase 2.

#### Atendente

| # | Tarefa | Passo a passo (tela → ação → tela) | Procura primeiro | Ação principal |
|---|---|---|---|---|
| A1 | Responder cliente que chegou | `/auth` → **Entrar** `src/pages/Auth.tsx:165` → Chat → chip **Não lidas** `src/components/inbox/conversation-list/StatusChips.tsx:47` → clicar na linha `src/components/inbox/VirtualizedRealtimeList.tsx:530` → escrever `src/components/inbox/chat/ChatInputArea.tsx:389` → **Enviar** `src/components/inbox/chat/ChatInputArea.tsx:457` | Nome (15 px, `src/components/inbox/VirtualizedRealtimeList.tsx:593`), prévia (13 px, `src/components/inbox/VirtualizedRealtimeList.tsx:626`) e contador de não lidas (`src/components/inbox/VirtualizedRealtimeList.tsx:630`) | Enviar |
| A2 | Achar uma conversa ou cliente | Chat → **Buscar conversas** `src/components/inbox/ConversationListSidebar.tsx:420` ou **Filtros** `src/components/inbox/InboxFilters.tsx:156` (Fila `src/components/inbox/InboxFilters.tsx:239`, Período `src/components/inbox/InboxFilters.tsx:296`) → conversa | Campo de busca no topo da lista | Abrir a conversa |
| A3 | Encerrar atendimento | Conversa → **Mais ações** `src/components/inbox/chat/ChatPanelHeader.tsx:299` → **Marcar como resolvido** `src/components/inbox/chat/ChatPanelHeader.tsx:374` → motivo `src/components/inbox/CloseConversationDialog.tsx:335`, resultado `src/components/inbox/CloseConversationDialog.tsx:349`, classificação `src/components/inbox/CloseConversationDialog.tsx:363` → **Encerrar** `src/components/inbox/CloseConversationDialog.tsx:448`. Atalho: botão na linha `src/components/inbox/VirtualizedRealtimeList.tsx:695` | Se o cliente já foi respondido | Encerrar |
| A4 | Transferir | Conversa → **Transferir** `src/components/inbox/chat/ChatPanelHeader.tsx:371` (ou nome do dono `src/components/inbox/chat/ChatPanelHeader.tsx:227`) → departamento `src/components/inbox/TransferDialog.tsx:268` → recado `src/components/inbox/TransferDialog.tsx:293` → confirmar `src/components/inbox/TransferDialog.tsx:341` | Para quem mandar | Transferir |
| A5 | Mandar produto | Conversa → **Catálogo** `src/components/inbox/chat/ChatInputToolbars.tsx:79` → busca → detalhe → **Enviar produto no chat** `src/components/catalog/ProductDetailDialog.tsx:665`. Pela tela Catálogo: busca `src/components/catalog/ExternalProductManagement.tsx:820` → **Enviar** `src/components/catalog/SendProductDialog.tsx:706` | Foto, nome e preço | Enviar |
| A6 | Falar com cliente novo | Chat → botão flutuante `src/components/inbox/RealtimeInboxView.tsx:397` → busca `src/components/inbox/NewConversationModal.tsx:77` → **Enviar** `src/components/inbox/NewConversationModal.tsx:120`. Pelo Contatos: **Novo contato** `src/components/contacts/ContactsTitleBar.tsx:72` → telefone `src/components/contacts/ContactForm.tsx:298` → **Conversar** `src/components/contacts/ContactCard.tsx:282` | Se o contato já existe | Conversar |
| A7 | Resposta rápida ou agendar | Conversa → resposta pronta `src/components/inbox/chat/ChatInputToolbars.tsx:138` ou **Agendar** `src/components/inbox/chat/ChatPanelHeader.tsx:372` | O texto pronto certo | Inserir / Agendar |
| A8 | Responder e-mail | Email → busca `src/components/email/EmailChatInbox.tsx:288` → thread → **Responder** `src/components/email/EmailChatReplyBar.tsx:222`, ou **Nova mensagem** `src/components/email/EmailChatInbox.tsx:314` | Remetente e assunto | Responder |

#### Supervisor

| # | Tarefa | Passo a passo (tela → ação → tela) | Procura primeiro | Ação principal |
|---|---|---|---|---|
| S1 | Ver se a operação está em dia | Dashboard → zona **Operação em tempo real** `src/components/dashboard/DashboardView.tsx:253` → tabela de filas `src/components/dashboard/DashboardView.tsx:283` → **Ver todas** `src/components/dashboard/overview/QueueHealthTable.tsx:46` | Quem espera há mais tempo | Abrir a aba SLA |
| S2 | Redistribuir conversas | Supervisão → **Prioridades** `src/components/admin/SupervisaoView.tsx:69` → filtro `src/components/admin/SupervisorQueueBoard.tsx:79` → mover de fila `src/components/admin/SupervisorQueueBoard.tsx:159` | Conversas P1 | Mover |
| S3 | Orientar atendente sem o cliente ver | Conversa → sussurro `src/components/inbox/WhisperMode.tsx:581` → enviar `src/components/inbox/WhisperMode.tsx:594` | Última mensagem | Enviar sussurro |
| S4 | Atender pedido de ajuda | Supervisão → **Pedidos de ajuda** `src/components/admin/SupervisaoView.tsx:71` → abrir conversa `src/components/admin/CopilotHelpQueue.tsx:33` → **Marcar atendido** `src/components/admin/CopilotHelpQueue.tsx:36` | Quem pediu e há quanto tempo | Atender |
| S5 | Disparar campanha | Campanhas → **Nova campanha** `src/components/talkx/TalkXOverview.tsx:646` → Público `src/components/talkx/TalkXCampaignWizard.tsx:45` → Mensagem → Entrega → Revisão `src/components/talkx/TalkXCampaignWizard.tsx:48` → **Lançar/Agendar** `src/components/talkx/TalkXWizardDelivery.tsx:557` | Tamanho do público | Lançar |
| S6 | Acompanhar SLA e filas | Filas → **Dashboard SLA** `src/components/queues/QueuesView.tsx:132` → regras `src/components/queues/SLADashboard.tsx:188`; metas `src/components/queues/QueueGoalsDialog.tsx:238` | % dentro do prazo | Salvar regra/meta |
| S7 | Acompanhar relatório da equipe | Relatórios → período `src/components/reports/AdvancedReportsView.tsx:73` e atendente `src/components/reports/AdvancedReportsView.tsx:92` → aba por atendente → **Comparar períodos** `src/components/reports/AdvancedReportsView.tsx:70` | Volume por atendente | Ler e comparar |

#### Administrador

| # | Tarefa | Passo a passo (tela → ação → tela) | Procura primeiro | Ação principal |
|---|---|---|---|---|
| D1 | Religar o WhatsApp | Conexões → card `src/components/connections/ConnectionCard.tsx:122` → **QR Code** `src/components/connections/ConnectionCard.tsx:200` → escanear `src/components/connections/ConnectionsView.tsx:190` → gerar outro `src/components/connections/ConnectionsView.tsx:223` | Status da conexão | Escanear |
| D2 | Criar conexão | Conexões → **Nova Conexão** `src/components/connections/ConnectionsView.tsx:158` → **Adicionar** `src/components/connections/ConnectionsView.tsx:173` | Quantas existem | Adicionar |
| D3 | Cadastrar ou editar usuário | Admin → **Adicionar Usuário** `src/components/admin/AdminView.tsx:238`; editar `src/components/admin/AdminUsersTable.tsx:121` → salvar `src/components/admin/AdminView.tsx:380` | O nome na tabela | Salvar |
| D4 | Mudar papel | `/admin/roles` → **Atribuir Role** `src/pages/admin/RolesPage.tsx:53` → papel `src/pages/admin/RolesPage.tsx:161` | Papel atual | Atribuir |
| D5 | Convidar atendente | Equipe → convidar `src/components/agents/AgentsView.tsx:117` → enviar `src/components/agents/InviteAgentDialog.tsx:119` | Quem já está | Convidar |
| D6 | Criar fila | Filas → **Nova Fila** `src/components/queues/QueuesView.tsx:134`; detalhe `src/components/queues/QueueCard.tsx:54` | Filas e alertas | Criar |
| D7 | Investigar quem fez o quê | Logs de auditoria → busca `src/components/security/AuditLogDashboard.tsx:156` → tipo `src/components/security/AuditLogDashboard.tsx:164` | Usuário e data | Filtrar |

### Em cada tela dessas tarefas

"Salta primeiro hoje" foi observado nas capturas. Quando difere do que a pessoa procura, a tela está gritando a coisa errada.

| Tela | A pessoa procura primeiro | Ação principal | Salta primeiro hoje | Primeiro dado (altura em 1366×768) |
|---|---|---|---|---|
| Chat | Quem está esperando e a última mensagem | Enviar | sem conversa: as pílulas grandes de status; com conversa: cartões verdes do RADAR e a faixa Assistente IA | y=452 |
| Contatos | Nome e telefone | Conversar | os quatro retratos cinza com iniciais de 75px | y=476 |
| Catálogo | Foto, nome e preço | Enviar produto | o título gigante e os 6 quadradinhos coloridos de números | y=531 |
| E-mail | Remetente e assunto não lidos | Responder | os botões azuis "Nova mensagem" e "Novo" | y=220 |
| Dashboard | Quem espera há mais tempo | Abrir a aba de prazos | Visão Geral: saudação e resumo zerado; Analytics escuro: células brancas do mapa; Equipe: a dízima gigante | y=472 |
| Supervisão | Conversas críticas | Trocar atendente ou fila | a faixa de 10 abas | y=319 |
| Campanhas | Situação e resultado de cada campanha | Nova campanha | Título "Campanhas" 30 px e cartões de indicador | y=646 |
| Campanhas, revisão | Tamanho do público e pendências | Lançar ou Agendar | Lista de "Editar" repetidos | y=317 |
| Filas | Filas acima do limite | Ver a fila ou ajustar meta | a pilha de 9 alertas vermelhos e amarelos | y=900 |
| SLA | % dentro do prazo | Ajustar regra | dois 87,6% iguais | y=305 |
| Relatórios | Volume por atendente | Ler e comparar | contorno branco de 'Comparar períodos'; em Agendados, o nome de 36 px | y=175 |
| Conexões | Conexão caída | Conectar | os nomes das conexões em 36 px e o botão verde Nova Conexão | y=331 |
| Admin, usuários | A pessoa na tabela | Editar | dois botões azuis cheios (aba Usuários e Adicionar Usuário) | y=381 |
| Papéis e permissões | Papel atual da pessoa | Atribuir | Atribuir Role (azul) | não medido |
| Atendentes | Quem está na equipe e disponível | Convidar | os nomes gigantes | y=518 |
| Auditoria | Pessoa, data e ação | Filtrar | os títulos "Filtros" e "Logs de Auditoria (24)" em 24 px | y=403 |

### Onde é usado

- **Computador, o dia inteiro**, é o caso principal: atalhos `Alt+letra` no menu (`src/services/navigation.service.ts:56`), lista de conversas ajustável de 280 a 600 px (`src/components/inbox/ConversationListSidebar.tsx:35`) e painel do contato de 323 px (`src/components/inbox/ContactDetails.tsx:94`).
- **A conta de largura em 1366 px:** menu recolhido 64 + lista 350 + painel do contato 323 = 737 px. Sobram cerca de 629 px para a conversa; com o menu aberto, cerca de 437 px.
- **Celular** existe e é tratado à parte: abaixo de 768 px (`src/hooks/ui/use-mobile.tsx:3`) o menu vira barra inferior com Chat, Equipe, Email, Contatos e Mais (`src/components/mobile/MobileShell.tsx:23`). O sistema instala como aplicativo (`public/manifest.json:6`).
- **Monitor grande ou TV:** a tela War Room abre em tela cheia (`src/components/dashboard/WarRoomDashboard.tsx:109`).
- O aparelho e a resolução de cada pessoa da equipe **não foram medidos**; o uso em computador é inferência do código.

### Todas as telas

Peso: 5 = o dia inteiro · 4 = todo dia · 3 = toda semana ou mais · 2 = de vez em quando · 1 = raro ou sem uso medido. Título = tamanho visto na captura de 1366×768; "não medido" = tela sem captura própria.

**São vitrine só nove telas:** login, esqueci a senha, nova senha, confirmar e-mail, verificação em duas etapas, retorno do login, instalação, acesso negado e página não encontrada. Todas as outras são de trabalho, inclusive o Catálogo, que é usado pela equipe interna.

#### As 57 telas do menu e internas

| Peso | Tela | Tipo | Classe | Perfil | Procura primeiro → ação principal | Título | Arquivo principal |
|---|---|---|---|---|---|---|---|
| 5 | Chat (`inbox`) | conversa | trabalho | todos | Quem está esperando e a última mensagem → responder | 24 px | `src/components/inbox/RealtimeInboxView.tsx` |
| 4 | Catálogo (`catalog`) | catálogo | trabalho | todos | Busca por nome/SKU → Enviar produto no chat | 30 px | `src/components/catalog/ExternalProductManagement.tsx` |
| 4 | Contatos (`contacts`) | lista | trabalho | todos | Busca por nome/telefone → Conversar / Novo contato | 29 px | `src/components/contacts/ContactsView.tsx` |
| 4 | Dashboard (`dashboard`) | painel | trabalho | todos | Fila e SLA agora → abrir o que está estourando | 24 px | `src/components/dashboard/DashboardView.tsx` |
| 4 | Email (`email-chat`) | conversa | trabalho | todos | Lista de threads → Nova mensagem / Responder | 20 px | `src/components/email/EmailChatInbox.tsx` |
| 4 | Supervisão (`supervisao`) | painel | trabalho | administrador, supervisor | Filas e prioridades → mover de fila / atender pedido | 24 px | `src/components/admin/SupervisaoView.tsx` |
| 4 | Campanhas (`talkx`) | painel | trabalho | administrador, supervisor | Campanhas em andamento → Nova campanha | 30 px | `src/components/talkx/TalkXView.tsx` |
| 4 | Tarefas (`tasks`) | lista | trabalho | todos | Tarefas de hoje/atrasadas → capturar tarefa | 60 px | `src/vendor/promo-tarefas/components/tasks/TasksModule.tsx` |
| 3 | Admin (`admin`) | lista | trabalho | administrador | Usuários → Editar / Adicionar Usuário | 24 px | `src/components/admin/AdminView.tsx` |
| 3 | Conexões (`connections`) | lista | trabalho | administrador, supervisor (QR só administrador) | Status da conexão → Ver QR / Desconectar | 20 px | `src/components/connections/ConnectionsView.tsx` |
| 3 | Multiplix (`multiplix`) | formulário | trabalho | permissão `multiplix.dispatch.create` | Disparos existentes → montar público | 30 px | `src/components/multiplix/MultiplixView.tsx` |
| 3 | Filas (`queues`) | lista | trabalho | administrador, supervisor | Filas e alertas → Nova Fila / Ver Detalhes | 20 px | `src/components/queues/QueuesView.tsx` |
| 3 | Relatórios (`reports`) | painel | trabalho | administrador, supervisor | Volume por atendente → ler e comparar períodos | 24 px | `src/components/reports/AdvancedReportsView.tsx` |
| 3 | SLA (`sla`) | painel | trabalho | administrador, supervisor | % de SLA cumprido → ajustar regra | 24 px | `src/components/queues/SLADashboard.tsx` |
| 3 | Teams (`team-chat`) | conversa | trabalho | todos | Conversas da equipe → escrever | 18 px | `src/components/team-chat/TeamChatView.tsx` |
| 3 | Telefonia (`voip`) | lista | trabalho | todos | Últimas ligações → Ligar | 60 px | `src/components/calls/TelefoniaView.tsx` |
| 3 | War Room (`warroom`) | painel | trabalho | administrador, supervisor | Na fila / SLA violados → (só leitura, tela cheia) | 24 px | `src/components/dashboard/WarRoomDashboard.tsx` |
| 2 | Equipe (`agents`) | lista | trabalho | administrador, supervisor | Quem está na equipe e online → convidar | 20 px | `src/components/agents/AgentsView.tsx` |
| 2 | Auditoria (`audit-logs`) | lista | trabalho | administrador | Quem fez o quê → filtrar | sem título | `src/components/security/AuditLogDashboard.tsx` |
| 2 | CRM 360° (`crm360`) | lista | trabalho | administrador | Tabela do CRM → buscar | 20 px | `src/components/crm360/CRM360ExplorerView.tsx` |
| 2 | Monitor Evolution (`evolution-monitor`) | painel | trabalho | administrador | Conexões caídas → health check | 24 px | `src/components/monitoring/EvolutionMonitoringDashboard.tsx` |
| 2 | Grupos (`groups`) | lista | trabalho | administrador, supervisor | Grupos → transmitir / sincronizar | 20 px | `src/components/groups/GroupsView.tsx` |
| 2 | Omnichannel (`omni-inbox`) | conversa | trabalho | administrador, supervisor | Conversas por canal → abrir | 20 px | `src/components/omnichannel/OmnichannelInbox.tsx` |
| 2 | Operação (`operacao`) | painel | trabalho | administrador, supervisor | Falhas na janela de tempo → atualizar | 24 px | `src/components/operacao/OperacaoView.tsx` |
| 2 | Agendamentos (`schedule`) | painel | trabalho | administrador, supervisor | Calendário do mês → abrir o dia | 20 px | `src/components/schedule/ScheduleCalendarView.tsx` |
| 2 | Segurança (`security`) | configuração | trabalho | administrador, supervisor | Alertas da conta → passkey / dispositivos | 24 px | `src/components/security/SecurityView.tsx` |
| 2 | Configurações (`settings`) | configuração | trabalho | todos (abas de operação só administrador/supervisor) | Categoria → salvar | 20 px | `src/components/settings/SettingsView.tsx` |
| 2 | Skins (`themes`) | configuração | trabalho | administrador, supervisor | Skin ativa → escolher e salvar | 18 px | `src/components/settings/ThemeCustomizer.tsx` |
| 2 | Templates WA (`wa-templates`) | lista | trabalho | administrador, supervisor | Templates → Novo Template | 20 px | `src/components/catalog/WhatsAppTemplatesManager.tsx` |
| 2 | Carteira (`wallet`) | lista | trabalho | administrador, supervisor | Regras de carteira → Nova Regra | 20 px | `src/components/wallet/ClientWalletView.tsx` |
| 1 | Conquistas (`achievements`) | painel | trabalho | todos | Nível e XP → (só leitura) | 20 px | `src/components/gamification/AchievementsSystem.tsx` |
| 1 | Consumo IA (`ai-usage`) | painel | trabalho | administrador | Custo do período → orçamento | 24 px | `src/components/admin/AIUsageDashboard.tsx` |
| 1 | Automações (`automations`) | lista | trabalho | administrador, supervisor | Automações → nova | 24 px | `src/components/automations/AutomationsManager.tsx` |
| 1 | Chatbot (`chatbot`) | lista | trabalho | administrador, supervisor | Fluxos → novo fluxo | 24 px | `src/components/chatbot/ChatbotFlowsView.tsx` |
| 1 | Previsão Churn (`churn`) | painel | trabalho | administrador, supervisor | Clientes em risco → recalcular | 20 px | `src/components/ai/ChurnPredictionDashboard.tsx` |
| 1 | Retenção Copiloto (`copilot-retention`) | configuração | trabalho | administrador, supervisor | Prazo de retenção → ajustar | 24 px | `src/pages/admin/CopilotRetentionPage.tsx` |
| 1 | Diagnóstico (`diagnostics`) | painel | trabalho | administrador | Problemas detectados → atualizar | 24 px | `src/components/diagnostics/DiagnosticsView.tsx` |
| 1 | Documentação (`docs`) | catálogo | trabalho | administrador, supervisor | Buscar funcionalidade → ler | 24 px | `src/components/docs/SystemFeaturesView.tsx` |
| 1 | Gmail (`gmail`) | lista | trabalho | administrador, supervisor | Threads → Compor | 16 px | `src/components/gmail/GmailInboxView.tsx` |
| 1 | Gmail Webhook (`gmail-webhook`) | painel | trabalho | administrador | Últimos eventos → atualizar | 20 px | `src/components/admin/GmailWebhookMonitor.tsx` |
| 1 | Calendário (`google-calendar`) | configuração | trabalho | administrador, supervisor (em desenvolvimento) | Status → (ação desativada) | 20 px | `src/components/integrations/GoogleCalendarIntegration.tsx` |
| 1 | Integrações (`integrations`) | catálogo | trabalho | administrador, supervisor | Integração disponível → abrir | 24 px | `src/components/integrations/IntegrationsHub.tsx` |
| 1 | Base de Conhecimento (`knowledge`) | lista | trabalho | administrador, supervisor | Artigos → Novo Artigo | 20 px | `src/components/knowledge/KnowledgeBaseView.tsx` |
| 1 | Migração Mídia (`media-migration`) | formulário | trabalho | administrador | Progresso → iniciar | 20 px | `src/components/admin/MediaMigrationTool.tsx` |
| 1 | Meta CAPI (`meta-capi`) | lista | trabalho | administrador, supervisor (em desenvolvimento) | Eventos → (ação desativada) | 20 px | `src/components/meta-capi/MetaCAPIView.tsx` |
| 1 | NPS (`nps`) | painel | trabalho | administrador, supervisor | Nota NPS → (leitura) | 20 px | `src/components/nps/NPSDashboard.tsx` |
| 1 | Canais Omnichannel (`omnichannel`) | lista | trabalho | administrador, supervisor | Canais → Adicionar Canal | 18 px | `src/components/omnichannel/OmnichannelManager.tsx` |
| 1 | Performance (`performance`) | painel | trabalho | administrador | Métricas → coletar | 20 px | `src/components/performance/PerformanceMonitor.tsx` |
| 1 | LGPD (`privacy`) | configuração | trabalho | administrador, supervisor | Dados do titular → excluir | 24 px | `src/components/compliance/LGPDComplianceView.tsx` |
| 1 | API pública (`public-api`) | detalhe | trabalho | sem menu, negada por padrão | Instruções → (leitura) | não medido (20 px no código) | `src/components/admin/PublicApiDashboard.tsx` |
| 1 | Insights de Busca (`search-insights`) | painel | trabalho | administrador, supervisor | Buscas sem resultado → (leitura) | 24 px | `src/components/admin/SearchInsightsView.tsx` |
| 1 | Sentimento (`sentiment`) | painel | trabalho | administrador, supervisor | Alertas → filtrar período | 24 px | `src/components/dashboard/SentimentAlertsDashboard.tsx` |
| 1 | Peças do Talk X (uso interno) (`talkx-kit`) | catálogo | trabalho | sem menu, negada por padrão (dev) | Peças do Talk X → (referência) | não medido | `src/components/talkx/__dev__/TalkXKit.tsx` |
| 1 | Telemetria BD (`telemetry`) | painel | trabalho | administrador | Consultas lentas → filtrar | 24 px | `src/pages/AdminTelemetriaPage.tsx` |
| 1 | Classificador IA (`ticket-classifier`) | painel | trabalho | administrador, supervisor | Classificações → classificar em lote | 20 px | `src/components/ai/AutoTicketClassifier.tsx` |
| 1 | Transcrições (`transcriptions`) | lista | trabalho | administrador | Busca em transcrições → expandir | 24 px | `src/components/transcriptions/TranscriptionsHistoryView.tsx` |
| 1 | WhatsApp Flows (`wa-flows`) | lista | trabalho | administrador, supervisor | Flows → Novo Flow | 20 px | `src/components/whatsapp-flows/WhatsAppFlowsBuilder.tsx` |

#### Os 21 endereços fora do menu

| Peso | Tela | Endereço | Tipo | Classe | Quem | Título | Arquivo |
|---|---|---|---|---|---|---|---|
| 5 | Moldura do sistema (menu e telas) | `/` | casca da aplicação | trabalho | logado | não se aplica | `src/pages/Index.tsx` |
| 4 | Login | `/auth` | formulário | vitrine | todos, no mínimo a cada login | 30 px | `src/pages/Auth.tsx` |
| 3 | Conversa em janela | `/chat-popup/:contactId` | conversa | trabalho | logado | 18 px | `src/pages/ChatPopup.tsx` |
| 2 | Verificação em duas etapas | `/2fa` | formulário | vitrine | logado com 2FA | 24 px | `src/pages/TwoFactorAuth.tsx` |
| 2 | Papéis e permissões | `/admin/roles` | configuração | trabalho | administrador | 24 px | `src/pages/admin/RolesPage.tsx` |
| 2 | Detalhe da fila | `/queue/:id` | detalhe | trabalho | logado | 20 px | `src/pages/QueueDetails.tsx` |
| 2 | Comparação de filas | `/queues/comparison` | painel | trabalho | logado | 24 px | `src/pages/QueuesComparison.tsx` |
| 2 | SLA | `/sla` | painel | trabalho | logado | 24 px | `src/pages/SLADashboard.tsx` |
| 2 | Histórico de SLA | `/sla/history` | lista | trabalho | logado | 24 px | `src/pages/SLAHistory.tsx` |
| 1 | Página não encontrada | `*` | detalhe | vitrine | todos | 24 px | `src/pages/NotFound.tsx` |
| 1 | Acesso negado | `/access-denied` | detalhe | vitrine | todos | 20 px | `src/pages/AccessDenied.tsx` |
| 1 | Auditoria de contatos | `/admin/auditoria-contatos` | lista | trabalho | administrador, supervisor | 24 px | `src/pages/admin/ContactAuditPage.tsx` |
| 1 | Cache de prévias de link | `/admin/cache-previas` | painel | trabalho | administrador, supervisor | 24 px | `src/pages/admin/LinkPreviewCachePage.tsx` |
| 1 | Proteção de contatos | `/admin/protecao-contatos` | configuração | trabalho | administrador | 24 px | `src/pages/admin/ContactProtectionPage.tsx` |
| 1 | Limite de uso | `/admin/rate-limit` | painel | trabalho | administrador | 24 px | `src/pages/admin/RateLimitDashboard.tsx` |
| 1 | Retorno do login | `/auth/callback` | detalhe | vitrine | login Google | 24 px | `src/pages/SSOCallback.tsx` |
| 1 | Esqueci a senha | `/forgot-password` | formulário | vitrine | todos | 24 px | `src/pages/ForgotPassword.tsx` |
| 1 | Instalação | `/install` | detalhe | vitrine | todos | 24 px | `src/pages/Install.tsx` |
| 1 | Atalho para o Multiplix | `/multiplix` | redirecionamento | trabalho | todos | não se aplica | redireciona |
| 1 | Nova senha | `/reset-password` | formulário | vitrine | todos | 24 px | `src/pages/ResetPassword.tsx` |
| 1 | Confirmar e-mail | `/verify-email` | formulário | vitrine | todos | 24 px | `src/pages/VerifyEmail.tsx` |

#### O mesmo título em vários tamanhos

Tamanho do título das 57 telas, medido na captura:

| Título | Telas | Quais |
|---|---|---|
| 60 px | 2 | Tarefas, Telefonia |
| 30 px | 3 | Catálogo, Campanhas, Multiplix |
| 29 px | 1 | Contatos |
| 24 px | 22 | Chat, Dashboard, Supervisão, Admin, Relatórios, SLA, War Room, Monitor Evolution, Operação, Segurança, Consumo IA, Automações, Chatbot, Retenção Copiloto, Diagnóstico, Documentação, Integrações, LGPD, Insights de Busca, Sentimento, Telemetria BD, Transcrições |
| 20 px | 22 | Email, Conexões, Filas, Equipe, CRM 360°, Grupos, Omnichannel, Agendamentos, Configurações, Templates WA, Carteira, Conquistas, Previsão Churn, Gmail Webhook, Calendário, Base de Conhecimento, Migração Mídia, Meta CAPI, NPS, Performance, Classificador IA, WhatsApp Flows |
| 18 px | 3 | Teams, Skins, Canais Omnichannel |
| 16 px | 1 | Gmail |
| sem título | 1 | Auditoria |
| não medido | 2 | Peças do Talk X (uso interno), API pública (não abre para nenhum papel) |

São 7 tamanhos para o mesmo papel, e 22 de 54 telas medidas (40,7%) já usam o alvo de 24 px. Em Tarefas e Telefonia o título chega a 60 px porque a classe de tamanho é descartada e o título cai numa regra que cresce com a largura da tela (`src/styles/base.css:126`). Etapas E062, E063, E064 e E131 resolvem.

### Referências do mercado

Quatro produtos de atendimento maduros serviram de régua de proporção, não de cópia. Só entram medidas lidas em página ou arquivo público.

| Medida | Zapp hoje | Chatwoot | Rocket.Chat | Zendesk Garden |
|---|---|---|---|---|
| Corpo | 14 px | 14 px | 14 px (p2) | 14 px |
| Nome na lista | 15 px | 14 px | 14 px | não publicado |
| Avatar na lista | 48 px | 32 px | não publicado | não publicado |
| Linha da lista/tabela | 108/100/96 px de mínimo, em vagas de 124/116/112 px (`src/components/inbox/VirtualizedRealtimeList.tsx:40`) | sem altura fixa: 12 px de respiro em cima e embaixo, 2 a 3 linhas de texto | seção de 44 px | 32 / 40 / 64 px |
| Largura da lista | 350 px (280–600) | 340 px, 412 px em tela grande | não publicado | não publicado |
| Cabeçalho da conversa | 72 px (`src/components/inbox/chat/ChatPanelHeader.tsx:198`) | 48 px a partir de 1280 px | não publicado | 52 px (barra do produto) |
| Botão | 32–44 px na conversa | 24 / 32 / 40 / 48 | 28 / 32 / 40 | 32 / 40 / 48 |
| Título maior em tela de trabalho | 60 px (Tarefas e Telefonia, medido) | não publicado | h1 32, h2 24, h3 20 | até 36, padrão 14–26 |

- Chatwoot: [ConversationCard](https://raw.githubusercontent.com/chatwoot/chatwoot/develop/app/javascript/dashboard/components/widgets/conversation/ConversationCard.vue), [ChatList](https://raw.githubusercontent.com/chatwoot/chatwoot/develop/app/javascript/dashboard/components/ChatList.vue), [ConversationHeader](https://raw.githubusercontent.com/chatwoot/chatwoot/develop/app/javascript/dashboard/components/widgets/conversation/ConversationHeader.vue), [Button](https://raw.githubusercontent.com/chatwoot/chatwoot/develop/app/javascript/dashboard/components-next/button/Button.vue), [Bubble](https://raw.githubusercontent.com/chatwoot/chatwoot/develop/app/javascript/dashboard/components-next/message/bubbles/Base.vue) (balão até 512 px).
- Rocket.Chat: [typography.json do Fuselage](https://raw.githubusercontent.com/RocketChat/fuselage/main/packages/fuselage-tokens/src/typography.json). Seis degraus fixos, sem tamanho que cresce com a tela.
- Zendesk: [pacote react-theming 9.16.1](https://registry.npmjs.org/@zendeskgarden/react-theming/-/react-theming-9.16.1.tgz) e [documentação do tema](https://garden.zendesk.com/components/theme-object/). Base de 4 px, raios 2/4/8.
- Hierarquia, sem medidas: [Intercom, "The Inbox explained"](https://www.intercom.com/help/en/articles/6258745-the-inbox-explained): lista, conversa com campo de resposta embaixo, painel do cliente à direita. É a mesma estrutura do Zapp.

**O que serve de proporção para o Zapp:**

- A estrutura já é a certa: lista, conversa com o campo embaixo e painel do cliente à direita, como nos outros.
- O texto de 14 px também. O que foge é o que cerca o texto: título de até 60 px, foto de 48 px contra 32 px, cabeçalho de conversa de 72 px contra 48 a 52 px.
- Botões de 32 a 40 px são o padrão deles, igual ao alvo do plano; 44 px fica para toque e para as pílulas de status do Chat, decisão do dono.
- A linha da lista do Zapp (até 124 px) é alta por um motivo registrado no código: cargo e etiquetas em duas linhas (`src/components/inbox/VirtualizedRealtimeList.tsx:29`). A etapa E085 baixa a altura sem esconder o nome.

### Reconhecimento técnico

Para quem for executar; o dono pode pular.

- **Stack:** React 19, Vite 8, TypeScript 5.9, Tailwind 3.4, bun, Node ≥ 24. Navegação por `/?view=<id>` (`src/pages/ViewRouter.tsx:46-104`) mais rotas em `src/routes/AppRoutes.tsx:96-186`.
- **UI:** shadcn/Radix com CVA e tailwind-merge; framer-motion 12, lucide-react, sonner, vaul, cmdk, recharts 3, TipTap.
- **Tokens:** `src/index.css:1-8` importa `tokens` (621 linhas), `base` (230), `utilities` (332), `components` (507), `animations` (205), `sidebar` (89), `accessibility` (193) e `diversity-overrides` (129), todos em `src/styles/`. Escala no `tailwind.config.ts`: textos l.22-48, raios l.257-270. O raio padrão do shadcn é `--radius: 0.875rem` (`src/styles/tokens.css:141`), à parte da escala de raios das linhas 5-12.
- **Medidas de layout:** menu 256/64 px, cabeçalho 56 px, respiro de página 36 px, conteúdo até 1152 px (`src/styles/tokens.css:307-325`). Dashboard, Talk X, Catálogo e Telefonia usam respiro de 16 px (`src/pages/ViewRouter.tsx:35`, `src/components/layout/ViewContainer.tsx:51`).
- **Skins:** 19 presets, cada um em claro e escuro, em `src/components/settings/theme/presets.ts` (diversity, 9 clássicos, 9 Opera GX), aplicados por variáveis inline; `index.html:34-67` repõe o último na abertura. Modo escuro = classe `.dark`, que também aumenta os pesos (`src/styles/base.css:46-86`).
- **Fontes:** Plus Jakarta Sans (texto), Outfit (títulos) e JetBrains Mono (código), do Google Fonts (`index.html:32-33`, `display=swap`). Não há cópia local: sem acesso ao Google, cai na fonte do sistema.
- **Consequência para o plano:** como quase tudo passa por esses arquivos de tokens e por `src/components/ui`, mudar neles corrige dezenas de telas de uma vez. É por isso que as ondas 2 e 4 vêm antes das telas.

### O que não foi verificado

- Frequência real por tela: não há registro de abertura de tela; o peso é inferência.
- Volume de Tarefas: a tabela do módulo não aparece com esse nome no inventário; o peso 4 vem da posição no menu.
- Peças do Talk X (`talkx-kit`): sem captura própria. NÃO VERIFICADO VISUALMENTE.
- Altura total da linha do Chatwoot: o arquivo dá respiro e número de linhas, não o total.
- Medidas do Zendesk são do sistema de design público, não da tela do produto.

## Inventário em números

### Como ler os itens 1, 4, 5, 6 e 7

- **Base:** commit `e568a975`, 2.171 arquivos de tela e estilo, sem os testes. As contagens são por script, sem comentários. Onde há comando `rg`, ele foi rodado e pode ser repetido na raiz do repositório.
- **"Medido"** é o valor que o navegador desenhou, com as telas abertas com sessão e dados simulados em 375, 1366 e 1920 px. **"No código"** é o valor escrito, sem abrir a tela.
- **NÃO VERIFICADO VISUALMENTE** marca o que só foi lido no código.
- **Tela de vitrine:** login, recuperar senha, nova senha, verificar e-mail, 2FA, retorno do login, instalação, acesso negado e 404. Todas as outras são tela de trabalho, inclusive Integrações, Skins, Documentação e Conquistas.
- **Alvo na tela de trabalho:** corpo de 14 px, apoio de 12 px, título de 20 a 24 px, número de destaque de até 30 px.

**Quando duas medições divergiam, valeu esta:**

| Assunto | Divergência | Usado aqui | Critério |
|---|---|---|---|
| Botões | 1.442, 1.444 e 1.445 | **1.444** | ocorrências de `<Button`; 1.442 são as linhas e 1.445 soma um `MotionButton` |
| Espaços de 6, 10 e 14 px | 1.791 e 1.798 | **1.791** | sem comentários; o `rg` puro acha 1.798 em 484 arquivos |
| Branco sobre vermelho | 59 e 60 usos | **60 em 56 arquivos** | 59 usos trazem a cor de letra própria do vermelho; o 60º usa a do botão primário (`src/components/inbox/RealtimeTranscription.tsx:163`) |
| Campo e botão de alturas diferentes | 29 e 27 linhas | **29 de 116** (27 linhas reais) | 2 são a mesma linha contada em dois níveis |
| Skins que reprovam branco sobre a cor primária | 18 de 38 e 19 de 40 | **19 de 40** | conta também o modo alto contraste (claro e escuro) |
| Título de Telefonia e Tarefas | 38 no código, 60 medido | **60** (36 no celular) | vale o que aparece na tela |
| Razão título ÷ corpo | telas com corpo suposto de 14 | **corpo medido de cada tela** | vários módulos usam 11 ou 12 px |

### 1. Escala e proporção

**Em uma frase:** o conteúdo é pequeno (12 px em muitos módulos) e o que não importa para a tarefa é grande: título de 60 px, nome de cartão de 36 px, iniciais de 75 px.

**Causa principal.** `src/styles/base.css:126`, `:132`, `:138` e `:144` dão a todo título sem tamanho próprio uma medida que cresce com a janela: h1 60, h2 48, h3 36 e h4 30 px em 1366 e 1920. Há 360 títulos no código; 40 não declaram tamanho e **35 deles saem grandes de fato** (os outros 5 são ocultos ou ganham tamanho por outro caminho). A linha de base conta 352 títulos: 317 com tamanho declarado e 35 sem.

**Segunda causa.** Telefonia e Tarefas pedem 38 px (`text-page-title`, `tailwind.config.ts:47`), mas a função que junta classes (`src/lib/utils.ts:5`) não conhece esse nome e o descarta. O título cai na regra acima.

#### 1.1 Os 30 maiores textos

| # | px na tela | Onde | O que é | Tela |
|---|---|---|---|---|
| 1 | 120 | `src/pages/NotFound.tsx:27` | "404" | vitrine |
| 2 | 75 (nas 3 larguras) | `src/components/contacts/ContactPortrait.tsx:22` | iniciais do contato sem foto | Contatos |
| 3 | 60 (36 em 375) | `src/components/layout/PageHeader.tsx:153` | "Telefonia" | Telefonia |
| 4 | 60 (36 em 375) | `src/vendor/promo-tarefas/hospedeiro/PageHeader.tsx:25` | "Tarefas" | Tarefas |
| 5 | 56 a 60 em 1920 | `src/components/talkx/analytics/AnalyticsFunnel.tsx:24` | funil: desenho de 320 esticado até cerca de 1.494 px | Talk X, Comparativo |
| 6 | 60, no código | `src/components/effects/Confetti.tsx:212` | emoji de comemoração | NÃO VERIFICADO VISUALMENTE |
| 7 | 60, no código | `src/components/gamification/MiniGameDialogs.tsx:169` | emoji do jogo | NÃO VERIFICADO VISUALMENTE |
| 8 | 48 (30 em 375) | `src/components/chatbot/ChatbotFlowEditor.tsx:98` | nome do fluxo | editor do Chatbot |
| 9 | 48 | `src/components/nps/NPSDashboard.tsx:17` | nota NPS | NPS e Configurações |
| 10 | 48 | `src/components/talkx/TalkXAnalytics.tsx:495` | "23 h", melhor horário | Talk X, Comparativo |
| 11 | 48, no código | `src/components/monitoring/MonitoringDiagnosticPanel.tsx:30` | nota de saúde | NÃO VERIFICADO VISUALMENTE |
| 12 | 36 (24 em 375) | `src/components/agents/AgentsView.tsx:230` | nome do atendente | Atendentes |
| 13 | 36 (24 em 375) | `src/components/chatbot/ChatbotFlowsView.tsx:194` | nome do fluxo | Chatbot |
| 14 | 36 (24 em 375) | `src/components/connections/ConnectionCard.tsx:122` | nome da conexão | Conexões |
| 15 | 36 | `src/components/settings/ai-providers/AIProviderCard.tsx:64` | nome do provedor de IA | Configurações |
| 16 | 36 | `src/components/inbox/QuickRepliesManager.tsx:129` | "Respostas Rápidas" | Configurações |
| 17 | 36 | `src/components/reports/ScheduledReportsManager.tsx:84` | nome do relatório agendado | Relatórios |
| 18 | 36 | `src/components/dashboard/overview/DashboardKpiCard.tsx:341` | número do indicador | Dashboard e Talk X |
| 19 | 36 | `src/components/csat/CSATDashboard.tsx:101` | nota CSAT | Dashboard |
| 20 | 36 | `src/components/reports/AbandonmentRate.tsx:52` | taxa de abandono | Relatórios |
| 21 | 36 | `src/components/security/SecurityOverview.tsx:243` | nota de segurança | Segurança |
| 22 | 36 | `src/components/monitoring/MonitoringSLAPanel.tsx:40` | "89.6%" | Monitor Evolution |
| 23 | 36 | `src/components/talkx/TalkXSuppression.tsx:776` | contatos protegidos | Talk X, Supressão |
| 24 | 36 | `src/components/talkx/segments/TalkXSegmentBuilder.tsx:424` | estimativa do segmento | Talk X, Segmentos |
| 25 | 36, no código | `src/components/errors/ErrorBoundary.tsx:341` | "Erro ao carregar componente" | NÃO VERIFICADO VISUALMENTE |
| 26 | 36, no código | `src/components/gamification/DemoAchievements.tsx:59` | "Sistema de Gamificação" | NÃO VERIFICADO VISUALMENTE |
| 27 | 36, no código | `src/components/gamification/TrainingMiniGames.tsx:100` | nome do jogo | NÃO VERIFICADO VISUALMENTE |
| 28 | 36, no código | `src/components/ui/emoji-picker.tsx:341` | emoji que voa ao clicar | NÃO VERIFICADO VISUALMENTE |
| 29 | 30 | `src/components/talkx/kit/primitives.tsx:77` | título "Campanhas", Catálogo e Multiplix | 3 módulos |
| 30 | 30 | `src/components/connections/ConnectionsView.tsx:240` | contagem de conexões | Conexões |

As posições 29 e 30 empatam com os textos de 30 px da lista seguinte. Ficaram fora três textos grandes que hoje **nenhuma tela usa**: `src/components/talkx/TalkXHelp.tsx:29` (48), `src/components/cognitive/FeatureSpotlight.tsx:43` (36) e `src/components/dashboard/metrics/AnimatedMetricCard.tsx:66` (36).

#### 1.2 Todo o resto com 30 px em tela de trabalho

| Grupo | Onde |
|---|---|
| Número ou título com a classe de 30 px: 21 usos em 18 arquivos. São os 15 ao lado, os 2 das posições 29 e 30, 2 no login e 2 em peças que nenhuma tela usa (`src/components/dashboard/metrics/AnimatedMetricCard.tsx:65` e `src/components/dashboard/metrics/GoalProgressRing.tsx:23`) | `src/components/admin/CrisisRoom.tsx:196`, `src/components/admin/TrainingMode.tsx:296`, `src/components/dashboard/AIQuickAccess.tsx:158`, `:176`, `src/components/dashboard/GamificationEffects.tsx:85`, `src/components/dashboard/SentimentAlertsDashboard.tsx:70`, `src/components/dashboard/overview/CsatCard.tsx:54`, `src/components/dashboard/overview/SystemHealthCard.tsx:53`, `src/components/inbox/ai-tools/SentimentTab.tsx:36`, `src/components/queues/SLAMetricCards.tsx:63`, `:89`, `:112`, `src/components/reports/AdvancedReportsView.tsx:132`, `src/components/sla/SLAHistoryDashboard.tsx:116`, `src/components/talkx/tracking/TalkXProgressRing.tsx:57` |
| Subtítulo (h4) sem tamanho, Segurança e Notificações: 19 | `src/components/security/DeviceCard.tsx:30`, `:71`, `src/components/security/DevicesPanel.tsx:63`, `:83`, `:109`, `src/components/security/PasskeysPanel.tsx:144`, `src/components/security/SecurityNotificationsPanel.tsx:54`, `:70`, `:103`, `:139`, `:208`, `src/components/security/SecurityOverview.tsx:383`, `src/components/security/SecurityPanels.tsx:57`, `:63`, `:73`, `:109`, `:123`, `src/components/notifications/PushNotificationCard.tsx:41`, `:57` |
| Subtítulo sem tamanho, outros | `src/components/dashboard/SentimentTabContent.tsx:227` (nome do cliente), `src/components/inbox/MessageTemplates.tsx:126`, `src/components/settings/SoundCustomizationPanel.tsx:192` |

Vistos na tela com 30 px: Conexões, Dashboard, Relatórios, SLA e seu histórico, Supervisão, Sentimento, Segurança, Configurações, Talk X, Catálogo e Multiplix. **NÃO VERIFICADO VISUALMENTE:** `TrainingMode`, `GamificationEffects`, `SentimentTab`, `MessageTemplates` e os avisos de erro ou de lista vazia da Segurança. O Dashboard mostra ainda um número cru em 36 px, "4m 21.272727…s".

#### 1.3 Título de página e razão título ÷ corpo

São 8 tamanhos de título em 82 telas de trabalho. A lista de auditoria (Registros de auditoria) não tem título de página e o editor do WhatsApp Flows não pôde ser medido.

| Título | Telas | Corpo → razão | Quais |
|---|---|---|---|
| **60** | 2 | 12 → **5,0** · 14 → **4,3** | Telefonia; Tarefas |
| **30** | 11 | 12 → **2,5** · 14 → 2,1 | 9 do Talk X (visão geral, segmentos, templates, supressão, monitor, comparativo, configurações, editor de template, monitor ao vivo); Catálogo e Multiplix |
| **29** | 1 | 12 → **2,4** | Contatos (`src/components/contacts/ContactsTitleBar.tsx:42`; o título real, `src/components/contacts/ContactsView.tsx:195`, só existe para leitor de tela) |
| 24 | 36 | 14 → 1,7 · 12 → 2,0 · 11 → **2,2** | Chat, Dashboard (corpo 11), Admin e suas rotas, Segurança, SLA, Relatórios, Sentimento, Supervisão, Transcrições, Documentação e outras |
| 20 | 23 | 14 → 1,4 · 12 → 1,7 | Atendentes, Filas, Grupos, Agenda, Conexões, Configurações, CRM 360, Carteira, E-mail, NPS, Conquistas e outras |
| 18 | 7 | 14 → 1,3 · 12 → 1,5 | Teams, conversa em janela, Skins, Omnichannel, Talk X em andamento, pausada e relatório |
| 16 | 1 | 14 → 1,1 | Gmail (`src/components/gmail/GmailInboxView.tsx:150`) |
| 13 | 1 | 12 → 1,1 | Talk X, campanha agendada |

- **15 das 82 telas passam de 2 vezes o corpo:** Telefonia, Tarefas, 9 do Talk X, Contatos, Dashboard, Catálogo e Multiplix.
- **Origem:** cabeçalho comum com 20 px (`src/components/layout/PageHeader.tsx:154`), o do Talk X, Catálogo e Multiplix com 30 e título escrito à mão nas demais.
- **O cartão ganha da página:** o título de cartão nasce com 24 px (`src/components/ui/card.tsx:97`), maior que os 20 px do cabeçalho comum. Dos 251 títulos de cartão com tamanho conhecido, 78 ficam em 24, 97 foram baixados à mão para 16, 39 para 18 e 37 para 14.
- **Modo "Texto grande":** `src/styles/accessibility.css:108` a `:110` impõe piso de 45, 36 e 31,5 px a h1, h2 e h3 (2,5, 2 e 1,75 vezes a base, que nesse modo passa de 16 para 18). Um h3 de 14 px vai a 31,5; o corpo de 14, só a 18. Conta feita pelo código.

#### 1.4 Ícone maior que o texto

São 24 tamanhos de ícone, de 8 a 80 px. Os mais usados: 16 px (1.717), 14 (780), 12 (679), 20 (484), 24 (118), 32 (103). Em 1.298 pares de ícone e texto lado a lado, 639 (49,2%) usam 16 a 20 px, 643 (49,5%) usam menos de 16 e **18 (1,4%) são desproporcionais**.

| Ícone / texto | Onde |
|---|---|
| 32 / 13 | `src/components/dashboard/AgentPerformancePanel.tsx:245` |
| 24 / 14 (ícone sem tamanho) | `src/vendor/promo-tarefas/components/tasks/shared/TasksHeaderMenu.tsx:78`, `src/components/settings/ScheduleSettings.tsx:153` |
| 28 / 24 | `src/components/chatbot/ChatbotFlowsView.tsx:110`, `src/components/reports/AdvancedReportsView.tsx:61`, `src/pages/admin/RateLimitDashboard.tsx:106` |
| 24 / 20 | `src/components/integrations/GoogleCalendarIntegration.tsx:34` |

Dentro do botão, 527 ícones pedem um tamanho que o componente ignora (ele força 16 px): é código sem efeito.

#### 1.5 Alturas de botão e campo

| Altura (px) | Button | Input | Select |
|---|---|---|---|
| 16 a 24 | 99 | 0 | 1 |
| 28 a 30 | 158 | 14 | 11 |
| 32 | 168 | 51 | 24 |
| 34 | 0 | 0 | 2 |
| 36 | 472 | 28 | 21 |
| 40 | 510 | 312 | 142 |
| 44 ou mais | 35 | 5 | 2 |
| automática | 2 | 0 | 0 |
| **Total** | **1.444** | **410** | **203** |
| Altura trocada à mão | 572 (39,6%) | 120 | 81 |

- **Valores distintos no código:** 13 alturas fixas no botão, 7 no campo e 7 no seletor. **Desenhados em 1366 px (95 telas):** 42 alturas de botão e 8 de campo.
- **Por que tanta troca:** o componente não oferece 28 px. As mais comuns são botão de ícone para 32 (93), pequeno para 28 (93), pequeno para 32 (72) e ícone para 28 (60). Em 73 casos a troca só repete o padrão.
- **Concentração:** `src/features/talk-me/TalkMeView.tsx` 11, `src/components/contacts/ContactNotes.tsx` 10, `src/components/settings/MediaLibraryAdmin.tsx` 10, `src/components/catalog/SendProductDialog.tsx` 8. Botões fora de 36 e 40 px: Chat 141, Catálogo 34, Contatos 30, E-mail 28.
- **Fora do componente:** 774 `<button>` nativos, contando os 21 de `src/components/ui` (753 sem eles) (259 com altura própria), 61 `input`, 38 `select` e 7 `textarea`.

**Campo e botão desalinhados na mesma linha (29 de 116):**

| Diferença | Onde |
|---|---|
| 28 × 40 | `src/components/security/RateLimitConfigPanel.tsx:243` |
| 40 × 32 | `src/components/talkx/TalkXInteractiveEditor.tsx:140`, `:222`, `src/components/notifications/NotificationTypeCards.tsx:61` |
| 40 × 36 (a maioria) | `src/components/admin/AIAnomaliasTab.tsx:118`, `src/components/admin/DepartamentosTab.tsx:103`, `src/components/catalog/ExternalProductManagement.tsx:815`, `src/components/email/EmailChatInbox.tsx:264`, `src/components/groups/GroupsView.tsx:195` e outras 15 |
| 32 × 36 | `src/components/contacts/ContactBulkTagDialog.tsx:193` |
| 32 × 28 e 28 × 24 | `src/components/team-chat/TeamChatPanel.tsx:150`, `src/components/settings/MediaLibraryAdmin.tsx:152` |

#### 1.6 Respiro de cartão, de página e tabela

| Item | Valores | Onde nasce |
|---|---|---|
| Miolo do cartão | 26 combinações em 467 usos: o padrão (24 px dos lados e embaixo, 0 no topo) 254, 16 px 71, padrão com 24 px no topo 29, 48 px em cima e embaixo 15, 12 px 14; o cabeçalho tem outras 8 em 278 | `src/components/ui/card.tsx:109` |
| Cartão com respiro somado | 24 px do efeito roxo + 16 do miolo: cartão de 138 px de altura para um número | `src/styles/components.css:15`, `src/components/connections/ConnectionsView.tsx:240` |
| Margem da página | 36 px, sem mudar no celular (sobram 303 de 375 px) | `src/styles/tokens.css:310` |
| Margem compacta | 8 no topo e 16 nos lados: Dashboard, Talk X, Catálogo, Telefonia | `src/components/layout/ViewContainer.tsx:51` |
| Margem somada duas vezes | 60, 52 ou 48 px em 7 telas | ver abaixo |
| Linha de tabela | 53 px no padrão; medido de 26 a 91 px em 22 telas com tabela | `src/components/ui/table.tsx:66` |

- **Só 39 de 56 telas (69,6%) usam apenas a margem padrão.** As 7 que somam: `src/components/docs/SystemFeaturesView.tsx:35`, `src/components/diagnostics/DiagnosticsView.tsx:114`, `src/components/knowledge/KnowledgeBaseView.tsx:146`, `src/components/whatsapp-flows/WhatsAppFlowsBuilder.tsx:192`, `src/components/meta-capi/MetaCAPIView.tsx:55` (60 px), `src/pages/admin/CopilotRetentionPage.tsx:27` (52) e `src/components/gmail/GmailInboxView.tsx:147` (48).
- **Linhas mais altas:** usuários do Admin 91 px, supressão do Talk X 89, segmentos 80, templates do WhatsApp e detalhe da fila 75, Carteira 73.

#### 1.7 Números de destaque

- **212 números, 6 tamanhos:** 18 px 76, 20 px 31, 24 px 80, 30 px 16, 36 px 6 e 48 px 3. Contagem automática, inclui alguns nomes.
- **Só 49 (23,1%) têm algarismos de largura fixa**; nos outros o número treme quando atualiza.
- **Colunas numéricas de tabela:** 65, sendo 22 com largura fixa, 28 à direita e **8 (12,3%) com as duas coisas**. Piores: `src/components/talkx/report/TalkXReportPerformance.tsx:146` (nenhuma das duas), `src/components/talkx/TalkXAnalytics.tsx:557` (à esquerda), `src/components/admin/AIBudgetTab.tsx:203` e `src/components/admin/AIUsageUsersTab.tsx:59` (sem largura fixa).

#### 1.8 Logos, avatares e ilustrações

| Item | Medida | Onde |
|---|---|---|
| Avatar | 6 tamanhos oficiais (24, 32, 40, 48, 64 e 80 px), mas a tela costuma escrever o seu: 14 alturas, de 14 a 96 px; 73 usos em 59 arquivos | `src/components/ui/avatar.tsx:13` |
| Maiores avatares | 96 px na ligação; 80 px no perfil do Teams, na foto do usuário e no painel do E-mail | `src/components/calls/CallDialog.tsx:295`, `src/components/team-chat/TeamMemberProfileHeader.tsx:74`, `src/components/email/EmailContactPanel.tsx:105` |
| Retrato do contato | 285 px de altura em 1366 e 308 em 1920; cada página mostra só 4 contatos | `src/components/contacts/ContactCard.tsx:189` |
| Foto do produto | quadrado de 575 px no detalhe: nome e preço ficam fora da primeira tela | `src/components/catalog/ProductDetailDialog.tsx:161` |
| Miniatura do destaque | 144 px na lateral do Catálogo | `src/components/catalog/CatalogRail.tsx:151` |
| Logo do login | 96 px (vitrine, dentro do permitido) | `src/pages/Auth.tsx:93` |
| Estado vazio | 2 componentes com nomes quase iguais: ícone em caixa de 56 a 64 px em um, 80 px no outro, e ilustração de até 224 px | `src/components/ui/empty-state.tsx:20`, `src/components/ui/EmptyState.tsx:151` |

#### 1.9 Larguras de janela e menu lateral

| Item | Usos | Larguras distintas | Observação |
|---|---|---|---|
| Janela (Dialog) | 124 | 28 | o componente tem 5 tamanhos prontos (`src/components/ui/dialog.tsx:36` a `:40`) e só 3 usos os aproveitam; mais comum: 448 px |
| Janela de confirmação | 77 | — | 74 no padrão: bom |
| Painel lateral (Sheet) | 17 | 12 | |
| Balão (Popover) | 62 | 21 | |
| Menu lateral | — | 2 | 256 px aberto e 64 recolhido: bom (`src/styles/tokens.css:307`, `:308`) |

#### 1.10 Altura perdida e linhas visíveis em 1366×768

O número de "primeiro dado" é a distância, em px, do topo da janela até a primeira linha ou cartão de dado. Conferido na captura. Metade da janela é 384.

| Tela | Primeiro dado | Linhas | O que ocupa o topo |
|---|---|---|---|
| Talk X, Comparativo | **2.320** | 0 | gráficos e funil antes da tabela |
| Detalhe da fila | **1.386** | 0 | caixas de gráfico (`src/pages/queue-details/QueueContactsTable.tsx:29`) |
| Telemetria | **1.160** | 0 | 3 blocos de gráfico (`src/pages/AdminTelemetriaPage.tsx:156`) |
| Talk X, Relatório | **1.054** | 0 | cartões de resumo |
| Filas | **900** | 0 | 9 avisos somam cerca de 700 px (`src/components/queues/QueueAlertsDisplay.tsx:32`) |
| Comparação de filas | **770** | 0 | gráficos (`src/components/queues/QueuesComparisonDashboard.tsx:220`) |
| Talk X, Visão geral | 646 | 2 | abas em 3 linhas e filtros em 3 linhas |
| Talk X, Segmentos | 609 | 1 | indicadores em 2 fileiras |
| Conquistas | 578 | 1 | progresso, números e faixa repetida (`src/components/gamification/AchievementsPanel.tsx:132`) |
| Tarefas | 567 | 2 | título, 5 cartões, captura e filtros (`src/vendor/promo-tarefas/components/tasks/shared/TasksKpiStrip.tsx:280`) |
| Catálogo | 531 | 0 | nenhum preço na primeira tela (`src/components/catalog/ExternalProductManagement.tsx:758`) |
| Talk X, Supressão | 530 | 2 | linhas de 89 px |
| Atendentes | 518 | 4 | indicadores de 130 px (`src/components/agents/AgentsView.tsx:133`) |
| Telefonia | 501 | 4 | título de 60 px e faixa de situação (`src/components/calls/TelefoniaView.tsx:224`) |
| Contatos | 476 | 2 | botão repetido e 2 linhas de resumo |
| Dashboard | 472 | 0 | saudação e resumo (`src/components/dashboard/overview/GreetingBanner.tsx:33`) |
| CRM 360 | 457 | 6 | |
| Chat | 452 | 2 | 6 pílulas de status em 5 linhas (`src/components/inbox/conversation-list/StatusChips.tsx:55`) |
| Carteira / Operação | 446 / 439 | 4 / 3 | |
| Omnichannel, caixa | 413 | 5 | 6 cartões de canal (`src/components/omnichannel/OmnichannelInbox.tsx:347`) |
| Registros de auditoria | 403 | 5 | filtros em cartão próprio |
| Admin, usuários | 381 | 4 | linhas de 91 px |
| Grupos, Transcrições, E-mail, Templates, Multiplix e Gmail | 145 a 263 | 6 ou 7 | começam bem, linhas altas |
| Retenção do Copiloto | 370 | **10** | linha de 37 px |
| Documentação | 224 | **8** | |
| Teams | 88 | **12** | a lista que começa mais no alto |

- **Também abaixo da metade:** Talk X, editor de template 550; monitor ao vivo 500; Chatbot 490; Meta CAPI 490; ajuda do Talk X 480; templates do Talk X 463; configurações do Talk X 433; auditoria de contatos 413.
- **Resumo:** das 67 telas de trabalho com esse ponto medido, **30 só mostram o primeiro dado abaixo da metade da janela** e 6 só depois de rolar.
- **Linhas:** das 51 telas com lista contada, **só 3 chegam a 8 linhas** e 15 mostram nenhuma. Parte dessas 15 abre em gráfico ou agenda, não em tabela.
- **Celular (375 px):** no CRM 360 a primeira linha está a 789 px, na Carteira a 850 e no Omnichannel a 684: nenhuma ou uma linha à vista.

### 4. Fontes

| Família | Carregada | Usada | Situação |
|---|---|---|---|
| Plus Jakarta Sans (corpo) | 200 a 800 | claro: 400 a 800; escuro: 450, 550, 650 e 800 | sobra 200 e 300; o 800 é o negrito do escuro |
| Outfit (títulos) | 100 a 900 | h1 a h6 e 70 usos de `font-display` em 51 arquivos | segunda família de interface |
| JetBrains Mono (código) | 400 e 500 | 151 usos em 96 arquivos | 3 pedem peso não carregado |

- **Declaração × uso:** 3 famílias declaradas (`src/styles/tokens.css:54` a `:56`), 3 usadas. O alvo é Plus Jakarta Sans na interface, Outfit só em título de página e no login, e a mono só para código.
- **Carregamento:** vem do Google, em `index.html:32` e `:33`, com `display=swap`. Não há cópia da fonte no projeto nem reserva com medidas ajustadas, então o texto pode mudar de largura quando a fonte chega. Esse salto é **NÃO VERIFICADO VISUALMENTE**.
- **Reserva:** `system-ui, sans-serif` para as duas primeiras e `ui-monospace, monospace` para a mono (`tailwind.config.ts:18` a `:20`).
- **Pesos desenhados: 9.** No claro, 400, 500, 600, 700, 800 (4 usos) e 900 (7 usos). No escuro, 450, 550, 650 e 800, porque `src/styles/base.css:47` a `:85` troca os pesos quando o tema é escuro. A troca copia o Promo Gifts (comentário em `src/styles/base.css:40`), então mudar é **decisão a confirmar com o dono**.
- **Efeito no claro:** o texto comum já nasce em 500 (`src/styles/base.css:24`), então os 1.412 usos de `font-medium` não destacam nada.
- **Mono em negrito sem o arquivo:** `src/pages/admin-telemetria/TelemetryTable.tsx:78`, `src/components/team-chat/department-management/DepartmentInvitesView.tsx:71` e `src/components/contacts/ContactDialogs.tsx:171`.

### 5. Texto

**27 tamanhos em 7.245 usos.** Dentro da escala (12, 14, 16, 18, 20, 24 e 28 a 32 px): 5.130 (70,8%). **Abaixo de 12 px: 1.820 (25,1%).**

| px | Usos | Arquivos | px | Usos | Arquivos |
|---|---|---|---|---|---|
| 9 | **78** | 53 | 18 | 232 | 150 |
| 10 | **832** | 288 | 20 | 100 | 81 |
| 11 | **910** | 279 | 24 | 154 | 95 |
| 12 | 2.820 | 717 | 30 | 21 | 18 |
| 13 | 204 | 75 | 36 | 9 | 9 |
| 14 | 1.633 | 600 | 48 | 3 | 3 |
| 15 | 46 | 32 | 19, 21 a 23, 25 a 29 | 31 | quase todos em Contatos |
| 16 | 166 | 124 | 38, 60, 75, 120 | 6 | 6 |

- **Duas classes explicam a maior parte da letra miúda:** `text-2xs` (11 px, 801 usos) e `text-3xs` (10 px, 780), definidas em `tailwind.config.ts:27` e `:28`. O resto está escrito à mão: 11 px 109, 9 px 78, 10 px 52.
- **Na tela, em 1366 px no escuro:** 11.842 textos medidos, 21 tamanhos, **28,3% abaixo de 12 px**.

**Abaixo de 12 px por módulo** (1.798 em telas, mais 22 em estilos e listas). "Leitura" é frase, dado ou legenda; "etiqueta" é selo ou contador. A divisão é automática e vale como ordem de grandeza.

| Módulo | Total | Leitura | Etiqueta | Exemplo |
|---|---|---|---|---|
| Talk X | 487 | 394 | 93 | `src/components/talkx/TalkXAnalytics.tsx:497` |
| Chat | 460 | 220 | 240 | `src/components/inbox/AIConversationAssistant.tsx:297` (instrução depois de erro) |
| Contatos | 150 | 73 | 77 | `src/components/contacts/ContactCrmAttributesCard.tsx:136` (mensagem de erro) |
| Monitoramento | 83 | 47 | 36 | `src/components/monitoring/EvolutionMonitoringDashboard.tsx:221` (aviso de dado velho) |
| Dashboard | 79 | 55 | 24 | `src/components/dashboard/AgentPerformancePanel.tsx:146` |
| Tarefas | 57 | 30 | 27 | `src/vendor/promo-tarefas/components/tasks/board/BoardColumn.tsx:300` |
| Multiplix | 51 | 37 | 14 | `src/components/multiplix/MultiplixConnectionPicker.tsx:55` (mensagem de erro) |
| E-mail | 48 | 26 | 22 | `src/components/email/EmailChatBubble.tsx:152` (assunto) |
| Catálogo | 44 | 25 | 19 | `src/components/catalog/CatalogFavoritesTab.tsx:49` |
| Demais | 339 | 139 | 200 | menu lateral com 9 px: `src/components/layout/Sidebar.tsx:194`, `src/components/layout/SidebarNavItem.tsx:115` |

**Campos no celular.** 205 de 540 campos (38,0%) têm menos de 16 px, o que faz o iPhone dar zoom ao tocar (comportamento conhecido do Safari; NÃO VERIFICADO em aparelho).

Por módulo: Talk X 59, Chat 39, Configurações 17, Tarefas 12, Contatos 10, Gmail e Segurança 7 cada, Admin e Teams 6 cada, E-mail 5, demais 37.

Em 61 campos a regra ficou **ao contrário**: 12 px no celular e 14 no computador, porque a tela escreve `text-xs` por cima de um componente que usa 16 e 14. As caixas de texto grandes nascem com 14 px em 48 usos.

**Peso, altura de linha e espaço entre letras (classes):**

| Propriedade | Valores e usos | Distintos |
|---|---|---|
| Peso | médio 1.412, semi-negrito 781, negrito 499, normal 62, preto 7, extra 4 | 6 (nomes) |
| Altura de linha | relaxada 77, nenhuma 70, justa 57, apertada 50, à mão 28 (26 em Contatos) | cerca de 20 |
| Espaço entre letras | aberto 95, mais aberto 53, muito aberto 23, apertado 21, à mão 47 | cerca de 22 |

- **Inline:** 115 propriedades de fonte, quase todas em gráficos. `src/lib/chart-theme.ts:16` a `:28` já define 10, 11 e 12 px, mas em 28 pontos o número é escrito de novo.
- **Em folha de estilo:** tabela do Talk X com 12 px e cabeçalho de 11 (`src/styles/components.css:270`, `:274`), selo do Catálogo com 11 (`:357`) e etiqueta do Catálogo com **9** (`:377`).
- **O projeto já tem um medidor de tipografia** (`scripts/qa/medir-tipografia.cjs`). Hoje ele reprova em 3 de 8 métricas e ninguém vê: o CI só roda o teste do medidor (`.github/workflows/ci.yml:179`), nunca a medição.

### 6. Cor e contraste

**O problema não é cor solta, é a cor certa no papel errado.** 95,3% das classes de cor já usam token (18.086 de 18.977). Mas avisos, erros e links usam a cor feita para **preencher** botão também como cor de **letra**, e ela é clara demais para isso. A versão certa já existe (`src/styles/tokens.css:114`, `:158` e `:159`) mas aparece menos de 190 vezes, contra mais de 1.900 da cor de preenchimento.

O tema inicial é o do computador da pessoa (`src/hooks/ui/useTheme.ts:30`), com a skin Corporate. Claro e escuro valem igual.

#### 6.1 Cor fora do token

| Tipo | Usos | Arquivos | Quem concentra |
|---|---|---|---|
| Paleta crua (ex.: `text-amber-500`) | 651 | 82 | Copiloto 205 (e 28 em `src/data/copilot/sale-stages.ts`), Monitoramento 106, Chat 93, Segurança 54, Talk X 45, Talk Me 28, Catálogo 20 |
| Cor escrita à mão na classe | 82 | 17 | `src/components/contacts/ContactEngagementScore.tsx` 15, `src/lib/avatar-colors.ts` 14 |
| Branco ou preto puro | 158 | 58 | `src/features/talk-me/TalkMeView.tsx` 42; boa parte é texto sobre bloco sólido e está correta |
| Hex, rgb ou hsl em qualquer texto do código (já soma os 82 acima) | 218 | 44 | `src/components/settings/theme/presets.ts` 16, `src/components/dashboard/ConversationHeatmap.tsx` 15 |

- **Arquivos com mais paleta crua:** `src/components/copilot/RadarPhase8to15Panel.tsx` 36, `src/components/talkx/TalkXTemplateImportDialog.tsx` 28, `src/features/talk-me/TalkMeView.tsx` 28, `src/components/security/QuarantinePanel.tsx` 26. Cores mais usadas: `amber-500` 98 e `emerald-500` 83.
- **Exceções corretas:** cores que o usuário escolhe (`src/lib/tag-colors.ts`), cor da marca do cliente (`src/hooks/copilot/useBrandColors.ts`) e logo do Google (`src/pages/Auth.tsx:210`).
- **80 usos de classe de cor que não existem, em 36 arquivos:** o navegador ignora e o fundo some. Exemplos: `src/components/inbox/copilot/RadarPanel.tsx:207` e `:276` (painel sem fundo), `src/components/inbox/DeletedMessagePlaceholder.tsx:21`, `src/components/permissions/PermissionMatrix.tsx:15`. Motivo: opacidade fora dos passos de 5 (`/8`, `/12`, `/97`) ou dobrada (`/20/30`).
- **Tokens sem uso:** 120 de 258 em `src/styles/tokens.css` (54 cores, 22 sombras e degradês, 44 medidas, tempos e camadas). `src/styles/team-chat-tokens.css` tem 32 de 32 sem uso.
- **Variáveis usadas e nunca criadas:** `--page-glow` (`src/styles/base.css:49`) e `--success-text` (`src/components/talkx/segments/SegmentCountTrendBlock.tsx:64`: a alta aparece azul, não verde).

#### 6.2 Contraste calculado no código

Mínimo: 4,5:1 para texto e 3:1 para ícone, borda e foco. Foram 7.958 usos na skin Corporate: **79,5% passam no claro, 91,3% no escuro e 74,4% nos dois**. Ficaram fora 1.170 textos cujo fundo vem do bloco de cima e 10 sobre degradê.

**Pares que mais falham** (em negrito, o valor reprovado; "/ cartão" é o fundo branco ou cinza do cartão):

| Texto / fundo | Usos | Arquivos | Claro | Escuro | Exemplo |
|---|---|---|---|---|---|
| vermelho / cartão | 409 | 263 | **3,78** | 5,89 | `src/components/admin/AIBudgetTab.tsx:71` |
| azul primário / cartão | 245 | 168 | 5,20 | **3,40** | `src/components/admin/AdminCRMDashboard.tsx:248` |
| amarelo de aviso / cartão | 143 | 102 | **2,14** | 9,96 | `src/components/admin/AdminUsersTable.tsx:21` |
| azul primário / azul 10% | 117 | 86 | 4,52 | **3,14** | `src/components/admin/PlaybooksManager.tsx:342` |
| ícone amarelo / cartão | 74 | 64 | **2,14** | 9,96 | `src/components/admin/SearchInsightsView.tsx:170` |
| vermelho / vermelho 10% | 61 | 54 | **3,32** | 5,21 | `src/components/admin/AdminUsersTable.tsx:115` |
| branco / vermelho | 60 | 56 | **3,78** | **3,00** | `src/components/admin/ForceLogoutButton.tsx:87` (decisão do dono) |
| vermelho do Dashboard / cartão | 52 | 30 | **3,45** | 5,12 | `src/components/dashboard/AIQuickAccess.tsx:62` |
| azul de informação / cartão | 46 | 31 | **3,47** | 5,82 | `src/components/admin/AdminUsersTable.tsx:21` |
| amarelo / amarelo 10% | 39 | 29 | **1,98** | 8,20 | `src/components/admin/GmailWebhookMonitor.tsx:84` |
| azul primário / azul 15% | 38 | 27 | **4,21** | **2,99** | `src/components/admin/AdminCRMDashboard.tsx:406` |
| verde do Dashboard / cartão | 35 | 19 | **2,13** | 8,30 | `src/components/dashboard/AIQuickAccess.tsx:62` |
| vermelho / vermelho 15% | 27 | 21 | **3,11** | 4,83 | `src/components/contacts/CRMContactCard.tsx:21` |
| amarelo / amarelo 15% | 26 | 19 | **1,91** | 7,29 | `src/components/admin/AdminCRMDashboard.tsx:403` |
| verde cru (`emerald-500`) / cartão | 26 | 11 | **2,54** | 6,97 | `src/components/monitoring/EvolutionMonitoringDashboard.tsx:283` |
| âmbar do Dashboard / cartão | 26 | 14 | **1,77** | 9,98 | `src/components/dashboard/AgentPerformancePanel.tsx:146` |
| ícone verde WhatsApp / cartão | 13 | 11 | **2,32** | 10,07 | `src/components/admin/AdminView.tsx:234` |
| cor secundária / cartão | 10 | 7 | **3,99** | **1,18** | `src/components/contacts/CompanyLogo.tsx:10` |

**Casos quase invisíveis:**

| Par | Claro | Escuro | Onde |
|---|---|---|---|
| Aviso "entrega não confirmada" | passa | **1,26** | `src/components/inbox/chat/UnconfirmedMessagesPanel.tsx:66` e `src/components/email/EmailContactPanel.tsx:267` |
| Cor de destaque como ícone | **1,15** | **1,18** | `src/components/inbox/chat/MessageBubbleUnsupported.tsx:103` |
| Setinha "›" da trilha de navegação | **1,27** | **1,27** | `src/components/talkx/kit/primitives.tsx:52` |
| Branco no botão verde "Nova Conexão" | **2,32** | **1,76** | `src/components/connections/ConnectionsView.tsx:154` |
| **Borda dos campos** (mínimo 3) | **1,18** | **1,11** | `src/styles/tokens.css:139` e `:480`; vale para todo campo do sistema, nas 19 skins e nos 2 temas |

**Módulos com mais textos reprovados** (claro / escuro, de medidos): Chat 387 / 206 de 1.720; Talk X 193 / 86 de 1.066; Dashboard 113 / 34 de 572; Segurança 89 / 11 de 327; Monitoramento 88 / 10 de 206; Configurações 86 / 30 de 306.

**Alavanca:** apontar as classes de letra para os tons de texto, direto em `tailwind.config.ts`, levaria o claro de 79,5% para 93,9% e o escuro de 91,3% para 96,9%, sem mexer em fundo nem em botão. É simulação, não teste em tela.

#### 6.3 Contraste medido na tela (1366 px)

| Tema | Telas | Com ao menos 1 falha | Ocorrências | Mais atingidas |
|---|---|---|---|---|
| Claro | 90 | 82 | 1.572 | Atendentes 100, conversa em janela 99, detalhe da fila 88 |
| Escuro | 95 | 85 | 928 | — |

As ocorrências incluem falsos positivos, como emoji e cor de etiqueta escolhida pelo usuário: servem para comparar telas, não como total de defeitos. Os mais espalhados:

- **Contador branco sobre vermelho com 9 px**, no sino de avisos (`src/components/notifications/NotificationsPopover.tsx:43`) e nos itens do menu lateral (`src/components/layout/SidebarNavItem.tsx:115`): 3,78 em 58 telas no claro e 3,00 em 76 no escuro. A cor é decisão do dono; os 9 px, não.
- **Texto do botão e da etiqueta secundária**, no claro: 3,30 em 30 telas.
- **Setinha da trilha:** 1,19 em 12 telas no claro e 1,39 em 13 no escuro.

#### 6.4 Pares que são decisão do dono

O dono já decidiu, na PR #1458, que a cor aprovada da skin vale mais que o contraste. O registro está em `tests/contracts/contraste-aa-componentes.contract.test.ts:4`. **Estes não viram correção sem novo aval:**

| Par | Claro | Escuro | Alcance | Situação |
|---|---|---|---|---|
| Branco sobre vermelho (botão excluir, contador) | 3,78 | 3,00 | 60 usos em 56 arquivos | decidido: fica |
| Branco sobre a cor primária das skins vivas | varia | varia | reprova em 19 de 40 temas; na Corporate passa com 5,20 | decidido: fica |
| Texto do botão secundário | 3,30 | 14,92 | 10 usos diretos, 30 telas | **confirmar com o dono**: mesma natureza, sem registro claro |
| Branco sobre azul de informação | 3,47 | 3,04 | — | **confirmar com o dono**: idem |

**Skins:** são 19, cada uma em claro e escuro, mais o alto contraste. Num teste de 175 pares, a Corporate aprova 91 no claro e 128 no escuro. A pior no claro é a gx-cyberpunk (72) e a melhor, fora o alto contraste, é a gx-purple-haze (95).

### 7. Espaçamento

**69 valores distintos em 15.106 usos.** Na grade de 4 px: 12.224 (80,9%). Na escala curta (0, 4, 8, 12, 16, 24, 32, 48 e 64): 11.980 (79,3%).

| Valor | Usos | Valor | Usos |
|---|---|---|---|
| 8 px | 4.431 | **6 px** (`*-1.5`) | **1.385** em 437 arquivos |
| 12 px | 2.639 | **2 px** (`*-0.5`) | 787 em 377 arquivos |
| 4 px | 2.119 | **10 px** (`*-2.5`) | **371** em 186 arquivos |
| 16 px | 1.751 | **14 px** (`*-3.5`) | **35** em 25 arquivos |
| 24 px | 425 | **escrito à mão** (`[Npx]`) | **297** |
| | | 1 px | 7 |

- **Fora da grade:** 2.882 usos (19,1%). O padrão aceita 2 px em etiqueta e subtítulo, então **o que há para corrigir são 6, 10 e 14 px e os escritos à mão**: **2.058 usos** (1.791 mais 267 em px; os outros 30 escritos à mão são combinações e cálculos).
- **Escritos à mão mais comuns:** 7 px 32, 11 px 29, 13 px 24, 5 px 23 e 9 px 21, quase todos em Contatos.

| Módulo | A corrigir | Total do módulo | % | Arquivos |
|---|---|---|---|---|
| Chat | 563 | 3.093 | 18 | 138 |
| **Contatos** | 360 | 929 | **39** | 40 |
| Talk X | 315 | 1.921 | 16 | 64 |
| Dashboard | 107 | 905 | 12 | 37 |
| Tarefas | 84 | 531 | 16 | 28 |
| Copiloto | 72 | 261 | 28 | 21 |
| Componentes base (`src/components/ui`) | 70 | 462 | 15 | 24 |
| Catálogo | 61 | 417 | 15 | 11 |
| Configurações | 50 | 630 | 8 | 18 |
| Multiplix | 46 | 210 | 22 | 4 |
| Telemetria | 42 | 271 | 15 | 9 |

**Exemplos:** `src/components/inbox/AIConversationAssistant.tsx:273` (6 px entre itens), `src/components/talkx/TalkXAudienceFilters.tsx:207` (10 px de lado), `src/components/contacts/ContactCompareDialog.tsx:82`, `src/components/contacts/ContactCard.tsx:250`.

**Para repetir a contagem de 6, 10 e 14 px** (dá 1.798, com comentários):

```
rg -o '\b(p|px|py|pt|pb|pl|pr|ps|pe|m|mx|my|mt|mb|ml|mr|ms|me|gap|gap-x|gap-y|space-x|space-y)-(1|2|3)\.5\b' src -g '*.ts' -g '*.tsx' -g '!*.test.*' -g '!**/__tests__/**'
```

O efeito em cada tela é **NÃO VERIFICADO VISUALMENTE**.

> **Como ler os itens 8 a 14.** Medido no commit `e568a975`, em 2.171 arquivos de `src` (testes e a vitrine interna de Campanhas fora). As contagens são por script, salvo onde há comando `rg`. **VISTO** = confirmado na tela aberta com dados simulados. **NÃO VERIFICADO VISUALMENTE** = só lido no código.
>
> Nome da pasta e nome na tela: `inbox` = Chat · `talkx` = Campanhas · `team-chat` = Teams · `contacts` = Contatos · `vendor/promo-tarefas` = Tarefas · `features/talk-me` = Talk Me.

### Critérios quando duas contagens divergiam

| Assunto | Usado aqui | Por quê |
|---|---|---|
| Botões do sistema | **1.444** (não 1.426 nem 1.445) | ocorrências de `<Button`; 1.445 soma um `MotionButton` e 1.426 é um recorte menor |
| Botões à mão | **753** (não 774, 780 nem 801) | só telas em uso, fora de `src/components/ui` |
| Tabelas à mão | **33** (não 38) | só as visíveis e em uso |
| Ações sem confirmação | **21** (não 17 nem 18) | 17 dos 117 botões de apagar, 1 cancelamento de envio e 3 achadas nas telas abertas |
| Círculos de espera à mão | **16** (não 15) | a lista nominal tem 16 lugares |
| Telefones sem máscara | **7** (não 5) | conta os 10 campos editáveis |
| Campos sem rótulo | **229 de 882** (não 192 de 729) | conta todos os tipos de campo |
| Campo e botão na mesma linha | **87 de 116** (não 43 de 68) | conta mais tipos de linha |
| Botões de ícone sem nome | **49** (não 36) | aqui "×" também conta como ícone; a trava do CI não conta |

### 8. Forma, sombras, camadas e movimento

#### 8.1 Cantos arredondados

**33 valores distintos em 3.466 usos.** NÃO VERIFICADO VISUALMENTE canto a canto.

| | sem sufixo | `none` | `sm` | `md` | `lg` | `xl` | `2xl` | `3xl` | `full` | número solto | `token-*` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Tamanho (px) | 4 | 0 | 10 | 12 | 14 | 18 | 22 | 26 | círculo | 5 a 36 | 4 e 24 |
| Usos | 328 | 15 | 52 | 340 | 1.012 | 557 | 166 | 10 | 826 | 154 | 6 |

- **Causa:** há duas escalas com os mesmos nomes e valores diferentes: `tailwind.config.ts:258` e `src/styles/tokens.css:5`. A que vale parte de 14 px (`src/styles/tokens.css:141`).
- **Efeito:** controles lado a lado não combinam. Campo tem canto de 18 px (`src/components/ui/input.tsx:7`), lista e texto longo 12 (`src/components/ui/select.tsx:20`, `src/components/ui/textarea.tsx:11`) e botão 14 (`src/components/ui/button.tsx:18`).
- **Números soltos por módulo:** Contatos 116, Tarefas 13, Chat 8, Dashboard 6, Talk Me 5, Campanhas 3.
- **Arquivos que mais concentram:** `src/components/contacts/ContactDetailPanel.tsx:252` (12), `src/components/contacts/ContactToolbar.tsx:119` (10).
- **Canto escrito direto no `style`:** 41 em 26 arquivos; o maior é `src/components/settings/theme/BorderRadiusControl.tsx:81` (9), o próprio ajuste de cantos.

#### 8.2 Sombras

**88 variações em 418 usos, 191 arquivos.** NÃO VERIFICADO VISUALMENTE.

| Tipo | Usos | Onde pesa |
|---|---:|---|
| `shadow-lg` / `shadow-sm` / `shadow-md` | 88 / 62 / 32 | todo o sistema |
| `shadow-2xl` (sem valor próprio no sistema) | 28 | `src/features/talk-me/TalkMeView.tsx:121` (3) |
| `shadow-xl` | 22 | `src/components/contacts/ContactSearchWithSuggestions.tsx:125` |
| Coloridas | 58 | espalhadas |
| Brilho (`shadow-glow-*`) | 42 | 11 num arquivo só: `src/components/ui/button.tsx:22` |
| Demais (brilhos e nomes na lista de temas, `shadow-none`, sem sufixo) | 53 | `src/components/settings/theme/presets.ts:51` |
| Sob medida (`shadow-[…]`) | 33 | `src/components/talkx/TalkXCampaignWizard.tsx:218` (3), `src/features/talk-me/TalkMeView.tsx:212` (3) |

51 dos 418 estão na lista de temas prontos; a linha de base não conta esses (367). As folhas de estilo somam mais 59 sombras (`rg -o 'box-shadow\s*:' src -g '*.css'`), 24 delas em `src/styles/components.css:5`, e o `style`, 18.

#### 8.3 Bordas, transparência e desfoque

| Medida | Valores distintos | Usos | Onde pesa |
|---|---:|---:|---|
| Borda de 2 px ou mais | — | 118 em 93 arquivos | `src/components/calls/CallDialog.tsx:295`, `src/components/catalog/SendProductDialog.tsx:536` (3 cada) |
| Transparência da borda | 8 | 1.037 em 357 arquivos | `src/components/talkx/TalkXAnalytics.tsx:348` (25), `src/components/talkx/TalkXTemplateEditor.tsx:529` (24) |
| Opacidade | 16 | 476 | espalhada |
| Apagado de item desativado | 5 | 115 | 50% em 53, 40% em 36, 60% em 20, 30% em 4, 70% em 2 |
| Desfoque de fundo | 8 | 68 em 50 arquivos | `src/components/queues/QueuesComparisonDashboard.tsx:151` (5) |

- Transparências mais comuns da borda: 70% (317), 50% (228), 60% (199) e 30% (159).
- **Contorno quase branco no tema escuro: VISTO.** O sistema define a cor da borda em `src/styles/base.css:4`, mas esse arquivo entra em `src/index.css:2`, antes da base do Tailwind (`src/index.css:10`), que põe um cinza quase branco por cima. Aparece em Tarefas (`src/vendor/promo-tarefas/components/tasks/regras/RegrasTarefaView.tsx:134`), Configurações e Copiloto. São 333 dos 1.883 trechos com borda.

#### 8.4 Camadas: o que fica na frente do quê

**18 números diferentes em 202 usos. Os 10 nomes prontos (`src/styles/tokens.css:83`) têm zero uso**. Números soltos entre colchetes: 33 em 22 arquivos; mais em `src/components/contacts/ContactCard.tsx:139` (5).

| Número | Quem usa | Evidência |
|---:|---|---|
| padrão da biblioteca, acima de todos | Avisos passageiros | `src/components/ui/sonner.tsx:10` |
| 10000 | Tour guiado e boas-vindas | `src/components/onboarding/TourOverlay.tsx:201` |
| 9999 | Ligação recebida | `src/components/calls/IncomingCallAlert.tsx:243` |
| 100 e 101 | Menu do celular e avisos antigos | `src/components/mobile/MobileDrawerMenu.tsx:149` |
| 90 e 91 | Conexão caída e notificações do celular | `src/components/alerts/EvolutionDisconnectBanner.tsx:137` |
| 80 | Aviso de verificação em duas etapas | `src/components/security/MfaAdminNudge.tsx:51` |
| 50 | Janelas, menus, listas, barra do celular e botão de voz, todos no mesmo nível | `src/components/ui/dialog.tsx:22`, `src/components/ui/mobile-components.tsx:29` |
| 40 | Botão "Novo" do celular e voltar ao topo | `src/components/mobile/MobileFAB.tsx:45` |
| 20 | Cabeçalho de página e "Configure sua conta" | `src/components/layout/PageTemplate.tsx:78` |

O resultado são peças cobrindo outras. Todos os casos abaixo foram VISTOS, menos o último.

| Conflito | Evidência |
|---|---|
| Dois sistemas de aviso juntos; no computador o aviso cobre o Enviar do Chat | `src/App.tsx:122`, `src/components/ui/sonner.tsx:13` |
| No celular, aviso verde, conexão caída e duas etapas ocupam a mesma faixa e cobrem a barra inferior | `src/components/security/MfaAdminNudge.tsx:51` |
| Botão "Novo" do celular cobre microfone e Enviar no Chat e Continuar em Campanhas | `src/components/mobile/MobileFAB.tsx:45` |
| Painel RADAR cobre os Detalhes do contato | `src/components/inbox/copilot/RadarPanel.tsx:276` |
| Botão Zen cobre "Ver detalhes" e "Mais ações" no Teams | `src/components/layout/ZenModeToggle.tsx:18` |
| Botão de voz cobre teclas do discador e o campo Anotações | `src/components/layout/VoiceCopilotFAB.tsx:14` |
| Faixa "Você está offline" cobre 36 dos 48 px do cabeçalho do celular | `src/components/ui/offline-indicator.tsx:55` |
| Ligação recebida fica atrás do tour: NÃO VERIFICADO VISUALMENTE | `src/components/calls/IncomingCallAlert.tsx:243` |

#### 8.5 Movimento

NÃO VERIFICADO VISUALMENTE: as capturas são imagens paradas.

| Fonte | Usos | Valores distintos | Onde pesa |
|---|---:|---:|---|
| `duration-*` | 138 | 9 | 200 ms (58), 300 (27), 150 (25), 500 (13) |
| Animação por código, duração fixa | 354 em 127 arquivos | 40 | `src/components/ui/empty-state-illustration-art.tsx:29` (50), `src/components/monitoring/EvolutionMonitoringDashboard.tsx:243` (12) |
| Animação por código, tipo mola | 75 em 56 arquivos | — | `src/components/dashboard/GamificationEffects.tsx:38` (5) |
| `transition-all` (anima tudo de uma vez) | 228 em 138 arquivos (217 nas telas, 11 em estilo) | — | `src/styles/components.css:4` (11), `src/components/settings/theme/BorderRadiusControl.tsx:80` (9), `src/components/inbox/VirtualizedRealtimeList.tsx:504` (8) |
| Folhas de estilo | 83 | 25 | `src/styles/components.css:10` (22), `src/styles/sidebar.css:4` (18) |

- 134 entradas de tela ou de bloco duram mais que 0,25 s. O painel lateral leva 0,5 s para abrir (`src/components/ui/sheet.tsx:32`) e todo botão anima por 0,3 s (`src/components/ui/button.tsx:18`).
- **Animações sem fim:** 120; 97 param quando a pessoa pede menos movimento e 23 não. As 23 se concentram em `src/components/effects/AuroraBorealis.tsx:22` (7) e `src/components/dashboard/GamificationEffects.tsx:46`.

### 9. Layout e pontos de quebra

#### 9.1 Larguras em que a tela muda de arrumação

| | `sm` | `md` | `lg` | `xl` | `2xl` | 12 larguras próprias, de 359 a 1600 px |
|---|---:|---:|---:|---:|---:|---:|
| Largura (px) | 640 | 768 | 1024 | 1280 | 1536 | — |
| Usos | 365 | 273 | 164 | 97 | 22 | 265 em 22 arquivos |

Critério: só classes de tela; ficam fora comentários e listas de tamanho no código (`sm: '…'`), que inflavam a conta para 400, 299, 195 e 109.

Das 265 próprias, 254 estão em Contatos: `src/components/contacts/ContactDetailPanel.tsx:274` (77), `src/components/contacts/ContactCard.tsx:140` (34). As mais comuns são 559 px (118), 659 px (76) e 899 px (28).

#### 9.2 Margem e largura das 56 telas do menu

A margem vem de um lugar só (`src/styles/tokens.css:310`, aplicada em `src/components/layout/ViewContainer.tsx:51`), mas nem toda tela a respeita.

| Situação | Telas | Margem | Quais e onde |
|---|---:|---:|---|
| Padrão completo | 34 | 36 px | Atendentes, Filas, Contatos, Grupos, Conexões, Admin, Relatórios, SLA e outras 26 |
| Margem certa, largura limitada | 5 | 36 px | 768 `src/components/integrations/GoogleCalendarIntegration.tsx:31`; 896 `src/components/integrations/IntegrationsHub.tsx:58` e `src/components/compliance/LGPDComplianceView.tsx:60`; 1152 `src/components/security/SecurityView.tsx:42`; 1280 `src/pages/AdminTelemetriaPage.tsx:101` |
| Margem somada duas vezes | 7 | 48 a 60 px | 60: `src/components/docs/SystemFeaturesView.tsx:35`, `src/components/diagnostics/DiagnosticsView.tsx:114`, `src/components/knowledge/KnowledgeBaseView.tsx:146`, `src/components/whatsapp-flows/WhatsAppFlowsBuilder.tsx:192`, `src/components/meta-capi/MetaCAPIView.tsx:55`; 52 e largura 1024: `src/pages/admin/CopilotRetentionPage.tsx:27`; 48: `src/components/gmail/GmailInboxView.tsx:147` |
| Modo compacto | 4 | 8 em cima, 16 nos lados | Dashboard, Campanhas, Catálogo e Telefonia (`src/pages/ViewRouter.tsx:35`) |
| Tela cheia | 5 | 0 (Tarefas: 16 no celular, 36 no computador) | Chat, Teams, Email, Omnichannel e `src/vendor/promo-tarefas/components/tasks/TasksModule.tsx:447`, o modelo a copiar |
| Configurações | 1 | 16 a 24 px, largura 1152 | `src/components/settings/SettingsView.tsx:130` |

- Ao todo, 7 telas limitam a largura, com 5 valores diferentes.
- **No celular a margem não diminui: VISTO.** Em 375 px sobram 303 para o conteúdo, e 255 em cinco das que somam a margem duas vezes. Em 1920 px a largura útil é cerca de 1.592 px.
- **Configurações não rola: VISTO.** Em 1366 × 768, 17 das 20 abas passam da tela e o que sobra não pode ser alcançado (`src/pages/ViewRouter.tsx:32`).
- Páginas com endereço próprio usam 24 ou 16 px: `src/pages/SLADashboard.tsx:23`, `src/pages/admin/ContactAuditPage.tsx:16`.

#### 9.3 Larguras fixas que não cabem em 375 px

| Onde | O que acontece | Situação |
|---|---|---|
| `src/components/team-chat/TeamChatView.tsx:127` | lista presa em 320 px; sobram 55 px vazios | VISTO |
| `src/components/whatsapp-flows/WhatsAppFlowsBuilder.tsx:283`, `src/components/dashboard/SentimentTrendChart.tsx:238`, `src/components/dashboard/AIQuickAccess.tsx:221`, `src/components/contacts/ContactForm.tsx:348` | três ou mais colunas fixas, sem versão para tela estreita | NÃO VERIFICADO VISUALMENTE |
| `src/components/catalog/ExternalProductManagement.tsx:736` | as abas arrastam a página 62 px para o lado | VISTO |
| `src/components/reports/AdvancedReportsView.tsx:156` | 6 dos 8 nomes de aba cortados, até em 1920 px | VISTO |

Há 71 grades de três ou mais colunas sem ponto de quebra na mesma linha; parte é legítima (teclado, emojis, calendário). O quadro tela a tela está em "Espaços vazios e quebras".

### 10. Componentes duplicados, estilo inline e `!important`

#### 10.1 Peças repetidas

As peças certas quase todas existem; o problema é que são contornadas.

| Peça | Oficial (usos) | Concorrentes | Onde pesa |
|---|---|---|---|
| Botão | `ui/button` (1.444) | 753 à mão em 304 arquivos; mais 7 botões próprios | Campanhas: 237 à mão contra 12 do sistema. `src/components/talkx/TalkXCampaignWizard.tsx:197` (16), `src/vendor/promo-tarefas/components/tasks/shared/QuickAdd.tsx:200` (14) |
| Lista de opções | `ui/select` (203) | 38 do navegador | Tarefas 17, Campanhas 13. `src/vendor/promo-tarefas/components/tasks/robos/RoboFormDialog.tsx:216` (8) |
| Campo e texto longo | `ui/input` (410), `ui/textarea` (56) | 24 e 6 à mão; os dois campos de mensagem do Chat e do Teams ficam | `src/components/talkx/tracking/TalkXLimitsDialog.tsx:92` |
| Janela | Dialog 124, AlertDialog 77, Sheet 17, Drawer 2 | 8 à mão | `src/components/talkx/TalkXTemplateImportDialog.tsx:124` |
| Tabela | `ui/table` (27) | 33 à mão, mais TalkXTable (2) | `src/components/talkx/TalkXAnalytics.tsx:548` (3) |
| Cartão | `ui/card` (491), DashboardCard (43) | 203 à mão | Campanhas 74, Chat 34 |
| Estado vazio | `ui/empty-state` (16) | 11 outros: 4 gerais (9 usos) e 7 de módulo | `src/components/ui/empty-state.tsx:47` |
| Carregando | Loader2 (348) | RefreshCw girando 63, 16 círculos à mão | `src/components/security/DeviceCard.tsx:43`, `src/pages/ChatPopup.tsx:348` |
| Etiqueta | `ui/badge` (520) | Pill 54, StatusPill 11, StatusChip 3 | Campanhas |
| Abas | `ui/tabs` (40 barras) | 17 à mão em 13 arquivos | `src/components/inbox/stickers/StickerCategoryBar.tsx:39` (5) |
| Topo de página | PageHeader (13) | ModuleHeader 4, 25 títulos à mão | `src/components/talkx/kit/primitives.tsx:77` |
| Paginação | TalkXPagination (9) | 12 à mão | `src/components/admin/AdminView.tsx:501` |
| Aviso passageiro | sonner (1.176) | sistema antigo 286; um terceiro montado sem uso | `src/App.tsx:123` |
| Foto de pessoa | `ui/avatar` (73) | InitialsAvatar 13, SenderAvatar 6, 25 à mão | só 5 dos 73 usam o tamanho pronto |
| Busca com lupa | propriedade pronta do Input (0) | 73 à mão em 71 arquivos | `src/components/inbox/QuickRepliesManager.tsx:92` |
| Cartão de indicador | nenhum oficial | DashboardKpiCard 46, KpiCard 19, StatCard 17, MetricCard 10 e mais 14 locais | `src/components/dashboard/overview/DashboardKpiCard.tsx:224` |

#### 10.2 A peça oficial também é ajustada à mão

- **572 de 1.444 botões** (39,6%) têm a altura escrita na tela; mais em `src/features/talk-me/TalkMeView.tsx:526` (11) e `src/components/settings/MediaLibraryAdmin.tsx:99` (10).
- **99 de 124 janelas** (79,8%) têm a largura escrita na tela, em 28 combinações (18 larguras diferentes); mais em `src/components/inbox/AdvancedMessageMenu.tsx:290` (4).
- **352 de 520 etiquetas** (67,7%) têm a letra escrita na tela; mais em `src/components/catalog/ProductDetailDialog.tsx:412` (8) e `src/components/contacts/CRMContactCard.tsx:48` (7).

A razão é que as peças de base não combinam entre si:

| Peça | Altura | Canto | Letra | Evidência |
|---|---:|---:|---:|---|
| Botão padrão / pequeno / grande / extra | 40 / 36 / 44 / 48 | 14 / 12 / 12 / 14 | 14 (extra 16) | `src/components/ui/button.tsx:36` |
| Campo padrão / pequeno / grande | 40 / 36 / 48 | 18 | 14 (16 no celular) | `src/components/ui/input.tsx:18` |
| Lista de opções | 40, sem versão pequena | 12 | 14 | `src/components/ui/select.tsx:20` |
| Cartão | — | 22 | título 24 | `src/components/ui/card.tsx:97` |
| Janela / confirmação | — | 22 / 14 | título 18 | `src/components/ui/dialog.tsx:34`, `src/components/ui/alert-dialog.tsx:37` |
| Tabela, cabeçalho / linha | 48 / cerca de 53 | — | 12 / 14 | `src/components/ui/table.tsx:55` |

O título do cartão (24 px) é maior que o da janela (18 px). O fundo escurecido é 60% na janela comum (`src/components/ui/dialog.tsx:22`) e 80% nas demais (`src/components/ui/sheet.tsx:22`). Nome comprido alarga o conteúdo além da janela (`src/components/ui/dialog.tsx:34`) e esconde o Salvar de "Gerenciar grupo", no Teams: VISTO (o nome está em `src/components/team-chat/GroupManagementDialog.tsx:176`).

#### 10.3 Estilo escrito na tela (`style=`)

**304 usos em 160 arquivos.** Comando: `rg -o 'style=\{' src -g '*.tsx' -g '!**/*.test.*' -g '!**/__tests__/**'`.

- 215 dependem de dado (gráfico, barra de progresso, posição) e são corretos.
- 89 têm valor fixo e deveriam ser classe; 17 repetem o mesmo degradê, como em `src/components/ui/empty-states/ContextualEmptyState.tsx:29` (3).
- Mais concentrados: `src/components/dashboard/SentimentTabContent.tsx:77` (9), `src/components/settings/theme/BorderRadiusControl.tsx:81` (9).

#### 10.4 `!important` (estilo forçado)

**31 nas seis folhas de estilo:** 19 em `src/styles/accessibility.css:31` (alto contraste, menos movimento e texto grande), 6 em `src/styles/diversity-overrides.css:77`, 3 em `src/styles/components.css:180` (e-mail recebido) e 1 em cada um dos outros três (`src/styles/base.css:18`). (`rg -o '!important' src -g '*.css'` devolve 37: 6 estão em comentários.) A proteção de tela usa mais 7 (`src/hooks/ui/useScreenProtection.ts:148`).

Dentro das telas há mais 12 classes forçadas com `!` em 11 arquivos, 8 delas o mesmo `!text-warning` (ex.: `src/components/connections/NumberReputationMonitor.tsx:128`): falta uma versão amarela do alerta. Os avisos forçam as próprias cores (`src/components/ui/sonner.tsx:34`).

#### 10.5 Peças sem uso

39 arquivos de tela não são alcançados a partir da entrada do sistema. Exemplos: `src/components/ui/form.tsx`, `src/components/SearchInput.tsx`. Conferir testes antes de apagar.

### 11. Ícones

**Uma biblioteca só, `lucide-react`: 4.022 ícones, 321 desenhos, 783 arquivos**, mais 243 escolhidos por variável. Há 44 desenhos próprios em 31 arquivos, quase todos gráficos; o logotipo do WhatsApp está copiado em dois lugares (`src/components/talkx/kit/cells.tsx:116`).

**24 tamanhos em 4.189 ícones com tamanho declarado** (px):

| Tamanho | 8–11 | 12 | 13 | 14 | 15 | 16 | 17–19 | 20 | 22–23 | 24 | 26–28 | 32 | 36–80 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Ícones | 51 | 679 | 15 | 780 | 28 | 1.717 | 59 | 484 | 2 | 118 | 25 | 103 | 128 |

- **Tamanho que não vale:** 527 ícones dentro de botão declaram um tamanho, mas o botão força 16 px (`src/components/ui/button.tsx:18`). NÃO VERIFICADO VISUALMENTE.
- **Ícones de 12 px:** mais em `src/components/inbox/contact-details/Contact360Helpers.tsx:43` (16).
- **Proporção com o texto ao lado:** de 1.298 pares, 639 (49,2%) têm ícone entre 16 e 20 px e 643 têm menos de 16. Os exageros são 18: 32 px ao lado de letra de 13 em `src/components/dashboard/AgentPerformancePanel.tsx:245`; 28 px no título de `src/components/chatbot/ChatbotFlowsView.tsx:110`.
- **Espessura do traço:** só 15 ícones mudam o padrão, com 6 valores (1,4 a 3).
- **Desenhos diferentes para a mesma ação:** editar tem 4 (`Pencil` 28, `Edit2` 10, `Edit` 8, `Edit3` 2: `src/components/automations/AutomationCard.tsx:87`); filtrar tem 2 (`Filter` 18, `SlidersHorizontal` 11: `src/components/catalog/CatalogAdvancedFilters.tsx:72`); mais opções tem 2 (`MoreVertical` 19, `MoreHorizontal` 7: `src/components/dashboard/goals/GoalsTable.tsx:151`).
- **Emojis no lugar de ícone:** 391 linhas em 133 arquivos, 254 delas em telas. Parte é legítima (`src/components/inbox/VoiceChangerPicker.tsx:21`); o problema é emoji como sinal de situação e em avisos.

### 12. Estados e retorno ao usuário

A **matriz por componente vem logo depois da linha de base**, em "Matriz de estados dos componentes interativos".

#### 12.1 Componentes

De 132 arquivos de componente, 78 têm algum estado e 54 são só exibição. Falta o estado pressionado em 19, passar o mouse em 11, erro em 7, carregando em 5, foco pelo teclado em 1 e desativado em 1; o foco existe, mas fora do padrão, em mais 18.

Pesam mais: cartão (232 arquivos, sem foco nem pressionado), campo (201, sem reação ao mouse), lista (127) e texto longo (52), sem reação ao mouse nem erro.

#### 12.2 Telas: carregando, vazio e erro

- **77 de 248 leituras de dados não mostram o erro** (Chat 17 de 41; Configurações 12 de 20; Dashboard 10 de 20; Teams 9 de 14; Campanhas 9 de 54). **200 de 526 vazios não orientam** o próximo passo; no Chat, 51 de 121.
- **Falha que parece vazio.** Com a rede fora, a pessoa lê "nenhum registro". Exemplo: `src/components/contacts/AdvancedCRMSearch.tsx:29`. NÃO VERIFICADO VISUALMENTE.
- **Três telas de Configurações podem gravar por cima do que já existe:** se a leitura falha, abrem com valores padrão e deixam salvar: `src/components/settings/CSATAutoConfig.tsx:24`, `src/components/settings/ChatbotL1Config.tsx:20`, `src/components/connections/BusinessHoursDialog.tsx:50`. É o item mais arriscado. NÃO VERIFICADO VISUALMENTE.
- **Gravações em silêncio (20):** `src/components/settings/SkillBasedRoutingSettings.tsx:74` (4), `src/hooks/team-chat/useDepartmentManagement.ts:192` (4) e outras 12. Não existe rede de segurança geral (`src/lib/queryClient.ts:11`).

#### 12.3 Ações e formulários

**21 ações apagam, cancelam ou desconectam no primeiro clique:**

| Área | Ações | Evidência |
|---|---:|---|
| Chat | 7 | apagar mensagem para todos `src/components/inbox/chat/MessageHoverToolbar.tsx:227`; notas `src/components/inbox/tabs/NotesTab.tsx:144` (e linhas 173 e 303); meme `src/components/inbox/AudioMemePicker.tsx:183`; modelo `src/components/inbox/MessageTemplates.tsx:167`; envio agendado `src/components/schedule/ScheduleCalendarView.tsx:327` |
| Contatos | 3 | excluir em massa `src/components/contacts/BulkActionsBar.tsx:299`; nota `src/components/contacts/ContactNotes.tsx:430`; filtro salvo `src/components/contacts/FilterPresets.tsx:250` |
| Relatórios | 2 | `src/components/reports/ScheduledReportConfigs.tsx:105`, `src/components/reports/ScheduledReportsManager.tsx:97` |
| Gestão e integrações | 6 | grupo `src/components/groups/GroupsView.tsx:313`; carteira `src/components/wallet/ClientWalletView.tsx:116`; Gmail `src/components/integrations/GmailIntegrationCard.tsx:281`; sequência `src/components/settings/FollowUpSequences.tsx:232`; acesso `src/components/admin/VisibilityGrantsManager.tsx:274`; pessoa da fila `src/components/queues/QueueCard.tsx:89` |
| Administração (botões VISTOS; clique não testado) | 3 | `src/pages/AdminTelemetriaPage.tsx:113`, `src/components/performance/PerformanceMonitor.tsx:184`, `src/components/security/ContactProtectionPolicyPanel.tsx:346` |

- Quando a confirmação existe, 60 de 77 (77,9%) citam o item. O aviso de excluir contato diz que não há volta, mas a Lixeira restaura: VISTO (`src/components/contacts/ContactDialogs.tsx:199`).
- 175 de 295 botões de ação (59,3%) travam durante o envio. O botão do sistema tem espera pronta, mas só 1 de 254 a usa.
- Só 5 de 729 campos se declaram obrigatórios para o leitor de tela.
- A tela de erro de seção mostra o texto técnico: VISTO (`src/components/ui/section-error-boundary.tsx:59`).

### 13. Acessibilidade

Contraste de cor está no item 6. Todas as 73 imagens têm texto alternativo. As contagens abaixo são leitura de código: NÃO VERIFICADO VISUALMENTE, e nenhum leitor de tela foi usado.

| Medida | Fora do padrão | Total | Módulos que concentram | Exemplos |
|---|---:|---:|---|---|
| Botão só de ícone sem nome | 49 | 607 | Chat 15, Copiloto 6, Contatos 5 | `src/components/calls/CallDialog.tsx:350` (e linhas 393 e 404) |
| Botão só de ícone com nome apenas na dica do navegador | 32 | 607 | Chat 10, Campanhas 9, Catálogo 5 | `src/components/talkx/TalkXMessageEditor.tsx:129` |
| Botão só de ícone sem dica ao passar o mouse | 451 | 607 | Chat 103, Campanhas 38, Catálogo 24 | `src/components/inbox/AudioMemePicker.tsx:135` |
| Campo sem rótulo ligado | 229 | 882 | Chat 40, Campanhas 29, Configurações 21, Catálogo 14, Segurança 14 | `src/components/inbox/ForwardMessageDialog.tsx:158` |
| Área clicável que o teclado não alcança | 43 | 60 | Chat 10, Contatos 7, Catálogo 5 | `src/components/contacts/ContactCard.tsx:116`, `src/components/catalog/CatalogProductCard.tsx:315` |
| Contorno de foco apagado | 4 | 182 | Campanhas 3, Catálogo 1 | `src/components/catalog/SendProductDialog.tsx:630` |
| Botão com área menor que 24 px | 95 | 2.211 | Chat 35, Contatos 12, Campanhas 8, Copiloto 8 | `src/components/inbox/CustomEmojiPicker.tsx:164` (12 px) |
| Botão à mão sem 44 px no toque | 765 | 806 | Campanhas 236, Chat 215, Tarefas 49 | `src/components/talkx/TalkXCampaignWizard.tsx:494` |

Os exemplos da ligação são Atender, Encerrar e Mudo: quem usa leitor de tela não sabe qual é qual. O total de 806 conta também os botões à mão dentro de `src/components/ui`, que o 753 do item 10 deixa fora. O botão do sistema já garante 44 px (`src/components/ui/button.tsx:15`) e o foco visível vem de uma regra geral (`src/styles/base.css:210`).

**Títulos.** 39 de 56 telas têm um título principal; 16 não têm nenhum (Teams, Omnichannel, Churn, NPS, Auditoria, SLA e outras) e Supervisão tem dois na aba Filas. Em 11 telas a hierarquia pula um nível.

**Navegação.**

| Item | Situação | Evidência |
|---|---|---|
| Trilha de navegação | 8 de 36 telas; 6 citam "Gestão", grupo que não existe no menu | `src/components/queues/QueuesView.tsx:129` |
| Aba aberta guardada no endereço | 2 de 21 telas (Catálogo e Campanhas) | `src/components/dashboard/DashboardView.tsx:100` |
| Rolagem ao voltar | volta sempre ao topo | `src/components/layout/ViewContainer.tsx:30` |
| Botão Voltar | falta em 4 das 5 páginas abertas por Segurança | `src/pages/admin/RolesPage.tsx:50` |
| Barra do celular | só 4 telas acendem o item | `src/components/ui/mobile-components.tsx:39` |
| Grupos do menu lateral | ficam abaixo da dobra em 1366 × 768, sem sinal: VISTO | `src/components/layout/Sidebar.tsx:142` |

### 14. Textos e formatos

Foram lidos 18.407 textos, 16.972 deles visíveis. Dos 75 achados deste item, 9 foram confirmados em tela.

#### 14.1 Escrita

| Medida | No padrão | Total | Onde foge |
|---|---:|---:|---|
| Maiúscula só na primeira palavra | 2.678 | 3.402 | botão 149, título de cartão 143 de 207, título de página 101, título de janela 88. `src/components/inbox/AdvancedMessageMenu.tsx:392` |
| Falha começa com "Não foi possível" | 138 | 470 | os outros 332 dizem "Erro ao" ou "Falha ao". `src/hooks/chat/useConversationActions.ts:163` |
| Reticências com "…" | 230 | 568 | `src/components/inbox/FileUploader.tsx:89` (5) |
| Acentuação | 16.937 | 16.972 | 35 textos, como "nao foi aplicado" em `src/components/system/EntradaDeepLinkZapp.tsx:66` |

- **176 avisos mostram a mensagem técnica do servidor como veio:** 36 nas integrações, 16 em Campanhas, 10 em Admin, 10 em Configurações. Exemplo: `src/hooks/integrations/useTalkXTemplates.ts:311`.
- **523 de 610 textos cortados (85,7%) não mostram o conteúdo inteiro ao passar o mouse:** Chat 117, Campanhas 81, Dashboard 50, Contatos 39, Teams 25. Atinge o título de página (`src/components/layout/PageHeader.tsx:154`) e as abas (`src/components/ui/tabs.tsx:38`). VISTO nas abas de Relatórios.

#### 14.2 A mesma coisa com nomes diferentes

| Conceito | Nomes em uso (textos) | Exemplos |
|---|---|---|
| Tela de conversas | Chat 48, Inbox 23, Caixa de entrada 12 | `src/components/ui/command-palette-data.tsx:29` |
| Conversa interna | Teams 1, Chat de Equipe 2, Chat da Equipe 1 | `src/services/navigation.service.ts:57` |
| Quem atende | Agente 119, Atendente 93 | `src/components/admin/VisibilityGrantsManager.tsx:179` |
| Correio | Email 81, E-mail 64 | `src/components/contacts/ContactForm.tsx:320` |
| Repetir | Tentar novamente 101, Tentar de novo 84 | `src/components/admin/AIAnomaliasTab.tsx:82` |
| Apagar | Remover 256, Excluir 197, Apagar 28, Deletar 3 | `src/components/inbox/chat/MessageHoverToolbar.tsx:86` |
| Envio em lote | Campanha 264, Disparo 65 | `src/components/multiplix/MultiplixView.tsx:1372` |
| Marcador | Tag 59, Etiqueta 10 | `src/components/contacts/ContactAdvancedFilters.tsx:119` |
| Outros | Prévia 53, Preview 21, Pré-visualização 15; Papel 28, Role 22; Chamada 49, Ligação 29; Template 165, Modelo 46 | `src/components/admin/AdminUsersTable.tsx:48`, `src/components/catalog/catalogShared.tsx:800` |

"Agente" não conta "agente de IA". Remover, Excluir e Apagar têm sentidos diferentes e podem conviver; "Deletar" não.

#### 14.3 Datas, números, moeda e telefone

| Formato | Situação | Evidência |
|---|---|---|
| Data | 46 padrões em 191 usos; nenhum americano | `dd/MM/yyyy` 32 (`src/components/admin/ObjectionCatalogReview.tsx:72`), `HH:mm` 21, `dd/MM HH:mm` 16, `dd/MM` 16; 21 padrões aparecem uma vez só |
| Moeda | 5 de 19 arquivos usam a função oficial | oficial em `src/lib/formatters.ts:106`. **A proposta copiada para o cliente sai "R$1234.50"**: `src/hooks/copilot/useQuoteDraft.ts:59` |
| Número decimal | 23 de 80 usam vírgula | a própria função oficial devolve ponto: `src/lib/formatters.ts:167` |
| Telefone | 3 de 10 campos têm máscara | sem máscara: `src/components/inbox/NewConversationModal.tsx:108` |

Há 208 funções de formatação espalhadas, e cinco das oficiais não são usadas por nenhum arquivo.

### Linha de base

Retrato no commit `e568a975`, para comparar depois das etapas. "Dentro" é o que já segue o critério.

| Dimensão | Dentro | Total | % | Critério |
|---|---:|---:|---:|---|
| **Letra** | | | | |
| Tamanho de texto na escala | 5.130 | 7.245 | 70,8 | 12, 14, 16, 18, 20, 24 ou 28 a 32 px |
| Texto com 12 px ou mais | 5.425 | 7.245 | 74,9 | nada abaixo de 12 px |
| Peso da letra | 2.754 | 2.765 | 99,6 | 400, 500, 600 ou 700 na classe |
| Título com tamanho declarado | 317 | 352 | 90,1 | tem classe de tamanho |
| Parágrafo com tamanho declarado | 2.733 | 3.053 | 89,5 | idem |
| Título de página com 24 px | 22 | 54 | 40,7 | medido nas telas abertas |
| Título de página entre 20 e 24 px | 59 | 82 | 72,0 | telas e subtelas de trabalho abertas |
| Lista com 8 linhas ou mais em 1366 × 768 | 3 | 51 | 5,9 | linhas inteiras na primeira tela |
| Número de tabela alinhado | 8 | 65 | 12,3 | à direita, algarismos de mesma largura |
| Número de indicador alinhado | 49 | 212 | 23,1 | algarismos de mesma largura |
| **Cor** | | | | |
| Cor pelo nome do sistema | 18.086 | 18.977 | 95,3 | classe ligada a um token |
| Classe de cor que funciona | 29.001 | 29.081 | 99,7 | gera estilo de verdade |
| Contraste suficiente, tema claro | 6.330 | 7.958 | 79,5 | 4,5:1 no texto e 3:1 no ícone |
| Contraste suficiente, tema escuro | 7.269 | 7.958 | 91,3 | idem |
| Contraste suficiente nos dois temas | 5.924 | 7.958 | 74,4 | idem |
| Pares de cor aprovados, tema claro | 91 | 175 | 52,0 | combinações possíveis |
| Pares de cor aprovados, tema escuro | 128 | 175 | 73,1 | idem |
| Tokens em uso | 138 | 258 | 53,5 | ao menos um uso no código |
| Tokens de cor sem valor repetido | 115 | 145 | 79,3 | valor único |
| **Espaço e forma** | | | | |
| Espaço na grade de 4 px | 12.224 | 15.106 | 80,9 | múltiplo de 4 |
| Espaço na escala curta | 11.980 | 15.106 | 79,3 | 0, 4, 8, 12, 16, 24, 32, 48 ou 64 px |
| Cantos | 2.750 | 3.466 | 79,3 | `md`, `lg`, `xl`, círculo ou nenhum |
| Sombras | 185 | 367 | 50,4 | `sm`, `md`, `lg` ou nenhuma, fora os temas |
| Borda com cor definida | 1.550 | 1.883 | 82,3 | mesma linha define a cor |
| Camadas | 0 | 202 | 0,0 | usa nome do sistema |
| Duração por classe | 89 | 138 | 64,5 | 150 a 250 ms |
| Duração por código | 71 | 234 | 30,3 | 0,15 a 0,25 s, sem repetição |
| Margem de página | 39 | 56 | 69,6 | só os 36 px do sistema |
| Largura de página | 49 | 56 | 87,5 | largura útil inteira |
| **Componentes** | | | | |
| Altura de controle | 1.728 | 2.057 | 84,0 | botão, campo e lista com 32, 36 ou 40 px |
| Campo e botão da mesma linha | 87 | 116 | 75,0 | mesma altura |
| Letra do campo no celular | 335 | 540 | 62,0 | 16 px ou mais |
| Botão do sistema | 1.444 | 2.197 | 65,7 | contra 753 à mão |
| Botão sem ajuste à mão | 848 | 1.444 | 58,7 | sem altura nem canto na tela |
| Campo do sistema | 410 | 434 | 94,5 | contra 24 à mão |
| Lista de opções do sistema | 203 | 241 | 84,2 | contra 38 do navegador |
| Caixa de seleção do sistema | 41 | 54 | 75,9 | contra 13 do navegador |
| Tabela do sistema | 27 | 60 | 45,0 | contra 33 à mão |
| Cartão do sistema | 534 | 737 | 72,5 | contra 203 à mão |
| Janela do sistema | 220 | 228 | 96,5 | contra 8 à mão |
| Largura de janela pronta | 25 | 124 | 20,2 | sem largura escrita na tela |
| Etiqueta com 12 px ou mais | 276 | 520 | 53,1 | sem letra menor na tela |
| Estado vazio geral | 16 | 25 | 64,0 | contra 9 de outros gerais |
| Aviso único | 1.176 | 1.462 | 80,4 | contra 286 do antigo |
| Foto com tamanho pronto | 5 | 73 | 6,8 | usa a propriedade `size` |
| Busca com lupa pronta | 0 | 73 | 0,0 | usa a propriedade do `Input` |
| Topo de página único | 13 | 42 | 31,0 | contra 29 de outros |
| Paginação única | 9 | 21 | 42,9 | contra 12 à mão |
| Ícone na régua | 3.099 | 4.189 | 74,0 | 14, 16, 20 ou 24 px |
| Espessura do ícone | 4.250 | 4.265 | 99,6 | traço padrão |
| **Estados** | | | | |
| Leitura que mostra erro | 171 | 248 | 69,0 | a tela trata a falha |
| Tela em que toda leitura mostra erro | 19 | 37 | 51,4 | nenhuma leitura ignora a falha |
| Busca manual que guarda o erro | 40 | 67 | 59,7 | falha registrada |
| Vazio com orientação | 326 | 526 | 62,0 | segunda frase ou botão |
| Gravação que avisa no próprio código | 141 | 228 | 61,8 | aviso no mesmo lugar |
| Gravação que avisa em algum lugar | 208 | 228 | 91,2 | total menos as 20 em silêncio |
| Botão de apagar protegido | 100 | 117 | 85,5 | confirma ou é reversível; 4 das 21 do item 12 estão fora da conta |
| Confirmação que cita o item | 60 | 77 | 77,9 | nome do que será apagado |
| Botão que trava no envio | 175 | 295 | 59,3 | desativado ou em espera |
| Espera pelo botão do sistema | 1 | 254 | 0,4 | usa `isLoading` |
| Rótulo ligado ao campo | 316 | 550 | 57,5 | ligação explícita no código |
| **Acessibilidade e navegação** | | | | |
| Imagem com texto alternativo | 73 | 73 | 100,0 | tem `alt` |
| Botão só de ícone com nome | 526 | 607 | 86,7 | lido pelo leitor de tela |
| Botão só de ícone com dica | 156 | 607 | 25,7 | dica ao passar o mouse |
| Campo com nome acessível | 653 | 882 | 74,0 | rótulo ligado ou equivalente |
| Área clicável pelo teclado | 17 | 60 | 28,3 | papel, foco e tecla |
| Foco visível | 178 | 182 | 97,8 | onde o contorno padrão foi tirado |
| Área de clique de 24 px | 2.116 | 2.211 | 95,7 | fora só o que se prova menor |
| Botão à mão com 44 px no toque | 41 | 806 | 5,1 | inclui os de `ui` |
| Tela com um título principal | 39 | 56 | 69,6 | exatamente um, no computador |
| Animação sem fim que para | 97 | 120 | 80,8 | com "menos movimento" ligado |
| Tela com trilha | 8 | 36 | 22,2 | telas dentro de grupo do menu |
| Aba guardada no endereço | 2 | 21 | 9,5 | telas com abas |
| **Textos e formatos** | | | | |
| Maiúsculas | 2.678 | 3.402 | 78,7 | só a primeira palavra |
| Botão com verbo | 1.374 | 1.634 | 84,1 | primeira palavra é verbo; "Novo…" e filtros contam como fora |
| Aviso de falha | 138 | 470 | 29,4 | "Não foi possível…" |
| Termo "Atendente" | 93 | 212 | 43,9 | contra "Agente" |
| Termo "E-mail" | 64 | 145 | 44,1 | contra "Email" |
| Termo "Tentar novamente" | 101 | 185 | 54,6 | contra "Tentar de novo" |
| Reticências | 230 | 568 | 40,5 | "…" |
| Acentuação | 16.937 | 16.972 | 99,8 | sem palavra sem acento |
| Data no padrão | 96 | 191 | 50,3 | um dos 5 formatos aceitos |
| Idioma dito em data e número | 192 | 223 | 86,1 | português explícito |
| Decimal com vírgula | 23 | 80 | 28,8 | número mostrado na tela |
| Moeda pela função oficial | 5 | 19 | 26,3 | arquivos que mostram valores |
| Telefone com máscara | 3 | 10 | 30,0 | campos editáveis |
| Texto cortado com dica | 87 | 610 | 14,3 | mostra o inteiro ao passar o mouse |

### Matriz de estados dos componentes interativos

78 de 132 arquivos têm algum estado próprio ou herdado; os outros 54 são só exibição, dados ou reexportação. Leitura do código, sem conferência na tela.

- **sim**: estilo no próprio componente. **sim, via Button**: vem do `ui/button.tsx`.
- **sim, CSS global**: sem classe própria; vale a regra `:focus-visible` de `src/styles/base.css:210-230`.
- **parcial**: existe, mas fora do padrão (opacidade, anel sem afastamento, `focus:` em vez de `focus-visible`) ou só em parte dos controles.
- **falta**: caberia e não existe. **n/a**: não se aplica.

| Componente | Usos | hover | focus-visible | active | disabled | loading | erro | Etapa |
|---|---:|---|---|---|---|---|---|---|
| `ui/EmptyState.tsx` | 2 | sim, via Button | sim, via Button | sim, via Button | sim, via Button | n/a | n/a | E083 |
| `ui/GenericEmptyState.tsx` | 4 | sim, via Button | sim, via Button | sim, via Button | sim, via Button | n/a | n/a | E083 |
| `ui/VolumeDial.tsx` | 1 | sim | sim | n/a | parcial | n/a | n/a | backlog |
| `ui/VolumeSliderPopoverContent.tsx` | 2 | sim, via Button | sim, via Button | sim, via Button | sim, via Button | n/a | n/a | E069, E051 |
| `ui/VolumeTriggerButton.tsx` | 2 | **falta** | parcial | n/a | parcial | n/a | n/a | E051 |
| `ui/accessible-toast.tsx` | 1 | sim | sim, CSS global | **falta** | n/a | n/a | n/a | E008 |
| `ui/accordion.tsx` | 4 | sim | sim, CSS global | n/a | **falta** | n/a | n/a | backlog |
| `ui/alert-dialog.tsx` | 65 | sim | sim | sim | sim | **falta** | n/a | E080 |
| `ui/breadcrumb.tsx` | 1 | sim | sim, CSS global | n/a | n/a | n/a | n/a | backlog |
| `ui/button.tsx` | 480 | sim | sim | sim | sim | sim | n/a | E069, E071, E072 |
| `ui/calendar.tsx` | 8 | sim | sim | sim | sim | n/a | n/a | backlog |
| `ui/card.tsx` | 232 | sim | **falta** | **falta** | n/a | n/a | n/a | E075, E076, E054 |
| `ui/checkbox.tsx` | 30 | **falta** | sim | n/a | sim | n/a | **falta** | E073, E054 |
| `ui/command-palette.tsx` | 2 | sim | sim, CSS global | n/a | sim | sim | **falta** | E133, E081, E051 |
| `ui/command.tsx` | 4 | sim | sim, CSS global | n/a | sim | n/a | n/a | E142, E055 |
| `ui/context-menu.tsx` | 1 | sim | parcial | n/a | sim | n/a | n/a | E054, backlog |
| `ui/dialog.tsx` | 109 | sim | parcial | n/a | sim | n/a | n/a | E004, E080, E081 |
| `ui/dropdown-menu.tsx` | 42 | sim | parcial | n/a | sim | n/a | n/a | E054, backlog |
| `ui/emoji-picker.tsx` | 1 | sim | sim, CSS global | parcial | n/a | n/a | n/a | E142, E136, E051 |
| `ui/empty-state.tsx` | 12 | sim, via Button | sim, via Button | sim, via Button | sim, via Button | n/a | n/a | E083 |
| `ui/empty-states.tsx` | 0 | sim, via Button | sim, via Button | sim, via Button | sim, via Button | n/a | n/a | E083 |
| `ui/empty-states/ContextualEmptyState.tsx` | 1 | sim, via Button | sim, via Button | sim, via Button | sim, via Button | n/a | n/a | E083, E135 |
| `ui/error-boundary-retry.tsx` | 1 | sim, via Button | sim, via Button | sim, via Button | sim, via Button | sim | sim | E128 |
| `ui/form.tsx` | 0 | n/a | n/a | n/a | n/a | n/a | sim | backlog |
| `ui/icon-button.tsx` | 1 | sim | sim | parcial | sim | **falta** | n/a | E061, E071, backlog |
| `ui/info-origin-badge.tsx` | 2 | sim | parcial | n/a | n/a | n/a | n/a | E051, E079 |
| `ui/input.tsx` | 201 | **falta** | sim | n/a | sim | n/a | parcial | E072, E073, E061 |
| `ui/label.tsx` | 132 | n/a | n/a | n/a | parcial | n/a | n/a | backlog |
| `ui/liquid-metal-button.tsx` | 2 | sim | sim | sim | parcial | sim | n/a | E051 |
| `ui/message-reactions.tsx` | 3 | sim | parcial | **falta** | n/a | n/a | n/a | E136 |
| `ui/micro-interactions/buttons.tsx` | 1 | sim | sim, CSS global | sim | sim | n/a | n/a | E130 |
| `ui/mobile-components.tsx` | 1 | **falta** | sim, CSS global | sim | n/a | n/a | n/a | E011, E005, E066 |
| `ui/motion/components.tsx` | 3 | sim | sim, CSS global | sim | n/a | n/a | n/a | backlog |
| `ui/offline-indicator.tsx` | 1 | sim | sim, CSS global | n/a | n/a | sim | n/a | E009 |
| `ui/phone-input.tsx` | 1 | **falta** | sim | n/a | sim | n/a | **falta** | E073, E140 |
| `ui/radio-group.tsx` | 2 | **falta** | sim | n/a | sim | n/a | **falta** | E073 |
| `ui/scroll-to-top.tsx` | 1 | sim | parcial | sim | n/a | n/a | n/a | backlog |
| `ui/section-error-boundary.tsx` | 10 | sim, via Button | sim, via Button | sim, via Button | sim, via Button | **falta** | sim | E128 |
| `ui/select.tsx` | 127 | **falta** | parcial | n/a | sim | n/a | **falta** | E072, E073, E074 |
| `ui/sheet.tsx` | 17 | sim | parcial | n/a | sim | n/a | n/a | E081, E080 |
| `ui/skip-link.tsx` | 1 | n/a | sim | n/a | n/a | n/a | n/a | E056, E055 |
| `ui/slider.tsx` | 11 | **falta** | sim | n/a | sim | n/a | n/a | E073, backlog |
| `ui/sonner.tsx` | 1 | sim | sim, CSS global | n/a | n/a | n/a | n/a | E008, E015 |
| `ui/supabase-connectivity-banner.tsx` | 1 | sim | sim, CSS global | n/a | n/a | **falta** | n/a | E009 |
| `ui/switch.tsx` | 67 | **falta** | sim | n/a | sim | n/a | n/a | E061, E073 |
| `ui/table.tsx` | 24 | sim | n/a | n/a | n/a | n/a | n/a | E077 |
| `ui/tabs.tsx` | 43 | **falta** | sim | n/a | sim | n/a | n/a | E054, E073, backlog |
| `ui/textarea.tsx` | 52 | **falta** | sim | n/a | sim | n/a | **falta** | E072, E073, E142 |
| `ui/toast.tsx` | 3 | sim | parcial | n/a | sim | n/a | n/a | E008 |
| `ui/toggle-group.tsx` | 10 | sim | sim | **falta** | sim | n/a | n/a | E061 |
| `ui/toggle.tsx` | 2 | sim | sim | **falta** | sim | n/a | n/a | E061 |
| `layout/A11yBoilerplate.tsx` | 1 | n/a | parcial | n/a | n/a | n/a | n/a | backlog |
| `layout/PageHeader.tsx` | 13 | sim, via Button | sim, via Button | sim, via Button | sim, via Button | n/a | n/a | E063, backlog |
| `layout/ProfileMenuContent.tsx` | 1 | sim | sim, CSS global | **falta** | n/a | n/a | n/a | backlog |
| `layout/Sidebar.tsx` | 3 | sim | parcial | parcial | n/a | n/a | n/a | E066, E132 |
| `layout/SidebarBackButton.tsx` | 1 | sim | parcial | **falta** | n/a | n/a | n/a | backlog |
| `layout/SidebarNavGroup.tsx` | 1 | sim | sim, CSS global | **falta** | n/a | n/a | n/a | E132 |
| `layout/SidebarNavItem.tsx` | 4 | sim | sim, CSS global | sim | n/a | n/a | n/a | E132, E066, E136 |
| `layout/SidebarUserPill.tsx` | 1 | sim | parcial | **falta** | n/a | n/a | n/a | E066 |
| `layout/ViewContainer.tsx` | 1 | n/a | sim, CSS global | n/a | n/a | n/a | n/a | E053, E002 |
| `layout/VoiceCopilotFAB.tsx` | 1 | sim | sim, CSS global | **falta** | n/a | n/a | n/a | E007 |
| `layout/ZenModeToggle.tsx` | 2 | sim | sim, CSS global | **falta** | n/a | n/a | n/a | E030 |
| `mobile/MiniChatPiP.tsx` | 1 | sim | sim, CSS global | parcial | sim | n/a | n/a | E142, E137, E069 |
| `mobile/MobileDrawerMenu.tsx` | 1 | n/a | sim, CSS global | sim | n/a | n/a | n/a | E056, E145, E051 |
| `mobile/MobileFAB.tsx` | 1 | sim | sim, CSS global | sim | n/a | n/a | n/a | E006 |
| `mobile/MobileHeader.tsx` | 1 | sim, via Button | sim, via Button | sim, via Button | sim, via Button | n/a | n/a | E066 |
| `mobile/MobilePullToRefresh.tsx` | 1 | n/a | n/a | n/a | n/a | sim | n/a | — |
| `mobile/NotificationsPanel.tsx` | 1 | sim, via Button | sim, via Button | sim, via Button | sim, via Button | **falta** | **falta** | E056, E080 |
| `mobile/VoiceDictationButton.tsx` | 2 | sim, via Button | sim, via Button | sim, via Button | sim, via Button | n/a | sim | E135 |
| `talkx/kit/ActiveCampaignIndicator.tsx` | 1 | sim | parcial | **falta** | n/a | n/a | n/a | E051 |
| `talkx/kit/dialogs.tsx` | 12 | sim | parcial | **falta** | sim | sim | sim | E067, E081, E142 |
| `talkx/kit/filters.tsx` | 6 | parcial | sim, CSS global | **falta** | parcial | sim | n/a | E142, E137, E051 |
| `talkx/kit/insight.tsx` | 4 | sim | sim, CSS global | **falta** | sim | sim | sim | E115, E003 |
| `talkx/kit/kpi.tsx` | 14 | sim | n/a | n/a | n/a | sim | n/a | E051 |
| `talkx/kit/primitives.tsx` | 47 | sim | parcial | **falta** | parcial | sim | n/a | E064, E015, E067 |
| `talkx/kit/rail.tsx` | 31 | sim | sim, CSS global | **falta** | sim | n/a | n/a | E067, E015 |
| `talkx/kit/states.tsx` | 38 | sim | sim, CSS global | **falta** | sim | sim | sim | E083, E067 |
| `talkx/kit/table.tsx` | 9 | sim | parcial | **falta** | sim | sim | n/a | E015 |

#### O que falta, por estado

| Estado | Componentes em que falta | Parciais |
|---|---:|---:|
| hover | 11 | 1 |
| focus-visible | 1 | 18 |
| active | 19 | 4 |
| disabled | 1 | 6 |
| loading | 5 | 0 |
| erro | 7 | 1 |

#### Mais usados com estado faltando

- `ui/card.tsx` (232 arquivos): falta focus-visible, active. Etapa: E075, E076, E054.
- `ui/input.tsx` (201 arquivos): falta hover. Etapa: E072, E073, E061.
- `ui/select.tsx` (127 arquivos): falta hover, erro. Etapa: E072, E073, E074.
- `ui/switch.tsx` (67 arquivos): falta hover. Etapa: E061, E073.
- `ui/alert-dialog.tsx` (65 arquivos): falta loading. Etapa: E080.
- `ui/textarea.tsx` (52 arquivos): falta hover, erro. Etapa: E072, E073, E142.
- `talkx/kit/primitives.tsx` (47 arquivos): falta active. Etapa: E064, E015, E067.
- `ui/tabs.tsx` (43 arquivos): falta hover. Etapa: E054, E073, backlog.
- `talkx/kit/states.tsx` (38 arquivos): falta active. Etapa: E083, E067.
- `talkx/kit/rail.tsx` (31 arquivos): falta active. Etapa: E067, E015.
- `ui/checkbox.tsx` (30 arquivos): falta hover, erro. Etapa: E073, E054.

## Espaços vazios e quebras

Esta seção responde aos itens 2 (espaços vazios) e 3 (quebras de design) do inventário. Uma linha por tela ou subtela aberta com dados simulados. "Vazio" é a parte da área principal sem conteúdo. Percentual alto só é defeito quando a área não tem função: a coluna de conversa sem conversa aberta, por exemplo, é esperada.

| Tela | Vazio 1366 | Vazio 1920 | Quebras 375 | Quebras 1366 | Quebras 1920 |
|---|---|---|---|---|---|
| `inbox` | 64% sem conversa aberta (72% sem dados); 4% com conversa aberta: o problema é excesso, não vazio | 74% sem conversa aberta; área central de cerca de 1.500px só com o convite, normal em tela dividida | campo de escrever com 45px de largura; "Novo" cobre microfone, + e Enviar; dois botões flutuantes sobrepostos na lista; nome do cliente some no cabeçalho; barras de reação sobre o texto; link cortado | campo de escrever fora da tela com a pilha do RADAR; nome do cliente escondido; RADAR sobre Detalhes; botões de resposta rápida cortados; Filtros sai pelo topo; números do CRM 360° e palavras do Journey cortados | RADAR sobre Detalhes do contato; cerca de 70px de mensagens visíveis na conversa cheia; menu Mais com itens sem nome |
| `rota chat-popup` | 12%; na conversa simples sobram 80 a 115px para mensagens | 24%; balões de cerca de 1.250px de largura | a janela real abre com 420×650 e cai no modo celular: campo com 45px de largura; barras de reação sobre o texto; aviso de início do histórico sobre a mensagem | campo de escrever cortado na conversa cheia; RADAR sobre ferramentas, mensagens e Enviar | RADAR sobre mensagens e botão Enviar; linhas longas demais |
| `omni-inbox` | 18%, mas 413px antes da primeira conversa; 61% sem dados | 16%; linhas de cerca de 1.700px com a hora a 1.500px do nome | hora e não lidas fora da tela (linha passa 632px); 1 conversa visível (y=684); "Novo" cobre a lista e o campo da conversa | com conversa aberta: hora e contador cortados, RADAR sobre a conversa, nome do cliente escondido; linha quase branca sob as abas | horas em posições diferentes por linha; RADAR sobre a conversa |
| `contacts` | 19% em Cards, 38% em Lista e Tabela, 51% no Mapa; Analytics usa 680 de 1.184px; 160px em branco no fim | 14% em Cards; o retrato cresce para 308px em vez de mostrar mais contatos | página inteira arrasta 245px para o lado; selo cobre o título; “Novo contato” e “CRM 360°” fora da tela; barra de seleção de 187×252px tampa busca e filtros; tabela com 1.346px escondidos; “+” verde sobre “próxima página” | barra de completude cortada no cartão; “Última interação” vira “Ú”; iniciais cortadas no Pipeline; coluna do Pipeline não rola; tabela passa 377px; resultado da Busca do CRM cortado à direita; botões flutuantes sobre a ficha; “vs. período ante…” | barra de completude cortada; microfone sobre o botão Editar do 4º cartão |
| `crm360` | 22% com dados; 93% sem integração (cartão de 448px no meio de 1.302px) | 19%; 12 linhas visíveis de 25 carregadas | nenhuma linha na primeira tela (começa em y=789); cartão termina antes de a tabela começar; 3.087px de abas sem rolagem; “Novo” do chat sobre a paginação | linhas além da 7ª inalcançáveis (caixa não rola); tabela fura a borda do cartão em y=731; 23 das 34 abas escondidas; “próxima página” embaixo do microfone | mesma caixa que não rola; “próxima página” embaixo do microfone |
| `wallet` | 37%; 71% sem regras; cartões de 134px para um número de 24px | 26%; 8 linhas visíveis | primeira regra em y=850; tabela com 396px escondidos (status e excluir); linha de até 172px com nome longo | nenhuma quebra; microfone encosta na coluna Ações da última linha visível | nenhuma |
| `team-chat` | 65% sem conversa aberta; 85% sem dados; 33% com grupo aberto | 53% com grupo aberto; balões chegam perto de 1.200px de largura | lista de 320px deixa 55px mortos; nome da conversa some no cabeçalho; caixa de escrever nasce com 200px; detalhes espremem o chat para 75px; "Nova conversa" rola 28px de lado; "Gerenciar grupo" sem Salvar | "Gerenciar grupo" corta Salvar, papel e remover; botão Zen cobre "Ver detalhes" e "Mais ações"; aba "Arquivadas" passa 30px sobre o chat; Arquivos sem teto esconde as mensagens; botão de voz cobre a barra | botão de voz sobre a barra de escrever; linhas de texto longas demais |
| `tasks` | 38% na Lista, 25% no Quadro, 54% sem tarefas | 20% na Lista, 34% no Quadro | primeira tarefa em y=970; caixa de captura achatada em 24px; números do Quadro passam 15px e se sobrepõem; "Novo" cobre etiquetas e tarefas | dica "Enter para criar" sobre as etiquetas; etiquetas em 2 linhas; filtros caem para outra linha; rodapé de Nova tarefa abaixo da dobra; data do prazo invisível no detalhe; captura vaza da coluna no Quadro | "⋯" da captura cortado na Caixa de entrada; botão de voz sobre os controles da direita |
| `email-chat` | 37% sem conversa aberta: a área de leitura (932 px) só tem o convite "Selecione uma conversa" | 49% sem conversa aberta | bolhas 166 px além da tela; assunto some do cabeçalho; botão flutuante "Novo" sobre o enviar; painel de detalhes cortado à direita | hora, estrela e quantidade somem da lista; painel do contato 177 px mais largo que a coluna; "Qualquer.."; seletor de assinatura fura a janela com nome longo | painel do contato cortado igual |
| `gmail` | 8%; margem de 36 px em volta da tela toda | 10% na lista; na conversa o texto usa ~630 de 1760 px | "Compor", "Sync", "Responder", "Responder a todos" e "Encaminhar" cortados; linhas 363 px além da coluna, sem data | nenhuma no conteúdo; botão de voz cobre a hora da sincronização | mensagem esticada em 1760 px; botões do rodapé com ~580 px cada |
| `catalog` | 16%; o problema é o topo cheio: nenhum preço na primeira tela | 7% | título e abas cortados; página rola 62 px para o lado; "Enviar" encosta na borda; tabela Enviados com 786 px escondidos | título, 2 rótulos de número, "Todos…", "Enviar" e nome do destaque cortados; data em 3 linhas em Enviados; detalhe sem nome e preço à vista | não há corte de texto no print; faixa do topo igual |
| `wa-templates` | 5% | 7%; busca com 1460 px de largura | só a coluna Nome cabe (1265 px escondidos); filtros empilhados; janela Novo Template em 2 colunas apertadas | com nome de 73 letras Variáveis e Ações saem da tela (369 px); "Português (BR)" em 2 linhas; prévia cortada em 200 px com espaço sobrando | prévia continua em 200 px |
| `multiplix` | 13%; ~570 px vazios sob o editor de mensagem quando há público | 9% | rodapé fixo de 153 px sobre a lista; "Selecionar todos os 1.284 resultados" cortado dos dois lados; tabela com 301 px escondidos | Destino e Escopo escondidos (262 px); nome da empresa em até 7 linhas; botão de voz sobre "Salvar e iniciar agora" | mesma tabela apertada; menos linhas por nome |
| `talkx › overview` | 28% | 8% | página rola 231 px na horizontal; tabela +1390 px; abas em 4 linhas | abas em 3 linhas; filtros em 3 linhas; 799 px da tabela escondidos; cabeçalho da tabela cortado | abas em 3 linhas; 245 px da tabela escondidos |
| `talkx › segments` | 36% | 32% | página rola 231 px; tabela +549 px | abas em 3 linhas; indicadores 3+1; linha de 80 px | abas em 3 linhas |
| `talkx › templates` | 17% | 9% | página rola 231 px | abas em 3 linhas; "Mais usados" cortado | abas em 3 linhas |
| `talkx › suppression` | 36% | 29% | página rola 231 px; tabela +1162 px | rótulos dos 4 cartões ilegíveis; barras sobre o valor; 533 px da tabela escondidos | rótulo "Contatos suprimi…" cortado |
| `talkx › monitor` | 75% | 84% | página rola 231 px | abas em 3 linhas | 84% vazio |
| `talkx › analytics` | 40% | 36% | página rola 231 px; tabelas +291 e +251 px | filtros em cartões de 90 px; indicadores 3+2; funil 2,9× | funil 4,7× com "100,0%" cortado |
| `talkx › config` | 52% | 61% | página rola 231 px | dois títulos H1 de 30 px; ~600 px vazios à direita | ~1.100 px vazios à direita |
| `talkx › wiz1` | 21% | 15% | "Novo" flutuante cobre "Continuar"; nomes das etapas somem | conexão "PRINCIPAL…" cortada; rodapé deixa conteúdo aparecer embaixo | nenhuma grave |
| `talkx › wiz2` | 28% | 21% | rolagem de 8.185 px | rolagem de 3.281 px; nomes longos cortados | nenhuma grave |
| `talkx › wiz3` | 23% | 22% | cabeçalho de seção espremido: título em 3 linhas, subtítulo em 8 | ícone de "Janela de envio" invisível no claro | nenhuma grave |
| `talkx › wiz4` | 20% | 25% | Lançar em y=2685; "Novo" cobre o rodapé | Lançar em y=963, fora da dobra | nenhuma grave |
| `talkx › scheduled` | 30% | 42% | rolagem de 5 px | faixa colorida vazia de 64 px no resumo | 42% vazio |
| `talkx › running` | 62% | 41% | tabs e conteúdo com rolagem de 357 px | 5 cartões com rótulo ilegível; cartões colados; meia linha vazia | rótulos "Mensagens Enviadas" cortados |
| `talkx › paused` | 19% | 23% | página rola 188 px; pílula por cima do texto do checklist | rótulos "Destinat…", "Process…" cortados; barras sobre o valor | nenhuma grave |
| `talkx › report` | 42% | 16% | página rola 108 px; botões em 3 linhas | cartões colados (0 px); código do template à mostra | nenhuma grave |
| `talkx › help` | 46% | 60% | nenhuma grave | 46% vazio abaixo de y=540 | 60% vazio |
| `talkx › tpledit` | 29% | 24% | página rola 430 px (moldura do celular) | rótulos dos indicadores cortados; celular cortado na coluna de 260 px | nenhuma grave |
| `talkx › waflows` | 38% | 48% | excluir invisível no toque | 0 px entre cabeçalho e cartões | 48% vazio |
| `talkx › chatbot` | 32% | 30% | "Execuções" sai do cartão; botão cortado 18 px; editor cortado à direita | nome do fluxo 36 px maior que o título 24; aviso colado nas abas | igual a 1366 |
| `talkx › automations` | 50% | 33% | página rola 64 px; "Nova" cortada | lista presa a 384 px; terceiro item cortado | ~530 px vazios embaixo |
| `talkx › livemon` | 42% | — | cabeçalho estoura; "Novo" cobre o nome da campanha | rótulos com 1 letra; barras sobre valores | não capturado |
| `talkx › waflows-editor` | — | — | — | — | — |
| `dashboard` | 2 buracos de ~770 px na Visão Geral; blocos 100x44 sem gráfico nos cartões; cabeçalho 70 px vazio em 8 abas; vão sob as 2 linhas de Metas | os mesmos, maiores; metade da aba Metas vazia; Atividade ocupa ~200 de 900 px | rótulos dos cartões grandes somem e números se sobrepõem (5 abas); linha de Relatórios com chave sobre o selo e sem nome; Metas com abas sobre o título; barra de abas com 750 px escondidos | 4m 21.27…s fora do cartão; valor de tempo em 2 linhas passa do cartão de 95 px; datas sobrepostas na Tendência; tabela da Equipe passa 70 px; 6 títulos de cartão cortados; 3 blocos sem nome no Personalizar | 4m 21.27…s fora do cartão; régua de horas deslocada do Mapa de Calor; data do filtro cortada; '04:00' cortado |
| `warroom` | cartão de Alertas com vão abaixo da lista limitada a 320 px; cartão Balanceamento com vão ao lado dos agentes | ~330 px vazios em Alertas com o 4º alerta cortado | botões atualizar/tela cheia fora da tela; título em 2 linhas; rótulos das filas sobrepostos | iniciais 'MFdACO' vazam do círculo; nomes de agente cortados | 4º alerta cortado |
| `sentiment` | pouco; a segunda faixa de números ocupa 180 px repetindo dados | idem, colunas largas com pouco conteúdo | botão de atualizar sai da tela à direita | nota do ranking (91%) cortada pela rolagem na aba Por Agente; nome do agente limitado a 120 px | nenhuma nova |
| `reports` | aba Comparativo e Abandono com muito espaço para poucos números (rótulo a ~570 px do valor) | ~900 px livres ao lado da barra de abas cortada | 4 filtros empilhados empurram o primeiro número para y 461 | 6 de 8 abas cortadas; 'Últimos 30…' e 'Todos os…' | as mesmas 6 abas cortadas |
| `nps` | 4 cartões de 184 px com ~110 px vazios cada (43% da tela sem conteúdo) | idem, mais largo | nenhuma relevante | nenhuma; percentuais em 10 px | nenhuma |
| `queues` | 23% vazio; os alertas ocupam cerca de 700 px antes das filas | 15% vazio; 1ª fila só em y≈925 | Nova Fila fora da tela (sobra 167 px); mensagem do alerta cortada | botão Adicionar encolhe no diálogo de atendentes | nenhuma |
| `rota queue` | 32% vazio | 17% vazio | selo Online some na Equipe (sobra 386 px); histórico rola de lado | selo Online some com nome longo; 2 de 5 nomes do gráfico não aparecem | nenhuma |
| `rota queues-comparison` | 18% vazio; tabela fora da primeira tela | 22% vazio; caixa de 300 px com 5 linhas e sobra embaixo | período Últimos 7 dias cortado | série Mensagens invisível no escuro; metade dos nomes do eixo some | série invisível |
| `sla` | 58% vazio: barra a cerca de 700 px do nome | 65% vazio | período e Histórico cortados (222 px); lista de configurações sobra 294 px | nenhuma no texto; linhas de 86 px | nenhuma |
| `rota sla` | 57% vazio | 61% vazio | sobra 274 px e menu lateral fixo de 64 px | igual à tela SLA | nenhuma |
| `rota sla-history` | 49% vazio; página de 4783 px | 8% vazio | período cortado (432 px), título em 4 linhas, Rodar agora cortado, selo 85% SLA cortado | gráfico cai a 0% no último dia sem dado | nenhuma |
| `agents` | 43% vazio | 42% vazio | Adicionar Atendente cortado (23 px); 580 px de indicadores antes da busca | nome em até 5 linhas de 36 px; alturas diferentes | alturas diferentes na fileira |
| `groups` | 28% vazio | 22% vazio | 3 ou 4 botões empilhados; 1º grupo em y≈535 com seleção | nome cortado sem dica; alturas diferentes | nenhuma |
| `schedule` | 24% vazio; mês inteiro cabe | 45% vazio: célula fixa de 80 px | setas do mês fora do cartão (230 px); hora cortada em célula de 35 px | filtro corta Todos os…; hora em 10 px quase invisível | células baixas e largas |
| `supervisao` | aba Filas 17%; Copiloto cerca de 80% vazio | Prioridades deixa metade da tela vazia | 10 abas em 5 linhas (170 px); Nova Fila, Atualizar e Novo Playbook cortados; Acessos com linha de 213 px | IP e data quebram em Acessos (73 px); 1 cartão órfão na Sala de Crise | buraco à direita em Playbooks |
| `operacao` | 11% vazio; nome a cerca de 790 px do número | 6% vazio; 8 linhas; distância ainda maior | tabelas sobram 31, 164 e 136 px; código de erro cortado em 141 px | nenhuma | nenhuma |
| `voip` | 37% | 40% | 2 pontos com corte, sobreposição ou rolagem | 9 pontos com corte, sobreposição ou rolagem | 6 pontos com corte, sobreposição ou rolagem |
| `connections` | 50% | 40% | 7 pontos com corte, sobreposição ou rolagem | nenhuma | nenhuma |
| `settings` | 48% | 65% | 3 pontos com corte, sobreposição ou rolagem | 1 ponto com corte, sobreposição ou rolagem | 1 ponto com corte, sobreposição ou rolagem |
| `transcriptions` | 15% | 31% | 2 pontos com corte, sobreposição ou rolagem | 1 ponto com corte, sobreposição ou rolagem | nenhuma |
| `knowledge` | 45% | 33% | 3 pontos com corte, sobreposição ou rolagem | nenhuma | nenhuma |
| `integrations` | 68% | 82% | 1 ponto com corte, sobreposição ou rolagem | nenhuma | nenhuma |
| `themes` | 39% | 34% | 17 pontos com corte, sobreposição ou rolagem | 2 pontos com corte, sobreposição ou rolagem | nenhuma |
| `docs` | 66% | 70% | 8 pontos com corte, sobreposição ou rolagem | nenhuma | nenhuma |
| `achievements` | 37% | 29% | 12 pontos com corte, sobreposição ou rolagem | nenhuma | nenhuma |
| `admin` | 29% | 33% | área principal passa 168 px; Adicionar Usuário cortado, Atualizar fora; abas em 5 linhas; 1 linha visível | tabela 85 px mais larga que o cartão: chave de ativar escondida | sem corte; vazio à direita nas abas curtas |
| `security` | 36% | 52% | 11 ícones sem texto em linhas que invadem o cartão de baixo; alertas cobrem de y=302 até a navegação | alertas cobrem 4º indicador e as ações da lista; ícones de aba encolhem até 0 px | 52% vazio: conteúdo preso em 1.152 px |
| `privacy` | 50% | 63% | "Execução contratual" cortado 23 px | ação de excluir fica depois da primeira tela | 63% vazio: conteúdo de 896 px |
| `audit-logs` | 54% | 50% | lista corta 99 px; primeira linha em y≈700 | primeira linha em y=403; 5 visíveis; rolagem dentro de rolagem | 50% vazio |
| `telemetry` | 28% | 40% | área principal passa 651 px (abas); primeira linha em y=1938 | filtros em y≈1090 e tabela em y=1159, 0 linhas visíveis; nome de tabela cortado no gráfico; 7º indicador sozinho (CRM) | 40% vazio; mesmo arranjo |
| `performance` | 30% | 22% | área principal passa 219 px: Limpar cortado e Atualizar fora; "Page L…", "Atenção" cortados | gráfico com 3 unidades no mesmo eixo, sem legenda | 22% vazio; sem quebra |
| `diagnostics` | 53% | 65% | selo em cima do título, Atualizar fora; área principal passa 202 px | margem dobrada (124 a 1306); cartões de 96–115 px | 65% vazio |
| `evolution-monitor` | 28% | 29% | área principal passa 103 px; linha do tempo corta 22 px; 5º indicador sozinho | abas em y=751 de 768; buraco de 150 px sob o gráfico; botão principal sem texto | abas também abaixo do gráfico; mesmo buraco; botão sem texto |
| `ai-usage` | 17% | 40% | número de tokens passa do cartão; área principal passa 187 px (abas) | nomes sobrepostos no ranking; custo em 12 px no rodapé | 40% vazio |
| `gmail-webhook` | 23% | 33% | área principal passa 313 px (endereço do webhook/linhas); Atualizar cortado 20 px; e-mail passa do cartão | sem quebra; bloco técnico no fim | 33% vazio |
| `media-migration` | 48% | 61% | Iniciar Migração cortado 27 px | histórico sem colunas, metade direita vazia | 61% vazio |
| `copilot-retention` | 30% | 51% | margem repetida deixa 221 px para a tabela; linhas de 157 px | margem repetida; números à esquerda | 51% vazio |
| `search-insights` | 21% | 42% | subtítulo em 9 linhas; atualizar cortado | nenhuma quebra; tabela esticada | 42% vazio |
| `rota admin-roles` | 54% | 72% | página com 710 px de largura; lixeira fora da tela | nome comprido cortado sem dica | 72% vazio |
| `rota admin-rate-limit` | 57% | 74% | página com 502 px de largura; Atualizar cortado 12 px | cartões de 102 e 134 px | 74% vazio |
| `rota admin-auditoria` | 23% | 46% | tabela rola 336 px por dentro; Buscar cortado 10 px | primeira linha em y=413; 5 visíveis; Quando em 2 linhas; Buscar cortado 5 px | 46% vazio |
| `rota admin-protecao` | 43% | 52% | selo "regra própria" cortado 23 px | botão 20 px abaixo do campo | 52% vazio |
| `rota admin-cache` | 50% | 67% | Atualizar cortado 30 px (47 de largura) | 4 valores sem coluna por linha | 67% vazio |
| `rota auth` | 52% | 64% | 1 ponto com corte, sobreposição ou rolagem | 1 ponto com corte, sobreposição ou rolagem | nenhuma |
| `rota forgot` | 78% | 89% | nenhuma | nenhuma | nenhuma |
| `rota reset` | 92% | 97% | nenhuma | nenhuma | nenhuma |
| `rota verify` | 95% | 96% | nenhuma | nenhuma | nenhuma |
| `rota 2fa` | 85% | 92% | nenhuma | nenhuma | nenhuma |
| `rota callback` | 95% | 96% | nenhuma | nenhuma | nenhuma |
| `rota install` | 76% | 85% | nenhuma | nenhuma | nenhuma |
| `rota notfound` | 88% | 94% | nenhuma | nenhuma | nenhuma |
| `rota access-denied` | 91% | 95% | nenhuma | nenhuma | nenhuma |
| `churn` | 24% | 11% | 3 pontos com corte, sobreposição ou rolagem | 2 pontos com corte, sobreposição ou rolagem | 1 ponto com corte, sobreposição ou rolagem |
| `ticket-classifier` | 51% | 64% | 2 pontos com corte, sobreposição ou rolagem | nenhuma | nenhuma |
| `google-calendar` | 62% | 65% | nenhuma | nenhuma | nenhuma |
| `meta-capi` | 21% | 9% | 2 pontos com corte, sobreposição ou rolagem | 1 ponto com corte, sobreposição ou rolagem | 1 ponto com corte, sobreposição ou rolagem |
| `omnichannel` | 21% | 21% | 4 pontos com corte, sobreposição ou rolagem | nenhuma | nenhuma |
| `public-api` | não aberta | não aberta | não verificado | não verificado | não verificado |

## Fase 2: o percurso de quem usa

Cada tarefa frequente da Fase 0 foi percorrida passo a passo com quatro perguntas: a pessoa **sabe o que fazer**, **vê onde clicar**, **entende** o que está escrito e **vê que deu certo**. As respostas vêm das capturas em tela (sessão e dados simulados, tema escuro, 1366×768 como base; 375 e 1920 px quando citados).

**Limite desta fase:** nada foi gravado nem enviado durante as capturas. Por isso o aviso final de sucesso foi lido no código e está marcado NÃO VERIFICADO VISUALMENTE. "Sem etapa própria" indica problema que nenhuma das 150 etapas resolve; o que entrou na lista de espera está em "Backlog além das 150", no PLANO-150.md.

### Onde as pessoas param

Quantidade de passos com resposta "Não" em cada pergunta ("Em parte" e "Não testado" não entram na conta).

| Tarefa | Passos | Não sabe | Não vê onde clicar | Não entende | Não vê que deu certo |
|---|---|---|---|---|---|
| A1. Responder cliente que chegou | 5 | 0 | 4 | 1 | 0 |
| A2. Achar uma conversa ou cliente | 3 | 0 | 1 | 1 | 0 |
| A3. Encerrar atendimento | 4 | 1 | 0 | 1 | 1 |
| A4. Transferir | 4 | 0 | 1 | 1 | 1 |
| A5. Mandar produto | 4 | 0 | 1 | 1 | 0 |
| A6. Falar com cliente novo | 4 | 0 | 1 | 0 | 0 |
| A7. Resposta rápida ou agendar | 4 | 0 | 1 | 0 | 0 |
| A8. Responder e-mail | 4 | 0 | 0 | 1 | 0 |
| S1. Ver se a operação está em dia | 4 | 1 | 2 | 1 | 0 |
| S2. Redistribuir conversas | 3 | 0 | 0 | 0 | 0 |
| S3. Orientar atendente sem o cliente ver (sussurro) | 3 | 0 | 0 | 0 | 0 |
| S4. Atender pedido de ajuda | 4 | 0 | 0 | 0 | 0 |
| S5. Disparar campanha | 6 | 1 | 2 | 1 | 0 |
| S6. Acompanhar SLA e filas | 4 | 0 | 1 | 1 | 0 |
| S7. Acompanhar relatório da equipe | 4 | 0 | 0 | 2 | 0 |
| D1. Religar o WhatsApp | 4 | 0 | 1 | 0 | 0 |
| D2. Criar conexão | 3 | 0 | 0 | 0 | 0 |
| D3. Cadastrar ou editar usuário | 4 | 0 | 0 | 2 | 0 |
| D4. Mudar papel | 3 | 0 | 0 | 2 | 0 |
| D5. Convidar atendente | 3 | 0 | 1 | 0 | 0 |
| D6. Criar fila | 3 | 0 | 1 | 0 | 0 |
| D7. Investigar quem fez o quê | 4 | 0 | 1 | 2 | 0 |
| **Total** | **84** | **3** | **18** | **17** | **2** |

O gargalo é enxergar: em 18 dos 84 passos (21,4%) o que se procura está coberto, cortado ou abaixo da dobra. Em seguida vem entender (17 passos), por texto cortado, jargão e palavra em inglês. Saber o que fazer quase nunca é o problema (3 passos): a estrutura do sistema está certa.

### Atendente

#### A1. Responder cliente que chegou

Capturas: `u-auth`, `inbox`, `inbox …__simples`, `inbox …__conversa` (1366 e 375).

| Passo | Sabe o que fazer | Vê onde clicar | Entende | Vê que deu certo | Causa visual quando for não | Etapa |
|---|---|---|---|---|---|---|
| 1. Entrar no sistema | Sim | Em parte: a 375 px o botão Entrar só aparece em y≈772 de 812; a 1366×768 o cartão de login passa do fim da tela | Sim | Em parte: campo vazio responde "Email inválido" | Frases, seis cartões e o logotipo de 96 px vêm antes do formulário no celular (`src/pages/Auth.tsx:75`, `src/pages/Auth.tsx:93`) | E109 |
| 2. Achar quem está esperando | Sim | Não: só 2 conversas inteiras por vez a 1366×768; a primeira começa em y=452 | Em parte: o nome sai cortado ("Mariana · Distribui…") e a hora por extenso ("cerca de 1 hora") rouba o lugar | Sim: a aba escolhida ganha contorno azul | As 6 pílulas de status quebram em 5 linhas (`src/components/inbox/conversation-list/StatusChips.tsx:55`) e cada conversa usa 124 px (`src/components/inbox/VirtualizedRealtimeList.tsx:40`) | E084, E085 |
| 3. Abrir a conversa e ler o que o cliente pediu | Sim | Não: sobram de 50 a 115 px para as mensagens a 1366×768 | Não: o nome do cliente some do cabeçalho e "Início do histórico" fica por cima do texto | Sim: a linha aberta fica marcada | Faixa Assistente IA, "Próxima Melhor Ação" e aviso de falha em cima (`src/components/inbox/NextBestActionEngine.tsx:51`); etiquetas empurram o nome (`src/components/inbox/chat/ChatPanelHeader.tsx:239`); aviso fixo (`src/components/inbox/chat/ChatMessagesArea.tsx:385`) | E086, E017, E021 |
| 4. Escrever a resposta | Sim | Não: na conversa com dados completos o campo sai da tela a 1366×768; no celular ele tem 45 px de largura e a dica quebra letra por letra | Sim | Sim | Até 7 blocos do RADAR acima do campo (`src/components/inbox/chat/ChatInputArea.tsx:252`); no celular os ícones tomam a linha (`src/components/inbox/chat/ChatInputArea.tsx:348`) | E016, E019 |
| 5. Tocar em Enviar | Sim | Não: no celular o botão "Novo" cobre o Enviar; no computador um aviso passageiro pode cobrir | Em parte: "Ver sugestões", Enviar e o botão flutuante são azuis ao mesmo tempo | Em parte: o balão aparece com horário e sinal de envio, mas "entrega não confirmada" some no fundo. O envio em si não foi testado (NÃO VERIFICADO VISUALMENTE) | Dois botões flutuantes e avisos no mesmo canto (`src/components/mobile/MobileShell.tsx:99`, `src/App.tsx:122`) | E006, E008, E013 |

**Leitura:** É a tarefa mais repetida e a que mais tropeça: 4 dos 5 passos falham em "vê onde clicar".

#### A2. Achar uma conversa ou cliente

Capturas: `inbox …__filtros`, `inbox …__salvos`.

| Passo | Sabe o que fazer | Vê onde clicar | Entende | Vê que deu certo | Causa visual quando for não | Etapa |
|---|---|---|---|---|---|---|
| 1. Ir até a busca | Sim | Em parte: o campo existe, mas a dica sai cortada em "Buscar conve" | Sim | Sim | A linha divide 270 px entre marcador, Filtros e busca, com alturas diferentes (`src/components/inbox/ConversationListSidebar.tsx:423`) | E084 |
| 2. Abrir Filtros e escolher o status | Sim | Não: o menu sobe além do topo da janela e o bloco Status fica inalcançável a 1366×768 | Em parte: rótulo diz "Agente", o resto do sistema diz "Atendente" | Sim: a lista muda na hora | Janela do filtro sem limite de altura nem rolagem (`src/components/inbox/InboxFilters.tsx:166`) | E020, E144 |
| 3. Reconhecer a conversa certa no resultado | Sim | Em parte: 2 linhas por tela | Não: só o primeiro nome aparece, seguido de empresa cortada | Sim | A lista usa a primeira palavra do nome (`src/components/inbox/VirtualizedRealtimeList.tsx:595`) | E085 |

**Leitura:** A busca funciona; o filtro de status é que não se alcança.

#### A3. Encerrar atendimento

Capturas: `inbox …__menu`, `inbox …__encerrar`.

| Passo | Sabe o que fazer | Vê onde clicar | Entende | Vê que deu certo | Causa visual quando for não | Etapa |
|---|---|---|---|---|---|---|
| 1. Abrir Mais ações (três pontos) | Sim | Sim | Em parte: "Marcar como resolvido" e "Encerrar Conversa" abrem a mesma janela | Sim | Dois itens para a mesma coisa (`src/components/inbox/chat/ChatPanelHeader.tsx:374`) | sem etapa própria |
| 2. Escolher o motivo | Sim: só o motivo tem asterisco | Sim | Sim | Sim | — | — |
| 3. Conferir de quem é a conversa | Não: a janela não cita o cliente e o fundo fica borrado | — | Não | Não | Título genérico "Encerrar Conversa" (`src/components/inbox/CloseConversationDialog.tsx:321`) | sem etapa própria |
| 4. Confirmar em Encerrar | Em parte: o botão fica apagado até escolher o motivo, sem dizer isso | Sim | Sim | Sim, pelo código: aviso "Conversa encerrada com registro" (`src/components/inbox/CloseConversationDialog.tsx:256`). NÃO VERIFICADO VISUALMENTE | — | E008 (aviso num canto só) |

**Leitura:** Caminho curto e claro; falta dizer de quem é a conversa.

#### A4. Transferir

Capturas: `inbox …__transferir` (1366 e 375).

| Passo | Sabe o que fazer | Vê onde clicar | Entende | Vê que deu certo | Causa visual quando for não | Etapa |
|---|---|---|---|---|---|---|
| 1. Abrir Transferir | Sim | Não no atalho acima do campo: o botão aparece espremido a 8–10 px; sim em Mais ações | Sim | Sim | Faixa de atalhos perde a altura quando a tela aperta (`src/components/inbox/chat/QuickActionChips.tsx:41`) | E018 |
| 2. Escolher atendente ou fila | Em parte | Sim: dois cartões grandes | Não: se a lista de pessoas falhar, a janela diz "Nenhum atendente disponível no momento", igual a não haver ninguém | Não | Falha tratada como vazio (`src/components/inbox/TransferDialog.tsx:76`) | E121 |
| 3. Conferir o cliente e deixar recado | Em parte: a janela não diz quem é o cliente; o resumo automático ajuda | Sim | Sim | — | Título "Transferir Chat" sem nome (`src/components/inbox/TransferDialog.tsx:141`) | sem etapa própria |
| 4. Confirmar em Transferir | Sim | Sim, em verde, enquanto as outras janelas usam azul | Sim | Sim, pelo código: aviso "Chat transferido!" (`src/components/inbox/ChatPanel.tsx:447`). NÃO VERIFICADO VISUALMENTE | Verde do WhatsApp usado como cor de ação (`src/components/inbox/TransferDialog.tsx:344`) | sem etapa própria |

**Leitura:** O ponto grave é a lista vazia que pode ser, na verdade, uma falha.

#### A5. Mandar produto

Capturas: `catalog`, `catalog …__detalhe`, `catalog …__enviar`, `catalog …__enviados`. O Catálogo aberto por dentro da conversa não tem captura: NÃO VERIFICADO VISUALMENTE.

| Passo | Sabe o que fazer | Vê onde clicar | Entende | Vê que deu certo | Causa visual quando for não | Etapa |
|---|---|---|---|---|---|---|
| 1. Achar o produto | Em parte: a busca vem depois de cerca de 360 px de cabeçalho e números | Sim a 1366; a 375 as abas passam da borda | Não no segundo filtro, que mostra só "Todos…" | Sim: a lista muda | Topo cheio (`src/components/catalog/ExternalProductManagement.tsx:758`); seletor corta e centraliza o texto (`src/components/ui/select.tsx:20`) | E095, E037, E074 |
| 2. Conferir foto, nome e preço | Sim | Não: a 1366×768 nenhum preço aparece na primeira tela; ao abrir o detalhe, a foto ocupa a altura e empurra nome e preço | Sim | Sim | Foto quadrada na largura toda (`src/components/catalog/ProductDetailDialog.tsx:161`) | E095, E097, E096 |
| 3. Escolher fotos, modelo e contato | Sim | Sim: "Selecionar Contato" é o único azul do rodapé | Sim | Sim: contador "1 de 1 fotos selecionadas" | — | — |
| 4. Enviar | Sim | Sim | Sim | Sim, pelo código: aviso "Produto enviado!" (`src/components/catalog/useSendProduct.ts:253`). NÃO VERIFICADO VISUALMENTE Visto: a aba Enviados mostra Enviado, Parcial ou Falhou | — | E008 |

**Leitura:** Depois que se chega ao produto, o envio é o fluxo mais claro do sistema.

#### A6. Falar com cliente novo

Capturas: `inbox …__nova`, `contacts`, `contacts …__novo`, `contacts …__novo-fim`, `contacts …__detalhe`.

| Passo | Sabe o que fazer | Vê onde clicar | Entende | Vê que deu certo | Causa visual quando for não | Etapa |
|---|---|---|---|---|---|---|
| 1. Abrir Nova conversa | Sim | Em parte: o botão existe, mas fica entre o RADAR e o botão de voz; no celular são dois flutuantes sobrepostos | Em parte: só ícone, sem texto no computador | Sim | Três peças no mesmo canto (`src/components/inbox/RealtimeInboxView.tsx:397`, `src/components/layout/VoiceCopilotFAB.tsx:14`) | E012, E006, E007 |
| 2. Ver se o contato já existe | Sim | Na janela, sim. Em Contatos, não: retratos de 285 px, nenhum nome na primeira tela a 1366×768 | Sim | Sim: a janela recusa número repetido e diz de quem é | Retrato com iniciais de 75 px (`src/components/contacts/ContactCard.tsx:189`, `src/components/contacts/ContactPortrait.tsx:22`) | E087 |
| 3. Preencher nome e telefone | Sim: em Contatos os obrigatórios têm asterisco | Em parte: a 1366×768 o rodapé com Adicionar só aparece rolando; no celular "Novo contato" sai da tela | Em parte: Adicionar fica apagado sem dizer o que falta | Sim, pelo código: aviso "Contato adicionado com sucesso!" (`src/components/contacts/useContactsCRUD.ts:171`). NÃO VERIFICADO VISUALMENTE | Rodapé não é fixo (`src/components/contacts/ContactDialogs.tsx:101`); ações sem quebra de linha (`src/components/contacts/ContactsTitleBar.tsx:47`) | E090, E026 |
| 4. Tocar em Conversar | Sim | Não na ficha: o botão nasce cortado no fim da janela (y≈737 de 768) | Sim | Sim, pelo código: a conversa abre com o aviso "Mensagem enviada!" (`src/hooks/chat/useNewConversation.ts:164`). NÃO VERIFICADO VISUALMENTE | Retrato de 282 px acima dele (`src/components/contacts/ContactDetailPanel.tsx:583`) | E089 |

**Leitura:** Pelo Chat o caminho é curto. Por Contatos, o retrato grande esconde nomes e botões.

#### A7. Resposta rápida ou agendar

Capturas: `inbox …__rapida` (1920), `inbox …__agendar` (1366).

| Passo | Sabe o que fazer | Vê onde clicar | Entende | Vê que deu certo | Causa visual quando for não | Etapa |
|---|---|---|---|---|---|---|
| 1. Achar o botão Resposta Rápida | Sim | Não a 1366×768 (8–10 px de altura); sim a 1920 | Sim | Sim | Mesma faixa de atalhos de A4 (`src/components/inbox/chat/QuickActionChips.tsx:41`) | E018 |
| 2. Escolher o texto certo | Em parte: a lista mostra só o começo de cada texto | Sim | Em parte: atalhos como "/pix" ajudam | Não testado: inserir o texto no campo. NÃO VERIFICADO VISUALMENTE | Lista estreita, texto cortado sem mostrar o resto (visto na captura de 1920 px) | sem etapa própria |
| 3. Agendar: data, hora e mensagem | Sim: atalhos "Amanhã 9h", "Em 2 dias" | Sim | Sim: a frase "A mensagem será enviada em quinta-feira…" confirma antes | Sim | — | — |
| 4. Confirmar em Agendar | Em parte: apagado até escrever, sem dizer o porquê | Sim, em verde | Sim | Sim, pelo código: aviso "Mensagem agendada!" (`src/components/inbox/ScheduleMessageDialog.tsx:60`). NÃO VERIFICADO VISUALMENTE | Mesmo verde fora do padrão de A4 | sem etapa própria |

**Leitura:** Agendar é bom modelo: diz em texto o que vai acontecer. O problema é chegar até ele.

#### A8. Responder e-mail

Capturas: `email-chat`, `email-chat …__conversa`, `email-chat …__compor` (1366 e 375).

| Passo | Sabe o que fazer | Vê onde clicar | Entende | Vê que deu certo | Causa visual quando for não | Etapa |
|---|---|---|---|---|---|---|
| 1. Achar o e-mail na lista | Sim | Em parte: 6 e-mails por tela; hora e estrela somem à direita | Não no filtro "Qualquer.." nem nas duas buscas parecidas | Sim: o aberto fica marcado | Conteúdo mais largo que a coluna (`src/components/ui/scroll-area.tsx:11`); filtros estreitos (`src/components/email/EmailThreadList.tsx:164`) | E001, E098 |
| 2. Ler a conversa | Sim | Em parte: a 1366 o painel de detalhes passa da borda; a 375 os balões saem da tela e o assunto some | Sim | Sim | Mesma causa, mais cabeçalho sem quebra (`src/components/email/EmailChatThread.tsx:269`) | E001, E036 |
| 3. Escrever e enviar a resposta | Sim: "Responder" e o destinatário visíveis | Sim a 1366; a 375 o botão "Novo" cobre o Enviar | Em parte: Enviar apagado sem dizer o que falta | Sim, pelo código: aviso "Email enviado com sucesso!" (`src/hooks/integrations/useGmail.ts:497`). NÃO VERIFICADO VISUALMENTE | Botão flutuante (`src/components/mobile/MobileFAB.tsx:45`) | E006 |
| 4. Começar e-mail novo | Em parte: "Nova mensagem" e "Novo" fazem o mesmo | Sim | Em parte: o seletor de assinatura fura a janela | Sim | Dois botões principais (`src/components/email/EmailChatInbox.tsx:314`, `src/components/email/EmailThreadList.tsx:103`); assinatura (`src/components/gmail/EmailComposer.tsx:508`) | E098; assinatura sem etapa própria |

**Leitura:** No computador funciona com cortes; no celular, ler e enviar ficam comprometidos.

### Supervisor

#### S1. Ver se a operação está em dia

Capturas: `dashboard` (1366, 1920 e 375), `dashboard …__sla`, `dashboard …__rol-saude`.

| Passo | Sabe o que fazer | Vê onde clicar | Entende | Vê que deu certo | Causa visual quando for não | Etapa |
|---|---|---|---|---|---|---|
| 1. Abrir o Dashboard e bater o olho | Em parte | Não: 252 px de saudação, resumo do dia e Personalizar antes dos números | Em parte: títulos cortados ("Tempo Median…", "Atendentes …") | Sim | Blocos altos no topo (`src/components/dashboard/overview/GreetingBanner.tsx:33`, `src/components/dashboard/DailyBriefStrip.tsx:44`) | E101, E043 |
| 2. Descer até Operação em tempo real | Não: nada na primeira tela a 1366×768 indica que a fila está abaixo | Não a 1366; aparece a 1920 | Sim quando chega | Sim | A tabela de filas é o terceiro bloco (`src/components/dashboard/DashboardView.tsx:283`) | E101 |
| 3. Ver quem espera há mais tempo | Sim | Em parte: o título do bloco divide a linha com selo e botão | Em parte: termos "SLA", "Mediana" | Em parte: se a leitura falhar em Metas ou SLA, a área fica vazia | Falha igual a vazio (`src/hooks/analytics/useGoalsDashboard.ts:144`) | E075, E124 |
| 4. Abrir a aba Métricas SLA | Sim | Sim | Não: "Taxa G…", "No Pra…", "Violaç…" nos quatro cartões principais | Em parte: ao recarregar, volta para a primeira aba | Espaço reservado para o mini-gráfico (`src/components/dashboard/overview/DashboardKpiCard.tsx:155`); aba fora do endereço (`src/components/dashboard/DashboardView.tsx:100`) | E043, E068, E134 |

**Leitura:** O dado certo existe, mas fica abaixo da dobra e com o nome cortado.

#### S2. Redistribuir conversas

Capturas: `supervisao …__aba-prioridades` (1366 e 375).

| Passo | Sabe o que fazer | Vê onde clicar | Entende | Vê que deu certo | Causa visual quando for não | Etapa |
|---|---|---|---|---|---|---|
| 1. Abrir Supervisão → Prioridades | Em parte: 10 abas sem ordem de urgência | Sim | Sim | Em parte: a aba não fica no endereço | `src/components/admin/SupervisaoView.tsx:37` | E134 |
| 2. Achar as conversas críticas | Sim: filtro P1 com número | Sim: selo vermelho; 6 conversas por tela | Em parte: "P1 · Crítica" se explica, "P2 a P4" não; a espera vem como "802 min" | Sim | Lista presa em 420 px com sobra vazia embaixo e tempo sem converter em horas (`src/components/admin/SupervisorQueueBoard.tsx:144`) | E102; tempo em horas sem etapa própria |
| 3. Trocar atendente ou fila na linha | Sim | Sim a 1366; no celular as ações saem cortadas | Em parte: nome de fila longo vira "Orçamentos…", centralizado | Sim, pelo código: aviso de sucesso ou de erro (`src/hooks/admin/useSupervisorQueueActions.ts:61`). NÃO VERIFICADO VISUALMENTE Não há confirmação antes: a troca vale na hora | Seletor corta o texto (`src/components/ui/select.tsx:20`) | E074 |

**Leitura:** É a melhor tela de trabalho do supervisor a 1366 px: dado e ação na mesma linha.

#### S3. Orientar atendente sem o cliente ver (sussurro)

Capturas: Sem captura do painel de sussurro: NÃO VERIFICADO VISUALMENTE. Respostas lidas no código.

| Passo | Sabe o que fazer | Vê onde clicar | Entende | Vê que deu certo | Causa visual quando for não | Etapa |
|---|---|---|---|---|---|---|
| 1. Ligar o modo sussurro | NÃO VERIFICADO VISUALMENTE | NÃO VERIFICADO VISUALMENTE | NÃO VERIFICADO VISUALMENTE | NÃO VERIFICADO VISUALMENTE | — | — |
| 2. Escolher quem recebe | NÃO VERIFICADO VISUALMENTE | NÃO VERIFICADO VISUALMENTE | Em parte, pelo código: se a lista de atendentes falhar, parece que não há ninguém | — | Mesma leitura de atendentes de A4 (`src/components/inbox/TransferDialog.tsx:76`) | E121 |
| 3. Escrever e enviar | Sim, pelo código: a dica é "Orientação para o agente..." (`src/components/inbox/WhisperMode.tsx:581`) | Pelo código, botão de 40 px só com ícone e nome para leitor de tela | NÃO VERIFICADO VISUALMENTE | Sim, pelo código: aviso "Sussurro enviado"; se falha, "O texto foi mantido" (`src/components/inbox/chat/useChatPanelHandlers.ts:273`). NÃO VERIFICADO VISUALMENTE | Diz "agente" onde o padrão é "atendente" | E144 |

**Leitura:** Precisa ser conferido em tela antes de qualquer conclusão visual.

#### S4. Atender pedido de ajuda

Capturas: `supervisao …__aba-pedidos` (1366 e 375).

| Passo | Sabe o que fazer | Vê onde clicar | Entende | Vê que deu certo | Causa visual quando for não | Etapa |
|---|---|---|---|---|---|---|
| 1. Abrir Pedidos de ajuda | Sim: aba com número | Sim | Sim | Sim | — | — |
| 2. Ver quem pediu e há quanto tempo | Sim | Sim: nome e "Esperando há 48 minutos" na mesma linha | Em parte: "Temperatura 105" não diz a escala | Sim | Número sem unidade nem faixa (`src/components/admin/CopilotHelpQueue.tsx:29`) | sem etapa própria |
| 3. Abrir a conversa | Sim | Sim: botão ao lado | Sim | Não testado. NÃO VERIFICADO VISUALMENTE | — | — |
| 4. Marcar atendido | Sim | Em parte: na última linha o botão de voz cobre parte do botão; no celular as ações saem cortadas | Sim | Sim, pelo código: aviso "Pedido marcado como atendido." (`src/hooks/copilot/useCopilotHelpRequests.ts:148`). NÃO VERIFICADO VISUALMENTE | Botão de voz fixo no canto (`src/components/layout/VoiceCopilotFAB.tsx:14`) | E007 |

**Leitura:** Fluxo claro; só o botão de voz atrapalha.

#### S5. Disparar campanha

Capturas: `v05-overview`, `v05-wiz1` a `v05-wiz4`, `v05-running`.

| Passo | Sabe o que fazer | Vê onde clicar | Entende | Vê que deu certo | Causa visual quando for não | Etapa |
|---|---|---|---|---|---|---|
| 1. Abrir Campanhas e ver o que está no ar | Sim | Não: a 1366 a coluna Campanha empurra situação e resultado 799 px para fora | Em parte: as 5 abas caem em três linhas e a aberta quase não se destaca | Sim: faixa "Em andamento" no topo | Coluna sem limite (`src/components/talkx/TalkXOverview.tsx:387`) | E040, E038 |
| 2. Tocar em Nova campanha | Sim | Sim a 1366; no celular sai da tela | Sim | Sim: a trilha e os 4 passos aparecem | Cabeçalho sem quebra (`src/components/talkx/TalkXView.tsx:667`) | E143 |
| 3. Escolher o público | Sim: três origens com explicação | Sim | Em parte: Continuar fica apagado sem dizer o que falta | Sim: resumo lateral mostra os números | Nenhuma mensagem ao lado do botão (visto em `v05-wiz1`) | sem etapa própria |
| 4. Escrever a mensagem | Sim | Sim | Sim: prévia ao lado | Sim | — | — |
| 5. Definir a entrega | Sim | Sim | Em parte: "msg/min", "America/Sao_Paulo" | Sim | Termos técnicos (`src/components/talkx/TalkXWizardDelivery.tsx:177`) | sem etapa própria |
| 6. Revisar e lançar | Não: na última etapa o rodapé só tem Voltar e Salvar rascunho | Não: Lançar fica abaixo da dobra e o botão de voz ocupa o lugar dele | Não: pode dizer "Tudo pronto para lançar!" com o botão bloqueado | Sim, pelo código: aviso "Envio iniciado; acompanhe no monitor" (`src/hooks/integrations/useTalkX.ts:577`). NÃO VERIFICADO VISUALMENTE | O rodapé esconde a ação na etapa 4 (`src/components/talkx/TalkXCampaignWizard.tsx:261`, `src/components/talkx/TalkXWizardDelivery.tsx:551`) | E099, E007, E006 |

**Leitura:** Três passos bons e o último, o que vale dinheiro, sem botão à vista.

#### S6. Acompanhar SLA e filas

Capturas: `queues`, `queues …__metas`, `sla`, `sla …__config`, `sla …__regra-nova`.

| Passo | Sabe o que fazer | Vê onde clicar | Entende | Vê que deu certo | Causa visual quando for não | Etapa |
|---|---|---|---|---|---|---|
| 1. Abrir Filas e ver o que está estourado | Sim: cada alerta diz a fila, o valor e o limite | Não: 9 alertas empilhados levam a primeira fila para y=900 | Em parte: a mesma fila aparece até três vezes | Sim | Um cartão por meta estourada (`src/components/queues/QueueAlertsDisplay.tsx:32`) | E104 |
| 2. Ajustar a meta da fila | Sim: "Alerta quando mais de 10 contatos…" | Sim | Sim: controle deslizante com número ao lado | Sim, pelo código: aviso "Metas salvas" (`src/hooks/business/useQueueGoals.ts:218`). NÃO VERIFICADO VISUALMENTE | — | — |
| 3. Abrir o painel de SLA | Sim | Sim a 1366; no celular o cabeçalho corta | Em parte: "Taxa de SLA Geral" e "Primeira Resposta" mostram o mesmo 87.6%, com ponto no lugar da vírgula | Sim | Cabeçalho em linha única (`src/components/queues/SLADashboard.tsx:114`); decimal com ponto (`src/lib/formatters.ts:167`) | E143, E139 |
| 4. Criar regra de prazo | Em parte: a configuração fica no fim da página | Em parte: exige rolar além da lista de atendentes | Não: "Regras Granulares" e "Escalação" são jargão; o prazo aparece travado em 5 min | Não testado. NÃO VERIFICADO VISUALMENTE | Texto técnico em `sla …__config` e `sla …__regra-nova` | sem etapa própria |

**Leitura:** A meta da fila é clara. A regra de prazo é escondida e técnica.

#### S7. Acompanhar relatório da equipe

Capturas: `reports` (1366 e 375).

| Passo | Sabe o que fazer | Vê onde clicar | Entende | Vê que deu certo | Causa visual quando for não | Etapa |
|---|---|---|---|---|---|---|
| 1. Abrir Relatórios | Sim | Sim: 4 números e o gráfico na primeira tela | Sim | Sim | — | — |
| 2. Escolher período e atendente | Sim | Sim a 1366 | Não: "Últimos 30…" e "Todos os…" cortados | Sim: os números mudam | Seletores de 160 px (`src/components/reports/AdvancedReportsView.tsx:73`, `src/components/ui/select.tsx:20`) | E074, E046 |
| 3. Ir ao volume por atendente | Sim | Sim | Não: 6 das 8 abas cortadas ("Mensag…", "Heatm…", "Abando…") | Em parte: a aba se perde ao recarregar | Oito abas em colunas iguais (`src/components/reports/AdvancedReportsView.tsx:156`) | E046, E134 |
| 4. Ler e comparar os números | Sim: chave Comparar períodos | Sim | Em parte: as duas linhas do gráfico são dois azuis próximos | Sim | Cores das séries (visto em `reports`) | sem etapa própria |

**Leitura:** A tela tem hoje um botão "Exportar CSV" (`src/components/reports/AdvancedReportsView.tsx:86`). Ele contraria a regra "nenhuma informação sai do sistema"; aqui ele só é apontado, e nenhuma etapa o melhora.

### Administrador

#### D1. Religar o WhatsApp

Capturas: `connections`, `connections …__qr`.

| Passo | Sabe o que fazer | Vê onde clicar | Entende | Vê que deu certo | Causa visual quando for não | Etapa |
|---|---|---|---|---|---|---|
| 1. Achar a conexão caída | Sim | Não com muitas conexões: cartões de 138 px, sem busca nem filtro | Em parte: "Desconectado" vem em cinza, mais fraco que o verde de "Conectado" | Sim | Nome em 36 px e situação apagada (`src/components/connections/ConnectionCard.tsx:122`, `src/components/connections/ConnectionCard.tsx:126`) | E108 |
| 2. Tocar em Conectar | Sim | Em parte: é só contorno e vem depois de "Copiar ID" | Sim | Sim: a janela do código abre | Botão secundário na frente do principal (`src/components/connections/ConnectionCard.tsx:196`) | E108 |
| 3. Ler o código com o celular | Sim: 5 passos numerados | Sim: código grande sobre branco | Sim, mas o título encosta no X e cada número começa num lugar | Sim: "Aguardando conexão…" | `src/components/connections/ConnectionsView.tsx:185` | sem etapa própria |
| 4. Confirmar que voltou | Sim | — | Sim | Sim, pelo código: a janela mostra "Conectado" e sai o aviso "WhatsApp conectado com sucesso." (`src/hooks/inbox/useConnectionsRealtime.ts:78`). NÃO VERIFICADO VISUALMENTE | — | E008 |

**Leitura:** A janela do código é boa. O que falta é a conexão caída gritar.

#### D2. Criar conexão

Capturas: `connections`, `connections …__nova`.

| Passo | Sabe o que fazer | Vê onde clicar | Entende | Vê que deu certo | Causa visual quando for não | Etapa |
|---|---|---|---|---|---|---|
| 1. Tocar em Nova Conexão | Sim | Sim | Em parte: o subtítulo fala em "Evolution API" | Sim | Nome técnico do fornecedor no subtítulo (visto em `connections`) | sem etapa própria |
| 2. Preencher nome e número | Sim | Sim | Em parte: "Crie uma nova instância" é termo técnico; o número já ganha máscara ao digitar | Sim | Texto técnico na janela (visto em `connections …__nova`); a máscara do número está em `src/components/connections/ConnectionsView.tsx:165` | sem etapa própria |
| 3. Adicionar | Sim | Sim | Sim | Sim, pelo código: aviso "Conexão criada! Agora conecte escaneando o QR Code." (`src/hooks/inbox/useConnectionsManager.ts:230`). NÃO VERIFICADO VISUALMENTE | — | — |

**Leitura:** Fluxo curto e resolvido; o aviso já diz o próximo passo.

#### D3. Cadastrar ou editar usuário

Capturas: `admin`, `admin …__novo`, `admin …__editar`.

| Passo | Sabe o que fazer | Vê onde clicar | Entende | Vê que deu certo | Causa visual quando for não | Etapa |
|---|---|---|---|---|---|---|
| 1. Tocar em Adicionar Usuário | Sim | Sim | Não: a aba ativa e o botão principal são azuis iguais | Sim | Aba usa o mesmo desenho do botão (`src/components/admin/AdminView.tsx:255`) | sem etapa própria |
| 2. Preencher | Sim: obrigatórios com asterisco | Em parte: a 1366×768 o botão de salvar fica abaixo da dobra da janela, e o campo Email sai cortado | Em parte: "Choose File" em inglês (vem do navegador) | Sim, pelo código: aviso "Usuário criado com sucesso!" (`src/components/admin/useAdminData.ts:506`). NÃO VERIFICADO VISUALMENTE | Janela com rolagem interna sem rodapé fixo (visto em `admin …__novo`) | sem etapa própria |
| 3. Achar alguém e editar | Sim | Em parte: a 1366 o segundo ícone da coluna Ações sai pela metade | Em parte: colunas "Role" e "Acesso (informativo)" | Sim | Nome sem limite de largura (`src/components/admin/AdminUsersTable.tsx:79`) | E049 |
| 4. Salvar a edição | Sim | Em parte: precisa rolar a janela | Não: "Nível de acesso (informativo)" aparece e não libera nada | Sim, pelo código: aviso "Usuário atualizado com sucesso" (`src/components/admin/useAdminData.ts:406`). NÃO VERIFICADO VISUALMENTE | Campo que só informa, no meio do formulário (`src/components/admin/AdminView.tsx:363`) | sem etapa própria |

**Leitura:** Tudo funciona, mas a coluna de ações cortada esconde o ligar e desligar.

#### D4. Mudar papel

Capturas: `u-admin-roles`, `u-admin-roles …__atribuir`.

| Passo | Sabe o que fazer | Vê onde clicar | Entende | Vê que deu certo | Causa visual quando for não | Etapa |
|---|---|---|---|---|---|---|
| 1. Ver o papel atual | Sim: uma coluna por papel, com contagem | Sim | Não: "Role", "Papel" e "Permissões" misturados; aqui "Agente", no resto "Atendente" | Sim | `src/components/admin/AdminUsersTable.tsx:48` | E144; "Role" sem etapa própria |
| 2. Tocar em Atribuir Role | Sim | Sim: único azul | Não: palavra em inglês | Sim | Mesma causa | sem etapa própria |
| 3. Escolher pessoa e papel e confirmar | Sim | Sim | Sim: dois campos | Sim, pelo código: aviso "Role adicionada com sucesso" (`src/pages/admin/useRolesPageState.ts:86`). NÃO VERIFICADO VISUALMENTE | O aviso repete o termo em inglês | sem etapa própria |

**Leitura:** Tela simples; o vocabulário é o problema.

#### D5. Convidar atendente

Capturas: `agents`, `agents …__novo`.

| Passo | Sabe o que fazer | Vê onde clicar | Entende | Vê que deu certo | Causa visual quando for não | Etapa |
|---|---|---|---|---|---|---|
| 1. Ver quem já está na equipe | Sim | Não: nome em 36 px; só 4 pessoas por tela e um nome longo ocupa o cartão inteiro | Em parte: o menu chama a tela de "Equipe", o título diz "Atendentes" | Sim | Título solto cresce com a tela e indicadores altos (`src/components/agents/AgentsView.tsx:133`, `src/components/agents/AgentsView.tsx:204`) | E062, E105, E144 |
| 2. Tocar em Adicionar Atendente | Sim | Sim | Em parte: a janela que abre se chama "Convidar Agente" | Sim | Dois nomes para a mesma ação | E144 |
| 3. Enviar o convite | Sim | Sim | Sim | Sim, pelo código: aviso "Convite enviado para …" (`src/components/agents/InviteAgentDialog.tsx:58`). NÃO VERIFICADO VISUALMENTE | — | — |

**Leitura:** O convite é claro; a lista por trás dele é que gasta a tela.

#### D6. Criar fila

Capturas: `queues`, `queues …__nova`, `queues …__cartoes`.

| Passo | Sabe o que fazer | Vê onde clicar | Entende | Vê que deu certo | Causa visual quando for não | Etapa |
|---|---|---|---|---|---|---|
| 1. Tocar em Nova Fila | Em parte: sem filas, o vazio não explica para que serve | Sim a 1366; no celular o botão sai da tela | Sim | Sim | Cabeçalho em linha única (`src/components/queues/QueuesView.tsx:134`) | E143 |
| 2. Preencher e criar | Sim | Sim | Sim: a distribuição escolhida é explicada em uma frase | Sim, pelo código: aviso "Fila criada" (`src/hooks/business/useQueues.ts:96`). NÃO VERIFICADO VISUALMENTE | — | — |
| 3. Ver a fila criada na lista | Sim | Não: a primeira fila está em y=900, depois dos alertas | Sim | Não testado. NÃO VERIFICADO VISUALMENTE | `src/components/queues/QueueAlertsDisplay.tsx:32` | E104 |

**Leitura:** A janela é boa; o resultado fica escondido atrás dos alertas.

#### D7. Investigar quem fez o quê

Capturas: `audit-logs` (1366).

| Passo | Sabe o que fazer | Vê onde clicar | Entende | Vê que deu certo | Causa visual quando for não | Etapa |
|---|---|---|---|---|---|---|
| 1. Abrir Auditoria | Em parte: a tela não tem título próprio | Sim | Sim | Sim | Só títulos de cartão (`src/components/security/AuditLogDashboard.tsx:210`) | E131 |
| 2. Filtrar por ação e por tipo | Sim | Sim | Não: o segundo seletor mostra só "Todas", sem dizer do quê | Sim: a lista e o total mudam | Rótulo sem assunto (visto em `audit-logs`) | sem etapa própria |
| 3. Ler o registro | Sim | Em parte: 5 registros por tela, numa caixa de 500 px com rolagem própria | Não: "contact_deleted", "role_changed" em código e em inglês | Sim: data, pessoa e endereço de rede na linha | `src/components/security/AuditLogDashboard.tsx:210` | sem etapa própria |
| 4. Abrir o detalhe | Em parte | Não: "+detalhes" tem 22 px de altura | Em parte | Não testado. NÃO VERIFICADO VISUALMENTE | Botão pequeno (visto em `audit-logs`) | sem etapa própria |

**Leitura:** O registro existe e é completo, mas fala a língua do programador.

## Avaliação pelas 10 heurísticas de Nielsen

As dez perguntas clássicas para saber se um sistema é fácil de usar. Nota de 0 a 10: 0 a 3 = atrapalha o trabalho; 4 a 6 = funciona com tropeços; 7 a 10 = resolvido. A nota é julgamento da auditoria, apoiado nos números ao lado, que vêm da contagem no código e das capturas em tela.

| # | Pergunta | Nota | O que sustenta a nota | Etapas que melhoram |
|---|---|---|---|---|
| 1 | A pessoa sabe o que está acontecendo | 5 | Bom: conversa mostra carregando, falha e reenvio; Campanhas mostra progresso. Falha: 77 de 248 leituras de dados (31,0%) não tratam erro, então a tela com falha parece vazia; 20 de 228 gravações falham sem avisar (`src/lib/queryClient.ts:11`). Dois sistemas de aviso no mesmo canto, 1.176 e 286 chamadas (`src/App.tsx:122`, `src/App.tsx:123`). "Entrega não confirmada" some no fundo. | E008, E009, E013, E121, E122, E123, E124, E125 |
| 2 | Fala a língua de quem usa | 5 | Bom: 99,8% dos textos têm acento certo e 84,1% dos botões começam com verbo. Falha: termos em inglês ("War Room", "Heatmap", "Journey"); decimal com vírgula em só 23 de 80 casos (28,8%, `src/lib/formatters.ts:167`); a proposta ao cliente sai "R$1234.50" (`src/hooks/copilot/useQuoteDraft.ts:59`); a auditoria mostra códigos como "contact_deleted". | E138, E139, E145 |
| 3 | Dá para sair, voltar e desfazer | 5 | Bom: 100 de 117 ações que apagam (85,5%) pedem confirmação ou podem ser desfeitas. Falha: apagar mensagem para todos e excluir contatos em massa valem num clique (`src/components/inbox/chat/MessageHoverToolbar.tsx:227`, `src/components/contacts/BulkActionsBar.tsx:299`); só 2 de 21 telas com abas (9,5%) guardam a aba no endereço (`src/components/dashboard/DashboardView.tsx:100`); Configurações não rola até o fim (`src/pages/ViewRouter.tsx:32`). | E002, E118, E119, E120, E134 |
| 4 | É igual em toda parte | 4 | Bom: 95,3% das cores usam o padrão do sistema e 84,0% dos campos e botões têm altura padrão. Falha: 60 px a 16 px para o mesmo título de tela; 88 variações de sombra e 18 números de camada soltos (`src/styles/tokens.css:88`); 65,7% dos botões (1.444 de 2.197) usam o componente único; "Atendente" em 43,9% e "E-mail" em 44,1% dos casos (`src/services/navigation.service.ts:58`). | E051, E052, E053, E054, E055, E056, E063, E064, E069, E070, E072, E131, E144 |
| 5 | O sistema evita o erro | 5 | Bom: agendar mostra por extenso quando a mensagem sai; número repetido é recusado com o nome do dono. Falha: se a configuração não carrega, Salvar pode gravar por cima do que existia (`src/components/settings/CSATAutoConfig.tsx:24`, `src/components/settings/ChatbotL1Config.tsx:23`, `src/hooks/business/useBusinessHours.ts:42`); 120 de 295 botões de ação (40,7%) não travam durante o envio; 7 de 10 campos de telefone sem máscara (`src/components/inbox/NewConversationModal.tsx:108`). | E117, E118, E119, E126, E140 |
| 6 | Reconhecer em vez de lembrar | 5 | Bom: 86,7% dos botões só de ícone têm nome para leitor de tela. Falha: só 156 de 607 (25,7%) mostram dica ao passar o mouse; na conversa a 1366 px as 8 abas viram ícones; 523 de 610 textos cortados (85,7%) não mostram o texto inteiro (`src/components/layout/PageHeader.tsx:154`); 8 de 36 telas (22,2%) têm trilha; os grupos do menu ficam escondidos sem sinal (`src/components/layout/Sidebar.tsx:142`). | E085, E129, E132, E137 |
| 7 | Rápido para quem usa todo dia | 4 | Bom: atalhos Alt+letra, ações em massa, respostas rápidas, busca Ctrl+K. Falha: cabem 2 conversas inteiras por tela a 1366×768 (`src/components/inbox/conversation-list/StatusChips.tsx:55`, `src/components/inbox/VirtualizedRealtimeList.tsx:40`) e 2 tarefas; na busca rápida, digitar "sla" não traz a tela SLA (`src/components/ui/command-palette-data.tsx:64`). | E018, E084, E085, E087, E092, E095, E104, E133 |
| 8 | Só o que importa na tela | 3 | Falha principal do sistema. Até 7 blocos acima do campo de resposta (`src/components/inbox/chat/ChatInputArea.tsx:252`), sobrando de 50 a 115 px para mensagens; título de 60 px em Tarefas e Telefonia (`src/components/layout/PageHeader.tsx:153`); iniciais de 75 px em Contatos (`src/components/contacts/ContactPortrait.tsx:22`); 25,1% dos textos (1.820 de 7.245) abaixo de 12 px (`tailwind.config.ts:28`); botões flutuantes sobre o conteúdo. | E006, E007, E010, E011, E012, E016, E051, E063, E065, E086, E087, E101 |
| 9 | Entender e resolver o erro | 4 | Bom: 171 de 248 leituras (69,0%) tratam a falha e há "Tentar novamente" em muitos blocos. Falha: 176 avisos mostram a mensagem técnica como veio; visto em tela: "WebSocket closed wss://… (code: 1006)"; só 138 de 470 avisos (29,4%) seguem "Não foi possível…"; a seção quebrada exibe o texto do programa (`src/components/ui/section-error-boundary.tsx:59`). | E073, E121, E122, E123, E124, E127, E128 |
| 10 | Ajuda quando precisa | 6 | Bom: há Ajuda em Catálogo, E-mail e Campanhas, documentação e explicações nos números do painel; 326 de 526 estados vazios (62,0%) orientam o próximo passo. Falha: 38,0% só dizem que não há nada; 5 famílias de estado vazio com desenhos diferentes (`src/components/ui/empty-state.tsx:47`); botões apagados não dizem o que falta (`src/components/contacts/ContactDialogs.tsx:101`). | E083, E090, E150 |
| | **Média** | **4,6** | Média simples das dez notas | |

### Leitura

- **O mais fraco é o excesso na tela (nota 3).** O que a pessoa procura existe, mas fica atrás de avisos, blocos e títulos grandes. É também o que as ondas 1 e 5 atacam primeiro.
- **O mais barato de corrigir é a falta de igualdade (nota 4).** Um conjunto pequeno de arquivos comanda título, canto, sombra e botão de quase todas as telas (ondas 2, 3 e 4).
- **O mais arriscado é evitar erro (nota 5).** Três telas de configuração podem gravar por cima do que não carregou, e apagar para todos não pergunta. São etapas pequenas da onda 7.
- **Nenhuma nota passa de 6.** O sistema é completo; o que falta é acabamento, não função.

### O que não entrou na nota

- O tempo real de cada tarefa com pessoas da equipe não foi medido.
- O aviso final de envio e gravação foi lido no código, porque nada foi gravado nas capturas: NÃO VERIFICADO VISUALMENTE.

## Achados por tela

O que salta primeiro aos olhos e o que deveria saltar, com as medidas em 1366 × 768. "y" é a altura em que aparece o primeiro dado útil.

| Tela | Tipo | Título px | Maior texto px | 1º dado y | Linhas visíveis | Salta primeiro | Deveria saltar | Estados | Navegação |
|---|---|---|---|---|---|---|---|---|---|
| `inbox` | conversa | 24 | 24 | 452 | 2 | sem conversa: as pílulas grandes de status; com conversa: cartões verdes do RADAR e a faixa Assistente IA | sem conversa: a lista de clientes; com conversa: nome do cliente, última mensagem e campo de escrever | carregando: esqueleto na lista e nos cartões (ok); vazio: texto e atalhos (ok); erro: a aba IA mostra mensagem técnica em inglês e o aviso de telefone também | menu lateral marca Chat; a tela se chama "Conversas"; no celular há voltar; na conversa aberta as 8 abas são só ícones em 1366px |
| `rota chat-popup` | conversa em janela própria | 18 | 18 | 196 | 2 | "Próxima Melhor Ação" em amarelo e o RADAR | última mensagem e campo de escrever | carregando: esqueleto (ok); vazio: "Contato não encontrado" (ok); erro: aviso com "Tentar novamente" (só código, não provocado) | janela sem menu; minimizar, ampliar e fechar no topo (botões de 24px com ícone de 12px); não há caminho para voltar à conversa na tela principal |
| `omni-inbox` | lista + conversa | 20 | 24 | 413 | 5 | os 6 cartões de canal e "Conversas (24)" | as conversas não lidas | carregando: visto só na conversa; vazio: "Nenhuma conversa encontrada" sem próximo passo; erro: só aviso passageiro (código, l. 199 e 227), a lista fica igual à vazia | existe no menu como "Omnichannel", mas com o menu recolhido em 1366px nenhum item visível aparece marcado; o título diz "Inbox Omnichannel" e não é h1 |
| `contacts` | lista com 6 visões (Cards, Lista, Tabela, Pipeline, Mapa, Analytics) + ficha e modais | 29 | 75 | 476 | 2 | os quatro retratos cinza com iniciais de 75px | a busca e os nomes/telefones dos contatos | carregando: esqueleto com 8 cartões quando a página traz 4; vazio: ok, mas com 3 botões de criar; busca vazia: ok, com limpar busca; erro: existe no componente e nunca é usado (lido no código, não renderizado) | menu lateral marca Contatos; sem trilha e com h1 só para leitor de tela; ficha fecha com X, Esc ou clique fora e tem anterior/próximo; filtros viram etiquetas removíveis |
| `crm360` | explorador de tabelas (34 abas) + formulários de empresa e contato | 20 | 20 | 457 | 6 | os seis números do topo e a aba azul “Empresas” | o campo de busca e a tabela | carregando: esqueleto na entrada e na tabela; vazio: “Nenhum registro encontrado”; sem integração/sem acesso: cartão sem título nem caminho; erro: no fim da página, texto cru, junto de “Nenhum registro” (lido no código, não renderizado) | trilha Gestão › CRM 360° (Gestão não leva a lugar nenhum); a aba aberta não fica no endereço |
| `wallet` | tabela de regras + modal de criação | 20 | 24 | 446 | 4 | os três cartões de número | a lista de regras em ordem de prioridade | carregando: só o texto “Carregando...” (lido no código); vazio: ilustração + ícone + segundo botão; erro: só aviso passageiro; excluir apaga na hora, sem confirmar; 120 regras sem busca nem paginação: 8.771px de rolagem | trilha Gestão › Carteira; modal fecha com Cancelar, X ou Esc |
| `team-chat` | conversa | 18 | 18 | 88 | 12 | os dois círculos azuis (Enviar e Gravar) e o botão de voz, 3 azuis no mesmo canto | a última mensagem e o campo de escrever, com um só Enviar em destaque | carregando: esqueleto na lista e nas mensagens; vazio: "Nenhuma conversa" sem ação e igual para busca e filtro; erro: mensagens têm aviso e tentar de novo, a lista não tem (código: isError não usado em TeamChatView) | menu destaca "Teams"; a tela se chama "Chat da Equipe" e a barra do celular "Equipe"; sem h1 no computador; voltar existe no celular |
| `tasks` | lista, quadro e agenda | 60 | 60 | 567 | 2 | o título de 60px e os 5 cartões de números | as tarefas atrasadas e de hoje | carregando: esqueletos; vazio: texto sem botão; erro: mensagem com tentar de novo (TasksModule, lido no código, não visto renderizado) | menu destaca Tarefas; a aba ativa não aparece (some no claro); Regras e Robôs são configuração ao lado das visões do dia a dia |
| `email-chat` | lista + leitura (conversa) + painel | 20 | 20 | 220 | 6 | os botões azuis "Nova mensagem" e "Novo" | as conversas não lidas (nome em negrito, hora visível) | carregando: ok; vazio (sem conta): botão "Conectar Gmail" claro; pasta vazia diz "Inbox vazio" em inglês; erro: textos completos com tentar de novo (lido no código, não capturado) | menu lateral destaca Email; voltar com seta na conversa; no celular o topo da tela continua sobre a conversa aberta |
| `gmail` | lista + leitura | 16 | 16 | 145 | 6 | as linhas claras de divisão (borda sem cor) e o botão "Compor" | os e-mails não lidos | carregando: círculo girando; vazio sem conta: etiqueta que parece botão e não funciona; pasta vazia: "Sincronizar emails"; erro: aviso com tentar de novo (código) | nenhum item do menu lateral recolhido fica destacado (tela dentro de um grupo); voltar com seta na conversa |
| `catalog` | grade de cards + filtros + lateral | 30 | 30 | 531 | 0 | o título gigante e os 6 quadradinhos coloridos de números | foto e preço dos produtos | carregando: esqueletos bons; vazio: números ficam em esqueleto para sempre; produto não encontrado: mensagem ok; erro: avisos (código) | menu lateral destaca Catálogo; abas Produtos/Favoritos/Enviados claras; X do detalhe invisível sobre foto branca |
| `wa-templates` | tabela com filtros | 20 | 20 | 221 | 7 | o botão azul "Novo Template" | nome e situação de cada template | carregando: só texto; vazio: mesma mensagem para filtro e para lista vazia; erro: não capturado; no código, só um aviso passageiro e depois a lista vazia com botão de criar | nenhum item do menu lateral recolhido fica destacado (tela dentro de um grupo); sem h1 |
| `multiplix` | assistente em 3 colunas + histórico | 30 | 30 | 190 | 6 | o título gigante e a lista de disparos antigos | o passo 01 Público | carregando: ícone girando nos botões; sem busca: dica "Escolha os filtros e clique em Buscar"; confirmação do envio informa quantidade; rascunho salvo é avisado | menu lateral destaca o grupo de envio; "Voltar aos disparos" no acompanhamento |
| `talkx › overview` | lista + painel | 30 | 30 | 646 | 2 | Título "Campanhas" 30 px e cartões de indicador | A lista de campanhas com status e progresso | carregando: esqueleto no código (TalkXQueryBoundary), não renderizado; vazio: visto: dois vazios empilhados (WhatsApp desconectado + nenhuma campanha); erro: mensagem com tentar de novo no código, não renderizado | Trilha "Talk X › Campanhas › aba" no topo; sem voltar (é a raiz do módulo); a aba Visão geral aparece marcada. |
| `talkx › segments` | lista | 30 | 30 | 609 | 1 | Indicadores e dois botões azuis (Nova campanha e Novo segmento) | A lista de segmentos e o tamanho do público | carregando: esqueleto no código (TalkXQueryBoundary), não renderizado; vazio: visto: "Nenhum segmento salvo" correto, mas os 4 indicadores ficam como caixas vazias; erro: mensagem com tentar de novo no código, não renderizado | Trilha "Talk X › Campanhas › aba" no topo; sem voltar (é a raiz do módulo); a aba NÃO aparece marcada. |
| `talkx › templates` | galeria | 30 | 30 | 463 | — | Balões verdes das mensagens | Nome do template e status de aprovação | carregando: esqueleto no código (TalkXQueryBoundary), não renderizado; vazio: visto: "Nenhum template criado" com botão; indicadores "Sem dados ainda"; erro: mensagem com tentar de novo no código, não renderizado | Trilha "Talk X › Campanhas › aba" no topo; sem voltar (é a raiz do módulo); a aba NÃO aparece marcada. |
| `talkx › suppression` | lista | 30 | 36 | 530 | 2 | Barras coloridas por cima dos números de 36 px | Quantos contatos estão bloqueados e a busca por contato | carregando: esqueleto no código (TalkXQueryBoundary), não renderizado; vazio: visto: "Nenhum contato na lista de supressão" correto, sem botão no próprio vazio; erro: mensagem com tentar de novo no código, não renderizado | Trilha "Talk X › Campanhas › aba" no topo; sem voltar (é a raiz do módulo); a aba Lista de supressão aparece marcada. |
| `talkx › monitor` | painel | 30 | 30 | — | — | Quadro vazio "Nenhuma campanha em andamento" | A campanha que está enviando agora | carregando: esqueleto no código (TalkXQueryBoundary), não renderizado; vazio: visto: vazio aparece mesmo com 4 campanhas ativas; erro: mensagem com tentar de novo no código, não renderizado | Trilha "Talk X › Campanhas › aba" no topo; sem voltar (é a raiz do módulo); a aba Monitor aparece marcada. |
| `talkx › analytics` | relatório | 30 | 48 | 2320 | 0 | Em 1920, o funil gigante (texto ~56 px); em 1366, os indicadores sem unidade | Taxas com % e receita em R$ | carregando: esqueleto no código (TalkXQueryBoundary), não renderizado; vazio: visto: "Nenhuma campanha para analisar" em bloco único, sem botão; erro: mensagem com tentar de novo no código, não renderizado | Trilha "Talk X › Campanhas › aba" no topo; sem voltar (é a raiz do módulo); a aba NÃO aparece marcada. |
| `talkx › config` | configuração | 30 | 30 | 433 | — | Segundo título "Configurações Talk X" de 30 px | Os parâmetros que podem ser mudados | carregando: esqueleto no código (TalkXQueryBoundary), não renderizado; vazio: não capturado vazio; carregando e erro só no código; erro: mensagem com tentar de novo no código, não renderizado | Trilha "Talk X › Campanhas › aba" no topo; sem voltar (é a raiz do módulo); a aba NÃO aparece marcada. |
| `talkx › wiz1` | assistente etapa 1 | 24 | 24 | 263 | — | Título e etapas (bom) | Nome da campanha e origem do público | carregando: esqueleto no código (TalkXQueryBoundary), não renderizado; vazio: visto: sem conexão mostra "Conexão WhatsApp desconectada" com botão — bom; erro: mensagem com tentar de novo no código, não renderizado | Trilha com etapa + voltar + rascunho; bom |
| `talkx › wiz2` | assistente etapa 2 | 24 | 24 | 276 | — | Editor de mensagem (certo) | Editor de mensagem | carregando: esqueleto no código (TalkXQueryBoundary), não renderizado; vazio: não capturado vazio; erro: mensagem com tentar de novo no código, não renderizado | igual à etapa 1 |
| `talkx › wiz3` | assistente etapa 3 | 24 | 24 | 232 | — | Agendamento (certo) | Enviar agora ou agendar | carregando: esqueleto no código (TalkXQueryBoundary), não renderizado; vazio: não capturado vazio; erro: mensagem com tentar de novo no código, não renderizado | igual à etapa 1 |
| `talkx › wiz4` | assistente etapa 4 (revisão) | 24 | 24 | 317 | — | Lista de "Editar" repetidos | O botão Lançar e o que falta confirmar | carregando: esqueleto no código (TalkXQueryBoundary), não renderizado; vazio: não se aplica; erro: mensagem com tentar de novo no código, não renderizado | igual à etapa 1 |
| `talkx › scheduled` | detalhe | 13 | 16 | 359 | 5 | Calendário | Nome da campanha e quando será enviada | carregando: esqueleto no código (TalkXQueryBoundary), não renderizado; vazio: não capturado vazio; erro: mensagem com tentar de novo no código, não renderizado | "Voltar às campanhas" + trilha invertida (Campanhas › Talk X) |
| `talkx › running` | painel ao vivo | 18 | 36 | — | — | Barras por cima dos números e aviso vermelho de coisa boa | Progresso (63%) e botões Pausar/Cancelar | carregando: esqueleto no código (TalkXQueryBoundary), não renderizado; vazio: sem campanha: mensagem simples no código, não renderizada; erro: mensagem com tentar de novo no código, não renderizado | Só uma seta; sem trilha |
| `talkx › paused` | painel | 18 | 36 | 326 | 0 | Aviso amarelo com frase de 16 px | Botão Retomar campanha | carregando: esqueleto no código (TalkXQueryBoundary), não renderizado; vazio: não se aplica; erro: mensagem com tentar de novo no código, não renderizado | Só uma seta; sem trilha |
| `talkx › report` | relatório | 18 | 24 | 1054 | 0 | Números de 24 px do resumo (certo) | Números do resumo | carregando: esqueleto no código (TalkXQueryBoundary), não renderizado; vazio: sem dados: texto simples no código, não renderizado; erro: mensagem com tentar de novo no código, não renderizado | Só uma seta; sem trilha |
| `talkx › help` | ajuda | 24 | 24 | 480 | — | Campo de busca (certo) | Busca e tópicos | carregando: esqueleto no código (TalkXQueryBoundary), não renderizado; vazio: não capturado vazio; erro: mensagem com tentar de novo no código, não renderizado | "Voltar ao módulo" |
| `talkx › tpledit` | editor | 30 | 30 | 550 | — | Indicadores da biblioteca (não ajudam a editar) | O texto da mensagem | carregando: esqueleto no código (TalkXQueryBoundary), não renderizado; vazio: template novo não capturado; erro: mensagem com tentar de novo no código, não renderizado | Duas trilhas iguais + seta voltar |
| `talkx › waflows` | galeria | 20 | 20 | 123 | — | Botão Novo Flow e cartões (certo) | Nome e situação do flow | carregando: esqueleto no código (TalkXQueryBoundary), não renderizado; vazio: visto: "Nenhum WhatsApp Flow" sem botão; erro: mensagem com tentar de novo no código, não renderizado | Título; sem trilha |
| `talkx › chatbot` | lista | 24 | 36 | 490 | — | Nome do fluxo em 36 px | Título da página e situação de cada fluxo | carregando: esqueleto no código (TalkXQueryBoundary), não renderizado; vazio: visto: "Nenhum fluxo encontrado" sem botão; erro: mensagem com tentar de novo no código, não renderizado | Título; sem trilha; editor tem voltar |
| `talkx › automations` | lista | 24 | 24 | 135 | — | Título e botão Nova (certo) | Quais estão ativas | carregando: esqueleto no código (TalkXQueryBoundary), não renderizado; vazio: visto: "Nenhuma automação encontrada" sem botão no quadro; erro: mensagem com tentar de novo no código, não renderizado | Título dentro do cartão; sem trilha |
| `talkx › livemon` | painel ao vivo (monitor com campanha) | 30 | 36 | 500 | — | Título Campanhas e barras coloridas | Barra de progresso (63%) e Pausar/Cancelar | carregando/vazio/erro: não renderizados nesta subtela | Duas trilhas; a interna diz "Teletransporte › Chat › Campanhas › Talk X" |
| `talkx › waflows-editor` | editor | — | — | — | — | — | — | não avaliado | não avaliado |
| `dashboard` | painel com 9 abas | 24 | 36 | 472 | 0 | Visão Geral: saudação e resumo zerado; Analytics escuro: células brancas do mapa; Equipe: a dízima gigante | os 5 indicadores de hoje e a pior fila | carregando: esqueleto não bate com a tela e esconde as abas; vazio: NÃO VISTO nas abas (a RPC nula do cenário vazio mantém o esqueleto); erro: não visto | aba não fica no endereço; F5 volta à Visão Geral; sino repetido abre a paleta de comandos; no celular dois títulos 'Dashboard' |
| `warroom` | monitor em tempo real | 24 | 24 | 137 | 4 | contornos brancos das filas e agentes e cartão crítico piscando | SLA violados e os alertas críticos | carregando: esqueleto (código, não visto); vazio: textos simples, mas 'SLA Violados 0' com seta para cima e 'Satisfação 0.0/5' em verde; erro: aviso com 'Tentar de novo' (código, não visto) | título único; linhas de fila têm mãozinha mas o clique não faz nada na tela |
| `sentiment` | painel com 4 abas | 24 | 30 | 163 | 0 | o bloco verde e cinza do gráfico diário | alertas críticos e quais clientes | carregando: não visto; vazio: 'Evolução Diária' fica em branco sem mensagem e 'Taxa de Negativos 0%' em verde; erro: não visto | abas fora do endereço |
| `reports` | relatórios com 8 abas | 24 | 36 | 175 | 0 | contorno branco de 'Comparar períodos'; em Agendados, o nome de 36 px | os 4 indicadores e o gráfico | carregando: texto 'Carregando relatórios...' em Agendados; vazio: gráficos com eixos e rosca sem mensagem; erro: não visto | aba fora do endereço; indicadores e filtros repetidos na aba Agendados, onde não se aplicam |
| `nps` | painel de pesquisa | 20 | 48 | 149 | 4 | a nota 42 em 48 px | a nota, mas em 32 px e com a distribuição visível junto | carregando: esqueleto com 4 colunas até no celular (código, não visto); vazio: mensagem clara, sem ação; erro: não visto | título é h2; sem filtro de período |
| `queues` | tela | 20 | 20 | 900 | 0 | a pilha de 9 alertas vermelhos e amarelos | as filas com mais gente esperando | carregando: esqueleto; vazio: só o cartão tracejado, sem explicação; erro: a falha não aparece, a tela fica igual à vazia (código) | voltar não se aplica; trilha presente; Nova Fila aparece 2 vezes |
| `rota queue` | tela | 20 | 24 | 1386 | 0 | os gráficos | as conversas da fila e quem está nela | carregando: esqueleto; vazio: Sem dados em 24 px; erro: mensagem e Tentar novamente (código) | voltar leva ao início, não a Filas; sem menu lateral |
| `rota queues-comparison` | tela | 24 | 24 | 770 | 0 | as barras azuis de Contatos | a tabela com as filas ordenadas | carregando: esqueleto; vazio: texto sem botão; erro: a falha não aparece, a tela fica igual à vazia (código) | voltar leva ao início, não a Filas |
| `sla` | tela | 24 | 30 | 305 | 4 | dois 87,6% iguais | os atendentes abaixo da meta | carregando: esqueleto; vazio: texto próprio; erro: bloco com Tentar novamente (é o modelo) | boa; Histórico abre em outra página |
| `rota sla` | tela | 24 | 30 | 293 | 4 | dois 87,6% iguais | os atendentes abaixo da meta | mesmo componente da tela SLA; vazio visto: traço no lugar da taxa e texto próprio | duplica a tela SLA com margem diferente |
| `rota sla-history` | tela | 24 | 30 | 285 | 0 | a queda do gráfico a 0% | os dias e atendentes com violação | carregando: esqueleto; vazio e erro: textos próprios | rota sem voltar para SLA; menu lateral marca SLA |
| `agents` | tela | 20 | 36 | 518 | 4 | os nomes gigantes | quem está livre e quem está cheio | carregando: esqueleto; vazio: convite; busca sem resultado mostra o convite (código); erro: a falha não aparece, a tela mostra o mesmo convite do vazio (código) | conteúdo começa 24 px abaixo das outras telas; cartão com mãozinha não abre nada |
| `groups` | tela | 20 | 20 | 263 | 6 | os círculos verdes iguais | o nome do grupo e a busca | carregando: esqueleto; vazio: com botão; erro: só aviso passageiro, depois a tela vazia com botão de criar (código); excluir apaga na hora, sem confirmar | boa; trilha presente |
| `schedule` | tela | 20 | 20 | 180 | 0 | as bordas brancas dos dias sem mensagem | os dias com mensagem e para quem | carregando: esqueleto; vazio: calendário sem orientação; erro: bloco com Tentar novamente | a tela não cria agendamento: só pela conversa, em Agendar mensagem |
| `supervisao` | tela | 24 | 24 | 319 | 6 | a faixa de 10 abas | as conversas críticas sem atendente | carregando e erro presentes em Acessos e Pedidos (código); vazio visto na aba Filas | aba não fica no endereço; 2 títulos na aba Filas |
| `operacao` | tela | 24 | 24 | 439 | 3 | os selos vermelhos com códigos de erro | falhas e filas com espera alta | carregando e erro por bloco com Tentar novamente; vazio: texto na tabela | repete os números de Supervisão > Envio |
| `voip` | lista + painel | 60 | 60 | 501 | 4 | a palavra Telefonia (60 px) e o cartão vermelho de Perdidas | a lista de ligações e o botão Ligar | carregando: esqueleto; vazio: mensagem na tabela e painel (visto); erro: linha com o texto sem acento "Nao foi possivel carregar os numeros." (código, não renderizado) | item do menu marcado; sem trilha (1 nível, aceitável); detalhe da ligação tem voltar |
| `connections` | lista de cartões + 2 painéis | 20 | 36 | 331 | — | os nomes das conexões em 36 px e o botão verde Nova Conexão | qual conexão está fora e o botão Conectar dela | carregando: girador central; vazio: EmptyState (visto); erro: não verificado | trilha Configurações › Conexões, mas o 1º item não é link |
| `settings` | formulários em 20 abas | 20 | 24 | 252 | — | duas barras de abas azuis iguais | o nome da seção e o primeiro campo | carregando: girador por aba; vazio: por aba (Dispositivos ocupa 312 px); erro: não verificado | sem trilha; a aba não vai para o endereço; grupo Aparência abre Notificações |
| `transcriptions` | lista agrupada | 24 | 24 | 218 | 6 | o título com risco azul sob o ícone | busca e a lista de contatos | carregando: girador; vazio: visto; erro: faixa amarela que mostra o texto cru da falha (código, TranscriptionsHistoryView.tsx:164, não renderizado) | sem trilha (1 nível) |
| `knowledge` | abas com cartões e lista | 20 | 24 | 322 | — | os 4 números colados no cabeçalho | busca e os artigos | carregando: não verificado; vazio: Artigos sem mensagem (visto), Arquivos com mensagem; erro: bloco vermelho com texto claro (código, KnowledgeBaseView.tsx:117, não renderizado) | sem trilha; aba não vai para o endereço |
| `integrations` | cartões | 24 | 24 | 112 | — | 2 botões azuis de 390 px "Configurar" que levam a telas sem função | Conectar Gmail | carregando: não verificado; vazio: não se aplica; erro: não verificado | telas internas com "← Voltar" a 140 px do conteúdo e sem trilha |
| `themes` | grade de opções | 18 | 18 | 305 | — | as faixas de cor (correto) | as faixas de cor | carregando/vazio/erro: não se aplica (lista fixa) | voltar por histórico; h1 escondido "Aparência" difere do título "Skins" |
| `docs` | lista de seções | 24 | 24 | 224 | 8 | o título e a busca de 1182 px | a lista de seções | carregando: não se aplica; vazio: busca sem resultado não verificada; erro: não se aplica | menu diz Documentação, tela diz Funcionalidades do Sistema |
| `achievements` | painel + lista | 20 | 24 | 578 | 1 | a barra de progresso e a fileira de ícones | a lista de conquistas e o que falta para o próximo nível | carregando: não verificado; vazio: visto; erro: texto sem botão (código, não renderizado) | sem h1; sem trilha |
| `admin` | lista com 7 abas | 24 | 24 | 381 | 4 | dois botões azuis cheios (aba Usuários e Adicionar Usuário) | a lista de usuários | carregando: giro de 32 px sem esqueleto (código); vazio: frase na tabela (visto); erro: cartão com tentar de novo (código) | menu lateral marca a tela; sem trilha; a aba aberta não fica no endereço |
| `security` | painel com 11 abas | 24 | 36 | — | — | 3 alertas flutuantes por cima dos cartões e os itens em 30 px | pontuação e o que precisa de ação | carregando: "—" nos números; vazio: mensagens por bloco (visto); erro: aviso dos alertas com tentar de novo (código) | menu lateral marca a tela; sem trilha; aba não fica no endereço |
| `privacy` | formulário/ação | 24 | 24 | — | — | botão azul desligado "Exportação Bloqueada" | os direitos e a exclusão de dados | exclusão pede confirmação (código); vazio igual ao normal | menu lateral marca a tela; sem trilha |
| `audit-logs` | lista | — | 24 | 403 | 5 | os títulos "Filtros" e "Logs de Auditoria (24)" em 24 px | os registros | carregando: 5 blocos cinza; vazio: "Nenhum log encontrado" sem dica de limpar filtro (visto); erro: faixa vermelha sem tentar de novo | menu lateral marca a tela; sem trilha, mas a tela não tem título próprio |
| `telemetry` | painel com 8 abas | 24 | 24 | 1160 | 0 | 4 números sem período à vista | quais consultas estão lentas e em que período | carregando: esqueleto; vazio e erro com texto próprio (código e print) | menu lateral marca a tela; sem trilha; aba não fica no endereço |
| `performance` | painel | 20 | 24 | — | — | anel 88 e números azuis | se o sistema está rápido ou lento | carregando: ícone gira no botão; vazio: gráfico some (visto); erro: aviso de limpeza (código) | menu lateral marca a tela; sem trilha |
| `diagnostics` | painel com 5 abas | 24 | 24 | — | — | giro de tela cheia e depois o selo "20 erro(s)" | o que está fora do ar | carregando: até 5 s de giro (visto); vazio: "0/0 Todas conectadas" (visto); erro: selos por item | menu lateral marca a tela; sem trilha; aba não fica no endereço |
| `evolution-monitor` | painel com 10 abas | 24 | 24 | — | — | o gráfico de volume e o buraco abaixo dele | as conexões fora do ar | carregando não renderizado; vazio: textos por bloco (visto); erro: faixa com tentar de novo (código) | menu lateral marca a tela; sem trilha; aba não fica no endereço |
| `ai-usage` | painel com 5 abas | 24 | 24 | — | — | 5 números de uso | quanto custou no período | carregando: esqueleto; vazio: "Nenhum dado no período selecionado" (visto); erro: cartão com tentar de novo (código) | menu lateral marca a tela; sem trilha; aba não fica no endereço |
| `gmail-webhook` | painel | 20 | 24 | — | — | 4 números coloridos e centralizados | qual conta parou de sincronizar | carregando: texto; vazio: orienta ir a Integrações (visto); erro: cartão com tentar de novo (código) | menu lateral marca a tela; sem trilha |
| `media-migration` | ação + histórico | 20 | 20 | — | — | botão azul Iniciar Migração | quantas mídias faltam | carregando: "Contando…"; vazio: botão ligado com 0 pendentes (visto); erro: selo vermelho (código) | menu lateral marca a tela; sem trilha |
| `copilot-retention` | relatório | 24 | 24 | 370 | 10 | dois botões azuis (14d e Recalcular) | quem está usando o copiloto | carregando: texto; vazio: orienta usar Recalcular (visto); erro: alerta sem tentar de novo (código) | menu lateral marca a tela; sem trilha; título é de cartão |
| `search-insights` | relatório | 24 | 24 | 376 | 5 | 4 números; cartão vermelho de buscas sem resultado | o que falta no conteúdo (buscas sem resultado) | carregando: esqueleto; vazio: "Nenhuma busca registrada" (visto); erro com tentar de novo (código) | menu lateral marca a tela; sem trilha |
| `rota admin-roles` | lista por papel com 4 abas | 24 | 24 | — | — | Atribuir Role (azul) | quem tem cada papel | carregando: giro; vazio: frase por papel (código); erro com tentar de novo (código) | página solta, sem menu lateral e sem Voltar |
| `rota admin-rate-limit` | painel com 4 abas | 24 | 24 | — | — | "Bloqueados" vermelho, cartão mais alto | IPs bloqueados agora | carregando: texto; vazio: "Nenhum dado disponível" (código); erro: texto na contagem (código) | página solta, sem menu lateral e sem Voltar |
| `rota admin-auditoria` | lista | 24 | 24 | 413 | 5 | dois títulos seguidos | os registros | carregando: esqueleto; vazio com título e texto (visto); erro com tentar de novo (código) | página solta, sem menu lateral e sem Voltar |
| `rota admin-protecao` | formulário | 24 | 24 | — | — | título repetido | a regra em vigor e o botão salvar | carregando: esqueleto; vazio: "usando o padrão do sistema" (visto); erro com tentar de novo (código) | página solta, sem menu lateral e sem Voltar |
| `rota admin-cache` | relatório | 24 | 24 | 317 | 0 | título de cartão em 24 px | se a limpeza rodou e o tamanho | carregando: texto; vazio: "ainda não registrou" (visto); erro: alerta sem tentar de novo (código) | página solta com Voltar; sem h1 |
| `rota auth` | entrada | 30 | 30 | — | — | ícone azul de 96 px e o nome | campos e-mail/senha e o botão Entrar | erro de campo: visto; conta bloqueada: só no código; carregando: "Entrando..." no código | porta de entrada; link para recuperar senha |
| `rota forgot` | formulário | 24 | 24 | — | — | título "Esqueceu sua senha?" | campo de e-mail | erro de campo: visto; enviado e já conectado: só no código | "Voltar para login" no fim |
| `rota reset` | formulário / aviso | 24 | 24 | — | — | botão azul do cartão | motivo do problema e a saída | link inválido e formulário: vistos; sucesso e segundo fator: só no código | link inválido sem volta ao login |
| `rota verify` | espera | 24 | 24 | — | — | ícone girando de 64 px | a mensagem e, na demora, uma saída | carregando: visto; sucesso e erro: só no código | sem saída enquanto espera |
| `rota 2fa` | formulário | 24 | 24 | — | — | título e campo 000000 | campo do código | sem sessão a rota leva ao login; com sessão falsa em nível 1 a tela do código foi vista (sufixo __verify); erro de código: só no código | "Cancelar" e código de backup |
| `rota callback` | espera | 24 | 24 | — | — | ícone girando de 64 px | mensagem e saída após alguns segundos | carregando: visto; erro após 10 s e sucesso: só no código | sem saída por até 10 s |
| `rota install` | instrução | 24 | 24 | — | — | ícone azul de 80 px | o passo para instalar | aviso de navegador: visto; iPhone, botão Instalar e já instalado: só no código | "Continuar no navegador" no fim |
| `rota notfound` | aviso | 24 | 120 | — | — | "404" de 120 px | "Página não encontrada" e o botão Início | estado único | Voltar e Início: presentes |
| `rota access-denied` | aviso | 20 | 20 | — | — | cadeado e título | o mesmo (adequado) | estado único | Voltar, Ir para o início e Esc |
| `churn` | lista com indicadores | 20 | 24 | 337 | 4.5 | "Contatos em Risco" 24 px e o botão azul | os contatos críticos | carregando: 5 barras no código; vazio: caixa de 400 px sem texto (visto); erro: igual ao vazio | item do menu marcado; sem trilha |
| `ticket-classifier` | lista vazia | 20 | 24 | — | 0 | seis emojis coloridos com zeros | aviso de que a classificação está desligada | vazio: visto (único estado possível hoje); erro: aviso passageiro no código | item do menu marcado |
| `google-calendar` | formulário desligado | 20 | 20 | — | — | aviso amarelo | que o recurso ainda não existe | desconectado: visto; conectado: inalcançável hoje | item do menu "Calendário", título "Google Calendar" |
| `meta-capi` | lista com indicadores | 20 | 20 | 490 | 3.5 | aviso amarelo | eventos recentes | normal, vazio e centenas: vistos; erro: só no código; carregando: sem aviso no código | item do menu marcado; sem trilha |
| `omnichannel` | lista + regras | 18 | 18 | 246 | 5 | aviso técnico de borda branca | canais e se funcionam | normal, vazio, centenas, novo canal e nova regra: vistos; erro: some em silêncio | item do menu "Omnichannel", título "Canais Omnichannel" |
| `public-api` | aviso | 24 | 24 | — | — | escudo vermelho | que a API está suspensa | só "Acesso restrito" foi visto; a tela PublicApiDashboard é inalcançável (falta em navigation.service.ts) | "Voltar ao Chat" |

## Cobertura

### Telas do menu e internas (57 de 57)

| Tela | Arquivo | Código | Aberta em 375, 1366 e 1920 |
|---|---|---|---|
| `achievements` | `src/components/gamification/AchievementsSystem.tsx` | auditado | sim |
| `admin` | `src/components/admin/AdminView.tsx` | auditado | sim |
| `agents` | `src/components/agents/AgentsView.tsx` | auditado | sim |
| `ai-usage` | `src/components/admin/AIUsageDashboard.tsx` | auditado | sim |
| `audit-logs` | `src/components/security/AuditLogDashboard.tsx` | auditado | sim |
| `automations` | `src/components/automations/AutomationsManager.tsx` | auditado | sim |
| `catalog` | `src/components/catalog/ExternalProductManagement.tsx` | auditado | sim |
| `chatbot` | `src/components/chatbot/ChatbotFlowsView.tsx` | auditado | sim |
| `churn` | `src/components/ai/ChurnPredictionDashboard.tsx` | auditado | sim |
| `connections` | `src/components/connections/ConnectionsView.tsx` | auditado | sim |
| `contacts` | `src/components/contacts/ContactsView.tsx` | auditado | sim |
| `copilot-retention` | `src/pages/admin/CopilotRetentionPage.tsx` | auditado | sim |
| `crm360` | `src/components/crm360/CRM360ExplorerView.tsx` | auditado | sim |
| `dashboard` | `src/components/dashboard/DashboardView.tsx` | auditado | sim |
| `diagnostics` | `src/components/diagnostics/DiagnosticsView.tsx` | auditado | sim |
| `docs` | `src/components/docs/SystemFeaturesView.tsx` | auditado | sim |
| `email-chat` | `src/components/email/EmailChatInbox.tsx` | auditado | sim |
| `evolution-monitor` | `src/components/monitoring/EvolutionMonitoringDashboard.tsx` | auditado | sim |
| `gmail` | `src/components/gmail/GmailInboxView.tsx` | auditado | sim |
| `gmail-webhook` | `src/components/admin/GmailWebhookMonitor.tsx` | auditado | sim |
| `google-calendar` | `src/components/integrations/GoogleCalendarIntegration.tsx` | auditado | sim |
| `groups` | `src/components/groups/GroupsView.tsx` | auditado | sim |
| `inbox` | `src/components/inbox/RealtimeInboxView.tsx` | auditado | sim |
| `integrations` | `src/components/integrations/IntegrationsHub.tsx` | auditado | sim |
| `knowledge` | `src/components/knowledge/KnowledgeBaseView.tsx` | auditado | sim |
| `media-migration` | `src/components/admin/MediaMigrationTool.tsx` | auditado | sim |
| `meta-capi` | `src/components/meta-capi/MetaCAPIView.tsx` | auditado | sim |
| `multiplix` | `src/components/multiplix/MultiplixView.tsx` | auditado | sim |
| `nps` | `src/components/nps/NPSDashboard.tsx` | auditado | sim |
| `omni-inbox` | `src/components/omnichannel/OmnichannelInbox.tsx` | auditado | sim |
| `omnichannel` | `src/components/omnichannel/OmnichannelManager.tsx` | auditado | sim |
| `operacao` | `src/components/operacao/OperacaoView.tsx` | auditado | sim |
| `performance` | `src/components/performance/PerformanceMonitor.tsx` | auditado | sim |
| `privacy` | `src/components/compliance/LGPDComplianceView.tsx` | auditado | sim |
| `public-api` | `src/components/admin/PublicApiDashboard.tsx` | auditado | não: suspensa para todos os papéis |
| `queues` | `src/components/queues/QueuesView.tsx` | auditado | sim |
| `reports` | `src/components/reports/AdvancedReportsView.tsx` | auditado | sim |
| `schedule` | `src/components/schedule/ScheduleCalendarView.tsx` | auditado | sim |
| `search-insights` | `src/components/admin/SearchInsightsView.tsx` | auditado | sim |
| `security` | `src/components/security/SecurityView.tsx` | auditado | sim |
| `sentiment` | `src/components/dashboard/SentimentAlertsDashboard.tsx` | auditado | sim |
| `settings` | `src/components/settings/SettingsView.tsx` | auditado | sim |
| `sla` | `src/components/queues/SLADashboard.tsx` | auditado | sim |
| `supervisao` | `src/components/admin/SupervisaoView.tsx` | auditado | sim |
| `talkx` | `src/components/talkx/TalkXView.tsx` | auditado | sim |
| `talkx-kit` | `src/components/talkx/__dev__/TalkXKit.tsx` | auditado | não: peça interna de desenvolvimento, fora do menu |
| `tasks` | `src/vendor/promo-tarefas/components/tasks/TasksModule.tsx` | auditado | sim |
| `team-chat` | `src/components/team-chat/TeamChatView.tsx` | auditado | sim |
| `telemetry` | `src/pages/AdminTelemetriaPage.tsx` | auditado | sim |
| `themes` | `src/components/settings/ThemeCustomizer.tsx` | auditado | sim |
| `ticket-classifier` | `src/components/ai/AutoTicketClassifier.tsx` | auditado | sim |
| `transcriptions` | `src/components/transcriptions/TranscriptionsHistoryView.tsx` | auditado | sim |
| `voip` | `src/components/calls/TelefoniaView.tsx` | auditado | sim |
| `wa-flows` | `src/components/whatsapp-flows/WhatsAppFlowsBuilder.tsx` | auditado | sim |
| `wa-templates` | `src/components/catalog/WhatsAppTemplatesManager.tsx` | auditado | sim |
| `wallet` | `src/components/wallet/ClientWalletView.tsx` | auditado | sim |
| `warroom` | `src/components/dashboard/WarRoomDashboard.tsx` | auditado | sim |

Abertas: 55 de 57.

### Endereços próprios (21 de 21)

| Endereço | Arquivo | Código | Aberto em 375, 1366 e 1920 |
|---|---|---|---|
| `*` | `src/pages/NotFound.tsx` | auditado | sim |
| `/` | `src/pages/Index.tsx` | auditado | sim: é a moldura das telas do menu |
| `/2fa` | `src/pages/TwoFactorAuth.tsx` | auditado | sim |
| `/access-denied` | `src/pages/AccessDenied.tsx` | auditado | sim |
| `/admin/auditoria-contatos` | `src/pages/admin/ContactAuditPage.tsx` | auditado | sim |
| `/admin/cache-previas` | `src/pages/admin/LinkPreviewCachePage.tsx` | auditado | sim |
| `/admin/protecao-contatos` | `src/pages/admin/ContactProtectionPage.tsx` | auditado | sim |
| `/admin/rate-limit` | `src/pages/admin/RateLimitDashboard.tsx` | auditado | sim |
| `/admin/roles` | `src/pages/admin/RolesPage.tsx` | auditado | sim |
| `/auth` | `src/pages/Auth.tsx` | auditado | sim |
| `/auth/callback` | `src/pages/SSOCallback.tsx` | auditado | sim |
| `/chat-popup/:contactId` | `src/pages/ChatPopup.tsx` | auditado | sim |
| `/forgot-password` | `src/pages/ForgotPassword.tsx` | auditado | sim |
| `/install` | `src/pages/Install.tsx` | auditado | sim |
| `/multiplix` | — | auditado | redireciona para a tela `multiplix` |
| `/queue/:id` | `src/pages/QueueDetails.tsx` | auditado | sim |
| `/queues/comparison` | `src/pages/QueuesComparison.tsx` | auditado | sim |
| `/reset-password` | `src/pages/ResetPassword.tsx` | auditado | sim |
| `/sla` | `src/pages/SLADashboard.tsx` | auditado | sim |
| `/sla/history` | `src/pages/SLAHistory.tsx` | auditado | sim |
| `/verify-email` | `src/pages/VerifyEmail.tsx` | auditado | sim |

### Componentes compartilhados (132 de 132)

Leitura do código de cada arquivo. "Usos" conta os arquivos que importam o componente.

| Componente | Usos | Altura | Canto | Principal desvio | Etapa |
|---|---|---|---|---|---|
| `ui/EmptyState.tsx` | 2 | py-16; bloco do ícone 80 px; ícone 36 px | 2xl (22 px hoje) | Um dos vários estados vazios paralelos; ícone de 36 px em bloco de 80 px, animação sem fim (padrão: ícone 24 px e uma frase) | E083 |
| `ui/GenericEmptyState.tsx` | 4 | bloco do ícone 64 px; ícone 32 px; Button sm 36 px | 2xl (22 px hoje) | Casca marcada como obsoleta que duplica o estado vazio oficial | E083 |
| `ui/SkeletonList.tsx` | 0 | linhas com p-3, altura conforme o conteúdo | xl (18 px hoje) | ÓRFÃO: ninguém importa; repete o SkeletonList que já existe em ui/skeleton.tsx | backlog |
| `ui/VolumeDial.tsx` | 1 | disco de 96 px | full | Brilho (shadow-glow-primary) no botão giratório e desabilitado em 60% (padrão 50%) | backlog |
| `ui/VolumeSliderPopoverContent.tsx` | 2 | 3 botões de 32 px escritos à mão sobre size icon (o dono pediu este controle) | full | 32 px digitado na classe em vez de size icon-sm; letra text-3xs (10 px) | E069, E051 |
| `ui/VolumeTriggerButton.tsx` | 2 | definida por quem usa (className) | definido por quem usa | Sem hover próprio; foco com ring primary/50 sem afastamento; desabilitado só em aria-disabled, sem mudança visual; contador text-3xs | E051 |
| `ui/accessible-toast.tsx` | 1 | aviso p-4; fechar com cerca de 24 px (p-1) | xl (18 px hoje) | Terceiro sistema de aviso, no canto inferior direito e com z-[9999] (padrão: só sonner) | E008 |
| `ui/accordion.tsx` | 4 | gatilho py-4, cerca de 56 px | sem raio | Sem estilo de desabilitado; transition-all e hover só por sublinhado | backlog |
| `ui/alert-dialog.tsx` | 65 | largura 512 px; p-6; sem altura máxima | lg no sm+ (14 px hoje) | Fundo e canto diferentes do Dialog, sem altura máxima; ação de confirmar sem estado de carregando | E080 |
| `ui/alert.tsx` | 19 | p-4, altura conforme o texto | lg (14 px hoje) | Só tem as variantes padrão e destrutiva; o aviso amarelo é refeito à mão nas telas (sem etapa) | backlog |
| `ui/avatar.tsx` | 58 | 24, 32, 40, 48, 64 e 80 px | full | Tamanho xs usa letra de 10 px (text-3xs); pulso de online sem fim | E051, E135 |
| `ui/badge.tsx` | 257 | sem altura fixa: py-0.5 com text-xs (cerca de 22 px) | full | Sem os dois tamanhos do padrão (20 e 24 px); canto redondo em vez de 4 px; hover em peça que não é clicável | E079, backlog |
| `ui/breadcrumb.tsx` | 1 | texto 14 px; reticências 36 px | sem raio | aria-label "breadcrumb" em inglês (sem etapa) | backlog |
| `ui/button.tsx` | 480 | 40, 36 (sm), 44 (lg), 48 (xl), icon 40, icon-sm 32, icon-lg 48 | lg 14 px; sm e lg em md 12 px | Faltam xs (32) e icon-xs (24); brilho e faixa animada no hover, transition-all de 300 ms, 12 variantes; ícone preso em 16 px | E069, E071, E072 |
| `ui/calendar.tsx` | 8 | dia 36 px; setas do mês 28 px | md (12 px hoje) | Setas de 28 px (tamanho que o padrão extingue) e com 50% de opacidade em repouso | backlog |
| `ui/card.tsx` | 232 | respiro 24 px no cabeçalho e corpo, padrão "none" no próprio Card | 2xl (22 px hoje) | CardTitle de 24 px (padrão 16); respiro fixo sem versão compacta; Card "interactive" sem foco nem pressionado | E075, E076, E054 |
| `ui/chart.tsx` | 1 | dica com px-2.5 py-1.5 | lg e token-xs | Usa a segunda escala de raios (rounded-token-xs), shadow-xl e número sem pt-BR | E054, E055, E139 |
| `ui/checkbox.tsx` | 30 | 16 px (44 no toque) | sm: vale 10 px hoje, caixa sai redonda (padrão 4) | Canto de 10 px numa caixa de 16 px; sem estado de erro nem hover | E073, E054 |
| `ui/collapsible.tsx` | 5 | não se aplica (reexporta o Radix) | não se aplica | conforme | — |
| `ui/command-palette-data.tsx` | 4 | não se aplica (dados da busca) | não se aplica | Busca não aceita texto sem acento; rótulos "Inbox" e "caixa de entrada" em vez de Chat | E133, E144 |
| `ui/command-palette.tsx` | 2 | largura 672 px por classe; campo py-4; itens com cerca de 40 px; lista até 400 px | lg nos itens, md no limpar | Resultado fora de ordem e falha da busca vira lista vazia; largura à mão em vez de size; dica de tecla em 10 px | E133, E081, E051 |
| `ui/command.tsx` | 4 | campo 44 px; item cerca de 36 px; lista até 300 px | md na caixa, lg no item, 2xl no diálogo | Campo com 14 px no celular (padrão 16); shadow-2xl no diálogo; mr-2 no ícone | E142, E055 |
| `ui/context-menu.tsx` | 1 | item cerca de 32 px | md na caixa, sm no item | Canto e sombra diferentes do DropdownMenu, que faz o mesmo papel | E054, backlog |
| `ui/contextual-empty-states.tsx` | 1 | não se aplica (só reexporta) | não se aplica | Porta de entrada de um estado vazio paralelo | E083 |
| `ui/dialog.tsx` | 109 | largura 384, 512, 672, 896 ou 95vw; altura até 100dvh menos 32 px; fechar 24 px | 2xl no sm+ (22 px hoje) | Conteúdo pode passar da largura e não há margem lateral no celular; shadow-2xl e fundo diferente das outras janelas | E004, E080, E081 |
| `ui/drawer.tsx` | 2 | altura conforme o conteúdo, sem máximo | topo 10 px escrito à mão | Fundo e canto diferentes de Dialog e Sheet; sem altura máxima | E080, backlog |
| `ui/dropdown-menu.tsx` | 42 | item cerca de 32 px; sem altura máxima | xl na caixa (18 px), sm no item | Caixa com 18 px (padrão 12) e item com 10; menu longo corta sem rolagem | E054, backlog |
| `ui/emoji-picker.tsx` | 1 | gatilho 36 px à mão; painel 340 px; emoji 32 px; busca 32 px | md e full | Busca com 12 px no celular; X de limpar com 12 px de área; títulos em 10 px | E142, E136, E051 |
| `ui/empty-state-illustration-art.tsx` | 1 | ilustração SVG | não se aplica | Ilustração que o padrão troca por ícone de 24 px; tem classe de cor sem CSS | E083, E015 |
| `ui/empty-state-illustrations.tsx` | 2 | ilustração SVG | não se aplica | Mapa das ilustrações que o padrão troca por ícone de 24 px | E083 |
| `ui/empty-state.tsx` | 12 | 3 tamanhos; título até 20 px | 2xl no ícone | É o que fica como oficial, mas usa ilustração, gradiente, sombra e seta extra no botão | E083 |
| `ui/empty-states.tsx` | 0 | título de 20 a 24 px | 2xl | ÓRFÃO: ninguém importa; mais uma cópia do estado vazio | E083 |
| `ui/empty-states/ContextualEmptyState.tsx` | 1 | bloco do ícone 96 px | 3xl (26 px hoje) | Cópia do estado vazio, com anéis animados sem fim e sem respeitar movimento reduzido | E083, E135 |
| `ui/empty-states/ConvenienceExports.tsx` | 1 | não se aplica (atalhos) | não se aplica | Atalhos do estado vazio paralelo | E083 |
| `ui/empty-states/contextConfigs.tsx` | 1 | não se aplica (textos) | não se aplica | Textos com "agente", "Inbox" e "email"; faz parte do estado vazio paralelo | E083, E144 |
| `ui/error-boundary-retry.tsx` | 1 | bloco 64 px; ícone 32 px; Button sm 36 px | 2xl (22 px hoje) | Mostra a mensagem técnica crua (error.message) ao usuário | E128 |
| `ui/form.tsx` | 0 | espaço de 8 px entre rótulo e campo | não se aplica | ÓRFÃO: ninguém importa; os formulários não usam este invólucro | backlog |
| `ui/icon-button.tsx` | 1 | 32, 40, 48 e 56 px | lg (14 px hoje) | Segundo botão de ícone, paralelo ao Button (56 px não existe na escala), brilho no hover; só 1 arquivo usa | E061, E071, backlog |
| `ui/info-origin-badge.tsx` | 2 | cerca de 18 px | full (herda do Badge) | Botão vestido de etiqueta com letra de 10 px e menos de 24 px de altura | E051, E079 |
| `ui/input.tsx` | 201 | 40; sm 36; lg 48 | xl (18 px hoje; padrão 12) | Canto, borda e foco diferentes de Select e Textarea; erro só pela prop error, não reage a aria-invalid | E072, E073, E061 |
| `ui/label.tsx` | 132 | texto 14 px | não se aplica | Desabilitado em 70% (padrão 50%) | backlog |
| `ui/liquid-metal-button.tsx` | 2 | 46 px; compacto 38 px | full | Alturas fora da escala, letra text-2xs em peso 900 e desabilitado em 60%; é o botão de marca Talk Me | E051 |
| `ui/message-reactions.tsx` | 3 | reação cerca de 22 px; adicionar 20 px (44 no toque); tira rápida 28 px; painel 32 px | full e padrão 4 px | Botões de 20 e 28 px; tira rápida sem alvo de 44 px no toque (sem etapa); foco sem afastamento | E136 |
| `ui/micro-interactions.tsx` | 1 | não se aplica (só reexporta) | não se aplica | Só RippleButton é usado (tela de login); o resto do pacote está sem uso | backlog |
| `ui/micro-interactions/buttons.tsx` | 1 | definida por quem usa | lg | Brilho e efeito magnético em botão; uma das peças é div clicável sem teclado | E130 |
| `ui/micro-interactions/feedback.tsx` | 0 | definida por quem usa | full e lg | ÓRFÃO: ninguém usa seus símbolos; animação sem fim e classe de cor sem CSS | E015 |
| `ui/micro-interactions/skeletons.tsx` | 0 | definida por quem usa | md | ÓRFÃO: ninguém usa seus símbolos; repete ui/skeleton.tsx | backlog |
| `ui/mobile-components.tsx` | 1 | barra inferior 60 px | full no selo | Fundo bg-card/98 não gera CSS e a barra fica transparente; selo com 9 px e rótulo com 10 px | E011, E005, E066 |
| `ui/motion.tsx` | 23 | não se aplica (só reexporta) | não se aplica | Porta de entrada das animações; ver motion/components | backlog |
| `ui/motion/components.tsx` | 3 | definida por quem usa | xl no MotionCard | Durações de até 1 s (padrão até 250), brilho no hover e segundo MotionButton | backlog |
| `ui/motion/effects.tsx` | 0 | definida por quem usa | não se aplica | ÓRFÃO: ninguém usa seus símbolos; contador formata número sem pt-BR | E139 |
| `ui/motion/variants.ts` | 2 | não se aplica (dados de animação) | não se aplica | Durações escritas à mão, fora de 150, 200 e 250 ms | backlog |
| `ui/offline-indicator.tsx` | 1 | faixa py-2; botão cerca de 20 px | padrão 4 px no botão | Faixa fixa no topo que cobre o cabeçalho; botão "tentar" abaixo de 24 px | E009 |
| `ui/phone-input.tsx` | 1 | a do Input (40) | a do Input | Não aceita id nem erro; exemplo no formato internacional, diferente de (11) 98765-4321 | E073, E140 |
| `ui/popover.tsx` | 48 | largura 288 px; p-4 | xl (18 px hoje; menu do padrão 12) | Canto maior que o do padrão para menu e z-50 fora da escala nomeada | E054, E056 |
| `ui/progress.tsx` | 28 | 16 px | full | Trilho azul (bg-secondary) parece preenchido; transition-all | E082 |
| `ui/quick-peek.tsx` | 1 | largura 288 px | xl (18 px hoje) | Título "Preview" em inglês (sem etapa) e shadow-xl; só aparece no mouse | E055 |
| `ui/radio-group.tsx` | 2 | 16 px (44 no toque) | full | Sem estado de erro nem hover | E073 |
| `ui/route-loading-bar.tsx` | 1 | 2 px | sem raio | z-[100] solto e brilho sem fim | E056 |
| `ui/scroll-area.tsx` | 77 | 100% do pai; barra 10 px | full na barra | Conteúdo não respeita a largura nem a altura máxima da caixa | E001 |
| `ui/scroll-to-top.tsx` | 1 | 40 px | full | Mais um botão flutuante no canto inferior direito; sem alvo de 44 px no toque | backlog |
| `ui/section-error-boundary.tsx` | 10 | p-6; Button sm 36 px | lg (14 px hoje) | Mostra a mensagem técnica crua (error.message) | E128 |
| `ui/select.tsx` | 127 | 40; sem tamanho sm; lista até 384 px | md (12 px) | Canto e foco diferentes do Input (usa focus: em vez de focus-visible); texto escolhido corta; 14 px no celular | E072, E073, E074 |
| `ui/separator.tsx` | 14 | 1 px | não se aplica | conforme | — |
| `ui/sheet.tsx` | 17 | 75% da tela no celular, 384 px no sm+; fechar 16 px | sem raio; sm no fechar | Sem prop size, por isso cada tela fixa a largura; fundo diferente do Dialog; abre em 500 ms | E081, E080 |
| `ui/skeleton.tsx` | 98 | definida por quem usa; atalho de botão 32, 40 e 44 px | md (12 px) | Canto dos blocos não acompanha o do cartão (16) | E054 |
| `ui/skip-link.tsx` | 1 | px-4 py-3, só com foco | xl (18 px hoje) | z-[9999] solto, shadow-2xl, 300 ms; há outro "Pular para o conteúdo" em layout/A11yBoilerplate | E056, E055 |
| `ui/slider.tsx` | 11 | trilho 8 px; botão 20 px | full | Sem hover e sem alvo de 44 px no toque | E073, backlog |
| `ui/sonner.tsx` | 1 | aviso conforme o texto | xl (18 px hoje) | bg-card/98 não gera CSS, letra de 13 px e sombra escrita à mão; é o sistema que fica | E008, E015 |
| `ui/sparkline.tsx` | 1 | 24 px (padrão), largura 80 | não se aplica | Desenho animado de 500 e 800 ms (padrão até 250) | backlog |
| `ui/step-progress.tsx` | 1 | círculo 24 px | full | Número com 10 px e rótulo com 11 px; texto apagado a 40% | E051, E116 |
| `ui/supabase-connectivity-banner.tsx` | 1 | faixa py-2; botão cerca de 20 px | padrão 4 px no botão | Faixa fixa em z-50 no topo, sobre cabeçalho e outras faixas | E009 |
| `ui/switch.tsx` | 67 | 24 x 44 px | full | Trilho desligado com pouco contraste; sem hover | E061, E073 |
| `ui/table.tsx` | 24 | cabeçalho 48 px; célula p-4 (linha cerca de 52 px) | não se aplica | Cabeçalho de 48 e respiro de 16 px (padrão 40, 44 e 12) | E077 |
| `ui/tabs.tsx` | 43 | barra 40 px; aba cerca de 32 px | xl na barra (18), sm na aba (10) | Canto da aba (10 px) não acompanha o da barra (padrão 12); sem hover; nome cortado sem dica | E054, E073, backlog |
| `ui/textarea.tsx` | 52 | mínimo 80 px | md (12 px) | Borda e foco diferentes do Input; sem erro; 14 px no celular | E072, E073, E142 |
| `ui/toast.tsx` | 3 | aviso p-6; ação 32 px; fechar 24 px | md (12 px) | Segundo sistema de aviso (Radix), ainda montado no App ao lado do sonner | E008 |
| `ui/toaster.tsx` | 1 | não se aplica (hospeda os avisos) | não se aplica | Hospeda o segundo sistema de aviso, montado em src/App.tsx | E008 |
| `ui/toggle-group.tsx` | 10 | 40, 36 ou 44 px (do Toggle) | md (12 px) | Mesmos desvios do Toggle | E061 |
| `ui/toggle.tsx` | 2 | 40; sm 36; lg 44 | md (12 px) | Borda do outline com pouco contraste; sem estado pressionado | E061 |
| `ui/tooltip.tsx` | 101 | px-3 py-1.5, cerca de 32 px | xl (18 px hoje) | shadow-lg (padrão md), variante com brilho, tecla em 10 px e z-50 solto | E051, E056, backlog |
| `ui/use-toast.ts` | 0 | não se aplica (reexporta) | não se aplica | ÓRFÃO: ninguém importa; todos vão direto a @/hooks/ui/use-toast | E008 |
| `ui/visually-hidden.tsx` | 1 | não se aplica (só leitor de tela) | não se aplica | conforme | — |
| `layout/A11yBoilerplate.tsx` | 1 | link px-4 py-2, só com foco | lg (14 px hoje) | Segundo "Pular para o conteúdo" da página (o outro é ui/skip-link) | backlog |
| `layout/AppShell.tsx` | 1 | reserva 48 px no topo e 56 px embaixo no celular | não se aplica | Reserva 56 px para uma barra de 61 px mais a área segura do iPhone | E005, E010 |
| `layout/MediaVolumeToggle.tsx` | 1 | 36 px | a do MediaVolumeControl | 36 px digitado à mão para caber na barra; estados vêm de inbox/MediaVolumeControl (fora desta auditoria) | backlog |
| `layout/PageHeader.tsx` | 13 | título 20 px (card) ou 38 px (plain); voltar 32 px à mão | a do Button | Dois tamanhos de título, 20 e 38 px (padrão 24) | E063, backlog |
| `layout/PageTemplate.tsx` | 1 | título 18 px no celular e 20 no desktop; ícone 40 px | xl no ícone (18 px hoje) | Título abaixo dos 24 px do padrão; entrada de 300 ms | E063, backlog |
| `layout/ProfileMenuContent.tsx` | 1 | item cerca de 28 px | md (12 px) | Itens com cerca de 28 px e letra de 12 px, diferentes do DropdownMenu | backlog |
| `layout/RoleBadge.tsx` | 1 | a do Badge | full | Papel aparece como "Agente" (vocabulário do padrão: Atendente); arquivo não citado nos achados sobre troca de palavras | E144 |
| `layout/Sidebar.tsx` | 3 | largura 256 ou 64 px; logo 44; recolher 28; controles 36; expandir 38; busca 44 | xl, lg, md e full | Letras de 9 px; botões de 28 e 38 px fora da escala; não mostra que há mais grupos abaixo | E066, E132 |
| `layout/SidebarBackButton.tsx` | 1 | 28 px aberto (44 no toque); 38 px recolhido | md ou full | 28 e 38 px fora da escala; foco com primary/50 sem afastamento | backlog |
| `layout/SidebarNavGroup.tsx` | 1 | 40 px aberto; 30 px recolhido | lg (14 px hoje) | Ícone de 11 px recolhido e 24 px aberto; seta de 8 px | E132 |
| `layout/SidebarNavItem.tsx` | 4 | 44 px aberto; 38 px recolhido; favorito 20 px | xl ou full | Selo com 9 px, estrela de 20 px (mínimo 24) e deslocamento no hover | E132, E066, E136 |
| `layout/SidebarUserPill.tsx` | 1 | cerca de 40 px aberto; 36 px recolhido | lg (14 px hoje) | Papel com 9 px; foco com primary/50 sem afastamento | E066 |
| `layout/ViewContainer.tsx` | 1 | 100% da área; margem pela variável de layout | não se aplica | Margem única em vez de 16, 24 e 32 px por largura | E053, E002 |
| `layout/ViewLoadingFallback.tsx` | 2 | blocos de 36 e 40 px | 2xl e xl | Esqueleto genérico com cantos de 22 e 18 px (padrão 16 e 12) | E054 |
| `layout/VoiceActionBridge.tsx` | 1 | não se aplica (liga o botão ao painel de voz) | não se aplica | Monta o botão flutuante de voz em todas as telas do desktop | E007 |
| `layout/VoiceCopilotFAB.tsx` | 1 | 56 px | full | Flutua sobre o conteúdo, com gradiente, sombra e aumento no hover | E007 |
| `layout/ZenModeToggle.tsx` | 2 | 32 px | full | No Teams fica por cima de "Ver detalhes" e "Mais ações"; sem alvo de 44 px no toque | E030 |
| `layout/sidebarNavConfig.ts` | 4 | não se aplica (dados do menu) | não se aplica | conforme | — |
| `mobile/MiniChatPiP.tsx` | 1 | fechar 24 px; enviar e campo 32 px (Button cresce a 44 no toque) | 2xl e full | Campo com 12 px no celular (padrão 16) e sem rótulo; 24 e 32 px digitados à mão | E142, E137, E069 |
| `mobile/MobileDrawerMenu.tsx` | 1 | largura 80% até 300 px; item cerca de 40 px; busca 36 px | xl (18 px hoje) | z-[100] e z-[101] soltos; títulos com 10 px; item com 40 px no toque (padrão 44) | E056, E145, E051 |
| `mobile/MobileFAB.tsx` | 1 | botão 56 px; ações 44 px | full | Fica por cima do Enviar e do Continuar; botões de ação só com ícone, sem nome acessível | E006 |
| `mobile/MobileHeader.tsx` | 1 | barra 48 px; botões 44 px; avatar 28 px | xl (18 px hoje) | Selo e iniciais com 9 px | E066 |
| `mobile/MobilePullToRefresh.tsx` | 1 | até 48 px atualizando | não se aplica | conforme | — |
| `mobile/MobileShell.tsx` | 1 | não se aplica (monta as peças do celular) | não se aplica | Aba chamada "Equipe" e "Email" (padrão Teams e E-mail); decide onde o botão flutuante aparece | E144, E006 |
| `mobile/NotificationsPanel.tsx` | 1 | largura 380 px no md+; altura até 70vh; botões 28 px | 2xl (22 px hoje) | z-[90] e z-[91] soltos; não mostra carregando nem erro; botões de 28 px à mão | E056, E080 |
| `mobile/SwipeableMessage.tsx` | 1 | ícones de gesto 32 px | full | conforme | — |
| `mobile/VoiceDictationButton.tsx` | 2 | 32 px à mão (44 no toque) | full | Pulso sem fim no microfone sem respeitar movimento reduzido; 32 px digitado em vez de icon-sm | E135 |
| `shared/ConversationEmptyState.tsx` | 4 | selo 64 px dentro de área de 112; ícone 28 px | 2xl (22 px hoje) | Ícone de 28 px com selo giratório e pontos (padrão 24 px e simples) | E083 |
| `talkx/kit/ActiveCampaignIndicator.tsx` | 1 | 36 px | lg (14 px hoje) | Duas linhas com 11 px; foco próprio (talkx-glow-ring) diferente do padrão | E051 |
| `talkx/kit/ServiceStatusSheet.tsx` | 2 | largura 340 px à mão | lg nos ícones | Largura fora de 320, 384 e 448; título com 15 px; cores cruas emerald e amber | E081, E067, E115 |
| `talkx/kit/cells.tsx` | 1 | miniatura 40 px; barra 6 px | xl e full | Letra de 12 e 11 px em célula (padrão 14) | E051 |
| `talkx/kit/constants.ts` | 32 | não se aplica (textos e cores) | não se aplica | conforme | — |
| `talkx/kit/dialogPresets.ts` | 3 | não se aplica (textos) | não se aplica | Título e subtítulo repetem a mesma frase em Maiúsculas De Título (sem etapa) | backlog |
| `talkx/kit/dialogs.tsx` | 12 | largura 448 px; botões 36 px; fechar 28 px | lg (14 px hoje) | Letras de 13 px, largura à mão, fechar de 28 px, desabilitado em 70% e caixa de marcar do navegador (sem etapa) | E067, E081, E142 |
| `talkx/kit/filters.tsx` | 6 | 36 px em tudo; chips cerca de 18 px | lg e full | Busca com 12 px no celular; parte dos botões sem hover; desabilitado em 40%; chips com 10 px | E142, E137, E051 |
| `talkx/kit/forcedState.ts` | 2 | não se aplica (só desenvolvimento) | não se aplica | conforme | — |
| `talkx/kit/format.ts` | 58 | não se aplica (formatação) | não se aplica | Outro conjunto de formatadores ao lado dos do sistema | E139 |
| `talkx/kit/insight.tsx` | 4 | p-4; links de texto | lg (14 px hoje) | Cores cruas red, amber e blue; contorno branco no tema escuro; erro da IA mostra a mensagem crua (sem etapa) | E115, E003 |
| `talkx/kit/kpi.tsx` | 14 | 96 px; compacto 72 px | xl (18 px hoje) | Brilho e borda no hover em cartão que não é clicável; rótulos de 10 e 11 px | E051 |
| `talkx/kit/periods.ts` | 3 | não se aplica (dados) | não se aplica | conforme | — |
| `talkx/kit/personalize.ts` | 7 | não se aplica (texto da prévia) | não se aplica | conforme | — |
| `talkx/kit/placeholders.ts` | 3 | não se aplica (leitura de variáveis) | não se aplica | conforme | — |
| `talkx/kit/preview.tsx` | 3 | não se aplica (só reexporta) | não se aplica | conforme | — |
| `talkx/kit/primitives.tsx` | 47 | título 30 px; botões 32, 36 e 44; alternador 36 | 2xl, xl e lg | Título de módulo com 30 px (padrão 24); fundos /8 e /12 sem CSS; botão próprio paralelo ao Button (sem etapa) | E064, E015, E067 |
| `talkx/kit/rail.tsx` | 31 | ação cerca de 58 px; recente cerca de 44 px | 2xl, xl e lg | Títulos de 15 px; fundo bg-success/8 sem CSS | E067, E015 |
| `talkx/kit/states.tsx` | 38 | bloco 64 px (44 compacto); botões 36 px | 2xl (22 px hoje) | Estado vazio próprio em vez do oficial; o erro mostra detalhe técnico e tem botão "Copiar" (ver alerta) | E083, E067 |
| `talkx/kit/table.tsx` | 9 | linha 60 px; paginação e menu 32 px; caixa 14 px | lg (14 px hoje) | Linha de 60 px e cabeçalho de 11 px (padrão 44 e 12); caixa do navegador (sem etapa); bg-primary/8 sem CSS | E015 |
| `talkx/kit/useFilterState.ts` | 2 | não se aplica (guarda filtros) | não se aplica | conforme | — |
| `talkx/kit/useTalkXConfirm.tsx` | 1 | a do TalkXConfirmDialog | a do TalkXConfirmDialog | conforme | — |

## Fora de escopo

Problemas de regra, dado ou integração encontrados no caminho. Não viraram etapa.

| Problema | Onde | Como foi visto |
|---|---|---|
| Horário de atendimento: a tela só aceita "HH:MM", mas a coluna é TIME e volta "HH:MM:SS"; mostra 09:00 às 18:00 e, ao salvar, grava esses horários por cima dos reais | src/components/settings/ScheduleSettings.tsx:30 (padrão) e :34; tela vista só com dados simulados; valores do banco real não consultados | código |
| Gmail: a lixeira da conversa apaga só a última mensagem, sem confirmação | src/components/gmail/EmailThreadView.tsx:247 | código |
| Aba IA da conversa quebra com o RADAR aberto: os dois assinam o mesmo canal em tempo real | src/hooks/copilot/useLiveSuggestions.ts:121, usado em src/components/inbox/tabs/AiTab.tsx:63 e src/components/inbox/copilot/RadarLive.tsx:37; a quebra foi vista só na simulação | simulado |
| CSAT automático e Chatbot L1: se a leitura da configuração falha, o Salvar cria uma linha nova em vez de atualizar | src/components/settings/CSATAutoConfig.tsx:32 (erro descartado) e :78; src/components/settings/ChatbotL1Config.tsx:85; duplicatas no banco não consultadas | código |
| Teams: o painel de Arquivos lista arquivos de todas as conversas da pessoa, mas o texto diz "nesta conversa" | src/components/team-chat/TeamChatPanel.tsx:171 (sem a conversa), src/components/team-chat/TeamFilesPanel.tsx:153, src/hooks/team-chat/useTeamFiles.ts:12 | código |
| Contatos: arrastar no Pipeline muda o tipo do cadastro, embora a tela diga "etapa comercial" | src/components/contacts/ContactKanbanView.tsx:123 e :181 | código |
| Contatos: importar pela busca avançada do CRM grava todo contato como "cliente" | src/components/contacts/ContactCRMDialog.tsx:47 | código |
| Contatos: ordenar a tabela ordena só a página carregada | src/components/contacts/ContactsTable.tsx:116 | código |
| Contatos: "Gerenciar etiquetas" não faz nada | src/components/contacts/ContactsTable.tsx:327 | código |
| Contatos: Pipeline e Mapa mostram totais de até 500 contatos, não da base inteira | src/hooks/crm/useContactsSearch.ts:20 | código |
| Fila: Online e Offline vêm de cadastro ativo, não de presença | src/pages/QueueDetails.tsx:141 | código |
| SLA: "Taxa de SLA Geral" é o mesmo número da Primeira Resposta; a resolução não entra na conta | src/hooks/sla/useSLAMetrics.ts:126; src/components/queues/SLAMetricCards.tsx:62 e :88 | código |
| Supervisão > Envio e Operação contam "Entregues" de formas diferentes (2.844 contra 1.480 entregues e 1.364 lidas) | visto só com dados simulados; números da simulação | simulado |
| Configurações globais: 4 chaves são gravadas, mas nenhuma rotina as aplica | src/components/settings/GlobalSettingsSection.tsx:77 (a própria tela avisa) | código |
| Configurações globais: "Reabertura automática" salva e avisa a cada tecla | src/components/settings/GlobalSettingsSection.tsx:115 | código |
| Dashboard: Mapa de Calor mostra "Horário nobre 10h - 16h" e "Melhor dia" fixos no código, não medidos | src/components/dashboard/ConversationHeatmap.tsx:303 e :309 | código |
| Dashboard: o sino "Notificações" abre a busca geral | src/components/dashboard/overview/DashboardTopBar.tsx:27 | código |
| Dashboard: evento de conversa sem tradução aparece com o código do banco | src/hooks/dashboard/useRecentConversationEvents.ts:32; tipos de evento do banco real não consultados | código |
| Dashboard: os números de sentimento saem de duas fontes (análises e alertas) e podem divergir | src/components/dashboard/useSentimentData.ts:188 a :200 | código |
| War Room: clicar na fila não faz nada, porque a tela é aberta sem a ação | src/components/dashboard/WarRoomDashboard.tsx:151; src/pages/ViewRouter.tsx:164 | código |
| Telefonia: a lista não atualiza depois de salvar a anotação (chave de cache diferente) | src/components/calls/TelefoniaView.tsx:216 contra src/hooks/calls/useMyCalls.ts:46 | código |
| Telefonia: "Ouvir gravação" não tem ação; só aparece quando houver gravação disponível | src/components/calls/CallHistoryTable.tsx:135 | código |
| Catálogo: "Selecionar" marca a página inteira, mas o envio aceita no máximo 10 produtos | src/components/catalog/ExternalProductCatalog.tsx:354; src/components/catalog/CatalogBulkBar.tsx:19 | código |
| Catálogo: a variação do mês compara o último mês da série com o anterior; no mês em curso, compara parcial com completo | src/components/catalog/CatalogRail.tsx:185 | código |
| Gmail: o número ao lado das pastas é o total de mensagens, não o de não lidas | src/components/gmail/GmailInboxView.tsx:104 | código |
| Gmail Webhook: o ponto de sincronização (historyId) nunca aparece, porque a tela o zera | src/components/admin/GmailWebhookMonitor.tsx:65 | código |
| Teams: o atalho ⌘K anunciado na busca de mensagens é o mesmo da busca geral | src/components/team-chat/TeamChatHeader.tsx:149; conflito não testado | não verificado |
| Limite de acessos: "Alertas Ativos" repete o número de bloqueados | src/pages/admin/RateLimitDashboard.tsx:193 | código |
| Conquistas: "XP Ganho" soma só as conquistas carregadas na página | src/components/gamification/AchievementsStats.tsx:22 | código |
| Classificador de Tickets: a classificação automática por IA saiu por ordem de 12/10/2026 e a tela ficou sem fonte | src/components/ai/AutoTicketClassifier.tsx:121 | código |
| Google Calendar: a tela é demonstração, sem conexão possível | src/components/integrations/GoogleCalendarIntegration.tsx:46 | código |
| Meta CAPI: integração sem envio real | não conferido no código nesta passada | não verificado |
| API Pública: existe no roteador, mas não no menu nem nas permissões; nem o administrador abre | src/pages/ViewRouter.tsx:91; ausente em src/services/navigation.service.ts | código |
| Login: "10k+ usuários ativos" e "99.9% Uptime" são textos fixos, sem fonte | src/components/auth/SocialProof.tsx:5 e :7 | código |
| Login: o retorno do acesso vira erro se passar de 10 segundos | src/pages/SSOCallback.tsx:89 | código |
| Idioma: o seletor quase não traduz; só 1 componente fora dos testes usa a tradução | src/components/settings/LanguageSelector.tsx:2 | código |
| POP manda o atendente abrir Conexões, mas a tela é só de administrador e supervisor | docs/POP-ATENDIMENTO-BASICO.md:82; src/services/navigation.service.ts:111 | código |
| WhatsApp Flows: o editor caiu em "Tentando novamente (1/2)" durante a visita | visto só com dados simulados; causa não provada | simulado |
| Botões que tiram informação do sistema: exportar relatório em CSV, baixar arquivo do Teams, copiar ou baixar no envio de produto. Decisão do dono: manter ou retirar | src/components/reports/AdvancedReportsView.tsx:86; src/components/team-chat/TeamFilesPanel.tsx:65; SendProductDialog.tsx:343, 354 e 378 | código |

## Não verificado

- **Com dados e login reais.** Não havia credencial de teste. Tudo foi visto com o servidor simulado; volumes, tempos de resposta e permissões reais não foram conferidos.
- **Endereço público do front.** `zapp-web-v2.vercel.app` respondia 503 (publicação pausada). As telas foram abertas em outra publicação do mesmo código.
- **API Pública.** Não abre para nenhum papel. Só o código foi lido.
- **Peças internas do Talk X** (`talkx-kit`). Vitrine de desenvolvimento, sem captura própria.
- **Editor de WhatsApp Flows.** Caiu em "Tentando novamente" durante a visita. Só o código foi lido.
- **Conteúdo extremo em todas as larguras.** A lista vazia foi aberta em 72 telas e a lista com centenas de itens em 70, em 1366 px no tema escuro. Nome de 80 caracteres, valor de 9 dígitos e lista com 1 item só aparecem onde a tabela os cita.
- **Envio e gravação.** Nenhum botão que grava foi acionado de verdade. As mensagens de sucesso e falha foram lidas no código.
- **Resultado das mudanças.** Nenhuma etapa foi aplicada. As posições e alturas "depois" são cálculo sobre o código e as capturas.
- **Leitor de tela, celular físico e Safari.** O navegador usado foi o Chromium, com as larguras simuladas.
- **Tempo das tarefas com a equipe.** Não foi cronometrado. A frequência de uso de cada tela é inferência: o sistema não registra a abertura das telas.
- **52 das 150 etapas** estão marcadas "NÃO VERIFICADO VISUALMENTE" no plano: o problema está provado no código, mas não apareceu nas capturas.
