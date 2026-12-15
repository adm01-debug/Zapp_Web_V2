# 03 · Achados, agrupados por causa raiz

> Zapp Web V2 · auditoria somente-leitura · 2026-11-22/23 UTC · commit `d19cc8d0` · banco `tnnnlkbymytvtqngbbqh`

> ## ⚠️ Validade deste relatório
>
> Os 114 achados descrevem o commit **`d19cc8d0`** (22/11/2026). Em **01/12/2026**, com a `main` em
> **`8f712299`** — **156 commits depois** —, **todos os 114 foram reconferidos contra o código e o banco de
> hoje**, por 11 agentes independentes, e os 8 marcados como corrigidos passaram por uma segunda leitura
> adversarial (um cético tentando derrubar cada alegação de "corrigido"). O cético derrubou uma das oito
> (A-085, que virou PARCIAL). Resultado:
>
> | veredito | achados |
> |---|---|
> | **VALE** — o defeito continua como descrito | 94 |
> | **ALTERADO** — mudou de forma, tamanho ou local, mas ainda é defeito | 11 |
> | **CORRIGIDO** — era defeito e acabou (A-047, A-082, A-112, A-114) | 4 |
> | **SEGUE REFUTADO** — já não era defeito; o cético reconfirmou (A-048, A-053, A-059) | 3 |
> | **PARCIAL** — metade corrigida, metade não (A-085) | 1 |
> | **NÃO VERIFICÁVEL** — faltou acesso (A-055) | 1 |
>
> Cada achado com veredito diferente de VALE traz, logo abaixo do título, uma linha
> **"Revalidado em 01/12/2026"** com a evidência de hoje. Os 94 VALE não trazem linha — a ausência dela
> significa "reconferido e continua valendo".
>
> **Isso não dispensa reler a evidência antes de executar** (regra 2 das instruções do executor): a
> revalidação é de 01/12 e o repositório recebe commits todos os dias. Deslocamento de linha é comum; três
> arquivos citados em A-095 já não existem.

## Como ler

- **Severidade** — **Crítica**: perda ou vazamento de dado, falha de segurança, fluxo principal quebrado ·
  **Alta**: função importante falha ou dá resultado errado · **Média**: funciona com defeito ou fragilidade ·
  **Baixa**: acabamento e higiene.
- **Confiança** — `confirmado` (li o código que roda e/ou medi em produção) ou `hipótese` (indício forte,
  falta uma verificação que esta sessão não podia fazer sem escrever em produção; o que faltou está dito).
- **Modo** — `EXECUTADO` (rodei comando/consulta e vi o resultado) ou `RASTREADO` (segui o caminho no código).
- Um problema com dez ocorrências é **um** achado com dez locais. Achados com a mesma causa raiz estão sob
  o mesmo grupo **G**.
- Todo número de produção citado foi medido nesta sessão por `SELECT` (sem escrita).

## Contagem

| severidade | achados |
|---|---|
| Crítica | 8 |
| Alta | 33 |
| Média | 34 |
| Baixa | 39 |
| **total** | **114** |

**Como estes números foram obtidos.** 12 varreduras por camada produziram 111 achados brutos; cada um passou
por um cético independente que releu o código antes de o achado entrar aqui. Resultado da verificação:
**76 CONFIRMADO, 19 REFUTADO, 5 PLAUSÍVEL**. Somando as verificações diretas do auditor e a fusão de achados
repetidos sob a mesma causa raiz, restaram 113 entradas — mais **A-114**, encontrado durante a própria
publicação deste relatório, quando o hook de pré-push reprovou um commit que só adiciona documentação.

**16 achados foram corrigidos depois da verificação** — e três deles mudavam a conclusão por completo:

| achado | o que a varredura disse | o que a medição mostrou |
|---|---|---|
| A-007 | "4 dos 6 atendentes veem caixa vazia" | os 4 sem fila são **fixtures de E2E**; os 2 atendentes reais têm fila e ~1.730 contatos cada e estão trabalhando. O defeito real é **6 de 10 perfis serem contas de teste, duas com privilégio de admin/supervisor** |
| A-029 | "rota inexistente derruba 173 de 173 reconciliações" | a chamada é **código morto** no sabor GO (guarda de sabor antes do `fetch`); os 173 `failed` são o **fallback desenhado**, não defeito |
| A-059 | "duas fontes de verdade para papel, com 1 divergência" | existe gatilho `sync_profile_role` que projeta o papel mais alto; **0 inconsistências** nos 10 perfis |

Três achados ficaram formalmente **REFUTADOS** e estão mantidos no relatório, tachados, para registro
(A-048, A-053, A-059) — apagá-los faria a próxima auditoria reabrir a mesma suspeita.

Confiança: **111 `confirmado`**, 3 `hipótese` (A-055, A-081 e a parte não verificada de A-077 — cada um diz o
que faltou para fechar). Modo: **82 `EXECUTADO`**, 31 `RASTREADO`.

**Severidade depois da revalidação de 01/12.** A tabela acima é de `d19cc8d0`. Cinco achados **caíram de
severidade** na releitura de hoje, todos por correção parcial: A-009 Crítica→Alta, A-025 Alta→Média,
A-108 Alta→Média, A-049 Alta→Baixa, A-109 Média→Baixa. Nenhum subiu. Na contagem de hoje isso dá
**7 Crítica, 30 Alta, 34 Média, 36 Baixa** entre os 107 achados que continuam valendo (94 VALE + 11 ALTERADO
+ A-085 parcial + A-055 não verificável), mais os 7 corrigidos/refutados mantidos para registro.

---

# G1 · "Ainda não sei" é tratado como "não pode"

Causa raiz comum: o código decide autorização com o valor-padrão vazio do dado que ainda está carregando (ou
que falhou ao carregar), em vez de separar três estados — carregando, erro, decidido. O resultado é sempre o
mesmo: nega acesso ou mostra vazio para quem tem direito, e não oferece saída.

### A-001 · `ViewRouter` não tem ramo de erro: falha ao ler papel vira "Acesso restrito" nas 55 telas
**Média · confirmado · RASTREADO**
`src/pages/ViewRouter.tsx:118` desestrutura só `{ roles, permissions, loading, permissionsLoading }` de
`useUserRole()` e **não lê `rolesLoadError`**, que o hook expõe (`src/hooks/system/useUserRole.ts:126`).
Em `:134`, `authorized = kitOpen || (!accessLoading && NavigationService.canAccess(currentView, roles, permissions))`.
Com a consulta em erro, `rolesLoading` vira `false` e `roles` continua `[]` (`useUserRole.ts:43`:
`data: roles = []`), então `:150` renderiza `<RestrictedView>`, sem botão de tentar de novo.
Prova de que é lacuna e não decisão: `ProtectedRoute` **tem** esse ramo
(`falhaCarregamentoPapeis` → "Erro ao verificar permissões" com "Tentar Novamente",
`ProtectedRoute.tsx:249-265`). O `ViewRouter`, que governa as 55 vistas do menu, não tem o equivalente.
**Impacto:** uma falha momentânea de rede faz o admin ver "Acesso restrito" em todo o sistema; parece perda
de permissão, não erro de rede.

### A-002 · Tempo de segurança de 7 s manda usuário legítimo para "Acesso negado" e grava auditoria falsa
**Baixa · confirmado · RASTREADO**
`src/components/auth/ProtectedRoute.tsx:81-89` dispara `setSafetyForced(true)` aos 7 s se
`authLoading || rolesLoading`. Com isso `loading` (linha 33) vira `false` enquanto `roles` ainda é `[]`,
`hasRole` devolve `false`, `podeDecidirAcesso` e `semAcesso` ficam `true`, e o componente redireciona para
`/access-denied` **e** chama `logAudit({ action: 'unauthorized_access' })`.
**Atenuante verificado:** falha **fechado** (nega), não abre. Não é falha de segurança.
**Impacto:** em rede lenta o admin é expulso sem explicação, e a trilha de auditoria que serve para
investigar invasão recebe um registro de acesso não autorizado que nunca aconteceu.

### A-003 · Erro de leitura virando lista vazia na comparação de filas
**Baixa · confirmado · RASTREADO**
`src/hooks/business/useQueuesComparison.ts:150` — falha da consulta cai no mesmo caminho do resultado vazio,
e a tela mostra "Nenhuma fila encontrada".
**Impacto:** o supervisor conclui que não há fila configurada quando o que houve foi erro de rede.

### A-004 · `feature_flags` é legível só por admin/supervisor, e todo atendente cai no padrão desligado
**Alta · confirmado · EXECUTADO**
`src/hooks/system/useFeatureFlag.ts:42` lê a tabela direto; a RLS (`supabase/migrations/20261011150527_feature_flags_rollout.sql:101`)
libera só admin/supervisor. Consumidores: `src/components/inbox/RealtimeInboxView.tsx:154`,
`src/hooks/system/useCRMIntegrationEnabled.ts:6`, `src/hooks/contacts/useContactsV2Flags.ts:67`.
**Impacto:** recurso que o gestor liga (Talk-me na caixa de entrada, integração CRM) fica desligado
exatamente para os 6 atendentes, sem mensagem de erro. O gestor testa na própria conta, vê funcionando, e o
atendente continua sem o recurso.

---

# G2 · A regra de acesso está certa no banco e errada para quem precisa do dado

Causa raiz comum: a tabela é protegida por papel (correto), mas a **tela do atendente** depende daquele dado
para funcionar. O front lê a tabela direto em vez de pedir ao servidor o pedaço que o atendente pode ver.

### A-005 · O atendente nunca vê o aviso de conexão caída
**Alta · confirmado · EXECUTADO**
`src/hooks/inbox/useConnectionHealthBanner.ts:49` consulta `whatsapp_connections` direto; a RLS
(`supabase/migrations/20260401001811_…sql:15`) libera só admin/supervisor. O componente
`src/components/inbox/chat/ConnectionHealthBanner.tsx` existe e está montado.
Estado de agora (medido): conexão padrão com `health_status = 'degraded'`.
**Impacto:** a regra do dono diz "o atendente nunca pode mandar mensagem sem saber que a conexão caiu". Hoje
é o contrário: quem vê o aviso é quem não atende. O atendente digita, envia, o banco recusa com
`no_connected_whatsapp_connection` e o cliente fica sem resposta.

### A-006 · `sla_rules` é legível só por admin/supervisor — hoje sem efeito, latente no primeiro cadastro
**Baixa · confirmado · EXECUTADO** · *(severidade e impacto corrigidos após verificação adversarial)*
A policy "SLA rules visible to admins only" (`SELECT USING is_admin_or_supervisor`) é fato, e os consumidores
rodam na sessão do atendente (`src/components/inbox/VirtualizedRealtimeList.tsx:340`,
`src/components/inbox/chat/ChatPanelHeader.tsx:83`).
**Correção:** a varredura afirmou que o atendente cairia no padrão embutido do código. Não é o que acontece —
`src/hooks/sla/useApplicableSLA.ts:110-127`: quando `resolveHierarchy` devolve nulo, o hook consulta
`sla_configurations`, que tem `SELECT USING (true)` para `authenticated` e a linha default "Normal" ativa. O
padrão embutido (`:129`) só vale se nem isso existir. E `sla_rules` tem **0 linhas para todo mundo, inclusive
admin** — logo atendente e admin resolvem exatamente o mesmo prazo hoje.
**Impacto:** nenhum hoje. Fica latente: no dia em que alguém cadastrar a primeira regra em `sla_rules`, o
atendente continuará vendo o prazo da configuração geral, e só ele.

### A-007 · Quatro atendentes sem fila são todos contas de teste — e é isso que está errado
**Alta · confirmado · EXECUTADO** · *(achado reenquadrado após verificação adversarial — a versão original
estava errada)*
A varredura inicial afirmou que "4 dos 6 atendentes veem a caixa de entrada vazia". **Isso é falso.** Medição
nominal (perfis × `user_roles` × `queue_members` × `contacts.assigned_to`, 2026-11-23):

| perfil | papéis | filas ativas | contatos | sessões | mensagens enviadas |
|---|---|---|---|---|---|
| Teste Design | agent | 1 | 1.730 | 0 | 1.468 (última 2026-11-21 12:21) |
| ti Promo | agent | 1 | 1.729 | 0 | 1.315 (última 2026-11-21 16:01) |
| **E2E Teste (CI)** | supervisor | 0 | **218** | **99** | 885 |
| Admin 01 | admin | 1 | 5 | 24 | 51 (última 2026-11-22 15:19) |
| Multiplix Compras | supervisor | 0 | 1 | 0 | 1 |
| **Administrador Teste** | **admin** | 1 | 0 | 0 | 0 |
| **Devin E2E** | agent,supervisor | 0 | 0 | 0 | 0 |
| E2E Padrao / QA Visual / QA Hermes | agent | 0 | 0 | 0/2/0 | 0/0/9 |

Os dois atendentes reais **têm** fila e carteira e **estão trabalhando**. Os 4 sem fila são fixtures de E2E.
O defeito real é outro: **6 dos 10 perfis de produção são contas de teste, e duas delas carregam privilégio
de administração ou supervisão** — `Administrador Teste` é **admin**, `Devin E2E` é `agent,supervisor`, e
`E2E Teste (CI)` é supervisor com **99 sessões, 885 mensagens enviadas e 218 contatos reais atribuídos**.
Pelo `AGENTS.md`, as fixtures de E2E em produção **não podem ser apagadas** — então o caminho é reduzir o
privilégio, não remover a conta.
**Impacto:** metade dos perfis com acesso ao sistema são contas de automação, duas com poder de administrador
ou supervisor; qualquer vazamento de credencial de CI vira acesso administrativo. E toda contagem por pessoa
(painel, relatório, SLA) mistura teste com operação — foi o que fez esta própria auditoria errar o diagnóstico
na primeira passada.
Locais: `profiles`, `user_roles`, `queue_members`; fixtures citadas por nome acima.

