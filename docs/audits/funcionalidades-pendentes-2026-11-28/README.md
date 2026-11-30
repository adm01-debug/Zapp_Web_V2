# Inventário de funcionalidades planejadas e não executadas — ZAPP Web V2 (28/11/2026)

**Base verificada:** `main` @ `30bb871` · **Natureza:** revalidação documental, somente leitura (nenhum código,
banco, deploy ou configuração foi alterado). Atualiza `docs/audits/funcionalidades-pendentes-2026-10-11/`
(base `99aa53f`, 11/10) e os registros de `docs/pendencias/` (gerados na mesma data) com o código de hoje —
entraram cerca de 870 commits entre as duas datas.

Cada uma das 12 frentes abaixo foi verificada por um agente isolado, lendo os planos da sua área e conferindo
cada item no código atual (`src/`, `supabase/functions/`, `supabase/migrations/`, `docs/contexto/supabase/`
— snapshot do banco ao vivo de 25/11). "Concluído" exige o artefato existir **e** estar ligado a quem usa
(rota montada, hook chamado, edge invocada, cron que de fato executa); componente pronto sem import, ou botão
que mostra sucesso sem fazer nada, conta como PARCIAL. Nenhum SQL de escrita foi executado nem banco de
produção consultado além do snapshot já versionado.

| Anexo | Frente | Itens | Concluído | Parcial | Não impl. | Bloqueado | Não verif. | Cancelado |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| [01](01-talkx.md) | Talk X (campanhas em massa) | 225 | 78 | 115 | 20 | 10 | 2 | 0 |
| [02](02-multiplix.md) | Multiplix | 115 | 80 | 12 | 11 | 8 | 2 | 2 |
| [03](03-ia.md) | Inteligência artificial (Plano IA 200 + achados) | 243 | 83 | 95 | 54 | 8 | 3 | 0 |
| [04](04-dashboard.md) | Dashboard, relatórios e KPIs | 245 | 135 | 45 | 39 | 7 | 19 | 0 |
| [05](05-telefonia-teamchat.md) | Telefonia (VoIP, ligação WhatsApp) + Team Chat | 353 | 146 | 51 | 46 | 100 | 10 | 0 |
| [06](06-contatos-crm-email.md) | Contatos, CRM 360, SalesView, Journey + E-mail | 897 | 465 | 74 | 135 | 8 | 102 | 113 |
| [07](07-tarefas-catalogo-go-filas.md) | Tarefas/Quadro, Catálogo, Mapa, Etiquetas, Evolution GO, Filas/SLA | 779 | 505 | 106 | 38 | 33 | 86 | 11 |
| [08](08-inbox-arquivos-design.md) | Inbox, Chat, Arquivos, Volume, Talk Me, Skins, Design System | 1019 | 685 | 87 | 25 | 17 | 45 | 160 |
| [09](09-infra-ci-banco-lgpd.md) | Infra, CI, banco, segurança, LGPD, backup, observabilidade | 352 | 51 | 31 | 15 | 198 | 43 | 14 |
| [10](10-legado-fachadas.md) | Documentos legados + varredura de fachadas no código | 106 | 21 | 43 | 20 | 7 | 8 | 7 |
| [11](11-paridade-v3.md) | Paridade com a V3 (planos pós-11/10, ver aviso ⚠️) | ~920 | ~85 | ~89 | ~36 | 1 | ~666 | 61 |
| [12](12-planos-novos-produto.md) | Copiloto de vendas, Assistente pessoal, Gateway SMS | 273 | 59 | 73 | 127 | 11 | 2 | 1 |
| **Total** | | **≈5.527** | **≈2.393** | **≈821** | **≈566** | **≈408** | **≈988** | **≈369** |

> ⚠️ **Número é ordem de grandeza, não soma de funcionalidades distintas.** Planos se sobrepõem entre frentes
> (ex.: o cartão TL de Talk X repete etapa X; o plano TC de Team Chat é derivado do plano F). O anexo 11
> (Paridade V3) soma ~920 itens em 13 documentos de plano; não foi possível reverificar cada um por grep
> nesta sessão — o agente fez amostragem dirigida de ~55 itens com evidência concreta (priorizando P0/P1 de
> segurança) e marcou o resto como **"não verificado (fora da amostra)"**, sem supor concluído. Os totais do
> anexo 11 citados aqui são aproximados por esse motivo.

