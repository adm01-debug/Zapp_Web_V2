# Plano de 200 etapas · Zapp Web V2 — Fechamento (E191–E200)

> Parte do [PLANO_200_ETAPAS.md](../PLANO_200_ETAPAS.md). As regras globais, as decisões D01–D28 e a matriz de rastreabilidade ficam lá.

**Objetivo de negócio:** documento e realidade batem, e o dono sabe o que entrou, o que ficou e por quê.

**Paralelo × sequência:** E191 a E195 rodam em paralelo, cada uma depois da sua dependência. E196 → E197 → E198 → E199 → E200 em sequência.

### E191 — Corrigir README e POP nos pontos que a auditoria apontou como falsos
- **Rastreio:** A10·L-36 ; OBS-A10-01
- **Onda/ordem:** Fechamento · depende de E006 · paralela a E192–E195
- **Objetivo de negócio:** Quem treina a equipe não ensina uma função que não existe.
- **Tipo · Risco · Esforço · Aprovação humana:** doc · R0 · P · não
- **Decisão pendente:** —
- **Contexto mínimo (da auditoria):** Os documentos citam integrações que a tela não tem (`src/components/integrations/IntegrationsHub.tsx:15-40`) e pesquisa de satisfação automática que não era enviada (`docs/POP-ATENDIMENTO-BASICO.md:18,210` e `src/components/settings/CSATAutoConfig.tsx:80`).
- **Escopo — fazer:** Corrigir só as frases que o código do dia desmente.
- **Escopo — NÃO fazer:** Reescrever os documentos. Mudar a meta do POP: é do dono.
- **Arquivos/objetos esperados:** `README.md` e `docs/POP-ATENDIMENTO-BASICO.md`.
- **Checklist de conclusão:**
  - [ ] 🔄 Cada frase reconferida contra o código do dia, com arquivo e linha
  - [ ] Tabela: frase antiga, frase nova, prova
  - [ ] PR mergeada (link)
  - [ ] Inventário atualizado: A10·L-36 e OBS-A10-01 → resolvido (E191)
- **Evidência a anexar:** A tabela e o link da PR.
- **Rollback:** Reverter a PR.
- **Se travar:** Frase que depende de produção fica marcada como “a confirmar”.

### E192 — Talk X: documentação refeita por evidência
- **Rastreio:** A01·X197 ; A01·TL-179
- **Onda/ordem:** Fechamento · depende de E140 · paralela a E191 e E193–E195
- **Objetivo de negócio:** O próximo agente mexe no disparo sabendo como ele funciona hoje.
- **Tipo · Risco · Esforço · Aprovação humana:** doc · R0 · M · não
- **Decisão pendente:** —
- **Contexto mínimo (da auditoria):** Documentos e comentários descrevem um banco que já mudou, como em `src/components/talkx/tracking/talkxHealth.ts:4-5` e `src/components/talkx/TalkXInteractiveEditor.tsx:26`.
- **Escopo — fazer:** Reescrever os documentos do Talk X com prova por afirmação e corrigir os comentários falsos citados.
- **Escopo — NÃO fazer:** Mudar comportamento de código. Apagar o histórico de decisões.
- **Arquivos/objetos esperados:** Documentos em `docs/talkx/` e os dois arquivos acima, só nos comentários.
- **Checklist de conclusão:**
  - [ ] 🔄 Afirmações falsas do anexo 01 reconferidas no HEAD do dia
  - [ ] Toda afirmação sobre banco cita a função ou a tabela atual
  - [ ] PR mergeada (link)
  - [ ] Inventário atualizado: A01·X197 e A01·TL-179 → resolvido (E192)
- **Evidência a anexar:** Lista das afirmações corrigidas.
- **Rollback:** Reverter a PR.
- **Se travar:** O que não puder ser provado sai do documento e vai para achados.