# G3 · A autorização que o dono decidiu não é a que o servidor aplica

Causa raiz comum: a decisão do dono separa **operar** de **administrar**, mas o código autoriza pela
permissão de operação (`can_edit_contact`, `is_admin_or_supervisor`, "tem JWT") onde a regra exige admin — ou
não confere nada no servidor e confia na tela.

### A-008 · Qualquer atendente apaga contatos em massa
**Crítica · confirmado · EXECUTADO**
`delete_contacts(p_ids uuid[])` (definição lida no banco) faz
`UPDATE public.contacts SET deleted_at = now() WHERE c.id = ANY(p_ids) AND c.deleted_at IS NULL AND public.can_edit_contact(...)`
— a mesma função que libera o atendente dono ou membro da fila. Gatilho na tela:
`src/components/contacts/BulkActionsBar.tsx:187`; permissão do front em
`src/components/contacts/contactPermissions.ts:5`. A decisão do dono diz: "**Único** que apaga dados em
massa" = admin.
**Impacto:** um dos 6 atendentes pode selecionar e remover de uma vez todos os contatos da fila dele. A tela
só responde "N contato(s) removido(s)"; a perda aparece depois.

### A-009 · Supervisor pode apagar a única conexão de WhatsApp e derrubar o atendimento
**Crítica · confirmado · EXECUTADO**
> **Revalidado em 01/12/2026 · ALTERADO** — o caminho de **exclusão** foi fechado em dois níveis (policy
> `DELETE` = `is_admin` + gate estrito na Edge). O defeito mudou de forma: supervisor não apaga mais a
> conexão, mas **ainda desconecta a instância** (ação `disconnect`, admin/supervisor) e ainda tem `UPDATE`
> total na tabela — "supervisor derruba o atendimento" continua verdadeiro, só deixou de ser irreversível.
> Severidade cai de Crítica para **Alta**.

A policy de `whatsapp_connections` concede `ALL` a `is_admin_or_supervisor(auth.uid())`
(`supabase/migrations/20260319134839_…sql:13,20`); a tela expõe as ações em
`src/components/connections/ConnectionCard.tsx:178,212,232,265`. Em produção existe **uma única** conexão
conectada ("Promo Brindes WhatsApp", `is_default = true`).
**Impacto:** qualquer um dos 3 supervisores apaga a conexão e o atendimento inteiro para. Religar exige novo
QR Code, que pela decisão do dono só o admin pode fazer.

### A-010 · Supervisor também escreve em fila e lista de IPs liberados
**Alta · confirmado · EXECUTADO**
> **Revalidado em 01/12/2026 · ALTERADO** — as policies `ALL` de `queues` e `ip_whitelist` seguem idênticas
> (o defeito principal vale). Mudou o local secundário: `approve-password-reset/index.ts:165` **já exige
> `is_admin`** — não gaste etapa nessa edge.

Mesmo padrão `ALL` + `is_admin_or_supervisor` em `queues` e `ip_whitelist`
(`supabase/migrations/20260410103359_…sql:21`); `approve-password-reset/index.ts:165` segue a mesma regra.
**Impacto:** um supervisor pode apagar uma fila ou esvaziar a lista de IPs liberados — isso tranca todo mundo
fora do sistema — sem passar pelo admin.

### A-011 · QR Code: supervisor consegue pedir, contra a decisão do dono
**Média · confirmado · EXECUTADO**
`get_connection_qr_code` e `get_connection_instance` usam `is_admin_or_supervisor`. A decisão de 2026-11-03,
corrigida pelo dono, é **só admin**.
**Impacto:** o controle de quem religa o número da empresa está mais largo do que o combinado.

### A-012 · `profiles.can_download` é bloqueio só de navegador
**Alta · confirmado · EXECUTADO**
Medição: `can_download = false` nos **10** perfis — a empresa desligou download para todos. As edges
`supabase/functions/get-call-recording/index.ts:168` e
`supabase/functions/recover-message-media/index.ts:143` devolvem o stream **sem consultar o campo**.
**Impacto:** a empresa acredita que download de mídia está desligado (é o que a tela mostra), mas qualquer um
dos 11 usuários baixa gravação de chamada e mídia de conversa chamando a função direto ou copiando a URL. A
política de proteção de dados existe só na tela.

### A-013 · A senha do tronco SIP vai para qualquer usuário autenticado
**Alta · confirmado · RASTREADO**
`supabase/functions/get-sip-password/index.ts:82` devolve
`{ server, user, wsPort, password, profileId }` a qualquer JWT válido, sem checar papel e sem rotação.
**Impacto:** todos os 11 usuários, inclusive quem nunca usa telefone, recebem a senha do ramal (visível no
DevTools). Com ela dá para registrar um softphone fora do sistema e ligar na conta da empresa — inclusive
depois de sair dela. Corrigir exige rotacionar a senha da linha para todo mundo.

### A-014 · Qualquer atendente obtém o link de convite de qualquer grupo de WhatsApp da empresa
**Média · confirmado · RASTREADO**
`supabase/functions/_shared/evolution-control-authz.ts:183` define `READ_ACTIONS` incluindo
`group-invite-code`, `group-participants`, `check-numbers`, `list-instances`; o roteador
(`supabase/functions/evolution-api/index.ts:239`) exige apenas JWT válido para elas.
**Impacto:** qualquer login de atendente (ou um login vazado) gera o convite de qualquer grupo de clientes e
pode repassá-lo. O mesmo caminho transforma o WhatsApp da empresa em consultor de "este número tem WhatsApp?".

### A-015 · `copilot-live`: o primeiro tick não confere propriedade e vaza a agenda de contato alheio
**Alta · confirmado · RASTREADO**
`supabase/functions/copilot-live/index.ts:108,128` consulta `conversation_tasks`
(`select title, remind_at ... eq contact_id, payload.contact_id`) com o cliente de **service_role**
(instanciado em `:41`), antes de qualquer checagem de propriedade do contato.
**Impacto:** um atendente informa o id de um contato de outro atendente e lê os títulos e horários dos
compromissos marcados com aquele cliente — e ainda registra a conversa alheia como sessão própria do copiloto.

### A-016 · Login por passkey de conta desativada passa: a trava citada no código não existe no banco
**Alta · confirmado · EXECUTADO**
`supabase/functions/webauthn/index.ts:125` tem o comentário "Conta desativada é BANIDA no Auth (trigger
`trg_profile_deactivate_ban`, PD-03)" e `isBanned()` só olha `account.banned_until`. O trigger citado **não
existe em produção**. Hoje ninguém tem passkey cadastrada (0 registros).
**Impacto:** porta aberta esperando o primeiro uso — um atendente desligado que tenha cadastrado chave de
acesso continuaria entrando indefinidamente.

### A-017 · Dezoito edges não reconferem `profiles.is_active`: desligado opera por até uma hora
**Média · confirmado · EXECUTADO**
Validam o JWT e seguem, sem checar se o perfil continua ativo. Locais:
`evolution-api/index.ts:94`, `copilot-live/index.ts:51`, `multiplix-send/index.ts:209`,
`talkx-send/index.ts:194`, `external-db-proxy/index.ts:56`, `external-db-bridge/index.ts:172`,
`migrate-media-storage/index.ts:115`, `revoke-auth-sessions/index.ts:251`, `bitrix-api/index.ts:115`,
`talkx-report/index.ts:78`, `get-call-recording/index.ts:139`, `invite-user/index.ts:89`,
`connection-health-check/index.ts:648`, mais `evolution-sync`, `send-email`, `talkx-ai`,
`recover-corrupted-audios`, `auto-close-conversations`, `cleanup-rate-limit-logs`.
**Impacto:** ao desligar um atendente ou supervisor no painel, ele continua por até uma hora (vida do JWT)
enviando mensagens no WhatsApp da empresa, disparando campanhas e consultando a base externa.

### A-018 · Botão "Configurar" da fila aparece para o atendente e o banco recusa a escrita
**Baixa · confirmado · EXECUTADO**
`src/pages/QueueDetails.tsx:82`.
**Impacto:** o atendente clica, recebe erro e abre chamado — a tela promete o que o servidor nega (o
servidor está certo).

### A-019 · Quatro rotas de supervisão sem exigência de papel
**Média · confirmado · EXECUTADO**
`src/routes/AppRoutes.tsx:110-140` — `/queue/:id`, `/queues/comparison`, `/sla` e `/sla/history` usam
`<ProtectedRoute>` **sem** `requiredRoles`. As mesmas telas, abertas pelo menu (`?view=`), exigem
admin/supervisor. No banco, `queues` e `sla_configurations` têm `SELECT USING true` para `authenticated`,
então o dado realmente carrega.
**Impacto:** o atendente que digitar a URL vê a comparação de filas e o SLA da operação inteira, que a
interface esconde dele. Não é dado de cliente; é métrica de desempenho da equipe.

---

# G4 · Exclusão que não exclui, e dado pessoal retido fora de qualquer regra

Causa raiz comum: o sistema trata "excluir" como ocultar, e nunca teve a etapa de eliminação definitiva.
Somando os três depósitos, o dado de um contato "excluído" continua em produção.

### A-020 · Exclusão de contato é apresentada como definitiva e só esconde a linha
**Crítica · confirmado · EXECUTADO**
`delete_contact` e `delete_contacts` (lidas no banco, `SECURITY DEFINER`) fazem apenas
`UPDATE contacts SET deleted_at = now()`. Mensagens, mídia (`whatsapp-media`, `audio-messages`) e gravações
em `calls` permanecem. **Não existe** nenhuma função de eliminação física (`pg_proc` não tem rotina de purga
por contato). Tela: `src/components/contacts/ContactDialogs.tsx:199`,
`src/components/contacts/useContactsCRUD.ts:251`; o aviso de sucesso em
`src/components/contacts/BulkActionsBar.tsx:201` diz "N contato(s) removido(s)".
**Impacto:** o dono registrou a obrigação de atender pedido de exclusão (LGPD art. 18) em até 15 dias
eliminando de verdade. Hoje, atender pelo botão da tela **não cumpre** a obrigação, e nada na interface
avisa isso a quem clica. Exposição legal direta se o titular cobrar comprovação.

### A-021 · O schema de backup `_bkp_261023` guarda dados pessoais de 620 contatos já excluídos
**Alta · confirmado · EXECUTADO**
Existe o schema **`_bkp_261023`** com 9 tabelas, **todas com RLS desligado e 0 policies**.
`_bkp_261023.contacts` tem **3.730 linhas** com `phone`, `email`, `address`, `neighborhood`, `city`,
`state`, `latitude`, `longitude`, `notes` — cópia congelada de 2026-10-23. **620 dessas linhas são de
contatos que hoje estão com `deleted_at` preenchido** na tabela viva.
**Alcance verificado (por isso não é Crítica):** `has_schema_privilege('anon','_bkp_261023','USAGE')` =
`false`, idem para `authenticated`; os grants de `_bkp_261023.contacts` são só para `postgres`. **Não** é
alcançável pela API por usuário logado nem anônimo. Não é falha de controle de acesso — é retenção indevida.
**Impacto:** pedido de exclusão hoje deixa o dado em três lugares: tabela viva com `deleted_at`,
mensagens/mídia, e esta cópia. Nenhum dos três é tocado pelo botão "excluir".

### A-022 · 1.022 contatos "excluídos" seguem no banco
**Média · confirmado · EXECUTADO**
`select count(*) from contacts where deleted_at is not null` → **1.022**. É o tamanho do passivo de dados que
o sistema diz ter apagado.

---

# G5 · O SLA mede o prazo errado e não avisa ninguém

Causa raiz comum: o prazo, a contagem do tempo e a notificação foram implementados antes da decisão do dono
(15/30 min, só em horário comercial, com push/e-mail por nível) e nunca foram reconciliados com ela.

### A-023 · O prazo de primeira resposta em produção é 5 minutos, não 15/30
**Crítica · confirmado · EXECUTADO**
`sla_configurations` tem 3 linhas; a **default ativa é "Normal" com `first_response_minutes = 5`** e
`resolution_minutes = 60`. A função `resolve_applicable_first_response_minutes` (lida no banco) termina em
`coalesce(v_minutes, 5)` — 5 minutos tanto pela configuração quanto pelo fallback. Consumidores:
`src/hooks/sla/useApplicableSLA.ts:21`, `src/hooks/sla/useSLACalculation.ts:26`,
`src/components/inbox/VirtualizedRealtimeList.tsx:332`.
**Impacto:** o indicador acusa violação em 5 minutos e marca como violada a maior parte das conversas
medidas. O supervisor não separa atraso real de alarme falso, e o indicador perde a função de cobrar a equipe.

### A-024 · O relógio do SLA não para fora do horário comercial
**Alta · confirmado · EXECUTADO**
`src/hooks/sla/useSLACalculation.ts:70` e, no banco, `register_first_response_internal` (prazo em
`make_interval` sobre tempo corrido). O único leitor de `business_hours` hoje é
`supabase/functions/talkx-send/index.ts:533`.
**Impacto:** mensagem que chega sábado à noite já nasce violada na segunda de manhã. O atendente é cobrado
por hora em que não deveria estar atendendo.