## O que mudou desde 11/10 (resumo por frente)

- **Talk X:** concluído subiu de 37 para 78 (placar oficial interno `docs/talkx/v4/STATUS.md` continua
  mostrando 2/200 e não foi atualizado). Vários segmentos escolhidos na campanha continuam sendo gravados
  só como o primeiro; 4 funções do banco aparecem "aplicadas" na migration sem existir de fato.
- **Multiplix:** o defeito MX01 ("Iniciar agora" terminava "Concluído" com zero envios) foi corrigido, e o
  teto diário por número agora soma Multiplix + Talk X. Nenhum envio real de ponta a ponta foi comprovado.
- **IA:** chatbot L1 agora é acionado pela mensagem recebida, mas fica inerte até uma flag não semeada por
  desenho ser ligada manualmente. Dado pessoal (CPF, notas internas) ainda chega sem máscara ao provedor de
  IA pelas Edge Functions (a máscara existe só no navegador).
- **Dashboard:** a cadeia de relatório agendado por e-mail está completa no código, mas sem prova de envio
  real e com risco concreto de falha por segredo duplicado (env da função × cofre do banco). "Pendentes da
  fila" do agente comum continua sempre em 0.
- **Telefonia/Team Chat:** VoIP sem prova de uso (≈20 ligações no total em produção); ligação WhatsApp com
  áudio continua em 0/100, travada em decisão do dono. Team Chat fechou busca no servidor e tick de "lido";
  gestão de departamento continua inacessível por falta de permissão na tela.