### E193 — Lista de funcionalidades: tirar o “pronto” do que não está
- **Rastreio:** OBS-A07-05 ; OBS-A10-15
- **Onda/ordem:** Fechamento · depende de E006 · paralela a E191, E192, E194 e E195
- **Objetivo de negócio:** A lista mostrada dentro do sistema diz a verdade para quem vende e para quem usa.
- **Tipo · Risco · Esforço · Aprovação humana:** doc · R0 · M · não
- **Decisão pendente:** —
- **Contexto mínimo (da auditoria):** `docs/COMPLETE_SYSTEM_FEATURES.md` e a documentação de dentro do sistema marcam como ativo o que não tem motor, inclusive carrinho e pagamento, removidos em 03/11.
- **Escopo — fazer:** Conferir cada linha marcada como ativa e corrigir as que o código desmente, no documento e na tela.
- **Escopo — NÃO fazer:** Construir o que falta. Mudar o layout da tela.
- **Arquivos/objetos esperados:** `docs/COMPLETE_SYSTEM_FEATURES.md` e o arquivo de dados da tela ⚠ confirmar na execução o caminho.
- **Checklist de conclusão:**
  - [ ] 🔄 Linhas reconferidas no HEAD do dia
  - [ ] Nenhuma linha “ativa” sem arquivo que a sustente
  - [ ] PR mergeada (link)
  - [ ] Inventário atualizado: OBS-A07-05 e OBS-A10-15 → resolvido (E193)
- **Evidência a anexar:** Tabela das linhas alteradas.
- **Rollback:** Reverter a PR.
- **Se travar:** Linha em dúvida vira “parcial”, com o motivo.

### E194 — Planos antigos: marcar como substituídos ou cancelados
- **Rastreio:** A09·Z (194 etapas) ; A09·Z011–Z032 (lote) / Z015p ; A07·E46 ; A07·CT-99 ; A05·F24, F25, F49 / TC-08, TC-98
- **Onda/ordem:** Fechamento · depende de E003 · paralela a E191–E193 e E195
- **Objetivo de negócio:** Ninguém executa duas vezes o mesmo trabalho por seguir um plano vencido.
- **Tipo · Risco · Esforço · Aprovação humana:** doc · R0 · M · não
- **Decisão pendente:** —
- **Contexto mínimo (da auditoria):** Um plano de 200 etapas aparece como “nada executado”, embora parte tenha entrado; outros têm campos em branco, como `docs/plans/PLANO_FUSAO_QUADRO_TAREFAS_50_ETAPAS_2026-10-07.md:256-258`.
- **Escopo — fazer:** Para cada plano citado: marcar no topo se está vigente, substituído (por qual) ou encerrado, e preencher o que o código provar.
- **Escopo — NÃO fazer:** Apagar plano. Cancelar plano que o dono não cancelou.
- **Arquivos/objetos esperados:** Os planos citados nos anexos 05, 07 e 09.
- **Checklist de conclusão:**
  - [ ] 🔄 Estado de cada plano reconferido no dia
  - [ ] Cada plano com uma linha de estado, data e substituto
  - [ ] PR mergeada (link)
  - [ ] Inventário atualizado: os cinco grupos → resolvido (E194)
- **Evidência a anexar:** Tabela de planos.
- **Rollback:** Reverter a PR.
- **Se travar:** Plano com dono incerto fica como “vigência a confirmar”.

### E195 — Telefonia: fechar as fases 8 e 9 e o documento de capacidades
- **Rastreio:** A05·T80/T88 ; A05·SL-239 ; A05·SL-242
- **Onda/ordem:** Fechamento · depende de E176 · paralela a E191–E194
- **Objetivo de negócio:** Fica escrito o que o telefone do sistema faz e o que não faz.
- **Tipo · Risco · Esforço · Aprovação humana:** doc · R0 · P · não
- **Decisão pendente:** —
- **Contexto mínimo (da auditoria):** As fases 8 e 9 seguem abertas no plano e falta o arquivo final de estado; as capacidades foram corrigidas em parte (`docs/telefonia/CAPACIDADES.md:25`).
- **Escopo — fazer:** Atualizar capacidades com o resultado da E175 e da E176 e fechar as fases no plano.
- **Escopo — NÃO fazer:** Marcar como pronto o que não foi homologado.
- **Arquivos/objetos esperados:** `docs/telefonia/CAPACIDADES.md` e o plano de telefonia.
- **Checklist de conclusão:**
  - [ ] 🔄 Documento reconferido com a homologação
  - [ ] Cada capacidade com “provada em” ou “não provada”
  - [ ] PR mergeada (link)
  - [ ] Inventário atualizado: os três itens → resolvido (E195)
