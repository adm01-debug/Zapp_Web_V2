# Plano de 200 etapas · Zapp Web V2 — Preparação (E001–E005)

> Parte do [PLANO_200_ETAPAS.md](../PLANO_200_ETAPAS.md). As regras globais, as decisões D01–D28 e a matriz de rastreabilidade ficam lá. Leia as regras globais antes de executar qualquer etapa.

**Objetivo:** fixar o ponto de partida e reconciliar o inventário de 28/11 com o que já foi entregue, antes de qualquer mudança.

**Ordem:** E001 primeiro. E002, E003 e E005 podem rodar em paralelo depois dela (não tocam os mesmos arquivos). E004 vem depois de E002 e E003.

### E001 — Fixar o ponto de partida: HEAD, CI da main e regras do repositório
- **Rastreio:** README·AVISOS
- **Onda/ordem:** Preparação · depende de — · primeira etapa do plano
- **Objetivo de negócio:** Todo agente parte do mesmo commit e sabe se a esteira da main está verde antes de mexer em qualquer coisa.
- **Tipo · Risco · Esforço · Aprovação humana:** verificação · R0 · P · não
- **Decisão pendente:** —
- **Contexto mínimo (da auditoria):** O README do inventário avisa que a base lida foi `main @ 30bb871`, de 28/11, e que produção não foi consultada. Este plano foi escrito com a main em `5c74bde` (25/12/2026) e 284 PRs abertas.
- **Escopo — fazer:** Registrar o SHA da main do dia, o estado de cada check obrigatório nesse commit e a lista de PRs abertas com os arquivos que cada uma toca. Ler `AGENTS.md` e as regras globais do plano.
- **Escopo — NÃO fazer:** Consertar CI vermelha. Fechar, atualizar ou mesclar PR de outra sessão.
- **Arquivos/objetos esperados:** Leitura de `AGENTS.md` e `.github/workflows/ci.yml`. Saída só no arquivo de evidência da etapa.
- **Checklist de conclusão:**
  - [ ] SHA e data da main registrados
  - [ ] Cada check obrigatório da main listado como verde ou vermelho, com link
  - [ ] Lista de PRs abertas salva com número, branch e arquivos tocados
  - [ ] Resultado registrado no arquivo de evidência
  - [ ] Decisão de fluxo registrada: segue, ou para se a main estiver vermelha em check obrigatório
  - [ ] Inventário atualizado: E001 marcada como concluída no CSV
- **Evidência a anexar:** SHA, links dos checks e lista de PRs.
- **Rollback:** Não se aplica: etapa somente de leitura.
- **Se travar:** Sem leitura da API do GitHub, registrar o erro exato e parar. Não usar outro token nem outro caminho.

### E002 — Reconciliar o inventário com o ledger e o código de hoje
- **Rastreio:** README·AVISOS ; OBS-A05-09
- **Onda/ordem:** Preparação · depende de E001 · paralela com E003 e E005
- **Objetivo de negócio:** Ninguém refaz o que já foi entregue depois de 28/11, e nada entregue só no papel fica fora da conta.
- **Tipo · Risco · Esforço · Aprovação humana:** doc · R0 · M · não
- **Decisão pendente:** —
- **Contexto mínimo (da auditoria):** 256 linhas que a auditoria deixou abertas constam como entregues nos cartões de `docs/pendencias/` (grupo “entregue depois de 28/11” da matriz). Este plano confiou no campo Estado do cartão, sem reler o código de cada uma. A própria auditoria avisa (OBS-A05-09) que cerca de 30 cartões já fechados no código seguiam como “NÃO IMPLEMENTADO”.
- **Escopo — fazer:** Conferir no HEAD do dia 100% das linhas P0 e P1 desse grupo e pelo menos 20% das demais, por anexo. Corrigir o campo Estado dos cartões errados. Listar em “Achados fora de escopo” do plano toda linha que o cartão diz entregue e o código não confirma.
- **Escopo — NÃO fazer:** Implementar o que aparecer aberto. Alterar os anexos do inventário de 28/11. Apagar cartão.
- **Arquivos/objetos esperados:** Cartões em `docs/pendencias/` e a seção “Achados fora de escopo” do plano.
- **Checklist de conclusão:**
  - [ ] Tabela com cada linha P0 e P1 do grupo, o arquivo conferido e o veredito (confirma ou não confirma)
  - [ ] Amostra de pelo menos 20% das linhas P2 e P3 de cada anexo conferida e listada
  - [ ] Cada linha não confirmada registrada em “Achados fora de escopo” com ID e evidência
  - [ ] Cartões com Estado errado corrigidos em PR só de documentos
  - [ ] PR mergeada (link)
  - [ ] Inventário atualizado: OBS-A05-09 → resolvido (E002)