### A-025 · SLA não gera push, e-mail nem alerta de fila: o aviso morre no aviso da aba aberta
**Alta · confirmado · EXECUTADO**
> **Revalidado em 01/12/2026 · ALTERADO** — passou a existir trilha auditável populada (`sla_alert_events`,
> 85 linhas) e escalonamento automático por cron em `sla_violations`. **Permanece:** zero push server-side,
> zero e-mail, zero alerta de fila — o alerta e o próprio registro ainda dependem de aba aberta. Severidade
> cai de Alta para **Média**.

`src/hooks/sla/useSLANotifications.ts:298` só mostra aviso na tela. No banco, `record_sla_alert` (que
inseriria em `sla_alert_events`) e `resolve_sla_alert` **nunca são chamadas**, e **`sla_alert_events` tem 0
linhas**. Nenhum dos 30 cron jobs ativos é de SLA.
**Impacto:** ninguém é avisado de SLA estourado fora da tela — atendente com aba fechada, supervisor e admin
não recebem nada, e não existe histórico para auditar. Fila sem gente passa o dia sem ninguém perceber. A
regra do dono (push a atendente+supervisor no vermelho, e-mail ao supervisor em 1 h, admin com 3+ no
vermelho na mesma fila) não tem nenhuma das três pernas.

---

# G6 · A conversa nasce aberta e nunca encerra

Causa raiz comum: existem três mecanismos de encerramento previstos (manual, arquivamento aos 30 dias,
auto-fechamento por inatividade) e nenhum dos dois automáticos está ligado a um agendador.

### A-026 · Metade da base está "aberta" sem significado operacional
**Alta · confirmado · EXECUTADO**
3.999 contatos ativos; `conversation_status`: **3.990 `open`**, 1 `waiting`, 8 `resolved`. **2.015** estão
`open` sem nenhuma alteração há mais de 30 dias. `conversation_events` tem 10 eventos nos últimos 30 dias e
**nenhuma transferência em toda a história da tabela**.
**Impacto:** a fila de atendimento não distingue "cliente esperando resposta" de "conversa de seis meses
atrás". O atendente não sabe o que atender; qualquer contagem de conversas abertas é inútil para decidir.

### A-027 · O arquivamento automático aos 30 dias não existe
**Alta · confirmado · EXECUTADO**
A regra do dono prevê arquivamento após 30 dias sem interação. Verifiquei os **30 cron jobs ativos** um por
um: nenhum faz isso. Não há migration correspondente.

### A-028 · Auto-fechamento por inatividade: o painel salva e nada roda — e o executor nem fecha a conversa
**Média · confirmado · EXECUTADO**
`supabase/functions/auto-close-conversations/index.ts:105` exige `x-cron-secret` **ou** JWT admin/supervisor,
e **nenhum dos 30 cron jobs a chama**. Pior: em `:185` o executor apenas **retira o atendente**, sem mudar
`conversation_status`. Painel: `src/components/settings/AutomationSettings.tsx:101`,
`src/hooks/inbox/useAutoCloseConversations.ts:38`. Banco: `auto_close_config.is_enabled = false`,
`inactivity_hours = 24`.
**Impacto:** se o dono ligar na tela, ela confirma "Configuração salva" e nada acontece. E se alguém agendar
a função achando que está pronta, 3.990 conversas perdem o atendente de uma vez e voltam para a fila sem
dono, sem sair da caixa de entrada.

---

# G7 · Entrega de mensagem sem prazo e sem reconciliação que funcione

Causa raiz comum: o caminho de envio foi construído com idempotência e claim (bem feito), mas o passo final
— falar com a Evolution GO — não tem prazo, e o mecanismo que deveria resolver a dúvida consulta uma rota
que não existe. O resultado é a mensagem presa, sem ninguém saber.

### A-029 · No sabor GO da Evolution não existe sonda de histórico: todo envio ambíguo cai na resolução manual
**Alta · confirmado · EXECUTADO** · *(achado reenquadrado após verificação adversarial)*
A varredura inicial afirmou que `_shared/effect-reconcile.ts:374` chama uma rota inexistente e que por isso
"173 de 173 jobs falharam". **A causa raiz alegada não existe:** `probeProviderReadOnly` tem guarda de sabor
**antes** de montar a URL ou chamar a rede —
`effect-reconcile.ts:356-358`: `if ((Deno.env.get("EVOLUTION_API_FLAVOR") ?? "go") !== "v2") { return { state: "unconfirmed", detail: { reason: "provider_history_unsupported" } } }`.
Com o padrão `go`, a chamada da linha 374 é **código morto**: nunca executa, não há 404 e não há rota errada.
O que é fato medido: `ai_jobs` com `kind = 'effect.reconcile'` tem **173 jobs, todos `failed`**, o último em
2026-11-14 15:15:46 — e isso é **o desenho**: no sabor GO não há como consultar o histórico do provedor, a
confirmação primária é o recibo durável do webhook (`effect-reconcile.ts:425-437`) e o resto cai na resolução
manual. Não é perda de dado.
**Impacto que permanece:** toda mensagem cujo recibo não chegar fica dependendo de uma pessoa abrir aquela
conversa e decidir (ver A-030). O painel de execução mostra 173 jobs "failed" que são comportamento esperado,
o que torna impossível distinguir, pelo indicador, um problema real de um fallback normal.
Locais: `supabase/functions/_shared/effect-reconcile.ts:356-358` (guarda), `:374` (código morto),
`:425-437` (confirmação primária).

### A-030 · Mensagem presa em "enviando" há nove dias, e a descoberta depende de abrir aquela conversa
**Alta · confirmado · EXECUTADO**
`messages` id `11939628-5565-4ef8-9a8b-8b8307902838`, `status='sending'`,
`created_at = 2026-11-14 15:15:39`, `delivery_post_started_at = 2026-11-14 15:15:42`,
`manually_resolved_at = NULL`.
O que **funciona**: o sweeper (`sweep_stuck_outbound_messages`, cron de 1 minuto) a moveu para resolução
manual, e o painel existe e está completo (`src/components/inbox/chat/UnconfirmedMessagesPanel.tsx:40` +
RPC `resolve_unconfirmed_message`).
O que **falta**: alcance. `src/hooks/delivery/useUnconfirmedMessages.ts:82` recebe
`(conversationContactId, conversationGroupId)` com `enabled: !!conversationContactId || !!conversationGroupId`
— não existe visão agregada. `sweep_stuck_outbound_messages` devolve o contador `awaiting_manual` e **nada o
lê nem alerta**.
**Impacto:** o atendente achou que a mensagem saiu; o cliente nunca recebeu; ninguém descobre a menos que
alguém reabra exatamente aquela conversa.

### A-031 · O POST de entrega para a Evolution GO não tem prazo
**Crítica · confirmado · RASTREADO**
`supabase/functions/message-delivery/index.ts:468` chama `send(...)` passando `undefined` no 7º argumento,
que é o `signal` — único caminho de envio sem `AbortController`. Mesmo padrão em
`supabase/functions/_shared/effect-reconcile.ts:412` (fetcher padrão sem prazo).
**Impacto:** quando o WhatsApp da empresa fica lento (hoje a conexão está `degraded`), o atendente clica em
enviar e a mensagem trava em "enviando" sem resposta; o processo fica preso no servidor em vez de falhar
rápido, e o sistema aguenta menos envios simultâneos justamente quando o provedor está ruim.

### A-032 · Outros nove caminhos de terceiro sem prazo
**Média · confirmado · RASTREADO**
`_shared/gmail-helpers.ts:145` (renovação do token do Google), `gmail-send/index.ts:93`,
`bitrix-api/index.ts:224`, `connection-health-check/index.ts:374`, `send-email/index.ts:108`,
`sentiment-alert/index.ts:173`, `send-scheduled-report/index.ts:371`, `talkx-ai/index.ts:589`,
`evolution-api/index.ts:1247` (reconfigurar webhook, o botão usado justamente quando a conexão está ruim).
**Impacto:** se Google, Bitrix, o serviço de e-mail ou a Evolution ficarem lentos, a ação do usuário fica
pendurada sem erro e sem resposta, em vez de falhar em segundos e permitir nova tentativa.

### A-033 · `ai-proxy` chama o provedor de IA sem prazo no caminho de produção
**Alta · confirmado · RASTREADO**
`supabase/functions/ai-proxy/index.ts:777` — só o modo diagnóstico tem prazo.
**Impacto:** se o fornecedor travar, sugestão de resposta, resumo e transcrição ficam pendurados em vez de
falhar e cair no provedor de reserva. O botão gira sem fim e o custo de execução continua correndo.

### A-034 · 429 do provedor de IA é repetido em ~1,5 s ignorando o `Retry-After`
**Média · confirmado · RASTREADO**
`supabase/functions/_shared/ai-providers.ts:235`.
**Impacto:** quando o fornecedor avisa "espere X segundos", o sistema insiste três vezes em um segundo e
meio — isso costuma estender a punição, transformar lentidão momentânea em IA indisponível para todos e
gastar cota.

---

# G8 · Fila que falha em silêncio enquanto o painel mostra verde

Causa raiz comum: o agendador mede "a chamada HTTP saiu", não "o trabalho andou". Com isso o painel de
execuções fica verde enquanto a fila não anda.

### A-035 · A fila do CRM está parada desde setembro e o job de 2 em 2 minutos sai verde
**Crítica · confirmado · EXECUTADO**
Medição em `crm_sync_outbox`: **474 `pending`**, 6 `failed`, 1 `dead_letter`; o registro mais antigo é de
**2026-09-26 17:03 UTC**. O cron `crm-sync-outbox`
(`supabase/migrations/20261016011302_crm_sync_outbox_cron.sql:73`) roda a cada 2 minutos e reporta sucesso.
O plano B (`.github/workflows/crm-sync-worker.yml:31-33`) está com o `schedule` comentado, e o comentário em
`:9-21` afirma que "nenhum job chama" o drenador — ao vivo são 30 jobs e um deles **é** o drenador: o
diagnóstico escrito no repositório está desatualizado.
**Impacto:** 474 contatos esperam há quase dois meses para entrar no CRM e nunca vão entrar, enquanto o
painel mostra verde a cada 2 minutos. O comercial perde o histórico desses atendimentos.

### A-036 · Copiloto RADAR falha em 68% dos ticks e o gatilho continua enfileirando
**Média · confirmado · EXECUTADO**
Medição em `ai_jobs`: `copilot.tick` com **5.110 `failed`** contra **2.372 `succeeded`** e 3
`outcome_unknown`; último tick em 2026-11-21 16:06. Causas apontadas: orçamento de IA e disjuntor
(`supabase/functions/ai-jobs-worker/index.ts:287`, `supabase/migrations/20261115010000_copilot_live_motor.sql:94`).
**Impacto:** o copiloto parou de sugerir resposta e ninguém foi avisado — a tela simplesmente não mostra
sugestão. O orçamento estourou e o sistema segue tentando a cada mensagem.

### A-037 · 911 mensagens `failed` acumuladas sem nenhum alerta agregado
**Média · confirmado · EXECUTADO**
`select count(*) from messages where status='failed'` → **911**; a mais recente de 2026-11-14.
`message_attempts` tem 188 linhas, das quais **157 são `conexao_de_teste`** (fixture E2E) e 1
`nunca_despachada`.
**Impacto:** não existe medida real da taxa de falha de envio — o histórico de tentativas é quase todo de
teste — e ninguém é avisado quando o número de falhas cresce.

### A-038 · Auditoria de departamento nunca grava: só há policy de `SELECT` e o front descarta o erro
**Média · confirmado · EXECUTADO**
`department_audit_logs` tem apenas policy de `SELECT`; o front faz três `INSERT` e ignora a falha
(`src/hooks/team-chat/useDepartmentManagement.ts:159,183,207`); endurecimento em
`supabase/migrations/20260928530000_…`.
**Impacto:** quem adicionou ou tirou alguém de um departamento não fica registrado; a tela de histórico
aparece sempre vazia. Hoje é latente (0 departamentos), e passa a valer no primeiro uso.

---

# G9 · O nome da regra diz admin e o código diz admin-ou-supervisor

Causa raiz comum: as policies foram escritas com `is_admin_or_supervisor` por conveniência e batizadas de
"Admins can…". O nome virou documentação e ninguém revisou o conteúdo.

### A-039 · Supervisor pode desativar o perfil dos admins e trancar o dono fora do sistema
**Crítica · confirmado · EXECUTADO**
Policies de `public.profiles` lidas no banco: a policy chamada **"Admins can update any profile"** é
`UPDATE` com `USING is_admin_or_supervisor(auth.uid())` e `WITH CHECK is_admin_or_supervisor(auth.uid())`.
A policy "Block sensitive field changes by non-admins" é **permissiva** e tem o ramo
`is_admin_or_supervisor(auth.uid()) OR (…campos iguais aos próprios…)` — como policies permissivas são
somadas (basta uma passar), o ramo de supervisor já autoriza. Nada protege `is_active`.
Consequência no login: `supabase/functions/auth-login/index.ts:347` barra perfil inativo.
**Impacto:** qualquer um dos 3 supervisores pode, com uma requisição, desativar os 2 admins, derrubar a
sessão deles e impedir que entrem de novo. O dono perde o acesso ao próprio sistema e não tem como se
reverter sozinho.

---

# G10 · Arquivo enviado e metadado de contato fora da regra de visibilidade

Causa raiz comum: a tabela `contacts` é protegida por propriedade (`can_edit_contact`), mas os arquivos
derivados dela ficam num bucket cuja policy só pergunta "está logado?". O caminho do arquivo carrega o
identificador do contato, então a listagem do bucket é, na prática, uma exportação da base.