- **Evidência a anexar:** Link da PR.
- **Rollback:** Reverter a PR.
- **Se travar:** Com E175 ou E176 bloqueadas, fechar com “não provada” e o motivo.

### E196 — Reconciliar o ledger de pendências com o resultado das ondas
- **Rastreio:** README·AVISOS ; OBS-A05-09
- **Onda/ordem:** Fechamento · depende de E190 · antes da E197
- **Objetivo de negócio:** A lista oficial de pendências volta a valer como lista oficial.
- **Tipo · Risco · Esforço · Aprovação humana:** doc · R0 · M · não
- **Decisão pendente:** —
- **Contexto mínimo (da auditoria):** Cerca de 30 cartões do anexo 03 estavam como não feitos com o código pronto, e o próprio README avisa que o ledger é defasado.
- **Escopo — fazer:** Atualizar o estado de cada cartão em `docs/pendencias/` ligado a um ID deste plano, com a etapa e a prova.
- **Escopo — NÃO fazer:** Mudar cartão sem prova. Criar cartão.
- **Arquivos/objetos esperados:** Os cartões em `docs/pendencias/` com par na matriz.
- **Checklist de conclusão:**
  - [ ] Todo ID “resolvido” no CSV tem o cartão no mesmo estado, quando existe cartão
  - [ ] Contagem por estado antes e depois
  - [ ] Zero cartão “resolvido” sem link de PR ou de prova
  - [ ] PR mergeada (link)
  - [ ] Inventário atualizado: OBS-A05-09 → resolvido (E196)
- **Evidência a anexar:** As contagens.
- **Rollback:** Reverter a PR.
- **Se travar:** Divergência entre cartão e evidência fica como aberta e entra na E198.

### E197 — Relatório final de cobertura: item, etapa, PR e deploy
- **Rastreio:** README·TOP15
- **Onda/ordem:** Fechamento · depende de E196 · em sequência depois da E196
- **Objetivo de negócio:** O dono vê, numa tabela, o que cada item virou.
- **Tipo · Risco · Esforço · Aprovação humana:** doc · R0 · M · não
- **Decisão pendente:** —
- **Contexto mínimo (da auditoria):** O README da auditoria traz as 15 pendências mais graves; elas abrem o relatório.
- **Escopo — fazer:** Tabela com ID, etapa, PR, deploy, estado e prova, começando pelas 15, e os totais por anexo.
- **Escopo — NÃO fazer:** Arredondar cobertura. Contar como feito o que está em PR aberta.
- **Arquivos/objetos esperados:** Relatório final na pasta deste plano (novo).
- **Checklist de conclusão:**
  - [ ] As 15 mais graves com estado e prova
  - [ ] Totais do relatório batem com o CSV e com a matriz
  - [ ] PR mergeada (link)
  - [ ] Inventário atualizado: README·TOP15 com o estado final de cada uma
- **Evidência a anexar:** O relatório e a saída da contagem.
- **Rollback:** Reverter a PR.
- **Se travar:** Total que não fecha: listar os IDs da diferença e corrigir antes de publicar.