- **Contatos/CRM/E-mail:** a flag `VITE_CRM_INTEGRATION_ENABLED` foi ligada no build (#1919); a proteção de
  contatos por vendedor (CT-021) e a máscara/registro de revelação (CT-091–110) continuam sem aplicação em
  nenhuma tela, mesmo com política e painel administrativo prontos.
- **Tarefas/Catálogo/GO/Filas:** a multi-conexão da Evolution GO corrigiu os botões que quebravam (token por
  instância, "definir padrão", "salvar WhatsApp do departamento"); a ordem de remover tags (12/10) **não foi
  executada** e o Talk X voltou a usar tags em 26/11 — decisão do dono em aberto.
- **Inbox/Arquivos/Design:** encaminhar arquivo individual, mensagens interativas, remetente com foto/nome e
  encaminhar mensagem para grupo (ARQ-NP4, PR #3456) fecharam.
- **Infra/CI/Banco/LGPD:** os 12 achados de segurança P0/P1 de 07/10 estão **todos corrigidos** hoje
  (confirmado por código, incluindo os 5 que o inventário de 11/10 ainda listava como abertos). Em
  contrapartida, 3 segredos de produção (service_role, JWT secret, senha do Postgres) ficaram expostos no
  ambiente de preview da Vercel e a rotação está bloqueada no dono.
- **Legado/fachadas:** mensagem agendada, mensagem de ausência e botões/listas interativas no chat passaram
  a funcionar. CSAT, automações/follow-up e WhatsApp Flows continuam fachada (mostram sucesso sem executar).
- **Planos novos (Copiloto, Assistente, SMS):** o motor do Copiloto RADAR já roda em produção (~730 sessões,
  ~11,6 mil insights no banco), mas os dados não são apagados quando o contato é apagado (LGPD) e a
  recomendação de produto inventa nome/preço sem consultar o catálogo. O Gateway SMS tem 0/102 etapas feitas.

## As 15 pendências mais graves (consolidado, por risco e impacto)

| # | Lacuna | Prio | Frente | Quem destrava |
|---|---|---|---|---|
| 1 | 3 segredos de produção (service_role, JWT secret, senha Postgres) expostos no preview da Vercel | P0 | 09 | Dono (remover + rotacionar) |
| 2 | Token GitHub vazado (TL-099) ainda não revogado | P0 | 09 | Dono |
| 3 | Nenhum envio real comprovado em produção: Talk X, Multiplix e envio de produto pelo catálogo (CT-10) | P0 | 01, 02, 07 | Dono (ensaio com números reais) |
| 4 | LGPD sem purge/anonimização por prazo para contatos e mensagens (LGPD-1) | P0/P1 | 09 | Dono/DPO (definir prazo) |
| 5 | Dados do Copiloto RADAR não são apagados quando o contato é apagado | P0 | 12 | Equipe (FK + rotina de expurgo) |
| 6 | `auto-close-conversations` fecha conversa sem filtro de status, sem exclusão e sem agendamento | P0 | 11 | Equipe |
| 7 | GATE C — RPCs do CRM externo continuam com `EXECUTE` para a chave pública `anon` | P0 até conferência | 06 | Admin do CRM (terceiro) |
| 8 | Visibilidade de contatos por vendedor (CT-021) e proteção/máscara (CT-091–110) sem aplicação em tela | P1 | 06 | Equipe |
| 9 | Ligação WhatsApp com áudio (0/100) e VoIP sem prova de uso em produção (~20 ligações no total) | P0/P1 | 05 | Dono (número reserva, aceite de risco, segredos SIP) |
| 10 | Ordem de remover tags (12/10) não executada; Talk X reintroduziu tags em 26/11 | P1 | 07 | Dono (decisão: a ordem ainda vale?) |
| 11 | ~~Distribuição de filas pela metade~~ — **CONCLUÍDO 29/11** (após este audit): `public.run_queue_rebalance()` + cron `run_queue_rebalance` a cada 5 min, confirmado ativo em produção | P1 | 07 | — |
| 12 | ~~SLA sem escalonamento automático~~ — **CONCLUÍDO 29/11** (após este audit): `public.check_sla_violations()` + cron `sla-escalation-5min` a cada 5 min, confirmado ativo em produção | P1 | 07 | — |
| 13 | Relatório agendado por e-mail sem prova de envio e com risco de 401 por segredo duplicado | P1 | 04 | Equipe |
| 14 | CSAT, automações/follow-up e WhatsApp Flows continuam fachada (mostram sucesso sem executar) | P1 | 10 | Equipe/decisão de produto |
| 15 | ~~Encaminhar mensagem para grupo no chat falha sempre~~ — **CONCLUÍDO** (PR #3456, confirmado ao vivo em `origin/main`): `ChatDialogs.tsx:71` passa `targets="contacts"` | P1 | 08 | — |

## Decisões que dependem do dono (consolidado)

- Autorizar e informar números/chip para o primeiro ensaio real do Talk X e do Multiplix.
- Decidir se a ordem de remover as tags (12/10) ainda vale, já que o Talk X as reintroduziu em 26/11.
- Rotacionar os 3 segredos expostos na Vercel e remover o token GitHub vazado (TL-099).
- Nomear o DPO e aprovar os prazos de retenção/expurgo da LGPD (inclui dados do Copiloto RADAR).
- Pedir ao admin do CRM externo (`pgxfvjmuubtbowutlide`) que confira as checagens internas das 5 RPCs e
  revogue `anon` (GATE C).
- Gates G0/G1 das ligações WhatsApp com áudio: número reserva, aceite de risco, parecer jurídico — ou decidir
  pela API oficial da Meta.
- Cadastrar os segredos do vault que faltam (`SIP_PASSWORD`, `crm_sync_outbox_url`/`crm_sync_outbox_cron_secret`)
  para destravar VoIP e a sincronização com o CRM.
- Confirmar o PITR no painel do Supabase e autorizar um restore de teste.

## Avisos de confiabilidade

- `docs/pendencias/*.md` (gerados em 11/10) **não foram atualizados**: várias dezenas de itens já fechados no
  código continuam marcados "NÃO IMPLEMENTADO" ali. Esta revalidação (anexos 01–12) é a fonte corrente; os
  arquivos de `docs/pendencias/` ficam como histórico e devem ser reconciliados numa próxima rodada.
- O anexo 11 (Paridade V3) foi feito por amostragem, não por verificação exaustiva de cada um dos ~920 itens —
  ver aviso no topo.
- Nenhum item aqui prova funcionamento em **produção** (banco vivo, deploy, navegador logado): o snapshot do
  banco usado é de 25/11 e migrations de 26–27/11 podem não estar refletidas nele.