### A-040 · O bucket `avatars` é legível por qualquer usuário logado e os nomes dos arquivos são os identificadores dos contatos
**Alta · confirmado · EXECUTADO**
Policy em `storage.objects`: **`avatars authenticated read` = `SELECT USING (bucket_id = 'avatars')`** para
o papel `authenticated` — sem nenhum filtro por dono ou fila. O bucket tem **4.291 objetos** e os nomes
seguem o padrão `avatars/<identificador-do-contato>_<timestamp>.jpg` (ex.:
`avatars/100004689629199_1788292805061.jpg`). As policies de escrita/exclusão filtram por
`(storage.foldername(name))[1] = auth.uid()`, que **nunca casa** com esse layout — então só a leitura larga
está em vigor.
**Impacto:** qualquer um dos 6 atendentes lista o bucket e extrai a relação completa de identificadores de
~4 mil clientes, inclusive de conversas que não são dele nem da fila dele — exatamente o que a RLS de
`contacts` existe para impedir. É base pronta para sair da empresa.

### A-041 · A foto de 3.279 contatos está quebrada: URL pública gravada para bucket privado
**Alta · confirmado · EXECUTADO**
`supabase/functions/batch-fetch-avatars/index.ts:123` grava URL no formato `/object/public/…` para o bucket
`avatars`, que é **privado**. Medição: **3.279 dos 3.282** contatos com `avatar_url` preenchido têm URL
`/object/public/`. Mesmo erro no upload do avatar do próprio usuário
(`src/components/settings/AvatarUpload.tsx:79`, `getPublicUrl` em bucket privado) — latente porque os 10
perfis estão com `avatar_url` nulo. Quem renderiza cru: `src/components/inbox/NewConversationModal.tsx:90`,
`src/components/inbox/ForwardMessageDialog.tsx:166`.
**Impacto:** o atendente não vê a foto de nenhum cliente na caixa de entrada, no modal de nova conversa nem
ao encaminhar mensagem — identificação visual perdida em ~3,3 mil contatos. E o cron de avatares gasta
chamada na Evolution todo dia para gravar um link morto.

### A-042 · Dois layouts de caminho convivem no bucket `avatars`
**Baixa · confirmado · EXECUTADO** · *(reenquadrado após verificação adversarial)*
A varredura afirmou que as policies de escrita estão "mortas" por exigirem
`(storage.foldername(name))[1] = auth.uid()`. **Está errado:** `avatars owner insert` tem
`with_check ((bucket_id = 'avatars') AND (((storage.foldername(name))[1] = (auth.uid())::text) OR is_admin(auth.uid())))`
e `avatars owner update` tem o mesmo ramo `OR is_admin(...)` — e esse ramo é usado de verdade:
`src/components/admin/useAdminData.ts:371-376,462-466` grava com nome na raiz do bucket. Só a policy de
`DELETE` fica sem o ramo de admin. Além disso, os 4.291 objetos de contato são escritos por
`supabase/functions/batch-fetch-avatars/index.ts:20` com **`service_role`**, que não passa por RLS nenhuma; e
`_shared/evolution-helpers.ts:396-398` documenta que o objeto é sobrescrito e nunca removido — nenhum caminho
do produto apaga avatar de contato.
**Impacto que permanece:** dois layouts de caminho no mesmo bucket (`<uuid>.ext` para perfil de usuário,
`avatars/<identificador>_<ts>.jpg` para contato) tornam qualquer regra por dono difícil de escrever — é o que
precisa ser resolvido antes de A-040. Não é defeito com impacto próprio.

### A-043 · Três buckets de arquivo enviado por usuário são públicos
**Baixa · confirmado · EXECUTADO**
`storage.buckets` com `public = true`: **`audio-memes`, `custom-emojis`, `stickers`**.
**Impacto:** áudio, figurinha e emoji enviados por atendente ficam acessíveis por link a quem não tem conta.
Não é conversa de cliente, mas é conteúdo interno exposto permanentemente.

---

# G11 · O CI roda, fica vermelho e não impede nada

Causa raiz comum: o perímetro de checks obrigatórios tem três contextos e o resto dos jobs é informativo. Os
comentários nos próprios workflows afirmam o contrário do que a proteção de branch mostra.

### A-044 · Só três checks bloqueiam merge na `main`, e o E2E não é um deles
**Alta · confirmado · EXECUTADO**
> **Revalidado em 01/12/2026 · ALTERADO** — o perímetro deixou de ser 3 checks e passou a 4 (entrou `Replay
> local das migrations`), e o `ci-gate` ganhou `lint-ratchet` no `needs`. O título "só três checks" está
> desatualizado; a conclusão continua valendo: Playwright (e2e) e mutação do mapa seguem informativos e a
> suíte logada só roda pós-merge.

`github_get_branch_protection` em `main`:
`required_status_checks.contexts = ["🏗️ Build", "🔎 TypeCheck", "✅ CI Gate (required check)"]`,
`strict: true`, `enforce_admins: true`, histórico linear, sem force-push, **sem revisão obrigatória**.
O job `ci-gate` (`.github/workflows/ci.yml:407-412`) agrega
`needs: [typecheck, unit-tests, node-scripts, edge-contracts, build, security, workflow-lint]` — **`e2e` e
`mutation-mapa` não estão na lista** e nenhum dos dois é contexto obrigatório. O job `e2e` existe, roda e
não decide nada. A suíte logada (`e2e-logado.yml:12-18`) roda por `workflow_run`, **depois** do merge.
**Impacto:** uma quebra de fluxo de tela pega pelo Playwright aparece vermelha no PR e o merge segue; só é
descoberta depois de ir para produção.

