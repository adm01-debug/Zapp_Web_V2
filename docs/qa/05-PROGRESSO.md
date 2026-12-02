# 05 · Progresso

> Zapp Web V2 · plano de `04-PLANO.md` · auditoria de 2026-11-22/23 UTC · commit-base `d19cc8d0`
>
> **Como usar:** uma linha por etapa. Ao concluir, troque `[ ]` por `[x]` e acrescente na mesma linha a
> evidência curta (resultado do comando, contagem da consulta, link da PR). Ao abandonar por obsolescência
> (o código já não corresponde à evidência da etapa), use `[~]` e escreva o motivo. **Nunca marque `[x]` sem
> evidência colada.** Etapas com `APROVAÇÃO` ficam com a PR aberta até o dono responder.
>
> Legenda: `APROVAÇÃO` = precisa de aprovação humana antes do merge (migration/DDL em produção, CI/workflows,
> segredos, infraestrutura, deleção de dado, arquitetura ou custo).
>
> **Revalidação de 01/12/2026.** Os 114 achados foram reconferidos contra a `main` `8f712299`. **5 etapas
> ficaram obsoletas e já estão marcadas `[~]` abaixo** (132, 133, 134, 186, 278); outras **50** ganharam, em
> `04-PLANO.md`, uma linha `> **Revalidado em 01/12/2026:**` dizendo o que mudou — leia-a antes de começar a
> etapa. A **012** teve o corpo reescrito (a auditoria errou o mecanismo) e, com a **013**, está em PR aberta
> aguardando o dono ([#3526](https://github.com/adm01-debug/Zapp_Web_V2/pull/3526)); não as refaça.

## Achados novos encontrados durante a execução

> Problema novo não se corrige na hora (regra 4 das instruções do executor). Anote aqui com `arquivo:linha` e
> uma linha de descrição, e siga a etapa que estava fazendo.

| data | arquivo:linha | o que é | virou etapa? |
|---|---|---|---|
| 2026-12-01 | issue [#3328](https://github.com/adm01-debug/Zapp_Web_V2/issues/3328) · `.github/workflows/e2e-logado.yml` | Issue fechada em 24/11 com `state_reason=completed`, mas o `e2e-logado` continua vermelho na `main`: 5 runs seguidos em 01/12, todos `conclusion=failure`. Problema vivo com a tarefa fechada — sentido inverso de A-112. | não |
| 2026-12-01 | `src/components/integrations/talkx/TalkXTemplateEditor.tsx:208-212` · coluna `talkx_templates.interactive` | A coluna existe no banco e **nenhum código escreve nela** (`useTalkXTemplates.ts` → 0 ocorrências; o `TemplateInput` montado não tem o campo). Coluna paga e morta. | parte da 242 |
| 2026-12-01 | `scripts/ci/eslint-baseline.json` | O próprio run avisa: **7 ocorrências do baseline já não existem no código** (`baseline=538, atual=531`). Baseline inflado mantém o portão mais frouxo do que deveria. | parte da 267 |
| 2026-12-01 | policy `Block sensitive field changes by non-admins` (`public.profiles`) | O `WITH CHECK` da policy RESTRICTIVE faz subselect em `public.profiles`. Produção só escapa da recursão porque o ramo `OR is_admin_or_supervisor(...)` curto-circuita e porque o caminho do próprio usuário passa pela RPC `update_own_profile` (SECURITY DEFINER). Tirar o `OR` sem tratar isso quebra o `UPDATE` com recursão — reproduzido em Postgres descartável em 01/12. | aviso na 012 |
| 2026-12-01 | `src/components/talkx/__tests__/TalkXCampaignScheduled.start-guard.test.tsx:87` | **Teste com data-bomba, vermelho desde hoje 15:00 UTC e para sempre.** O fixture usa `scheduled_at: '2026-12-01T15:00:00.000Z'` (data fixa) e `TalkXCampaignScheduled.tsx:372` recusa agendamento com `getTime() <= Date.now()`. Medido nesta sessão: em `origin/main` puro → `1 failed \| 4 passed`; trocando só o fixture para 2027 → `5 passed (5)`. Reprova `unit-tests` e com isso o `CI Gate` de **qualquer** PR do repositório. Conserto: data relativa (`new Date(Date.now() + 864e5).toISOString()`) ou `vi.setSystemTime` fixo. | não — bloqueador novo, fora do escopo desta PR |
| 2026-12-01 | job `🎭 E2E Tests (Playwright)` de `.github/workflows/ci.yml`, passo "Dependências de sistema do Playwright (cache quente)" | O job falha na instalação das dependências de sistema, antes de rodar teste: nenhum relatório é gerado (`No files were found with the provided path: playwright-report/`). Não bloqueia (o `CI Gate` não lista e2e — ver A-044), mas o check fica vermelho sem nunca ter testado nada. | não |
| 2026-12-01 | linha `E2E_FIXTURE` em `whatsapp_connections` | Fixture com campos incoerentes: `status='disconnected'` e `health_status='connected'`. Quem validar o banner de saúde da conexão (A-005) vai se confundir. | não |

## Medições de referência (etapa 299)

> Preencha a coluna "depois" quando chegar à etapa 299. Os valores de "antes" são as medições desta auditoria.

| indicador | antes (2026-11-22/23) | depois | data |
|---|---|---|---|
| conversas `open` / `waiting` / `resolved` | 3.990 / 1 / 8 | | |
| conversas `open` sem alteração há +30 dias | 2.015 | | |
| mensagens de cliente não lidas (conversas) | 20.259 (1.683) | | |
| mensagens em `sending` / `failed` | 1 / 911 | | |
| `crm_sync_outbox` pendente | 474 | | |
| `ai_jobs` `copilot.tick` falhas / sucessos | 5.110 / 2.372 | | |
| `ai_jobs` `effect.reconcile` falhas / total | 173 / 173 | | |
| contatos com `avatar_url` público inválido | 3.279 | | |
| mídias com URL do CDN do WhatsApp | 414 | | |
| contatos com `deleted_at` | 1.022 | | |
| índices com `idx_scan = 0` | 389 de 783 | | |
| tabelas sem `ANALYZE` registrado | 200 de 214 | | |
| `sla_alert_events` | 0 linhas | | |
| perfis de fixture com papel de operação | 3 (admin, supervisor, agent+supervisor) | | |
| ocorrências no baseline de ESLint | 542 em 319 arquivos | | |

---


## Onda 1 — Segurança e risco de perda de dado (001–046)

- [ ] **001** — Fazer o coletor de contexto registrar erro em vez de gravar "nenhum" para storage e cron — *Alta · Documentação/automação* — A-107
- [ ] **002** — Dar ao coletor permissão de leitura em `storage.buckets` e `cron.job` — *Alta · Banco* — A-107 · `APROVAÇÃO`
- [ ] **003** — Avisar no `00-INDEX.md` quando uma seção do snapshot falhou — *Média · Documentação/automação* — A-107
- [ ] **004** — Exigir admin em `delete_contacts` (exclusão em massa) — *Crítica · Banco* — A-008 · `APROVAÇÃO`
- [ ] **005** — Mostrar a exclusão em massa só para admin — *Alta · Interface* — A-008
- [ ] **006** — Dizer na tela que a exclusão de contato oculta, e não elimina — *Alta · Interface* — A-020
- [ ] **007** — Separar leitura de escrita na policy de `whatsapp_connections` — *Crítica · Banco* — A-009 · `APROVAÇÃO`
- [ ] **008** — Esconder criar/apagar conexão de quem não é admin — *Alta · Interface* — A-009
- [ ] **009** — Restringir QR Code e instância ao admin — *Média · Banco* — A-011 · `APROVAÇÃO`
- [ ] **010** — Separar leitura de escrita em `queues` — *Alta · Banco* — A-010 · `APROVAÇÃO`
- [ ] **011** — Separar leitura de escrita em `ip_whitelist` — *Alta · Banco* — A-010 · `APROVAÇÃO`
- [ ] **012** — Impedir que supervisor altere `is_active`, `role`, `access_level` e `permissions` de qualquer perfil — *Crítica · Banco* — A-039 · `APROVAÇÃO`
- [ ] **013** — Registrar em auditoria toda mudança de `is_active` e de papel — *Alta · Banco* — A-039 · `APROVAÇÃO`
- [ ] **014** — Fechar a leitura do bucket `avatars` por propriedade do contato — *Alta · Banco/Storage* — A-040 · `APROVAÇÃO`
- [ ] **015** — Reorganizar o caminho dos objetos de `avatars` para carregar o contato — *Média · Banco/Storage* — A-042 · `APROVAÇÃO`
- [ ] **016** — Corrigir a URL de avatar gravada: assinada, não `/object/public/` — *Alta · Backend* — A-041
- [ ] **017** — Reescrever os 3.279 `avatar_url` quebrados e remover as cópias antigas — *Alta · Banco* — A-041 · `APROVAÇÃO`
- [ ] **018** — Centralizar a renderização de avatar num utilitário com URL assinada — *Média · Interface* — A-041
- [ ] **019** — Conferir `can_download` na edge `get-call-recording` — *Alta · Backend* — A-012
- [ ] **020** — Conferir `can_download` na edge `recover-message-media` — *Alta · Backend* — A-012
- [ ] **021** — Exigir papel para a senha do tronco SIP — *Alta · Backend* — A-013 · `APROVAÇÃO`
- [ ] **022** — Rotacionar a senha do tronco SIP depois de fechar o acesso — *Alta · Infraestrutura* — A-013 · `APROVAÇÃO`
- [ ] **023** — Tirar `group-invite-code` e `group-participants` da lista de ações de leitura livre — *Média · Backend* — A-014
- [ ] **024** — Checar propriedade do contato no primeiro tick de `copilot-live` — *Alta · Backend* — A-015
- [ ] **025** — Criar o gatilho que bane no Auth quando o perfil é desativado — *Alta · Banco* — A-016 · `APROVAÇÃO`
- [ ] **026** — Fazer a edge `webauthn` recusar perfil inativo mesmo sem o banimento — *Média · Backend* — A-016
- [ ] **027** — Criar um verificador compartilhado de perfil ativo para as edges — *Média · Backend* — A-017
- [ ] **028** — Aplicar o verificador de perfil ativo nas 6 edges de maior risco — *Alta · Backend* — A-017
- [ ] **029** — Aplicar o verificador de perfil ativo nas 12 edges restantes — *Média · Backend* — A-017
- [ ] **030** — Criar a função de eliminação definitiva de contato (LGPD) — *Crítica · Banco* — A-020, A-103 · `APROVAÇÃO`
- [ ] **031** — Criar a fila de pedidos de exclusão e a tela do admin — *Alta · Banco + Interface* — A-103 · `APROVAÇÃO`
- [ ] **032** — Remover o schema `_bkp_261023` — *Alta · Banco* — A-021 · `APROVAÇÃO`
- [ ] **033** — Incluir `_bkp_261023` e os buckets na eliminação definitiva — *Média · Banco* — A-021, A-020 · `APROVAÇÃO`
- [ ] **034** — Trocar a autenticação do N8N em `sync-call-records` por um segredo dedicado — *Crítica · Backend/Infraestrutura* — A-056 · `APROVAÇÃO`
- [ ] **035** — Rotacionar a `service_role` depois que ela sair do N8N — *Crítica · Infraestrutura* — A-056 · `APROVAÇÃO`
- [ ] **036** — Exigir papel nas quatro rotas de supervisão — *Média · Interface* — A-019
- [ ] **037** — Decidir e aplicar a visibilidade dos três buckets públicos — *Baixa · Banco/Storage* — A-043 · `APROVAÇÃO`
- [ ] **038** — Tornar a CSP de produção efetiva — *Média · Infraestrutura* — A-050 · `APROVAÇÃO`
- [ ] **039** — Fazer a guarda do `vercel.json` exigir CSP efetiva — *Baixa · CI* — A-050 · `APROVAÇÃO`
- [ ] **040** — Dar policy de `INSERT` a `department_audit_logs` — *Média · Banco* — A-038 · `APROVAÇÃO`
- [ ] **041** — Fazer a policy de `department_audit_logs` decidir papel por `user_roles` — *Média · Banco* — A-059 · `APROVAÇÃO`
- [ ] **042** — Corrigir a policy de `talkx_test_sends` que compara `auth.uid()` com `profiles.id` — *Baixa · Banco* — A-072 · `APROVAÇÃO`
- [ ] **043** — Levantar e documentar onde cada segredo de servidor está hoje — *Média · Infraestrutura* — A-055, A-056
- [ ] **044** — Confirmar o escopo do token de limpeza de variáveis da Vercel — *Alta · Infraestrutura* — A-055 · `APROVAÇÃO`
- [ ] **045** — Teste de contrato para as ações de leitura da Evolution — *Baixa · Testes* — A-014
- [ ] **046** — Teste de regressão para as policies de papel corrigidas na onda 1 — *Média · Testes* — A-008, A-009, A-010, A-011, A-039

## Onda 2 — Fluxos principais quebrados (047–086)

- [ ] **047** — Descobrir quais são os 6 testes quebrados da suíte logada — *Alta · CI/Testes* — A-045, A-046
- [ ] **048** — Fazer o alerta da suíte logada publicar arquivo e título do teste — *Média · CI* — A-046 · `APROVAÇÃO`
- [ ] **049** — Corrigir os testes logados quebrados (primeiro lote) — *Alta · Testes* — A-045
- [ ] **050** — Corrigir os testes logados quebrados (segundo lote) e confirmar a suíte verde — *Alta · Testes* — A-045
- [ ] **051** — Decidir se vale construir sonda de histórico para o sabor GO da Evolution — *Alta · Backend* — A-029
- [ ] **052** — Distinguir "fallback esperado" de "falha" nos jobs de reconciliação — *Alta · Backend* — A-029
- [ ] **053** — Resolver a mensagem presa de 2026-11-14 — *Alta · Dados* — A-030 · `APROVAÇÃO`
- [ ] **054** — Criar a visão agregada de mensagens aguardando resolução — *Alta · Interface + Banco* — A-030 · `APROVAÇÃO`
- [ ] **055** — Alertar quando houver mensagem aguardando resolução — *Alta · Backend* — A-030, A-037 · `APROVAÇÃO`
- [ ] **056** — Dar prazo ao POST de entrega de mensagem — *Crítica · Backend* — A-031
- [ ] **057** — Dar prazo ao fetch de reconfiguração de webhook da Evolution — *Alta · Backend* — A-032
- [ ] **058** — Descobrir por que a fila do CRM não drena — *Crítica · Backend* — A-035
- [ ] **059** — Corrigir a drenagem da fila do CRM — *Crítica · Backend* — A-035 · `APROVAÇÃO`
- [ ] **060** — Drenar as 474 linhas acumuladas em lotes controlados — *Alta · Dados* — A-035 · `APROVAÇÃO`
- [ ] **061** — Fazer o job do CRM reprovar quando a fila não anda — *Alta · Banco* — A-035 · `APROVAÇÃO`
- [ ] **062** — Reativar ou remover o plano B do worker de CRM — *Baixa · CI* — A-035, A-111 · `APROVAÇÃO`
- [ ] **063** — Criar a RPC que diz ao atendente a saúde da conexão da conversa dele — *Alta · Banco* — A-005 · `APROVAÇÃO`
- [ ] **064** — Ligar o banner de conexão do atendente à nova RPC — *Alta · Interface* — A-005
- [ ] **065** — Unificar `status` e `health_status` da conexão numa leitura só — *Alta · Banco* — A-058 · `APROVAÇÃO`
- [ ] **066** — Fazer a sonda preencher sempre o motivo da degradação — *Alta · Backend* — A-058
- [ ] **067** — Escalar `degraded` que durar mais de 30 minutos — *Alta · Backend* — A-058, A-005
- [ ] **068** — Permitir que o atendente leia as bandeiras de recurso que valem para ele — *Alta · Banco* — A-004 · `APROVAÇÃO`
- [ ] **069** — Fazer a bandeira de recurso distinguir "desligada" de "não consegui ler" — *Média · Interface* — A-004, A-001
- [ ] **070** — Reduzir o privilégio das contas de teste em produção — *Alta · Banco* — A-007 · `APROVAÇÃO`
- [ ] **071** — Devolver à operação os 218 contatos atribuídos a uma conta de teste — *Alta · Dados* — A-007 · `APROVAÇÃO`
- [ ] **072** — Marcar as fixtures de forma consultável e tirá-las dos painéis — *Alta · Dados + Interface* — A-007, A-037 · `APROVAÇÃO`
- [ ] **073** — Marcar como lida a mensagem que chega com a conversa aberta — *Média · Hooks* — A-063
- [ ] **074** — Decidir com o dono o que fazer com as 20.259 mensagens não lidas antigas — *Média · Dados* — A-063 · `APROVAÇÃO`
- [ ] **075** — Teste de regressão do selo de não lidas — *Baixa · Testes* — A-063
- [ ] **076** — Dar ao atendente um botão para recuperar mídia vencida — *Alta · Interface* — A-086
- [ ] **077** — Recuperar em lote as 414 mídias vencidas — *Média · Dados* — A-086 · `APROVAÇÃO`
- [ ] **078** — Dar ramo de erro ao `ViewRouter` — *Média · Interface* — A-001
- [ ] **079** — Fazer o tempo de segurança de 7 s cair em erro, não em negação — *Baixa · Interface* — A-002
- [ ] **080** — Limpar os registros falsos de acesso não autorizado já gravados — *Baixa · Dados* — A-002
- [ ] **081** — Separar erro de vazio na comparação de filas — *Baixa · Hooks* — A-003
- [ ] **082** — Esconder o botão "Configurar" da fila de quem não pode escrever — *Baixa · Interface* — A-018
- [ ] **083** — Fazer o botão "Testar entrega do webhook" funcionar — *Alta · Interface + Backend* — A-075
- [ ] **084** — Teste do caminho "falha ao ler papel" nas duas portas — *Média · Testes* — A-001, A-002
- [ ] **085** — Rodar a suíte logada inteira e registrar o que cada fluxo crítico prova — *Alta · Testes* — A-045
- [ ] **086** — Atualizar `docs/PRONTO_PRODUCAO.md` com o estado medido — *Média · Documentação* — A-109

## Onda 3 — Integridade de dados e regras de negócio (087–131)

- [ ] **087** — Corrigir o prazo de primeira resposta para 15 minutos na configuração padrão — *Crítica · Banco* — A-023 · `APROVAÇÃO`
- [ ] **088** — Parar o relógio do SLA fora do horário comercial (no banco) — *Alta · Banco* — A-024 · `APROVAÇÃO`
- [ ] **089** — Fazer o front usar o mesmo cálculo de prazo do banco — *Alta · Hooks* — A-024
- [ ] **090** — Fazer o SLA gravar evento em `sla_alert_events` — *Alta · Banco* — A-025 · `APROVAÇÃO`
- [ ] **091** — Enviar push de SLA vermelho para atendente e supervisor — *Alta · Backend* — A-025 · `APROVAÇÃO`
- [ ] **092** — Enviar e-mail ao supervisor após 1 hora sem resposta — *Alta · Backend* — A-025 · `APROVAÇÃO`
- [ ] **093** — Avisar o admin quando a mesma fila tiver 3 ou mais conversas no vermelho — *Alta · Backend* — A-025 · `APROVAÇÃO`
- [ ] **094** — Ligar a tela de preferências de alerta de SLA à tabela que já existe — *Média · Interface* — A-025
- [ ] **095** — Expor o prazo aplicável ao atendente por RPC (latente, mas vale fechar) — *Baixa · Banco* — A-006 · `APROVAÇÃO`
- [ ] **096** — Fazer campanha nova nascer restrita ao horário comercial (banco) — *Alta · Banco* — A-104 · `APROVAÇÃO`
- [ ] **097** — Fazer o formulário de campanha nascer com horário comercial ligado — *Alta · Interface* — A-104
- [ ] **098** — Decidir com o dono o que fazer com as campanhas já criadas em 24/7 — *Média · Dados* — A-104 · `APROVAÇÃO`
- [ ] **099** — Fazer o Multiplix ler o horário comercial configurado — *Baixa · Backend* — A-062
- [ ] **100** — Teste de regressão do padrão de horário comercial de campanha — *Baixa · Testes* — A-104
- [ ] **101** — Corrigir o executor de auto-fechamento para realmente fechar a conversa — *Alta · Backend* — A-028
- [ ] **102** — Dizer na tela de automações que o auto-fechamento está desligado — *Média · Interface* — A-028
- [ ] **103** — Levar ao dono a decisão de ligar o auto-fechamento — *Alta · Operação* — A-028, A-026 · `APROVAÇÃO`
- [ ] **104** — Construir o arquivamento automático aos 30 dias — *Alta · Banco* — A-027, A-026 · `APROVAÇÃO`
- [ ] **105** — Arquivar o acúmulo de 2.015 conversas em lotes acompanhados — *Alta · Dados* — A-026 · `APROVAÇÃO`
- [ ] **106** — Agendar o arquivamento automático — *Média · Banco* — A-027 · `APROVAÇÃO`
- [ ] **107** — Alinhar o alvo de conflito do webhook com o índice único de `messages.external_id` — *Alta · Backend* — A-068
- [ ] **108** — Registrar a mensagem descartada por conflito em vez de engolir o erro — *Média · Backend* — A-068
- [ ] **109** — Dar `DEFAULT` e `NOT NULL` a `messages.status`, e `CHECK` depois — *Baixa · Banco* — A-069 · `APROVAÇÃO`
- [ ] **110** — Decidir e aplicar o status das 82 mensagens com valor vazio — *Média · Dados* — A-069 · `APROVAÇÃO`
- [ ] **111** — Confirmar que a semântica de reação está alinhada entre banco e cliente — *Baixa · Testes* — A-070
- [ ] **112** — Registrar o drift aceito do índice de telefone onde o agente lê primeiro — *Baixa · Documentação* — A-071
- [ ] **113** — Varrer o resto do schema por drift igual a este — *Média · Banco* — A-071
- [ ] **114** — Restringir o recibo de entrega à conexão correta — *Média · Backend* — A-076
- [ ] **115** — Uniformizar a policy de `department_audit_logs` para ler `user_roles` — *Baixa · Banco* — A-041, A-059 · `APROVAÇÃO`
- [ ] **116** — Documentar que `profiles.role` é projeção, não fonte — *Baixa · Documentação* — A-059
- [ ] **117** — Resolver o papel duplo da fixture `Devin E2E` — *Baixa · Dados* — A-007, A-059 · `APROVAÇÃO`
- [ ] **118** — Verificar se `admin_set_role` acumula ou substitui papel — *Baixa · Banco* — A-059 · `APROVAÇÃO`
- [ ] **119** — Limpar o `UNIQUE` redundante de `message_reactions` — *Baixa · Banco* — A-070 · `APROVAÇÃO`
- [ ] **120** — Levar ao dono a decisão sobre `number_reputation` — *Média · Operação* — A-092 · `APROVAÇÃO`
- [ ] **121** — Remover o cartão de reputação de números (se o dono decidir remover) — *Baixa · Interface* — A-092
- [ ] **122** — Remover a tabela `number_reputation` (se o dono decidir remover) — *Baixa · Banco* — A-092 · `APROVAÇÃO`
- [ ] **123** — Registrar nas regras o limite de envio que realmente vale — *Baixa · Documentação* — A-092
- [ ] **124** — Separar erro de vazio na leitura de reputação (enquanto o cartão existir) — *Baixa · Interface* — A-092
- [ ] **125** — Guarda de banco: toda tabela nova com dado de negócio precisa de policy por operação — *Média · CI* — A-038, A-072 · `APROVAÇÃO`
- [ ] **126** — Guarda de banco: policy que compara `auth.uid()` com `profiles.id` — *Baixa · CI* — A-072 · `APROVAÇÃO`
- [ ] **127** — Teste de banco para as transições de estado da conversa — *Média · Testes* — A-026, A-028
- [ ] **128** — Teste de banco para o cálculo de prazo em horário comercial — *Média · Testes* — A-024
- [ ] **129** — Teste de regressão dos prazos de SLA configurados — *Baixa · Testes* — A-023
- [ ] **130** — Alertar quando houver conversa `waiting` sem atendente por tempo demais — *Média · Banco* — A-026 · `APROVAÇÃO`
- [ ] **131** — Registrar nas regras geradas tudo que a onda 3 mudou — *Baixa · Documentação* — A-023, A-024, A-025, A-104, A-027

## Onda 4 — Funcionalidades incompletas (132–171)

- [~] **132** — Comparar a aba "Jornada v2" com a que está no ar e levar a decisão ao dono — *Baixa · Interface* — A-082 · `APROVAÇÃO` · **obsoleta em 01/12 — a Jornada v2 já está no ar (`ConversationTabContent.tsx:198-200` monta o `JourneyTab` de 245 linhas); nada a comparar.**
- [~] **133** — Montar a aba "Jornada v2" (se o dono aprovar) — *Baixa · Interface* — A-082 · **obsoleta em 01/12 — a aba já foi montada.**
- [~] **134** — Remover a aba "Jornada v2" (se o dono recusar) — *Baixa · Interface* — A-082 · **obsoleta em 01/12 — a aba foi mantida e ligada; não se aplica.**
- [ ] **135** — Teste de montagem da aba de jornada — *Baixa · Testes* — A-082
- [ ] **136** — Decidir o destino dos códigos de recuperação de MFA — *Baixa · Segurança/Interface* — A-083 · `APROVAÇÃO`
- [ ] **137** — Construir o lado servidor dos códigos de recuperação (se aprovado) — *Média · Banco + Backend* — A-083 · `APROVAÇÃO`
- [ ] **138** — Remover a tela de códigos de recuperação (se recusado) — *Baixa · Interface* — A-083
- [ ] **139** — Montar a tela de códigos de recuperação (se construída) — *Baixa · Interface* — A-083
- [ ] **140** — Decidir o destino dos relatórios agendados — *Baixa · Interface* — A-084, A-091 · `APROVAÇÃO`
- [ ] **141** — Montar o gerenciador de relatórios agendados (se aprovado) — *Baixa · Interface* — A-084
- [ ] **142** — Remover o gerenciador e a edge de relatório (se recusado) — *Baixa · Interface + Backend* — A-084, A-091
- [ ] **143** — Corrigir o cabeçalho do arquivo de relatórios agendados — *Baixa · Documentação* — A-084
- [ ] **144** — Ligar a busca de mensagens do chat interno — *Média · Interface* — A-089
- [ ] **145** — Ligar o painel de arquivos do chat interno — *Média · Interface* — A-089
- [ ] **146** — Ligar "está digitando" no chat interno — *Baixa · Interface* — A-089, A-064
- [ ] **147** — Ligar a presença (quem está online) no chat interno — *Baixa · Interface* — A-089, A-064
- [ ] **148** — Teste de montagem dos quatro recursos do chat interno — *Baixa · Testes* — A-089
- [ ] **149** — Mapear os dez comandos de voz da edge contra o que o front entende — *Baixa · Investigação* — A-087
- [ ] **150** — Ligar os comandos de voz seguros — *Média · Interface + Backend* — A-087 · `APROVAÇÃO`
- [ ] **151** — Inventariar os 37 hooks do copiloto de vendas e o que cada um faria — *Média · Investigação* — A-088
- [ ] **152** — Levar ao dono a decisão sobre o copiloto de vendas — *Média · Operação* — A-088, A-036 · `APROVAÇÃO`
- [ ] **153** — Remover os hooks do copiloto que a decisão descartou — *Baixa · Hooks* — A-088
- [ ] **154** — Decidir o destino das 7 tabelas `copilot_*` sem tela — *Baixa · Banco* — A-088 · `APROVAÇÃO`
- [ ] **155** — Dar teto e aviso ao consumo de IA do copiloto — *Média · Backend* — A-036 · `APROVAÇÃO`
- [ ] **156** — Limpar os 5.110 jobs falhos acumulados do copiloto — *Baixa · Dados* — A-036, A-080 · `APROVAÇÃO`
- [ ] **157** — Ligar a edge de recuperação de mídia ao botão da tela — *Alta · Interface* — A-091, A-086
- [ ] **158** — Decidir o destino da edge `multiplix-voices` — *Baixa · Backend* — A-091, A-106 · `APROVAÇÃO`
- [ ] **159** — Tirar a métrica de voz do Multiplix (se recusado) — *Baixa · Interface* — A-106
- [ ] **160** — Remover as edge functions mortas que a decisão descartou — *Média · Backend* — A-091 · `APROVAÇÃO`
- [ ] **161** — Remover o módulo de pagamentos — *Baixa · Interface* — A-095
- [ ] **162** — Remover as células de tarefa não usadas — *Baixa · Interface* — A-096
- [ ] **163** — Resolver a duplicação do medidor BRINDE do copiloto — *Baixa · Interface* — A-094
- [ ] **164** — Triar os dez componentes da caixa de entrada nunca montados — *Baixa · Interface* — A-093
- [ ] **165** — Remover `src/components/effects/` — *Baixa · Interface* — A-098
- [ ] **166** — Resolver a colisão de nomes de `EmptyState` — *Média · Interface* — A-097
- [ ] **167** — Remover as cinco duplicatas mortas de UI — *Baixa · Interface* — A-097
- [ ] **168** — Resolver a tela de Calendário que não salva nada — *Média · Interface* — A-090 · `APROVAÇÃO`
- [ ] **169** — Corrigir a vitrine de funcionalidades — *Média · Documentação/Interface* — A-105
- [ ] **170** — Guarda que compara a vitrine de funcionalidades com o código — *Baixa · CI* — A-105 · `APROVAÇÃO`
- [ ] **171** — Dar porta ou remover a rota `/install` — *Baixa · Interface* — A-099

## Onda 5 — Robustez: erros, estados, concorrência (172–211)

- [ ] **172** — Criar o utilitário de `fetch` com prazo para as edge functions — *Média · Backend* — A-032, A-033
- [ ] **173** — Dar prazo ao `ai-proxy` — *Alta · Backend* — A-033
- [ ] **174** — Dar prazo às chamadas do Gmail — *Média · Backend* — A-032
- [ ] **175** — Dar prazo às chamadas do Bitrix — *Média · Backend* — A-032
- [ ] **176** — Dar prazo ao envio de e-mail e ao alerta de sentimento — *Média · Backend* — A-032
- [ ] **177** — Dar prazo ao relatório agendado e ao `talkx-ai` — *Média · Backend* — A-032
- [ ] **178** — Dar prazo à sonda de saúde da conexão — *Média · Backend* — A-032
- [ ] **179** — Respeitar o `Retry-After` do provedor de IA — *Média · Backend* — A-034
- [ ] **180** — Revisar o recuo das outras repetições de chamada externa — *Baixa · Backend* — A-034
- [ ] **181** — Distinguir credencial errada de conexão caída — *Baixa · Backend* — A-057
- [ ] **182** — Investigar se o lote da Meta grava parte dos eventos antes do 400 — *Média · Investigação* — A-077
- [ ] **183** — Fazer o webhook da Meta aceitar o lote e sinalizar o número desconhecido — *Média · Backend* — A-077
- [ ] **184** — Dar teto de tentativas à enquete de QR Code — *Baixa · Hooks* — A-065
- [ ] **185** — Pausar enquetes quando a aba não está visível — *Baixa · Hooks* — A-065, A-066
- [~] **186** — Dar nome único ao canal de tempo real das conexões — *Média · Hooks* — A-064 · **obsoleta em 01/12 — o canal de tempo real das conexões já recebeu nome único.**
- [ ] **187** — Dar nome único aos canais do chat interno — *Média · Hooks* — A-064
- [ ] **188** — Dar nome único ao canal das sugestões do copiloto — *Média · Hooks* — A-064
- [ ] **189** — Guarda contra nome de canal de tempo real literal e compartilhado — *Baixa · CI* — A-064
- [ ] **190** — Varrer os canais de tempo real que não são encerrados — *Média · Hooks* — A-064
- [ ] **191** — Unificar as duas implementações do copiloto — *Média · Backend* — A-061
- [ ] **192** — Fazer o teste de webhook do monitoramento não deixar lixo — *Média · Interface + Banco* — A-074
- [ ] **193** — Aposentar uma das duas funções de visibilidade de contato — *Baixa · Banco* — A-060 · `APROVAÇÃO`
- [ ] **194** — Fazer `fetchConnections` trazer o campo que o tipo promete — *Baixa · Hooks* — A-102
- [ ] **195** — Remover o hook morto de status de mensagem — *Baixa · Hooks* — A-067
- [ ] **196** — Varrer `src/` por erro engolido em `catch` — *Média · Hooks* — A-003, A-038
- [ ] **197** — Corrigir os erros engolidos nos fluxos críticos — *Média · Hooks* — A-003
- [ ] **198** — Corrigir os erros engolidos nos fluxos secundários — *Baixa · Hooks* — A-003
- [ ] **199** — Varrer as atualizações otimistas sem desfazimento — *Média · Hooks* — A-003
- [ ] **200** — Varrer as invalidações de cache que nunca acontecem — *Média · Hooks* — A-003
- [ ] **201** — Alertar quando o número de mensagens com falha crescer — *Média · Banco* — A-037 · `APROVAÇÃO`
- [ ] **202** — Separar métricas de fixture das métricas reais — *Média · Dados* — A-037
- [ ] **203** — Dar prazo e limite ao polling de pedidos de senha — *Baixa · Hooks* — A-066
- [ ] **204** — Confirmar que a correção da `effect-reconcile` cobre a repetição — *Média · Backend* — A-029
- [ ] **205** — Teste de prazo para os caminhos de terceiro — *Baixa · Testes* — A-032, A-033
- [ ] **206** — Teste de concorrência do envio de mensagem — *Média · Testes* — A-031
- [ ] **207** — Teste de desmontagem para os canais de tempo real corrigidos — *Baixa · Testes* — A-064
- [ ] **208** — Fazer o alerta de falha na `main` cobrir cancelamento e estouro de tempo — *Média · CI* — A-052 · `APROVAÇÃO`
- [ ] **209** — Fazer o aviso de conexão do atendente tratar o estado de erro — *Baixa · Hooks* — A-005, A-001
- [ ] **210** — Varrer os `select('*')` sem limite nas telas de lista — *Média · Hooks* — A-078
- [ ] **211** — Guarda contra consulta sem teto em tabela grande — *Baixa · CI* — A-078

## Onda 6 — Performance (212–231)

- [ ] **212** — Levantar o uso real dos 783 índices — *Média · Banco* — A-078
- [ ] **213** — Confirmar o `idx_scan` com estatísticas confiáveis antes de remover índice — *Média · Banco* — A-078, A-081 · `APROVAÇÃO`
- [ ] **214** — Remover os quatro índices redundantes já identificados — *Baixa · Banco* — A-079 · `APROVAÇÃO`
- [ ] **215** — Remover os índices sem uso confirmado, em lotes — *Média · Banco* — A-078 · `APROVAÇÃO`
- [ ] **216** — Corrigir o índice parcial do recuperador de `ai_jobs` — *Alta · Banco* — A-080 · `APROVAÇÃO`
- [ ] **217** — Evitar a varredura dobrada no mesmo tick do trabalhador de IA — *Média · Backend* — A-080
- [ ] **218** — Descobrir por que as estatísticas das tabelas grandes estão zeradas — *Média · Investigação* — A-081
- [ ] **219** — Rodar `ANALYZE` nas tabelas grandes e medir o efeito — *Média · Banco* — A-081 · `APROVAÇÃO`
- [ ] **220** — Garantir manutenção periódica das tabelas grandes — *Média · Banco* — A-081 · `APROVAÇÃO`
- [ ] **221** — Criar índice nas oito chaves estrangeiras sem índice — *Baixa · Banco* — A-078 · `APROVAÇÃO`
- [ ] **222** — Decidir a retenção das tabelas de e-mail — *Média · Operação* — A-081 · `APROVAÇÃO`
- [ ] **223** — Implementar a retenção decidida para e-mail — *Média · Banco* — A-081 · `APROVAÇÃO`
- [ ] **224** — Tirar `analise-prs/` do repositório — *Média · Infraestrutura* — A-049 · `APROVAÇÃO`
- [ ] **225** — Excluir `analise-prs/` da varredura do CodeQL — *Média · CI* — A-049 · `APROVAÇÃO`
- [ ] **226** — Resolver o alerta real de segurança do CodeQL e revisar a frequência — *Média · Segurança* — A-049, A-051
- [ ] **227** — Medir o tamanho do pacote do front e estabelecer o orçamento — *Baixa · Performance* — A-078
- [ ] **228** — Remover as cinco tabelas residuais de migration — *Baixa · Banco* — A-073 · `APROVAÇÃO`
- [ ] **229** — Medir as consultas mais custosas do banco — *Média · Banco* — A-078
- [ ] **230** — Corrigir a consulta mais custosa identificada — *Média · Banco/Hooks* — A-078 · `APROVAÇÃO`
- [ ] **231** — Corrigir a segunda consulta mais custosa identificada — *Média · Banco/Hooks* — A-078

## Onda 7 — Experiência de uso e consistência (232–263)

- [ ] **232** — Mostrar a seção "Avançado" no menu de computador — *Baixa · Interface* — A-100
- [ ] **233** — Teste de paridade entre o menu de computador e o do celular — *Baixa · Testes* — A-100
- [ ] **234** — Tornar alcançáveis (ou remover) os estados de tela sem caminho — *Baixa · Interface* — A-101
- [ ] **235** — Ligar ou remover a barra de progresso de navegação — *Baixa · Interface* — A-101
- [ ] **236** — Fazer o atalho da tela de acesso negado funcionar — *Baixa · Interface* — A-101
- [ ] **237** — Medir os estados de carregando, erro e vazio por módulo — *Média · Investigação* — A-001, A-003, A-004
- [ ] **238** — Corrigir os três ramos no módulo de contatos — *Média · Interface* — A-003
- [ ] **239** — Corrigir os três ramos no módulo de caixa de entrada — *Média · Interface* — A-003, A-007
- [ ] **240** — Corrigir os três ramos no módulo de conexões — *Baixa · Interface* — A-003, A-057
- [ ] **241** — Corrigir os três ramos nos painéis de filas e SLA — *Baixa · Interface* — A-003
- [ ] **242** — Corrigir os três ramos no módulo de campanhas (Talk X) — *Baixa · Interface* — A-003, A-085
- [ ] **243** — Corrigir os três ramos no módulo de administração — *Baixa · Interface* — A-001, A-003
- [ ] **244** — Corrigir os três ramos no módulo de relatórios e painel inicial — *Baixa · Interface* — A-003
- [ ] **245** — Corrigir os três ramos no chat interno — *Baixa · Interface* — A-003
- [ ] **246** — Corrigir os três ramos nos módulos de monitoramento e segurança — *Baixa · Interface* — A-003
- [ ] **247** — Corrigir os três ramos nos módulos restantes — *Baixa · Interface* — A-003
- [ ] **248** — Guarda que exige os três ramos em tela de lista — *Baixa · CI* — A-003 · `APROVAÇÃO`
- [ ] **249** — Medir a cobertura real de acessibilidade — *Baixa · Investigação* — A-101
- [ ] **250** — Cobrir com acessibilidade as telas dos fluxos críticos — *Baixa · Testes* — A-101
- [ ] **251** — Corrigir as violações de acessibilidade que os testes novos apontarem — *Baixa · Interface* — A-101
- [ ] **252** — Uniformizar o verbo de exclusão em toda a interface — *Baixa · Interface* — A-020
- [ ] **253** — Conferir os diálogos de confirmação contra as regras do dono — *Baixa · Interface* — A-104 · `APROVAÇÃO`
- [ ] **254** — Conferir o retorno visual de toda ação que grava — *Baixa · Interface* — A-003
- [ ] **255** — Medir o comportamento das telas principais em largura de celular — *Baixa · Investigação* — A-101
- [ ] **256** — Corrigir as quebras de celular dos fluxos críticos — *Baixa · Interface* — A-101
- [ ] **257** — Corrigir as quebras de celular das telas restantes — *Baixa · Interface* — A-101
- [ ] **258** — Dar à tela de privacidade o texto e o prazo corretos — *Média · Interface* — A-103 · `APROVAÇÃO`
- [ ] **259** — Levar ao dono a decisão sobre portabilidade de dados — *Baixa · Operação* — A-103 · `APROVAÇÃO`
- [ ] **260** — Padronizar o formato de resposta das edge functions — *Baixa · Backend* — A-032
- [ ] **261** — Uniformizar a mensagem de erro de autorização — *Baixa · Backend* — A-019, A-036
- [ ] **262** — Revisar os textos em português do sistema — *Baixa · Interface* — A-105
- [ ] **263** — Fechar a onda 7 com a planilha de estados preenchida — *Baixa · Documentação* — A-001, A-003

## Onda 8 — Higiene: código morto, CI, observabilidade (264–300)

- [ ] **264** — Corrigir os cinco falsos positivos de "edge órfã" no `ESTADO.md` — *Alta · Documentação* — A-108 · `APROVAÇÃO`
- [ ] **265** — Colocar o ESLint no CI, em modo de aviso — *Alta · CI* — A-047 · `APROVAÇÃO`
- [ ] **266** — Tornar o ESLint obrigatório — *Alta · CI* — A-047 · `APROVAÇÃO`
- [ ] **267** — Reduzir o baseline de lint em lotes — *Média · Qualidade* — A-047
- [ ] **268** — Levar ao dono a decisão sobre o perímetro de checks obrigatórios — *Média · Operação* — A-044 · `APROVAÇÃO`
- [ ] **269** — Fazer o E2E público bloquear merge (se o dono aprovar) — *Média · CI* — A-044 · `APROVAÇÃO`
- [ ] **270** — Fazer o deploy das edges validar antes de publicar — *Média · CI* — A-054 · `APROVAÇÃO`
- [ ] **271** — Verificar o orçamento de desempenho no CI — *Baixa · CI* — A-078 · `APROVAÇÃO`
- [ ] **272** — Guarda que compara as vistas do menu com o `VIEW_MAP` — *Baixa · CI* — A-101, A-100 · `APROVAÇÃO`
- [ ] **273** — Guarda que detecta componente nunca montado — *Média · CI* — A-082, A-083, A-084, A-093, A-094, A-098 · `APROVAÇÃO`
- [ ] **274** — Guarda que detecta hook nunca chamado — *Baixa · CI* — A-088, A-089 · `APROVAÇÃO`
- [ ] **275** — Guarda que detecta edge function sem chamador — *Baixa · CI* — A-091, A-108 · `APROVAÇÃO`
- [ ] **276** — Corrigir os três comentários de workflow que afirmam fatos falsos — *Média · Documentação* — A-111 · `APROVAÇÃO`
- [ ] **277** — Atualizar as regras escritas pelo dono onde a auditoria mediu outra coisa — *Baixa · Documentação* — A-110, A-059
- [~] **278** — Fechar as issues de CI já resolvidas — *Baixa · Operação* — A-112 · **obsoleta em 01/12 — #2985 e #2967 fechadas em 24/11 (`state_reason=completed`).**
- [ ] **279** — Limpar o `.env.example` das variáveis que o código não lê — *Baixa · Documentação* — A-113
- [ ] **280** — Corrigir o comentário do teto de custo do Mapbox — *Baixa · Documentação* — A-113
- [ ] **281** — Levar ao dono a decisão sobre monitoramento de erro em produção — *Alta · Observabilidade* — A-113 · `APROVAÇÃO`
- [ ] **282** — Ligar o monitoramento de erro (se aprovado) — *Média · Observabilidade* — A-113 · `APROVAÇÃO`
- [ ] **283** — Publicar um painel único de saúde operacional — *Média · Observabilidade* — A-035, A-036, A-037, A-058 · `APROVAÇÃO`
- [ ] **284** — Fazer o painel de saúde ser olhado — *Baixa · Observabilidade* — A-035 · `APROVAÇÃO`
- [ ] **285** — Decidir a retenção de `audit_logs` — *Baixa · Banco* — A-022, A-002 · `APROVAÇÃO`
- [ ] **286** — Levantar o que fazer com os 1.022 contatos ocultos — *Baixa · Dados* — A-022 · `APROVAÇÃO`
- [ ] **287** — Remover as duas policies mortas de `copilot_sessions` e `copilot_insights` — *Baixa · Banco* — A-072 · `APROVAÇÃO`
- [ ] **288** — Fazer a geração de contexto registrar frescor por fonte — *Média · Documentação/automação* — A-107, A-109 · `APROVAÇÃO`
- [ ] **289** — Documentar o fluxo de fixtures em produção — *Média · Documentação* — A-007
- [ ] **290** — Fazer os 30 cron jobs reportarem trabalho, não só chamada — *Média · Banco* — A-035 · `APROVAÇÃO`
- [ ] **291** — Alertar quando um cron job parar de rodar — *Média · Banco* — A-035 · `APROVAÇÃO`
- [ ] **292** — Conferir o inventário de segredos contra o que está em uso — *Baixa · Infraestrutura* — A-055, A-056 · `APROVAÇÃO`
- [ ] **293** — Revisar o que o `.gitleaks.toml` ignora de propósito — *Baixa · Segurança* — A-056 · `APROVAÇÃO`
- [ ] **294** — Reduzir a dívida de `any` implícito — *Baixa · Qualidade* — A-047
- [ ] **295** — Conferir se o grafo de código está atualizado e documentar como usá-lo — *Baixa · Documentação* — A-107
- [ ] **296** — Fechar a dívida de `TODO`/`FIXME` em caminho de produção — *Baixa · Qualidade* — A-096, A-091
- [ ] **297** — Investigar as mensagens agendadas que ninguém entrega — *Alta · Backend* — A-030, A-096
- [ ] **298** — Revisar as dependências fixadas sem intervalo — *Baixa · Infraestrutura* — A-048 · `APROVAÇÃO`
- [ ] **299** — Repetir as medições desta auditoria e comparar — *Média · Verificação* — todos
- [ ] **300** — Entregar ao dono o resumo do que mudou — *Média · Comunicação* — todos