- **Evidência a anexar:** Tabela de conferência e link da PR.
- **Rollback:** Reverter a PR de documentos.
- **Se travar:** Cartão sem campo Estado legível entra numa lista à parte e a etapa segue. Se mais de 10% das P0 e P1 não se confirmarem, parar e avisar o dono antes da Onda 1.

### E003 — Mapear a sobreposição com o plano de 300 etapas e as PRs abertas
- **Rastreio:** README·AVISOS
- **Onda/ordem:** Preparação · depende de E001 · paralela com E002 e E005
- **Objetivo de negócio:** Dois agentes não consertam a mesma coisa por dois planos diferentes.
- **Tipo · Risco · Esforço · Aprovação humana:** verificação · R0 · M · não
- **Decisão pendente:** D01 (sem resposta, o plano de 23/12 manda na sobreposição)
- **Contexto mínimo (da auditoria):** Fato de fora da auditoria, registrado no cabeçalho do plano: em 24/12 entrou `docs/plans/PLANO_PENDENCIAS_300_ETAPAS_2026-12-23.md` (PR #4494), nascido de outra auditoria, e a PR #4495 (etapas E301–E755) seguia aberta em 25/12. Os dois planos usam a letra E com números diferentes de assunto.
- **Escopo — fazer:** Montar a tabela das 200 etapas deste plano contra a etapa equivalente do plano de 23/12 (mesmo arquivo ou mesmo assunto) e contra as PRs abertas que tocam os mesmos arquivos. Marcar no CSV a etapa coberta pelo outro plano.
- **Escopo — NÃO fazer:** Editar o plano de 23/12 ou a pasta `docs/plans/pendencias-300/`. Fechar ou comentar PR alheia.
- **Arquivos/objetos esperados:** Leitura de `docs/plans/PLANO_PENDENCIAS_300_ETAPAS_2026-12-23.md` e de `docs/plans/pendencias-300/`. Escrita só no CSV do plano e no arquivo de evidência.
- **Checklist de conclusão:**
  - [ ] Tabela com 200 linhas, cada uma com a etapa equivalente ou “sem equivalente”
  - [ ] Para cada etapa, lista das PRs abertas que tocam os arquivos esperados, ou “nenhuma”
  - [ ] Resultado registrado no arquivo de evidência
  - [ ] Decisão de fluxo registrada por etapa: executar aqui, pular ou aguardar a PR aberta
  - [ ] Inventário atualizado: coluna status do CSV preenchida para as etapas cobertas pelo outro plano
- **Evidência a anexar:** A tabela e a data da leitura das PRs.
- **Rollback:** Reverter a alteração do CSV.
- **Se travar:** Se o plano de 23/12 tiver mudado de pasta, registrar o caminho novo e seguir. Sem acesso à lista de PRs, parar.

### E004 — Levar as decisões D01–D28 ao dono e registrar as respostas
- **Rastreio:** README·DECISOES ; A01·TL-096 ; A01·TL-097 ; A01·TL-098 ; A12·CV-009 ; A04·DASH-061 ; A12·AP-D2 ; A12·AP-D3 ; A12·SMS-003 ; A12·SMS-006 ; A09·LGPD-3
- **Onda/ordem:** Preparação · depende de E002–E003 · em sequência depois delas
- **Objetivo de negócio:** As 22 etapas da Onda 10 e as outras marcadas com decisão param de esperar uma resposta que ninguém pediu.
- **Tipo · Risco · Esforço · Aprovação humana:** decisão · R0 · P · não
- **Decisão pendente:** —
- **Contexto mínimo (da auditoria):** O README do inventário consolida as decisões que dependem do dono. As linhas do rastreio são perguntas abertas nos próprios planos: N04, N36 e N40 do Talk X (`docs/talkx/v4/DECISOES.md`), as cinco decisões do copiloto (`docs/adr/CV-009-decisoes-D1-D5.md`), o conceito de CSAT, a chave de voz, o segundo fator, a conta de SMS e o encarregado da LGPD.
- **Escopo — fazer:** Enviar ao dono uma única mensagem com as 28 decisões da seção “Decisões pendentes”, cada uma com as opções e a recomendada. Registrar cada resposta na própria seção, com quem respondeu e quando. Liberar no CSV as etapas da decisão respondida.
- **Escopo — NÃO fazer:** Decidir pelo dono. Executar etapa bloqueada com base na recomendação: sem resposta, vale só o que está escrito em “se não houver resposta”.
- **Arquivos/objetos esperados:** Seção “Decisões pendentes” do plano e coluna status do CSV.
- **Checklist de conclusão:**
  - [ ] Mensagem enviada ao dono com as 28 decisões (data registrada)
  - [ ] Cada decisão com a resposta registrada, ou com “sem resposta em” e a data
  - [ ] Etapas das decisões respondidas liberadas no CSV
  - [ ] Resultado registrado no arquivo de evidência
  - [ ] Decisão de fluxo registrada: quais etapas seguem, quais continuam bloqueadas
  - [ ] Inventário atualizado: IDs do rastreio com resposta → resolvido (E004)
- **Evidência a anexar:** Texto enviado e respostas, com data.
- **Rollback:** Não se aplica: nada é alterado além do registro.
- **Se travar:** Sem resposta em 7 dias, registrar e seguir pelas ondas 1 a 9, que não dependem da maioria das decisões.

### E005 — Tirar a linha de base de produção, somente leitura
- **Rastreio:** README·TOP15 ; A10·PP-1, PP-5…PP-8 ; A04·DASH-001 ; A09·REV-MIG
- **Onda/ordem:** Preparação · depende de E001 · paralela com E002 e E003
- **Objetivo de negócio:** Saber como a produção está hoje para provar depois, com números, o que cada onda mudou.
- **Tipo · Risco · Esforço · Aprovação humana:** verificação · R0 · M · não
- **Decisão pendente:** —
- **Contexto mínimo (da auditoria):** A auditoria não consultou produção. Seguem sem prova: login e papéis, inbox, contatos, admin e filas (`docs/PRONTO_PRODUCAO.md:14,18-21`, com a nota de que o E2E logado não terminava), a versão publicada (DASH-001) e a migração operacional (REV-MIG).
- **Escopo — fazer:** Registrar a versão publicada (deploy e SHA), a contagem de migrations aplicadas contra a pasta `supabase/migrations/`, a lista de funções de borda publicadas, o estado das conexões de WhatsApp e o resultado de uma rodada do E2E logado.
- **Escopo — NÃO fazer:** Qualquer escrita em banco. Reconectar WhatsApp. Aplicar migration. Corrigir teste que falhar.
- **Arquivos/objetos esperados:** Leitura de produção e de `docs/PRONTO_PRODUCAO.md`. Saída só no arquivo de evidência.
- **Checklist de conclusão:**
  - [ ] Deploy de produção e SHA registrados
  - [ ] Contagem de migrations do repositório e do banco registrada, com a diferença
  - [ ] Lista de funções publicadas e de conexões com estado registrada
  - [ ] Rodada do E2E logado registrada com link e resultado
  - [ ] Resultado registrado no arquivo de evidência
  - [ ] Decisão de fluxo registrada: o que entra como entrada da E051, da E054 e da E055
  - [ ] Inventário atualizado: A10·PP-1, PP-5…PP-8, A04·DASH-001 e A09·REV-MIG → resolvido (E005) quando houver prova, ou mantido aberto com o motivo
- **Evidência a anexar:** Saídas das consultas (sem dado pessoal), link do deploy e do run.
- **Rollback:** Não se aplica: etapa somente de leitura.
- **Se travar:** Sem acesso de leitura a um painel, registrar qual e seguir com os demais. Nunca pedir nem colar segredo.