### A-045 · A suíte logada está quebrada na `main` agora, com 6 testes falhando
**Alta · confirmado · EXECUTADO**
Run `45080771797` ("E2E logado", `main`, sha `d19cc8d0` — o commit auditado): **failure**, job
`authenticated-1-of-3`, passo "Validar grupo e executar a suíte no backend descartável". O workflow abriu a
issue [adm01-debug/Zapp_Web_V2#3328](https://github.com/adm01-debug/Zapp_Web_V2/issues/3328) às 23:16 UTC:
"A suite logada falhou com 6 teste(s) quebrado(s)". Falha repetida: **5 dos 12 últimos runs com falha na
`main` são "E2E logado"** (22/11 22:59, 22/11 13:02, 22/11 03:30, 21/11 16:54, 21/11 15:55).
**Correção de documentação:** `docs/PRONTO_PRODUCAO.md` atribui isso a corte por limite de 15 min com
status `CANCELLED`. Hoje não é tempo: são 6 testes reprovando (`conclusion=failure`).
**Impacto:** nenhum fluxo logado — login, caixa de entrada, contatos, filas — tem prova automática na `main`.
É a lacuna que mantém 5 dos 9 fluxos críticos como "NÃO VERIFICADO".

### A-046 · O alerta da suíte logada identifica os testes por hash, não por nome
**Média · confirmado · EXECUTADO**
A issue #3328 lista `chromium-authenticated:1a713c503f9c…` (6 hashes de 64 caracteres) e nada mais: nenhum
título de teste, arquivo ou mensagem de erro.
**Impacto:** quem for consertar precisa baixar o artefato do run e decodificar o hash antes de começar. O
único aviso de que os fluxos logados quebraram existe, dispara e não serve.

### A-047 · ~~ESLint não roda no CI~~ — **JÁ CORRIGIDO NA `MAIN`** (reconferido em 2026-12-01)
**Alta · confirmado · EXECUTADO** · *(o achado era verdadeiro em `d19cc8d0`; foi resolvido depois)*
> **Revalidado em 01/12/2026 · CORRIGIDO** — o portão passou a existir. Job `🧵 Lint ratchet` em
> `.github/workflows/ci.yml:211`, roda `lint-ratchet.mjs --base` em `:248`, está no `needs` do `ci-gate`
> (`:458`) e o gate reprova em `:473` — sem exceção para rascunho. Commit `57f6063f` (#3377). Sobra só a
> redução do baseline (~531 ocorrências), que é a etapa 267 e não este achado. **Não medido:** o perímetro
> ao vivo (`branches/main/protection` responde 403 ao token desta sessão).

**Como estava em `d19cc8d0` (22/11):** em `ci.yml` as únicas menções a lint eram `workflow-lint`
(actionlint/shellcheck/zizmor, que olha YAML) e o teste de unidade de uma regra própria
(`scripts/eslint/no-secret-compare.unit.mjs`). O `lint` do projeto é `node scripts/ci/lint-ratchet.mjs`
(`package.json:19`) e **nenhum job o chamava** — só `.husky/pre-push`, cujo comentário citava um job
"Lint & TypeCheck" inexistente. Baseline com **542 ocorrências em 319 arquivos**.
**Como está em `6f10751a` (01/12), medido:** existe o job **`lint-ratchet`** (`ci.yml:211`), que roda
`node scripts/ci/lint-ratchet.mjs --base "${BASE_SHA:-HEAD^}"` (`:248`) e **está no `needs` do `ci-gate`**
(`:458`) — ou seja, dívida nova de lint agora **reprova o PR**. O comentário em `:206-210` registra
exatamente o motivo ("PR aberta pela web nao passa pelo hook de ninguem e entrava com divida nova de lint
sem ninguem ver"). O baseline caiu para **538**, com 531 em uso e 7 já pagas.
**O que permanece:** as ~531 ocorrências do baseline continuam lá — a campanha de redução (etapa 267) segue
valendo. O portão, que era o problema, **existe**.

### A-048 · ~~Dependency Review e CodeQL vermelhos sem impedir merge~~ — REFUTADO
**Baixa · confirmado · EXECUTADO** · *(refutado na verificação adversarial; mantido no relatório para registro)*
> **Revalidado em 01/12/2026 · SEGUE REFUTADO** — continua sem defeito próprio.
> `dependency-review.yml:4-5` não promete travar merge, só deixar o check vermelho; os dois workflows estão
> **verdes** hoje, e o baseline versionado cobre os 4 contextos. **Não medido:** drift de perímetro ao vivo
> (403 em `branches/main/protection`; `rules/branches/main` volta `[]`).

O fato de infraestrutura é verdadeiro e já está em A-044 (os contextos obrigatórios são Build, TypeCheck e CI
Gate, sem revisão obrigatória). O que **não** se sustenta é tratar isso como defeito destes dois workflows:
`.github/workflows/dependency-review.yml:3-5` diz textualmente "falha: check fica vermelho se o PR adicionar
dependência com CVE" e "avisa: autor e revisores pelo check do GitHub" — **em nenhum ponto promete travar
merge**. O workflow roda em todo PR não-fork (`:16-18`, `fail-on-severity: high`) e fica visível. O perímetro
de 3 checks confere com o baseline versionado (`scripts/ci/github-settings-baseline.json`,
`required_approving_review_count = 0`), isto é: não há regressão nem drift, e sim decisão registrada do dono
("CI mínimo"), reforçada pela regra do `AGENTS.md` de só mergear com CI verde.
**Conclusão:** não é achado próprio. A decisão de perímetro continua valendo como item de A-044, para o dono
reavaliar se quiser.

### A-049 · CodeQL está cego para produção: 9 dos 10 alertas altos vêm de um despejo de 65 MB de código de outras branches
**Alta · confirmado · EXECUTADO**
> **Revalidado em 01/12/2026 · ALTERADO** — o commit `51918129` tirou 1.029 arquivos de `analise-prs`; o que
> restou é quase todo `.json`/`.md` (1305 + 1256), que o CodeQL JS/TS praticamente não analisa. **O sintoma
> descrito deixou de ser verdade** — hoje o único alerta CodeQL aberto é o de produção. Permanece a causa de
> configuração (sem exclusão de `analise-prs`) e os 45 MB versionados inflando clone e cache: virou incômodo
> de custo, não de cegueira. Severidade cai de Alta para **Baixa**.

`.github/codeql/codeql-config.yml:9` não exclui `analise-prs/`, que tem **3.663 arquivos e 65 MB**
versionados (`du -sh`, `find | wc -l`) — código de outras branches commitado no repositório.
**Impacto:** quem abre a aba de segurança vê uma pilha de alertas de arquivo que não roda e desiste; o
alerta real de um script de CI fica no meio do ruído. Também infla clone e cache de CI.

### A-050 · A CSP de produção é só observação
**Média · confirmado · EXECUTADO**
`vercel.json:50` define apenas `Content-Security-Policy-Report-Only`; **não existe** o header
`Content-Security-Policy`. A guarda `scripts/ci/vercel-config.unit.mjs:52` aprova a política sem notar isso.
**Impacto:** o CI garante por escrito que a política de segurança do navegador está certa, mas em produção
ela só observa — um script injetado executaria e apenas geraria relatório.

### A-051 · SAST saiu do PR: CodeQL roda 1×/dia na `main` e o alerta não chega a nenhuma issue
**Média · confirmado · EXECUTADO**
`.github/workflows/codeql.yml:17`. O comentário em `:68` afirma que "o check do job 'analyze' é required na
branch protection" — os contextos obrigatórios medidos ao vivo são apenas Build, TypeCheck e CI Gate, então
a justificativa escrita para separar o job em dois está baseada em fato falso.
**Impacto:** falha de segurança detectável por varredura automática fica em produção pelo menos um dia e
depois dorme na aba de segurança, sem interromper ninguém.

### A-052 · O alerta de falha na `main` só dispara em `failure`
**Média · confirmado · RASTREADO**
`.github/workflows/notifica-falha-main.yml:35` — run `cancelled` ou estourado por tempo não abre issue.
**Impacto:** se a suíte pós-merge for cortada por tempo em vez de reprovar, a `main` fica sem prova e
ninguém recebe aviso. Era exatamente o cenário descrito em `PRONTO_PRODUCAO.md`.

### A-053 · ~~`types-sync` liga auto-merge e destrava os próprios checks~~ — REFUTADO
**Baixa · confirmado · EXECUTADO** · *(refutado na verificação adversarial; mantido para registro)*
> **Revalidado em 01/12/2026 · SEGUE REFUTADO** — a refutação ficou mais forte por um caminho
> que a auditoria não olhou: o approve de `types-sync.yml:754` só libera run em `status: action_required`
> (`:739`) e está recortado por `head_branch: automation/types-sync` (`:737`) — liberar execução não pula
> check; o `gh pr merge --auto --squash` de `:780` continua sujeito aos contextos obrigatórios.
> **Dependência a registrar:** a segurança do `--auto` repousa nesses contextos, que não foi possível medir
> (403).

Os trechos existem (`.github/workflows/types-sync.yml:779` `gh pr merge --auto --squash`, `:754-757`
`github.rest.actions.approveWorkflowRun`), mas a leitura estava errada em dois pontos. **(1)**
`approveWorkflowRun` não pula check: ele **libera** execuções que nasceram em `status: 'action_required'`
(`:739`) para rodar — os checks rodam e precisam passar. **(2)** o auto-merge só conclui com os 3 checks
obrigatórios verdes, e `TypeCheck` é justamente o que pega mudança de schema incompatível, porque o diff se
limita a artefatos gerados (o resumo do job em `:789-794` lista `types.ts`, `schema-catalog.json`,
`schema-manifest.json` e `grants-baseline.json` — nada de código de execução). Mergear sem aprovação humana é
política explícita do dono no `AGENTS.md`.
**Conclusão:** não é achado.

### A-054 · O deploy das edges publica antes de validar e não reverte quando o teste de fumaça falha
**Média · confirmado · EXECUTADO**
Run `45045688848` ("Deploy Edge Functions (all)", `main`, sha `1f71f25d`, 2026-11-22 16:46): **failure** no
passo 22, "Executar smoke positivo e negativo por funcao". O run seguinte (sha `7a351f77`, 17:09) passou —
ou seja, ficou ~23 min com a versão no ar sem verificação, e a correção veio por acaso, no próximo push.
**Impacto:** falha de fumaça não impede a versão de estar no ar, e não existe reversão automática.

### A-055 · O caminho para retirar segredos de servidor da Vercel recebe um token somente leitura
**Alta · hipótese · RASTREADO**
> **Revalidado em 01/12/2026 · NÃO VERIFICÁVEL** — o código confere e não mudou (`vercel-env-cleanup.yml:54`
> usa `VERCEL_READONLY_TOKEN`; o script emite `DELETE` em `scripts/ci/vercel-env-cleanup.mjs:175` e já prevê
> o 403 em `:100-101`). Novo: o workflow **não roda desde 19/10/2026** (2 runs, ambos success), então
> nenhuma limpeza foi aplicada depois da auditoria. **O bloqueio ficou medido com precisão, e corrige o que
> esta auditoria supôs:** o conector Vercel desta sessão **está na equipe certa** — `list_teams` devolve uma
> única equipe, `juca` / slug `juca1` / `team_QyN41X0q8hrqhW80AwokbFLv`, a mesma que o comentário do Vercel na
> PR [#3526](https://github.com/adm01-debug/Zapp_Web_V2/pull/3526) aponta como dona do projeto — mas **não vê
> o projeto**: `GET /v9/projects/zapp_web_v2` → **404 not_found**, `GET /v10/projects/prj_J4wb…/env` →
> **404 not_found**, `list_projects` nessa equipe → **0 projetos**. Não é conta errada: é **escopo de projeto
> não concedido ao conector**. Para fechar, o dono precisa dar ao conector acesso ao projeto `zapp_web_v2` ou
> fornecer um token com esse acesso.

`.github/workflows/vercel-env-cleanup.yml:54` entrega ao `scripts/ci/vercel-env-cleanup.mjs` um token que,
pela leitura do workflow, não tem permissão de escrita.
**NÃO VERIFICADO:** não consegui confirmar quais variáveis existem hoje no painel da Vercel nem o escopo
real do token — a conta conectada a esta sessão tem **0 projetos** visíveis (`list_teams` → só a equipe
`juca`). Faltou: acesso ao projeto Vercel. *(Em 01/12 ficou claro que a equipe é a correta e o que falta é
escopo de projeto — ver a linha de revalidação acima.)*
**Impacto (se confirmado):** chave de servidor continuaria guardada na Vercel, legível por qualquer build de
preview, e a ferramenta criada para removê-la não conseguiria removê-la.

---

# G12 · Segredos e superfície de terceiros

### A-056 · A integração do N8N é autenticada com a chave `service_role` do Supabase
**Crítica · confirmado · RASTREADO**
`supabase/functions/sync-call-records/index.ts:156-160` compara o Bearer recebido com
`SUPABASE_SERVICE_ROLE_KEY` via `timingSafeStringEqual` — ou seja, o N8N guarda a chave que ignora toda a
RLS, só para chamar este endpoint. O comentário no código admite: "exige a service_role (segredo que ja
existe, nenhum novo)".
**Impacto:** a senha mestra do banco está dentro de uma ferramenta de automação de terceiros. Se aquela
conta for invadida — ou se um ex-funcionário tiver acesso a ela — o invasor lê e apaga tudo: 3.999 contatos,
todas as conversas e os usuários, sem passar por nenhuma permissão do sistema. **Nenhum valor de segredo foi
lido nem registrado nesta auditoria; só o local e o tipo.**

### A-057 · Credencial errada da Evolution aparece ao operador como "Desconectado"
**Baixa · confirmado · RASTREADO**
O erro de autenticação é mapeado para o mesmo estado de conexão caída.
**Impacto:** o admin tenta religar com QR Code quando o problema é a chave da API — conserto errado,
tentativas repetidas contra o provedor.

---

# G13 · Dois estados para o mesmo fato, duas implementações para a mesma regra

Causa raiz comum: o sistema cresceu duplicando o lugar onde um fato é guardado ou uma regra é escrita, sem
aposentar o anterior. Hoje as duplicatas concordam em quase tudo — o defeito é que nada garante que
continuem concordando.

### A-058 · A conexão relata dois estados contraditórios
**Alta · confirmado · EXECUTADO**
`whatsapp_connections` da conexão padrão: `status = 'connected'`, `health_status = 'degraded'`,
`health_reason = NULL`, `retry_count = 0`, `last_health_check = 2026-11-22 23:42:02`. Dois campos escritos
por caminhos diferentes (`status` pela sincronização com a Evolution; `health_status`/`health_reason` pela
sonda `connection-health-check`), sem nenhuma regra que os reconcilie.
**Impacto:** a regra dos três níveis do dono depende de um estado único. Hoje a tela pode dizer "conectado"
enquanto a sonda já viu degradação, e ninguém é avisado porque o motivo está nulo — a escalada por motivo
(`phantom_session`, `stale_session`, `webhook_silent`) não tem o que classificar.

### A-059 · ~~Duas fontes de verdade para papel, com divergência em produção~~ — REFUTADO
**Baixa · confirmado · EXECUTADO** · *(refutado na verificação adversarial; a premissa central era falsa)*
> **Revalidado em 01/12/2026 · SEGUE REFUTADO** — a premissa continua falsa, medida do zero: gatilho
> `sync_profile_role` em `user_roles` projeta o papel mais alto (`bool_or(role='admin') → 'admin'`, etc.)
> com `set_config('app.internal_role_sync')`; 11 linhas em `user_roles`, 10 perfis, **0 divergentes**.
> **Armadilha para quem repetir:** a chave é `profiles.user_id = user_roles.user_id`, **não** `profiles.id`
> — juntar por `id` devolve `proj_role = NULL` nos 10 perfis e dá um zero falso.

A varredura (e esta auditoria, na primeira passada) afirmou que `profiles.role` é coluna-sombra independente de
`user_roles` e que havia 1 divergência em produção. **As duas afirmações caem:**
1. Existe gatilho de sincronia — `sync_profile_role` em `public.user_roles`, executando
   `public.sync_profile_role_from_user_roles()`, cujo corpo projeta o papel mais alto em `profiles.role`
   (`WHEN bool_or(role='admin') THEN 'admin' WHEN bool_or(role='supervisor') THEN 'supervisor' ELSE 'agent'`),
   usando `set_config('app.internal_role_sync')` para passar pela guarda de escalada. Logo `profiles.role` é
   **projeção**, não segunda fonte.
2. A "divergência" era leitura parcial de um `join`: o perfil `0d034401-…` é a fixture **Devin E2E**, que tem
   **duas** linhas em `user_roles` (`agent` **e** `supervisor`); `profiles.role = 'supervisor'` é exatamente o
   resultado da projeção. Conferindo os 10 perfis um a um: **0 inconsistências**.
Como a projeção preserva a ordem `admin > supervisor > agent`, a policy que testa
`p.role = ANY(ARRAY['admin','supervisor'])` devolve a mesma resposta que consultar `user_roles`. E a escrita
direta em `profiles.role` é bloqueada por `prevent_profile_privilege_escalation` para quem não é admin. As
telas que contam por `profiles.role` (`useDashboardStats.ts:38-41`, `useSupervisorQueue.ts:129-133`,
`SupervisorCopilot.tsx:76`) só **listam nomes** num seletor — não concedem acesso; a autorização de rota usa
`useUserRole`, que lê `user_roles`.
**Conclusão:** não é achado. Permanece apenas a observação de A-041 (uniformizar a policy por legibilidade).

### A-060 · A mesma regra de visibilidade de contato existe em duas funções independentes
**Baixa · confirmado · EXECUTADO**
`can_edit_contact(assigned_to, queue_id, visible_agent_ids, profile_id, is_admin)` e
`is_contact_visible_to_user(contact_id, user_id)` implementam os mesmos três ramos (admin/supervisor ·
agente visível · membro de fila ativo) com código independente. Comparei ramo a ramo: **hoje concordam**.
A policy de `contacts` usa a primeira; `reopen_conversation` usa a segunda.
**Impacto:** mudar a regra exige lembrar das duas; esquecer uma abre ou fecha acesso no caminho que usa a
esquecida.

### A-061 · O copiloto tem duas implementações e o registro aponta para a que não roda
**Média · confirmado · EXECUTADO**
Os jobs apontam para a edge `copilot-live` (`supabase/functions/copilot-live/index.ts:2`), mas quem executa
é o worker (`supabase/functions/_shared/copilot-tick.ts` via `ai-jobs-worker`).
**Impacto:** ao investigar por que o copiloto falhou, o registro leva ao código errado. E qualquer correção
tem de ser feita em dois arquivos ou vira divergência silenciosa.

### A-062 · Multiplix usa horário comercial fixo no código; Talk X lê a configuração
**Baixa · confirmado · EXECUTADO**
`supabase/functions/multiplix-send/index.ts:371,578,892,1208` usam 08:00–18:00 fixo; o setting em produção
(`talkx_settings.business_hours`) é exatamente 08:00–18:00, dias 1–5 — **hoje coincide**.
**Impacto:** no dia em que o dono mudar o horário comercial, Talk X obedece e Multiplix continua no antigo,
disparando fora da janela configurada.

---

# G14 · Enquetes e canais de tempo real sem disciplina

### A-063 · Mensagem nova em conversa aberta nunca é marcada como lida
**Média · confirmado · EXECUTADO**
`src/hooks/inbox/useRealtimeInbox.ts:221` e `src/hooks/chat/useRealtimeMessages.ts:254`. Medição:
**20.259 mensagens de cliente com `is_read = false` em 1.683 conversas**, a mais antiga de **2026-04-15
13:46 UTC**, a mais recente de 2026-11-21 16:06. O selo só zera se o atendente sair da conversa e voltar.
**Impacto:** o contador de não lidas (barra lateral, celular, título da aba) marca praticamente toda a base.
O atendente aprende a ignorá-lo, e aí ele deixa de apontar o que falta responder.

### A-064 · Tópico de tempo real compartilhado: o primeiro a desmontar derruba o canal de quem continua na tela
**Média · confirmado · RASTREADO**
> **Revalidado em 01/12/2026 · ALTERADO** — dos seis pontos citados, **um foi corrigido** — o canal de
> conexões, com 3 consumidores, que era o de maior alcance. O cenário de impacto do achado (fechar a aba de
> IA derruba o RADAR do compositor) continua inteiro em `useLiveSuggestions.ts:121`, e os três canais de
> team-chat continuam com nome fixo. Reduza o escopo das etapas; não apague o item. Severidade segue
> **Média**.

Nome de canal fixo com vários consumidores: `src/hooks/copilot/useLiveSuggestions.ts:121`;
`'whatsapp-connections-changes'` em `src/hooks/inbox/useConnectionsManager.ts:120` com **3** consumidores
(`ConnectionsView.tsx:44`, `ScheduleSettings.tsx:54`, `MessagesSettings.tsx:27`);
`src/hooks/team-chat/useTeamTyping.ts:28`, `useTeamPresence.ts:15`, `useTeamReadState.ts:105`.
**Impacto:** o atendente fecha a aba de IA do painel e o RADAR do compositor para de receber sugestões em
silêncio — sem erro, parece que a IA não tem nada a dizer. Só volta recarregando a página.

### A-065 · Enquete de QR Code sem teto de tentativas nem pausa com a aba oculta
**Baixa · confirmado · RASTREADO**
`src/hooks/inbox/useConnectionsManager.ts:224-239` cria `setInterval(..., 3000)` chamando a edge
`evolution-api`. **Para** em três casos (conexão aberta `:237`, geração antiga `:233`, desmontagem
`:151-153`), mas **não** tem limite de tentativas nem checagem de `document.visibilityState`. O corte de
30 s em `:88-97` cobre só o status `loading`: depois que o QR aparece (`pending`), a enquete roda sem fim.
**Impacto:** o admin abre o QR, não escaneia e deixa a aba aberta — ~1.200 chamadas por hora, por aba,
contra a Evolution GO, que já está `degraded`.

### A-066 · Outras duas enquetes que ignoram a visibilidade da aba
**Baixa · confirmado · RASTREADO**
`src/hooks/inbox/useConnectionHealthBanner.ts:70` e `src/hooks/security/usePasswordResetRequests.ts:44`
(30 s).
**Impacto:** consulta ao banco em toda aba esquecida aberta, sem ninguém olhando o resultado.

### A-067 · Hook morto com canal de tempo real e consulta sem teto
**Baixa · confirmado · EXECUTADO**
`src/hooks/chat/useMessageStatus.ts:12`. `grep -rn "useMessageStatus" src/ e2e/ scripts/` devolve apenas a
declaração e o próprio teste.
**Revisão após verificação adversarial:** justamente por não ter consumidor, o hook **nunca monta** — o
canal (`:66-68`) e o `select` sem limite (`:26-31`) jamais são executados por nenhum papel. **Não existe
cenário de falha alcançável.** É item de limpeza, não defeito; o paralelo com o incidente SL-099
(`useMessages.ts:20-29`) descreve um risco de código que não roda.
**Impacto:** quem precisar de indicadores de status pode montar esse hook como está e trazer o problema de
volta — o valor de removê-lo é evitar isso.

---

# G15 · Integridade de dados sem constraint, e drift entre repositório e banco

### A-068 · `UNIQUE` global em `messages.external_id` contradiz o alvo de conflito do webhook
**Alta · confirmado · EXECUTADO**
`supabase/functions/_shared/evolution-webhook-messages.ts:1045` faz `upsert` com alvo de conflito mais
estreito do que o índice único global; o pré-check em `:948` usa o mesmo escopo estreito e é cego para a
linha conflitante. `supabase/migrations/20260930230000_drop_redundant_messages_external_id_index.sql:6`
documenta os três índices convivendo. Medição: **0 pares de `external_id` com remetentes diferentes** hoje —
risco latente, não perda em curso.
**Impacto:** uma mensagem do WhatsApp pode ser descartada em silêncio: não entra na conversa, o atendente
nunca vê, e o único registro é uma linha de log do servidor.

### A-069 · `messages.status` sem `CHECK` — risco de esquema, sem caminho de falha conhecido
**Baixa · confirmado · EXECUTADO** · *(severidade e evidência corrigidas após verificação adversarial)*
A ausência de `CHECK` é fato (as únicas constraints de `messages` são `delivery_attempt_count`,
`delivery_claim_state`, `message_type`, `sender` e `single_outbound_destination`).
**Duas correções à varredura original:** (1) `src/adapters/evolutionAdapter.ts:44` **não lê**
`messages.status` — lê `evo.status`, o campo cru da Evolution, e a linha `:45` passa esse valor por
`mapStatus()`, definido em `:81-92` com dicionário fechado e fallback `mapping[evoStatus] || 'sent'`, que é
exatamente a defesa contra grafia desconhecida. (2) as 82 linhas com status vazio **não seriam impedidas** por
um `CHECK`: no Postgres, `CHECK` não rejeita `NULL`; elas vêm de caminhos que omitem a coluna, o que só
`NOT NULL`/`DEFAULT` resolveria. Não foi encontrado nenhum escritor produzindo grafia divergente.
**Impacto:** risco de esquema sem caminho de falha conhecido. Vale como higiene, junto com a limpeza das 82
linhas (ver etapa 110 do plano).

### A-070 · Um `UNIQUE` redundante em `message_reactions`
**Baixa · confirmado · EXECUTADO** · *(reenquadrado após verificação adversarial)*
Os fatos de esquema conferem: existem `message_reactions_one_per_agent UNIQUE(message_id,user_id)`,
`message_reactions_message_id_user_id_emoji_key UNIQUE(message_id,user_id,emoji)` e
`message_reactions_message_id_contact_id_emoji_key`.
**A conclusão da varredura cai:** não há "regras opostas" nem "atendente travado". A migration
`supabase/migrations/20261107121000_message_reactions_one_per_agent.sql` escolhe **explicitamente** uma reação
por agente por mensagem (dedupe `PARTITION BY message_id, user_id`, filtrado por `user_id IS NOT NULL` para
não apagar reação de contato) — é a semântica do WhatsApp, decisão deliberada. E o cliente está alinhado:
`src/hooks/reactions/useReactionMutations.ts:104-108` faz `upsert(..., { onConflict: 'message_id,user_id' })`,
ou seja, trocar de emoji **substitui** a linha em vez de falhar.
**Impacto:** sobra um `UNIQUE` morto por cobertura (8 kB, uma atualização de índice por escrita). Higiene.

### A-071 · Drift de nome do índice de busca por telefone — já registrado e aceito
**Baixa · confirmado · EXECUTADO** · *(reenquadrado após verificação adversarial)*
O drift é real: `supabase/migrations/20261107122000_contacts_phone_search_digits.sql:7` cria
`contacts_phone_search_digits_trgm_idx`, e em produção o único índice da coluna é
`idx_contacts_phone_search_digits_trgm` (416 kB, mesma definição GIN), com a versão presente no ledger.
**Mas não é defeito acionável, por duas razões verificadas:** (1) o drift **já está registrado e aceito pelo
próprio repositório** — `scripts/db-audit/migration-evidence.json:1252` descreve exatamente esta divergência,
inclusive a diferença de expressão (`regexp_replace(phone,…)` no arquivo contra
`regexp_replace(coalesce(phone,''),…)` no ledger), e `supabase/schema-manifest.json:2999` rastreia o nome real
de produção; (2) o cenário de falha (reaplicar e criar um segundo índice GIN) exige re-executar em produção uma
migration que já consta em `supabase_migrations.schema_migrations`, o que o fluxo de `docs/agentes/banco.md`
impede.
**Impacto:** item de inventário. O que vale levar adiante é a **cobertura** da checagem de drift (ver etapa
113), não este caso.

### A-072 · Policy de `talkx_test_sends` com ramo de admin morto — sem leitor
**Baixa · confirmado · EXECUTADO** · *(impacto corrigido após verificação adversarial)*
O texto da policy é o alegado (`talkx_test_sends_owner_admin_read`:
`auth.uid() = created_by OR auth.uid() IN (SELECT profiles.id FROM profiles WHERE profiles.role='admin')`) e
**0 de 10 perfis** têm `id = user_id`, então o ramo de admin é mesmo morto.
**Mas o cenário é inalcançável:** nenhum código do front lê essa tabela. O único consumidor é a edge
`supabase/functions/talkx-send/index.ts:271`, que roda com `service_role` sob
`talkx_test_sends_service_role_write (ALL, true)`; `authenticated` **não tem** `GRANT` de `INSERT`/`DELETE`
(`has_table_privilege` = false) e a tabela tem 0 linhas. A policy quebrada nega uma leitura que ninguém faz.
**Impacto:** nenhum hoje. Higiene, junto com as outras duas policies do mesmo erro (ver etapa 287).

### A-073 · Resíduos de migration em `public`
**Baixa · confirmado · EXECUTADO**
> **Revalidado em 01/12/2026 · ALTERADO** — a premissa "todas com 0 linhas" caiu: `_zapp_fn_before` acumulou
> **354 linhas** (e é a tabela sem PK e com RLS ligada sem policy), mais 13 linhas nas três outras. O
> resíduo continua sendo defeito de higiene, mas a limpeza deixou de ser um `DROP` trivial: inspecione o
> conteúdo e descubra quem escreve em `_zapp_fn_before` antes de apagar.

`_zapp_fn_before` (sem chave primária, RLS ligada sem policy), `_zapp_mig133_log`,
`_rb_message_reactions_contato_20261007001008`, `_rb_message_reactions_one_per_agent_20261107121000`,
`team_chat_media_acl_r2_db_020_rb` — **todas com 0 linhas**.
**Impacto:** ruído permanente no inventário do banco e nos lints; cada agente que audita gasta tempo
decidindo se pode mexer.

### A-074 · `messages` não tem policy de `DELETE` e o teste de webhook tenta apagar a mensagem falsa
**Média · confirmado · RASTREADO**
`src/components/monitoring/hooks/useMonitoringActions.ts:43` injeta uma mensagem "[TESTE MONITOR]" numa
conversa de produção e tenta removê-la sem checar o resultado. Medição: **0 mensagens com `external_id`
`MONITOR_TEST_`** — o botão aparentemente nunca foi usado.
**Impacto:** cada clique deixaria lixo numa conversa real, e o teste reportaria sucesso.

### A-075 · O botão "Testar entrega do webhook" sempre falha com 401
**Alta · confirmado · RASTREADO**
`src/components/monitoring/hooks/useMonitoringActions.ts:31` invoca `evolution-webhook` pelo cliente do
navegador; a edge exige o segredo de webhook, não o JWT do usuário.
**Impacto:** o admin usa esse botão justamente quando desconfia que mensagens não estão chegando, e ele
sempre responde erro, mesmo com tudo certo. Diagnóstico falso leva a mexer na conexão sem necessidade.

### A-076 · O recibo de envio pode marcar a mensagem pendente da outra conexão
**Média · confirmado · RASTREADO**
`supabase/functions/_shared/evolution-webhook-messages.ts:1008` casa o recibo sem restringir pela conexão.
Hoje o risco está parado porque só uma linha está conectada.
**Impacto:** com a segunda linha ativa, os indicadores de entregue/lido passam a cair na mensagem errada.

### A-077 · O canal Meta Cloud API não está configurado: o caminho do lote é código latente
**Baixa · confirmado · EXECUTADO** · *(reenquadrado após verificação adversarial)*
O código é o alegado (`supabase/functions/whatsapp-webhook/index.ts:132` `let unattributed = false`,
`:162-168` `unattributed = true; … continue`, `:254-257` devolve `400 Unknown WhatsApp account`, com
`ingest_inbound_message` já executado em `:240-249` para os eventos atribuídos).
**Mas o cenário é inalcançável neste sistema:** `select … from public.channel_connections group by channel_type`
devolve **zero linhas**. A atribuição depende de `channel_connections` com `channel_type='whatsapp'` e
`external_account_id = metadata.phone_number_id` (`:148-161`); sem nenhuma linha, `connectionId` é sempre nulo,
todo evento cai no `continue` e **nada é gravado** — logo não existe gravação parcial seguida de 400. O
atendimento roda na Evolution GO, não na Meta Cloud API.
**Impacto:** nenhum hoje. Vira defeito real no dia em que o canal Meta for configurado — por isso a correção
fica no plano (etapas 182–183), com a investigação antes.

### A-078 · 389 dos 783 índices nunca foram usados
**Média · confirmado · EXECUTADO**
`pg_stat_user_indexes` com `idx_scan = 0`, excluindo índices de constraint → **389**. Nenhuma tabela acima de
1.000 linhas faz mais varredura sequencial do que busca por índice (a consulta de `seq_scan > idx_scan`
voltou vazia), ou seja: a leitura está saudável e esses índices são peso morto de escrita, não falta de
índice.
**Impacto:** cada inserção e atualização de mensagem e contato paga a manutenção de índices que nenhuma
consulta usa. `messages` recebeu 8.636 mensagens em 7 dias.

### A-079 · Índices duplicados e redundantes por cobertura de chave
**Baixa · confirmado · EXECUTADO**
`public.idx_contacts_assigned_to`, `public.idx_messages_read_sender`, `public.idx_dept_invites_code`,
`public.idx_copilot_retention_profile_date`.
**Impacto:** mesma causa de A-078, em quatro casos já identificados e seguros de remover.

### A-080 · Índice parcial do recuperador de `ai_jobs` não cobre o status `partial`
**Alta · confirmado · EXECUTADO**
`supabase/migrations/20261002371230_…sql:88` cria índice parcial que não inclui `partial`;
`supabase/functions/ai-jobs-worker/index.ts:151` chama `ai_jobs.reap_expired` a cada tick, e
`public.claim_ai_jobs` repete o mesmo `WHERE` no mesmo tick (dobrando a varredura). A tabela já tem 7.658
linhas, 5.283 delas `failed` acumuladas.
**Impacto:** o motor que recupera tarefas de IA travadas relê a fila inteira a cada rodada. Hoje custa
milissegundos; o custo cresce com o histórico, que ninguém expurga.

### A-081 · Autovacuum nunca rodou em 205 das 214 tabelas e o contador de linhas está zerado nas maiores
**Média · hipótese · EXECUTADO (fatos) / NÃO VERIFICADO (consequência)**
Fatos medidos: `pg_stat_database.stats_reset` é **NULL** (nunca houve reset); **205 de 214** tabelas têm
`last_vacuum` e `last_autovacuum` nulos; **200** têm `last_analyze` e `last_autoanalyze` nulos;
`n_live_tup` é **0** para `email_attachments` (**84.790 linhas reais**) e **39** para `audit_logs`
(**89.363 linhas reais**).
Atenuante verificado: `pg_class.reltuples` está razoável (71.546 e 89.129), então o planejador **tem**
estimativa utilizável hoje — não está cego. Por isso não é Alta.
**NÃO VERIFICADO:** o gatilho do autovacuum compara `n_dead_tup` com `n_live_tup`; com `n_live_tup` em 0
numa tabela de 84.790 linhas, ele tende a nunca disparar. Confirmar exigiria escrever e rodar `VACUUM` em
produção. Faltou: ambiente descartável com a mesma massa.
**Impacto:** as duas maiores tabelas (139 MB e 58 MB, de e-mail) ficam fora da manutenção automática; só
`contacts` tem rotina própria (`vacuum-contacts-daily`).

---

# G17 · Construído, testado, pago — e nunca ligado

Causa raiz comum: o trabalho terminou no componente ou na função e parou antes da última ligação (montar na
tela, registrar no agendador, criar o botão). Nada no processo reprova isso: o `ci-gate` não olha se um
componente é usado, e a revisão humana não existe (`required_approving_review_count = 0`).

### A-082 · Aba "Jornada v2" inteira construída, testada e nunca montada
**Baixa · confirmado · RASTREADO**
> **Revalidado em 01/12/2026 · CORRIGIDO** — a Jornada v2 foi ligada e a versão pobre não existe mais.
> `ConversationTabs.tsx:28` oferece a aba `Journey`; `ConversationTabContent.tsx:35-36` e `:198-200` montam
> o `JourneyTab`, hoje com 245 linhas (eram 209), que consome os 4 componentes de
> `src/components/inbox/tabs/journey/` (1.836 linhas) e o `useJourneyTimeline` (819 linhas) — as 2.655
> linhas que estavam mortas agora rodam.

`src/components/inbox/tabs/JourneyTab.tsx:18` — 1.758 linhas em 4 componentes. A aba que roda é uma versão
mais pobre.
**Impacto:** o atendente usa a versão antiga enquanto a nova, já paga e testada, está no repositório.

### A-083 · `MFABackupCodes` gera os códigos de recuperação no navegador e nunca grava no banco
**Baixa · confirmado · RASTREADO**
`src/components/mfa/MFABackupCodes.tsx:41`; o componente também não está montado em tela nenhuma.
**Impacto:** se alguém o montar como está, o usuário recebe uma lista de códigos de recuperação que o
servidor não conhece — e descobre no dia em que perder o celular e precisar entrar.

### A-084 · Gerenciador de relatórios agendados morto, e o cabeçalho do arquivo descreve a versão errada
**Baixa · confirmado · RASTREADO**
`src/components/reports/ScheduledReportsManager.tsx:12` — a tela de Relatórios não tem seção nenhuma que o
use.

### A-085 · Talk X: a trilha de interface do envio de arquivo foi entregue antes da trilha de banco
**Baixa · confirmado · EXECUTADO**
> **Revalidado em 01/12/2026 · PARCIAL** — metade fechou, metade não. **Fechou:** bucket `talkx-media`
> criado em 2026-11-30 (limite 16 MB, 10 tipos) com 4 policies em `storage.objects`; colunas `interactive`
> (jsonb) e `media_url` existem; o wizard trocou o campo de URL digitada pelo dropzone com upload real
> (`useTalkXMediaUpload`). **Sobra:** (1) `TalkXTemplateEditor.tsx:682` ainda é URL digitada, sem upload —
> mídia de template continua hospedada por fora; (2) `talkx_templates.interactive` existe no banco e
> **nenhum código escreve nela** (`useTalkXTemplates.ts` → 0 ocorrências; o `TemplateInput` de
> `TalkXTemplateEditor.tsx:208-212` não tem o campo) — coluna morta; (3) cabeçalhos obsoletos em
> `TalkXMediaDropzone`.

`src/components/talkx/TalkXCampaignWizard.tsx:639` ainda é `<Input value={ed.mediaUrl} …>` (URL digitada); o
bucket `talkx-media` **não está** entre os 9 buckets de produção; `TalkXMediaDropzone` e
`TalkXInteractiveEditor` não são importados fora de `__tests__`.
**Revisão após verificação adversarial — isto NÃO é peça esquecida.** Os próprios componentes declaram a
espera como decisão: `TalkXMediaDropzone.tsx:25-27` diz "Enquanto o bucket e as colunas de metadados não
existem no banco (X061/X083), o componente ainda não está montado em nenhuma tela", e
`TalkXInteractiveEditor.tsx:26-29` diz o mesmo sobre a coluna `interactive` e a RPC (X083/X084).
**Impacto:** enquanto a trilha de banco não entrar, quem cria campanha hospeda a mídia por fora e cola o
link. É dívida planejada e sinalizada, não defeito — entra no plano como integração pendente, com baixa
prioridade.

### A-086 · 414 mídias de cliente com URL expirada e nenhum botão que chame a recuperação
**Alta · confirmado · EXECUTADO**
Medição: **414 mensagens** com `media_url` apontando para o CDN do WhatsApp (`mmg.whatsapp.net` /
`pps.whatsapp.net`), de 9.212 mensagens de mídia. A edge `supabase/functions/recover-message-media/index.ts`
existe, está publicada e **ninguém a chama** — `src/components/inbox/chat/MessageBubble.tsx` não oferece ação.
**Impacto:** o atendente abre uma conversa antiga, a foto ou o áudio do cliente não carrega e não há nada a
fazer na tela. O conserto já está pronto no servidor.

### A-087 · Dez comandos de voz implementados na edge e o agente do front só sabe dois
**Média · confirmado · RASTREADO**
`supabase/functions/voice-copilot-action/index.ts:271` tem dez ações; `src/hooks/communication/useVoiceAgent.ts:215`
só navega e busca.
**Impacto:** o atendente fala "atribui essa conversa para o João" ou "cria uma nota" e o sistema responde
"não entendi" — metade do copiloto de voz está desligada.

### A-088 · Copiloto de vendas: 37 hooks escritos, 36 sem tocar banco ou edge, 7 tabelas `copilot_*` sem tela
**Média · confirmado · EXECUTADO**
`src/hooks/copilot/usePdfExtraction.ts:28`, `useAudioTranscription.ts:23`, `useSupervisorDashboard.ts:8`,
`useCostDashboard.ts:2` e outros.
**Impacto:** dá a impressão de que o copiloto tem supervisão, custo e nota de conversa prontos; na tela o
atendente só tem o que o RADAR mostra. Trava a decisão: ninguém sabe o que falta ligar.

### A-089 · Team Chat: busca, painel de arquivos, "está digitando" e presença existem e não estão em tela
**Média · confirmado · RASTREADO**
`src/hooks/team-chat/useTeamFiles.ts:9`, `useTeamMessageSearch.ts:9`, `useTeamTyping.ts:9`,
`useTeamPresence.ts:6`, exportados em `src/hooks/team-chat/index.ts`.
**Impacto:** no chat interno a equipe não busca mensagem antiga, não vê os arquivos trocados e não sabe quem
está online — quatro recursos prontos que o time não tem.

### A-090 · Menu "Calendário" abre uma tela de demonstração que não salva nada
**Média · confirmado · RASTREADO**
`src/components/integrations/GoogleCalendarIntegration.tsx:22`, registrado em
`src/services/navigation.service.ts:147` e `src/pages/ViewRouter.tsx:74`, visível para todo o staff.
**Impacto:** atendente e supervisor configuram sincronização e lembrete, saem da tela e perdem tudo — tempo
gasto e desconfiança na ferramenta.

### A-091 · Onze edge functions publicadas em produção sem nenhum chamador
**Média · confirmado · EXECUTADO**
`recover-message-media`, `talkx-report`, `multiplix-voices`, `external-db-bridge`,
`elevenlabs-agent-token`, `voice-copilot-action`, `send-rate-limit-alert`, `cleanup-rate-limit-logs`,
`recover-corrupted-audios`, `copilot-live` e mais uma.
**Impacto:** três recursos prontos e pagos que o usuário não consegue usar (recuperar mídia vencida, enviar
relatório de campanha por e-mail, listar vozes do Multiplix). As outras oito são código morto exposto na
internet, cada uma com sua própria superfície de autorização para manter.

### A-092 · `number_reputation` é uma tabela que ninguém alimenta e uma coluna de limite que ninguém lê
**Média · confirmado · EXECUTADO**
`number_reputation` tem **0 linhas** e não há nenhum `INSERT` em código ou migration — só o `SELECT`
(`NumberReputationMonitor.tsx:44`) e um `UPDATE` (`:75`). `number_reputation.daily_limit` **nunca é
consultado** por `talkx-send/index.ts:545` nem `multiplix-send/index.ts:591`; o único limite efetivo é
`talkx_settings.daily_limit_per_connection = 500`.
**Revisão após verificação adversarial — a tela NÃO engana o usuário.** O componente tem guarda deliberada e
documentada (`NumberReputationMonitor.tsx:109-113`: "o cartão fica vazio para sempre — melhor não existir na
tela… volta a aparecer quando houver dado") e, em `:127-136`, um aviso explícito de que aquecimento e limite
diário são só registro, sem motor de envio. Retiro a afirmação de que o admin é levado a acreditar num teto
mais baixo.
**Impacto que permanece:** há uma tabela, uma coluna e um cartão mantidos para um recurso de aquecimento de
número que não existe — custo de manutenção e decisão travada sobre construir ou remover.

### A-093 · Dez componentes da caixa de entrada nunca montados (~1.100 linhas)
**Baixa · confirmado · RASTREADO**
Começando por `src/components/inbox/SentimentIndicator.tsx:1`; inclui prévia de link, selo de horário
comercial e ajuda de atalhos.

### A-094 · Medidor BRINDE e perguntas faltantes do copiloto: três componentes testados e nunca montados
**Baixa · confirmado · RASTREADO**
`src/components/inbox/copilot/RadarPanel.tsx:391` reescreve à mão a mesma lógica.

### A-095 · Módulo de pagamentos ainda no repositório, com stub que lança erro
**Baixa · confirmado · EXECUTADO**
> **Revalidado em 01/12/2026 · ALTERADO** — a remoção do módulo foi feita pela metade. Saíram 3 dos 4
> arquivos (`ContactPurchasesPanel.tsx`, `ContactPurchaseHistory.tsx`, `useContactPurchases.ts`) e as
> tabelas já não existem em produção (`payment_links`, `contact_purchases` → 0). **Sobram 2:**
> `PaymentLinksView.tsx` e o stub `usePaymentLinks.ts:48-52`, que lança `Error('usePaymentLinks: não
> implementado')` — agora sem rota nem view que os monte.

`src/hooks/payments/usePaymentLinks.ts:48`, `src/components/inbox/ContactPurchasesPanel.tsx`,
`src/components/contacts/ContactPurchaseHistory.tsx`, `src/hooks/crm/useContactPurchases.ts`. O dono decidiu
em 2026-11-03 **remover** o módulo; as tabelas `payment_links`/`contact_purchases` não existem em produção.

### A-096 · 264 linhas de células de tarefa que nenhuma tela usa
**Baixa · confirmado · RASTREADO**
> **Revalidado em 01/12/2026 · ALTERADO** — `taskRowCells.tsx` encolheu de 264 para 248 linhas e continua
> **inteiro morto**: zero importadores, zero testes para as 4 células. O que mudou é a sub-afirmação: o
> `TasksListMode` já existe e está em produção (`TasksModule.tsx:21,403`), mas renderiza `WorkItemCard`, não
> as células. Houve 1 commit no arquivo depois da auditoria (`e4c2b861`), mexendo em código morto.

`src/components/tasks/list/taskRowCells.tsx:17`, com TODO apontando para um arquivo que nunca foi criado.

### A-097 · Arquivos de mesmo nome diferindo só em maiúsculas, e cinco duplicatas mortas de UI
**Média · confirmado · EXECUTADO**
`src/components/ui/EmptyState.tsx` e `src/components/ui/empty-state.tsx` convivem (mais um terceiro órfão e
uma pasta homônima) — em sistema de arquivos que ignora maiúsculas isso é colisão de build.
Duplicatas mortas ao lado da versão viva: `src/components/CommandPalette.tsx:36` (a que roda é a de `ui/`),
`src/components/settings/ConnectionAlertPreferences.tsx:67`, o discador, o `Form` do shadcn e `SkeletonList`.
**Impacto:** o próximo a editar tem chance real de editar o arquivo errado e não entender por que a tela não
muda.

### A-098 · `src/components/effects/`: 577 linhas sem nenhuma referência no repositório
**Baixa · confirmado · RASTREADO**
Duplica botões que já existem em `ui/`.

### A-099 · Rota `/install` existe e não tem porta nenhuma na interface
**Baixa · confirmado · EXECUTADO**
`src/routes/AppRoutes.tsx:101`.

### A-100 · O menu de computador nunca mostra a seção "Avançado": 9 telas de admin só existem no Ctrl+K
**Baixa · confirmado · EXECUTADO**
`src/components/layout/Sidebar.tsx:81`. No celular elas aparecem.
**Impacto:** o admin não encontra 9 telas que ele tem permissão de usar, a menos que descubra o atalho.

### A-101 · Estados de tela inalcançáveis e UI morta
**Baixa · confirmado · EXECUTADO**
Ids de vista fora do menu nunca chegam à própria tela, então o aviso de "API desativada" e o estado "Em
construção" são inalcançáveis (`src/pages/ViewRouter.tsx:90`); a barra de progresso de navegação recebe
`loading` fixo em `false` (`src/pages/Index.tsx:127`); "Pressione Esc para ir ao início" não funciona
(`src/pages/AccessDenied.tsx:38`).

### A-102 · `fetchConnections` não traz `qr_code`, mas o tipo afirma que traz
**Baixa · confirmado · RASTREADO**
`src/hooks/inbox/useConnectionsManager.ts:161` — `undefined` onde o tipo promete `string | null`.

### A-103 · "Solicitar exclusão permanente dos meus dados" só grava uma linha de auditoria
**Alta · confirmado · EXECUTADO**
`src/components/compliance/LGPDComplianceView.tsx:35-56`: `handleDeleteRequest` chama **apenas**
`supabase.rpc('log_audit_event', { p_action: 'gdpr_deletion_request', … })` e mostra "Solicitação de
exclusão registrada. Um administrador irá processar em até 30 dias." Não há tabela de pedidos, fila,
notificação nem tela que liste os pedidos. Em `:87` a lista de direitos marca "Eliminação" como
`available: true`. Medição: `audit_logs` tem **89.363 linhas** e **0** com `action = 'gdpr_deletion_request'`
(o recurso nunca foi usado).
**Impacto:** a tela promete por escrito remoção permanente em 30 dias — a decisão do dono e a LGPD falam em
15 — e o pedido se dilui entre 89 mil linhas de auditoria que nenhuma tela filtra. O prazo legal passaria sem
ninguém saber que existe um pedido.

### A-104 · Campanha nova nasce com envio 24 horas por dia
**Alta · confirmado · EXECUTADO**
`DEFAULT false` em `supabase/migrations/20260908120000_talkx_segments_templates_events.sql:74`,
`?? false` em `src/components/talkx/useCampaignEditor.ts:529` e
`src/components/talkx/TalkXCampaignScheduled.tsx:206,250`; `multiplix_dispatches.business_hours_only`
também nasce `false`. A decisão do dono é **nascer `true`**. Medição: as 10 campanhas existentes (todas
fixtures de E2E) estão com `business_hours_only = false`.
**Impacto:** toda campanha criada hoje pode disparar de madrugada e no fim de semana — risco de banimento do
número e de reclamação de cliente.

### A-105 · A vitrine "Funcionalidades do sistema" lista como ativos dois recursos que nunca rodam
**Média · confirmado · EXECUTADO**
`src/components/docs/featuresSectionsData.ts:371-372` (alertas de limite de requisição).
**Impacto:** o dono abre a tela de funcionalidades e lê que existe alerta de limite; não existe. Decisão de
capacidade e de segurança tomada em cima de informação falsa.

### A-106 · Multiplix mostra "Caracteres de voz" sem nenhuma tela para escolher voz
**Baixa · confirmado · EXECUTADO**
`src/components/multiplix/MultiplixMonitor.tsx:516`, `src/hooks/integrations/useMultiplixDispatches.ts:363`.
Métrica sempre zero; 0 blocos e 0 disparos em produção.

---

# G18 · A documentação que os agentes são obrigados a ler está errada

Causa raiz comum: inventários gerados por script que registram ausência como vazio, e documentos de estado
atualizados à mão só quando alguém melhora algo — nunca quando o mundo muda sozinho. Como `AGENTS.md` manda
todo agente de IA ler essas fontes **antes** de qualquer tarefa, cada erro aqui se multiplica por agente.

### A-107 · O contexto gerado diz que não existe storage nem cron; produção tem 9 buckets e 30 jobs
**Alta · confirmado · EXECUTADO**
`git show origin/contexto:docs/contexto/supabase/storage.md` → "_nenhum_";
`…/cron.md` → "_nenhum_"; o `README.md` do snapshot tabula "buckets | 0" e "cron jobs | 0".
Produção: `storage.buckets` tem **9** (3 públicos) e `cron.job` tem **30, todos ativos**. O `errors.md` da
coleta só registra a falha de `db_stats.auth` — ou seja, as duas seções falharam **em silêncio**, gravando
vazio em vez de erro.
**Impacto:** um agente conclui que o sistema não tem arquivos nem rotinas agendadas, e pode criar bucket
duplicado, recriar cron já existente ou "limpar" o que acha que não existe. É a primeira etapa do plano por
isso.

### A-108 · `ESTADO.md` marca como órfãs 5 edges que têm chamador — inclusive o back-end inteiro do Gmail
**Alta · confirmado · EXECUTADO**
> **Revalidado em 01/12/2026 · ALTERADO** — de 5 falsos positivos para **3**. `gmail-send` e `gmail-sync`
> saíram das órfãs pelo commit `06d10c80` (#3365) — era o pior impacto (derrubar a caixa de e-mail). Valem
> hoje: `copilot-live`, `talkx-scheduler` e `talkx-storage-purge`, os três com chamador real via
> `pg_cron`/`ai_jobs` e ainda listados como "sem chamador no repositório" (`ESTADO.md:67/119/121` e
> `:141/153/154`). As linhas citadas na auditoria (140,143,144,154,155) não correspondem mais ao arquivo.
> Severidade cai de Alta para **Média**.

`ESTADO.md:140,143,144,154,155` e a guarda que o gera,
`scripts/ci/docs-estado-registry-convention.unit.mjs:62`. Entre os falsos positivos estão `gmail-send` e
`gmail-sync`.
**Impacto:** é o inventário que o dono e os agentes usam para decidir o que é código morto. Apagar ou parar
de publicar essas duas derruba a caixa de e-mail inteira (3.427 e-mails, 2.460 conversas medidos em
produção).

### A-109 · `docs/PRONTO_PRODUCAO.md` declara quebrado o que voltou a funcionar, e não cita o que está quebrado agora
**Média · confirmado · EXECUTADO**
> **Revalidado em 01/12/2026 · ALTERADO** — o núcleo foi corrigido pelo commit `a77d228e` (#3454):
> `docs/PRONTO_PRODUCAO.md:15-17` marca os fluxos 2, 3 e 4 como **OK (reverificado 30/11)** com prova
> colada. **Resta** erro menor de documentação: a "Nota — E2E logado" (`:26-29`) segue culpando o limite de
> 15 min/`CANCELLED` quando os runs falham com `conclusion=failure`, e A-030 continua não citado. Severidade
> cai de Média para **Baixa**.

O documento (2026-11-01) marca os fluxos 2, 3 e 4 como **QUEBRADO**. Medição de 2026-11-22 23:42 UTC:
conexão `connected` com `retry_count = 0`; 54.071 mensagens de contato (última 2026-11-21 16:06); 8.062 de
atendente (última 2026-11-22 15:19); 8.636 nos últimos 7 dias. Em compensação, os dois sinais que existem
hoje — A-058 (dois estados) e A-030 (mensagem presa) — não estão nele, e a explicação do E2E logado está
errada (A-045).
**Impacto:** é o documento que define o que é "pronto para produção". Enquanto disser que receber e enviar
mensagem estão quebrados, qualquer pessoa ou agente prioriza o problema errado.

### A-110 · As regras escritas pelo dono afirmam que `special_agent` ainda existe no enum
**Baixa · confirmado · EXECUTADO**
`docs/contexto/regras/manual/regras.md:19,22,29`. Medição: o enum `app_role` tem exatamente
`['admin','supervisor','agent']` — a migration já foi aplicada. A contagem de usuários no documento também
está desatualizada.
**Impacto:** o dono vê uma tarefa pendente que não existe, e um agente pode abrir PR para refazer um DDL já
aplicado.

### A-111 · Três comentários de workflow afirmam fatos falsos sobre o próprio CI
**Média · confirmado · EXECUTADO**
`.github/workflows/crm-sync-worker.yml:9-21` diz que "`cron.job` tem 13 jobs ativos e nenhum chama" o
drenador — ao vivo são 30 jobs e um deles **é** o drenador. `.github/workflows/codeql.yml:68` diz que o
check `analyze` é obrigatório — não é. `.husky/pre-push:2` diz "Mesmos gates do job 'Lint & TypeCheck' do
CI" — esse job não existe.
**Impacto:** quem confia nesses comentários para decidir o que mexer começa com o mapa errado.

### A-112 · Issues de CI já resolvidas continuam abertas
**Baixa · confirmado · EXECUTADO**
> **Revalidado em 01/12/2026 · CORRIGIDO** — as duas issues que o achado aponta como "resolvidas mas
> abertas" estão fechadas: #2985 em 2026-11-24T15:38:33Z e #2967 em 2026-11-24T15:41:48Z, ambas
> `state_reason=completed`.

Issue #2985 (de 2026-11-12) aponta `TS2345` em `TalkXRecipientRowActions.tsx:144` porque
`talkx_block_recipient` não estaria nos tipos. Hoje a função **existe** no banco, **está** em
`src/integrations/supabase/types.ts` e `npx tsc --noEmit -p tsconfig.app.json` passa com exit 0. A issue
#2967 (RADAR) também descreve estado anterior ao motor atual.
**Impacto:** a fila de issues mistura problema real (#3328) com problema resolvido, então ninguém confia nela.

### A-113 · Variáveis de ambiente declaradas e não lidas, e um comentário que descreve o contrário
**Baixa · confirmado · EXECUTADO** · *(impacto corrigido após verificação adversarial)*
Fatos: `src/lib/mapboxCostGuard.ts:24` lê `import.meta.env.VITE_SEARCHBOX_MONTHLY_SESSION_LIMIT`, que **não
existe** em `.env.example` nem em `.env.production`; `src/components/talkx/__dev__/TalkXKit.tsx:33` lê
`VITE_APP_VERSION`, também ausente dos dois. Na direção oposta, `.env.example` declara `VITE_SENTRY_DSN`,
`VITE_ENABLE_ANALYTICS`, `VITE_ENABLE_DEBUG`, `VITE_ENABLE_GAMIFICATION`, `VITE_ENABLE_GMAIL_INTEGRATION`,
`VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`, e **nenhuma é lida** (as únicas `import.meta.env`
usadas em `src/` são `DEV`, `MODE`, `PROD`, `VITE_APP_VERSION`, `VITE_CRM_INTEGRATION_ENABLED` e
`VITE_SEARCHBOX_MONTHLY_SESSION_LIMIT`).
**Correção ao impacto alegado:** não há risco de custo. O próprio código trata a ausência como caminho normal
e protetivo — `mapboxCostGuard.ts:26-27`:
`if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_MONTHLY_SESSION_LIMIT;` com `DEFAULT = 450`
(`:13`), **abaixo** das 500 sessões gratuitas da Mapbox. Nenhum papel consegue fazer a guarda falhar.
**Impacto que permanece:** o comentário de `:19-22` afirma que "mudar o teto não exige recarregar o app", o que
é falso para qualquer `VITE_*` (exige novo build); e quem seguir o `.env.example` configura sete variáveis
inúteis. Defeito de documentação e de higiene de configuração.

### A-114 · ~~O hook de pré-push bloqueia todo push por uma violação da `main`~~ — **JÁ CORRIGIDO** (reconferido em 2026-12-01)
**Alta · confirmado · EXECUTADO** · *(encontrado durante a primeira tentativa de publicação, em 23/11; resolvido desde então)*
> **Revalidado em 01/12/2026 · CORRIGIDO** — o `pre-push` passa hoje — os três passos do hook rodados
> inteiros: `lint-ratchet` (`baseline=538, atual=531, novas=0`), `typecheck-ratchet` e
> `check-migration-drift`, exit 0. **Correção da causa que este achado atribuía:** o hook **nunca** passou
> `--base` — `.husky/pre-push:5` roda `node scripts/ci/lint-ratchet.mjs` puro, e o `--base` existe só no CI
> (`ci.yml:248`). O que destravou foi o rebaseline de `scripts/ci/eslint-baseline.json`. O mecanismo segue
> frágil (o hook linta o repositório inteiro), mas a entrada de dívida nova é que foi fechada, por A-047.

**Reconferência de 01/12:** o push desta auditoria passou. O ratchet agora reporta
`baseline=538, atual=531, novas=0` e o `pre-push` termina com "OK: nenhuma nova divida de lint foi
introduzida". O que resolveu foi o `--base` acrescentado ao ratchet (`ci.yml:248` e o mesmo caminho no hook):
ele recorta o ESLint para os arquivos do range, então um commit que só adiciona documentação não é mais
reprovado por uma violação de outra pessoa. A linha segue existindo em
`src/components/contacts/ContactKanbanView.tsx:11`, agora como dívida aceita no baseline.
**Registro do que era (23/11):**
Ao publicar estes documentos — um commit que toca **apenas** `docs/qa/` e **nenhum** arquivo `.tsx` — o
`.husky/pre-push` reprovou com:
`src/components/contacts/ContactKanbanView.tsx:11:1 no-restricted-imports — Componentes e pages nao importam o client do Supabase`
e `husky - pre-push script failed (code 1)`.
Verificações feitas na hora: o arquivo **não está** no meu commit (`git show --name-only HEAD` → 0
ocorrências); a linha existe em `origin/main`
(`git show origin/main:src/components/contacts/ContactKanbanView.tsx` linha 11 é
`import { supabase } from '@/integrations/supabase/client';`); e ela entrou pelo commit **`d19cc8d0`** —
"feat: redesign do modulo Contatos … (#3325)", que é justamente o commit auditado. O baseline
(`scripts/ci/eslint-baseline.json`) tem 2 entradas para esse arquivo, mas o ratchet ainda a conta como
**nova**, porque o arquivo mudou e as entradas antigas não casam mais.
**Causa raiz:** é A-047 acontecendo. Como o ESLint **não roda no CI**, a PR #3325 mergeou com a violação; o
único lugar que a cobra é o hook local, que roda **depois** do merge e passa a reprovar quem não teve nada a
ver com ela.
**Impacto:** nenhum agente consegue publicar por `git push` neste repositório até alguém corrigir um arquivo
que não é dele — e o caminho que funciona (o MCP de escrita do GitHub, que não executa hook local) **não
executa a guarda**, então a dívida não é cobrada de ninguém. O guarda-corpo está punindo o inocente e
liberando o responsável.
**Locais:** `.husky/pre-push`, `scripts/ci/lint-ratchet.mjs`, `scripts/ci/eslint-baseline.json`,
`src/components/contacts/ContactKanbanView.tsx:11`.