### E198 — Mini-auditoria dos itens tocados
- **Rastreio:** README·AVISOS
- **Onda/ordem:** Fechamento · depende de E197 · em sequência depois da E197
- **Objetivo de negócio:** Um segundo olhar confirma que “resolvido” quer dizer resolvido.
- **Tipo · Risco · Esforço · Aprovação humana:** verificação · R0 · M · não
- **Decisão pendente:** —
- **Contexto mínimo (da auditoria):** O README da auditoria avisa que leitura de código sozinha já errou estado antes.
- **Escopo — fazer:** Um agente que não executou as etapas reconfere em produção todos os P0 e uma amostra de 20% dos demais resolvidos.
- **Escopo — NÃO fazer:** Corrigir. Conferir a própria etapa.
- **Arquivos/objetos esperados:** Tabela de conferência no arquivo de evidência.
- **Checklist de conclusão:**
  - [ ] 100% dos P0 e 20% dos demais reconferidos, com a lista sorteada anexada
  - [ ] Cada item: confirma ou não confirma, com a prova
  - [ ] Resultado registrado no arquivo de evidência
  - [ ] Decisão de fluxo registrada: item que não confirma reabre a etapa; mais de 5% de erro dobra a amostra
  - [ ] Inventário atualizado: itens reabertos voltam a “aberto” no CSV e no ledger
- **Evidência a anexar:** A tabela e a taxa de erro.
- **Rollback:** Não se aplica: etapa somente de leitura.
- **Se travar:** Item sem como provar por leitura fica como “não verificado”.

### E199 — Devolver ao dono o que ficou adiado e as decisões ainda abertas
- **Rastreio:** README·DECISOES
- **Onda/ordem:** Fechamento · depende de E198 · em sequência depois da E198
- **Objetivo de negócio:** O dono escolhe o próximo ciclo sabendo o que ficou de fora e por quê.
- **Tipo · Risco · Esforço · Aprovação humana:** doc · R0 · P · não
- **Decisão pendente:** —
- **Contexto mínimo (da auditoria):** A matriz deste plano lista os itens fora do corte por motivo; as decisões sem resposta vêm da E190.
- **Escopo — fazer:** Página curta com as decisões abertas, os adiados por assunto e a recomendação do que entra primeiro.
- **Escopo — NÃO fazer:** Criar outro plano. Repetir a matriz inteira.
- **Arquivos/objetos esperados:** Página nova na pasta deste plano (novo).
- **Checklist de conclusão:**
  - [ ] Cada decisão aberta com opções, recomendação e o que ela segura
  - [ ] Adiados agrupados, com a contagem igual à da matriz
  - [ ] “Achados fora de escopo” incluídos
  - [ ] PR mergeada (link)
  - [ ] Inventário atualizado: README·DECISOES com o estado final
- **Evidência a anexar:** Link da página.
- **Rollback:** Reverter a PR.
- **Se travar:** Item sem motivo claro volta à matriz antes de publicar.

### E200 — Encerramento: aceite do dono e arquivamento do plano
- **Rastreio:** README·DECISOES
- **Onda/ordem:** Fechamento · depende de E199 · última etapa do plano
- **Objetivo de negócio:** O ciclo termina com um aceite, e não por abandono.
- **Tipo · Risco · Esforço · Aprovação humana:** decisão · R0 · P · não
- **Decisão pendente:** —
- **Contexto mínimo (da auditoria):** Planos anteriores ficaram sem encerramento e confundiram quem veio depois (ver E194).
- **Escopo — fazer:** Levar ao dono o relatório e a página de adiados, recolher o aceite e marcar este plano como encerrado.
- **Escopo — NÃO fazer:** Encerrar com P0 aberto sem o dono dizer que aceita. Apagar o plano.
- **Arquivos/objetos esperados:** Linha de estado no topo do plano.
- **Checklist de conclusão:**
  - [ ] Aceite do dono registrado, com data e ressalvas
  - [ ] P0 ainda aberto listado com a resposta dele
  - [ ] Resultado registrado no arquivo de evidência
  - [ ] Decisão de fluxo registrada: encerrado, ou encerrado com pendências nomeadas
  - [ ] Inventário atualizado: plano marcado como encerrado no topo e no índice de planos
- **Evidência a anexar:** O aceite.
- **Rollback:** Reabrir o plano trocando a linha de estado.
- **Se travar:** Sem resposta, o plano fica como “concluído, aguardando aceite”.
