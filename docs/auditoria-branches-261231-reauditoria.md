# Reauditoria das 150 branches apagadas em 31/12/2026

Segunda conferência, feita do zero, de tudo o que foi apagado na auditoria de
`docs/auditoria-branches-261231.md`. A pergunta aqui foi uma só: algum trabalho de outro agente,
mesmo pela metade, se perdeu?

**Resultado: um trabalho tinha se perdido e foi recuperado.** A lista "Mais vistos" da Ajuda do
Talk X (PR #3897) nunca entrou na `main`, embora a #3934 tenha entrado contando com ela. As outras
149 branches não tinham nada que falte.

## Como foi conferido

1. Cada linha acrescentada por branch foi procurada na `main` atual, primeiro no projeto inteiro,
   depois só em código (sem documentos e patches arquivados) e por fim no mesmo arquivo.
2. As linhas que sobraram foram lidas uma a uma e comparadas com o que existe hoje, inclusive se a
   peça está ligada numa tela.
3. As linhas que as branches removiam também foram conferidas.
4. Migrations foram comparadas pelo conteúdo e conferidas no registro de produção (só leitura).

|Situação|Branches|
|-|-|
|Tudo presente|36|
|Só arquivo gerado|22|
|Só documento em versão anterior|27|
|Código ou teste em versão diferente, lido e julgado|65|

## Trabalho começado e não terminado

Os PRs e os cartões ligados às branches com código foram lidos à procura do que ficou pela metade.

|Item|Situação|
|-|-|
|Ajuda do Talk X (X191)|Terminada aqui: checklist, guia rápido e contatos. Faltam o cadastro no banco (migration em PR própria) e a gravação dos vídeos|
|SLA de resolução, busca por código de produto (IA-084), "Conversar" em um toque (CT-061), animação reduzida nas chamadas (T75), paleta de comandos (E12)|Já estavam prontos; os cartões diziam o contrário e foram corrigidos|
|Conferir promessas da IA (IA-074)|Terminada na #4735. O cartão dizia que não havia fonte de estoque; o Catálogo já tinha estoque, prazo e preço por código, e o aviso passa a mostrar esses dados|
|Filtros salvos de contatos (CT-018)|Terminados na #4731. O cartão pedia tabela nova, mas `saved_filters` já existia|
|Transcrição automática de áudio (IA-124)|Funciona desde 22/12/2026: 233 de 233 áudios novos de clientes transcritos até 30/12. Cerca de 5.840 áudios antigos aguardam ligar a retomada já pronta, que tem custo|
|Texto de anexos na análise (IA-139)|O áudio já entra na análise. O PDF passa a ser lido na hora da análise, em PR própria, sem coluna nova|
|Busca de produto no Ctrl+K e no copiloto de voz|Estava na `main`, mas nunca achava o produto pedido; corrigida na #4734|
|Sinal "pode fechar" no kit de eventos|O registro no kit já existia. A detecção estava no webhook errado e nunca gerou sinal; corrigida na #4730. Falta configurar endereço e segredo do Champions|
|Importação de supressão em Excel (X183)|Terminada na #4732, sem biblioteca nova|
|Tradução das telas (L16)|Dicionários prontos; traduzir cada tela é decisão de produto|

## Segunda varredura, por nome e por arquivo

Depois da leitura, as 150 branches foram comparadas de novo por programa com a `main` (`0a75caa78`):
todo arquivo adicionado e toda função, tabela, política, gatilho, componente, tipo e texto de tela
novos foram procurados. Sem contar documentos e sobras de merge, faltavam:

|O que faltava com aquele nome|Onde está|
|-|-|
|11 migrations|Renumeradas (`20261219160000` a `160300`) ou reunidas na `20261229110000`. Os comandos de 5 delas são idênticos; perfil e eventos entraram em versão posterior. As funções estão em produção|
|`tagColor.ts`, `corDaEtiqueta`|`src/lib/tag-colors.ts`, com a mesma ideia de 10 tons|
|`talkxSuppressionExport.ts` e teste|Exportação retirada de propósito (#4146)|
|`ct086-lixeira-contatos.test.sh`|`ct086-contact-trash.test.sh`|
|Consulta leve da fila de merge|`scripts/ci/fila-merge.mjs`|
|`jidsFromPayload`|`external-send-message` passou a recusar endereço de grupo avulso de propósito (`group_jid_nao_aceito`) e usa o grupo cadastrado|
|`BOARD_ORDER`|`boardInteracao.ts`, com colunas por time no lugar da lista fixa|
|3 marcadores (`stub-…`, `profile-data-settings`)|Só apareciam em testes; os componentes existem|

Nenhuma função ficou sem equivalente. O motor de robôs (L-04) não está entre as excluídas: segue
nas branches mantidas e na #4651.

## Resultado por branch

|Branch|SHA|Resultado|
|-|-|-|
|claude/chore-ledger-anexo08-lote2-261213-0700|e218bb85f|Só texto de documento, em versão anterior à da `main`|
|claude/chore-ledger-c05-c17-fechados-261213-0312|e109a4f61|Tudo presente|
|claude/chore-ledger-ce35-producao-261212-0640|0835f531f|Tudo presente|
|claude/chore-ledger-censo-261213-2045|f78ce5e3a|Só texto de documento, em versão anterior à da `main`|
|claude/chore-ledger-ct052-x054-261212-0540|3f3884772|Só texto de documento, em versão anterior à da `main`|
|claude/chore-ledger-divergente-261213-0930|19c6472e4|Tudo presente|
|claude/chore-ledger-divergentes-fechados-261213-1135|07c8bfac6|Tudo presente|
|claude/chore-ledger-entregues-261212-2308|d16b763a7|Só texto de documento, em versão anterior à da `main`|
|claude/chore-ledger-fecha-evidencias2-261214-0945|7fc600f4a|Só texto de documento, em versão anterior à da `main`|
|claude/chore-ledger-p1-nao-implementado-261212-1740|6bd52c60b|Só texto de documento, em versão anterior à da `main`|
|claude/chore-ledger-reconcilia-entregues-261213-1315|7ce20379b|Tudo presente|
|claude/chore-ledger-x097-ia108-l14-261213-1600|86a49bb64|Só texto de documento, em versão anterior à da `main`|
|claude/chore-ledger-x120-x125-entregues-261212-0421|738274577|Só texto de documento, em versão anterior à da `main`|
|claude/chore-lote-docs-1-261215-2110|1742789d5|Só diferença de redação ou comentário; versão mais nova na `main`|
|claude/chore-lote-docs-2-261215-2145|e8508417a|Só texto de documento, em versão anterior à da `main`|
|claude/chore-x049-x111-x128-x089-x096-ledgers-261212-0710|5f406f9e0|Só texto de documento, em versão anterior à da `main`|
|claude/ci-fila-merge-5xx-de-borda-261218-1600|0673c2876|Tudo presente|
|claude/docs-auditoria-495-prs-fechadas-261213-1614|615ed2c26|Tudo presente|
|claude/docs-auditoria-orfaos-261214-0255|6fe8716ea|Só diferença de redação ou comentário; versão mais nova na `main`|
|claude/docs-csat-verificado-producao-261212-2130|b82e054c9|Só texto de documento, em versão anterior à da `main`|
|claude/docs-ct086-producao-261213-1955|e01c62f2d|Tudo presente|
|claude/docs-ia108-e-dash022-reconciliados-261212-2006|01f42b056|Só texto de documento, em versão anterior à da `main`|
|claude/docs-land-record-ct086-auditoria-261214-2130|62dc46809|Tudo presente|
|claude/docs-verificacao-parcial-261213-2040|b6e7afc73|Só texto de documento, em versão anterior à da `main`|
|claude/feat-alerta-credencial-ia-261213-0230|ab942b81c|`AIProviderCredentialAlert`, ligado em `AIProvidersManager.tsx:64`|
|claude/feat-canal-projetos-ecossistema-261216-0010|6b9db44db|`external-send-message` atual, com chave por projeto|
|claude/feat-canal-zapp-envio-261214-2200|f31a8aabb|`external-send-message` atual, com chave por projeto|
|claude/feat-departamento-membros-por-rpc-261212-0055|7edfd2fb3|`20261212000100`, aplicada, e `useDepartmentManagement.ts:216-248`|
|claude/feat-f78-autosave-multiplix-261212-0439|ed4f629f3|`useMultiplixDraftAutosave.ts`, ligado em `MultiplixView.tsx:586`|
|claude/feat-ia069-historico-comparar-261212-0555|aa90e66ac|Tudo presente|
|claude/feat-ia074-verificador-promessas-261212-0355|8e8cdfd5a|Só arquivo gerado por automação|
|claude/feat-integration-messages-restauro-261219-2300|6c94f0aeb|`integration-messages/index.ts:220` já resolve a credencial por conexão|
|claude/feat-mensagens-internas-zapp-261214-1902|8482c4a64|`external-send-message` atual, com chave por projeto|
|claude/feat-meus-dados-perfil-261214-0125|036b6ccae|`ProfileDataSettings`, ligado em `AppearanceSettings.tsx:97`|
|claude/feat-religa-orfaos-ui-261213-2230|c5b4b196f|**Faltava "Mais vistos" da Ajuda do Talk X: trazido neste PR.** Avisos de conexão estão em `NotificationTypeCards.tsx:256` e estatísticas em `JourneyTab.tsx:159`|
|claude/feat-tag-color-hash-261212-0515|9d8d71d25|Cor da etiqueta em `src/lib/tag-colors.ts`, usada no filtro e na busca|
|claude/feat-x183-export-lista-completa-261212-1830|2ca4e275f|Exportação da lista de supressão retirada de propósito (#4146, regra ZAPP-07)|
|claude/fix-alerta-backup-261227-1820|4ea36c044|Migration idêntica dentro da `20261229110000`, aplicada|
|claude/fix-alteracao-de-perfil-261229-0815|44eda48d3|Parte PERFIL_E_CONVITE da migration `20261229110000`, aplicada em versão mais rígida (`perfil_alteracao_pela_tabela`)|
|claude/fix-aviso-repetido-261227-1405|6d59f6188|`media-not-stored.ts` e `evolution-webhook-messages.ts` (#4668)|
|claude/fix-business-hours-nome-do-argumento-261221-1430|190a4b504|Só arquivo gerado por automação|
|claude/fix-catalogo-funcionalidades-anunciadas-261213-0645|1407ef266|Só diferença de redação ou comentário; versão mais nova na `main`|
|claude/fix-conquistas-encerramento-261227-1840|573d20a08|Migration idêntica dentro da `20261229110000`, aplicada|
|claude/fix-contacttrash-p-search-undefined-261215-1415|609647199|Tudo presente|
|claude/fix-copiloto-conversa-aberta-261229-0804|debdd69d4|As duas migrations estão dentro da `20261229110000`, aplicadas; o resto é arquivo gerado|
|claude/fix-copiloto-transferencia-261227-1633|5c87fd57c|Migration idêntica dentro da `20261229110000`, aplicada|
|claude/fix-e2e-vault-cliente-respondeu-261221-0147|db0f71299|Tudo presente|
|claude/fix-estado-orfas-motor-cron-261218-2010|e076b12e3|Só arquivo gerado por automação|
|claude/fix-excluir-fila-261227-1710|7c4dad1fd|Tudo presente|
|claude/fix-fechar-conversa-automacao-261227-1710|767568fa2|Tudo presente|
|claude/fix-fila-merge-5xx-261213-1230|d513c9f35|Fila com nova tentativa e consulta leve em `scripts/ci/fila-merge.mjs` (#4409, #4567)|
|claude/fix-guard-outline-e-foco-261213-2128|64831ec4b|Tudo presente|
|claude/fix-ledger-e70-x055-261213-2240|b0cc1a05f|Tudo presente|
|claude/fix-mensagem-nao-some-261227-1538|b6cf85db9|`lid-held-messages.ts` e `unread-message-kinds.ts` (#4668), versão mais completa|
|claude/fix-ranking-resolvidas-261227-1820|531546ea3|Migration idêntica dentro da `20261229110000`, aplicada|
|claude/fix-residuo-branches-261231-0900|c8b2f4fca|Tudo presente|
|claude/fix-resposta-rapida-global-261227-1710|6df3a9a64|Só diferença de redação ou comentário; versão mais nova na `main`|
|claude/fix-sec05-trilha-credencial-sip-compartilhada-261218-1800|001ddcc32|Só arquivo gerado por automação|
|claude/fix-tarefas-api-verify-jwt-261223-0805|17d1a382c|Só diferença de redação ou comentário; versão mais nova na `main`|
|claude/fix-teste-anexo-sem-mock-do-antivirus-261227-0030|d95699af7|Tudo presente|
|claude/infra-fix-postgres-digest-tag-261217-1300|6a69528ac|Tudo presente|
|copilot/chore-auditoria-prs-fechadas-261218-1700|7dd97b229|Tudo presente|
|copilot/chore-docs-auditoria-orfaos-261214-2226|67efd2560|Tudo presente|
|copilot/chore-docs-drift-migrations-261215-0045|24193e670|Tudo presente|
|copilot/chore-docs-e08-enforce-admins-ev-261215-0130|77b73f2a4|Só texto de documento, em versão anterior à da `main`|
|copilot/chore-ledgers-conferencia-13-12-261214-2329|1c1460ff1|Só texto de documento, em versão anterior à da `main`|
|copilot/chore-resgate-auditorias-261214-2139|0a8f3b1e8|Só diferença de redação ou comentário; versão mais nova na `main`|
|copilot/chore-resgate-lotes-nao-commitados-261218-1730|9a4db87aa|Só texto de documento, em versão anterior à da `main`|
|copilot/docs-ledgers-recuperados-261215-0700|caa0c5c0d|Só texto de documento, em versão anterior à da `main`|
|copilot/docs-recupera-vereditos-orfaos-261215-0240|0832dbbda|Só diferença de redação ou comentário; versão mais nova na `main`|
|copilot/feat-api-mensageria-zapp-261215-2340|c9c3d0a37|Só texto de documento, em versão anterior à da `main`|
|copilot/feat-autosave-rascunho-multiplix-f78-261215-0640|3911d4bcd|`useMultiplixDraftAutosave.ts`, ligado em `MultiplixView.tsx:586`|
|copilot/feat-cor-etiqueta-hash-261214-2248|b86d4ca24|Tudo presente|
|copilot/feat-deep-link-broadcast-grupos-261215-0120|288f045c7|`EntradaDeepLinkZapp`, ligado em `AppShell.tsx:140`|
|copilot/feat-deeplink-colaborador-261216-1500|35f30e868|`EntradaDeepLinkZapp`, ligado em `AppShell.tsx:140`|
|copilot/feat-f78-autosave-consolidado-261218-1400|f96b6a66f|`useMultiplixDraftAutosave.ts`, ligado em `MultiplixView.tsx:586`|
|copilot/feat-ia084-busca-kb-compartilhada-261222-0750|057ebba6c|Só arquivo gerado por automação|
|copilot/feat-malha-eventos-kit-261215-0535|9bdff77ea|Eventos renumerados para `20261219160000` a `160300`, aplicadas|
|copilot/feat-pode-fechar-evento-kit-261215-0200|26d32780e|Eventos renumerados para `20261219160000` a `160300`, aplicadas|
|copilot/feat-res4-tarefas-limpeza-261215-2230|e60926835|Kit de tarefas em versão mais nova|
|copilot/feat-team-mentions-261221-1820|991649ce4|`TeamMentionsDialog`, ligado em `TeamConversationList.tsx:299`|
|copilot/feat-x183-export-completo-e-import-txt-261214-2320|e4c5a9bac|Exportação da lista de supressão retirada de propósito (#4146, regra ZAPP-07)|
|copilot/feat-x183-export-lista-completa-261214-2301|63643963a|Exportação da lista de supressão retirada de propósito (#4146, regra ZAPP-07)|
|copilot/fix-docs-sem-bom-e-mojibake-261219-1000|0f80ac429|Só texto de documento, em versão anterior à da `main`|
|copilot/fix-estado-orfas-motor-talkx-261222-0500|1a8d144e1|Só arquivo gerado por automação|
|copilot/fix-fila-merge-504-261215-0300|8c495e0b1|Fila com nova tentativa e consulta leve em `scripts/ci/fila-merge.mjs` (#4409, #4567)|
|copilot/fix-fila-merge-504-resgate-261219-0500|3d0fab020|Fila com nova tentativa e consulta leve em `scripts/ci/fila-merge.mjs` (#4409, #4567)|
|copilot/fix-fila-merge-consulta-leve-261222-0028|98bee34e0|Fila com nova tentativa e consulta leve em `scripts/ci/fila-merge.mjs` (#4409, #4567)|
|copilot/fix-foco-visivel-campos-261214-2306|52e66d988|Tudo presente|
|copilot/fix-tarefas-api-verify-jwt-261221-1645|9744ff842|Só arquivo gerado por automação|
|copilot/fix-teclado-chat-hook-261214-2152|5ae494b8a|Tudo presente|
|copilot/porte-feat-ia060-utilidade-261222-1240|beec866c2|Tudo presente|
|copilot/porte-tarefas-verify-jwt-261222-2330|554aa8762|Só arquivo gerado por automação|
|copilot/porte2-estado-talkx-261222-1930|5fa7b86f8|Tudo presente|
|copilot/resgate-canal-externo-producao-261219-1545|387c78a5a|`external-send-message` atual, com chave por projeto|
|copilot/resgate-restaurar-deno-lock-261215-0810|30341b29a|Canal de envio e teste da fila do CRM em versão mais nova|
|copilot/resgate-tc005-auditoria-departamento-261222-0142|c404f35b0|`20261212000100`, aplicada, e `useDepartmentManagement.ts:216-248`|
|copilot/resgate-x183-export-261215-0533|ceaa51a97|Exportação da lista de supressão retirada de propósito (#4146, regra ZAPP-07)|
|copilot/test-chore-porta-ct086-261218-1845|0f5b86150|Teste da lixeira substituído por `ct086-contact-trash.test.sh`, que já cobre a decisão do dono de nunca apagar|
|resgate/20261223/NAO-COMMITADO-0d53020|0d53020ab|Tudo presente|
|resgate/20261223/NAO-COMMITADO-100a363|100a3639c|Só texto de documento, em versão anterior à da `main`|
|resgate/20261223/NAO-COMMITADO-3696454|36964549d|Planilha de PRs antigas aposentada de propósito (#3371)|
|resgate/20261223/NAO-COMMITADO-553eaee|553eaee7d|Só arquivo gerado por automação|
|resgate/20261223/NAO-COMMITADO-5c485ec|5c485ec20|Só texto de documento, em versão anterior à da `main`|
|resgate/20261223/NAO-COMMITADO-708ccc9|708ccc95b|Relatórios agendados: versão atual inclui tudo e mais o controle de reenvio|
|resgate/20261223/NAO-COMMITADO-74bf825|d036d12ec|Só arquivo gerado por automação|
|resgate/20261223/NAO-COMMITADO-7b2d4d3|0880b43f4|Só arquivo gerado por automação|
|resgate/20261223/NAO-COMMITADO-7ea52fb|7ea52fbdb|Cópia antiga da árvore; tudo existe em versão mais nova|
|resgate/20261223/NAO-COMMITADO-aaa0977|aaa09771c|Só arquivo gerado por automação|
|resgate/20261223/NAO-COMMITADO-b3c4471|b3c44710f|Só texto de documento, em versão anterior à da `main`|
|resgate/20261223/NAO-COMMITADO-bdaf393|bdaf39323|Cópia antiga da árvore; tudo existe em versão mais nova|
|resgate/20261223/NAO-COMMITADO-bf3ac80|0f2af9d7a|Só arquivo gerado por automação|
|resgate/20261223/NAO-COMMITADO-c096ad1|c096ad13a|`integration-messages/index.ts:220` já resolve a credencial por conexão|
|resgate/20261223/NAO-COMMITADO-f876c29|f876c2986|Planilha de PRs antigas aposentada de propósito (#3371)|
|resgate/20261223/NAO-COMMITADO-f973f71|99b127a7d|Só arquivo gerado por automação|
|resgate/20261223/NAO-COMMITADO-fdd2518|118f14649|Só arquivo gerado por automação|
|resgate/20261223/_main-probe-refs-heads-copilot-feat-cor-etiqueta-hash-261214-ac29cfe|ac29cfec5|Cor da etiqueta em `src/lib/tag-colors.ts`, usada no filtro e na busca|
|resgate/20261223/_main-probe-refs-heads-copilot-fix-tarefas-api-verify-jwt-26-ea400f1|ea400f145|Só arquivo gerado por automação|
|resgate/20261223/claude/chore-bitrix-onda1-remocao-codigo-261221-0730-15d0665|15d066571|Saída do Bitrix24 presente; muda só comentário|
|resgate/20261223/copilot/chore-resgate-docs-auditoria-261222-0900-f2b5d7f|f2b5d7f02|Só texto de documento, em versão anterior à da `main`|
|resgate/20261223/copilot/feat-chat-navegacao-teclado-261221-1940-f37d11c|f37d11c67|Tudo presente|
|resgate/20261223/copilot/feat-chat-trava-recarga-261221-1947-136b9bf|136b9bf30|Tudo presente|
|resgate/20261223/copilot/feat-handoff-externo-auditoria-261221-1925-a1933d1|a1933d128|Tudo presente|
|resgate/20261223/copilot/feat-meus-dados-perfil-261214-2146-50fb514|50fb51415|`ProfileDataSettings`, ligado em `AppearanceSettings.tsx:97`|
|resgate/20261223/copilot/feat-sla-aviso-escalonamento-261222-0930-92fa1f2|92fa1f2bc|`SLAEscalationPanel.tsx:137-141` mostra avisado e aguardando aviso|
|resgate/20261223/copilot/feat-talkx-import-txt-261221-2010-6bef4e5|6bef4e54d|Importação por arquivo de texto presente; muda só o exemplo do teste|
|resgate/20261223/copilot/fix-4468-rebase-261223-0700-a46ef3e|a46ef3e1f|Só arquivo gerado por automação|
|resgate/20261223/copilot/fix-estado-4469-261223-0500-d7091e1|d7091e1f7|Só arquivo gerado por automação|
|resgate/20261223/copilot/fix-periodo-personalizado-popover-261221-1953-f29ee09|f29ee09ce|Tudo presente|
|resgate/20261223/copilot/fix-periodo-personalizado-popover-261222-1230-be40d58|be40d5861|Tudo presente|
|resgate/20261223/copilot/fix-teclado-chat-hook-261214-2152-e35d073|e35d0739d|Tudo presente|
|resgate/20261223/copilot/porte-tarefas-verify-jwt-261222-2330-fd504b1|fd504b1af|Só arquivo gerado por automação|
|resgate/20261223/copilot/porte2-estado-talkx-261222-1930-c5fcac1|c5fcac14e|Só arquivo gerado por automação|
|resgate/20261223/copilot/resgate-x183-txt-261219-0900-1a69795|1a697951c|Exportação da lista de supressão retirada de propósito (#4146, regra ZAPP-07)|
|resgate/20261223/pr4320-f58acfa|f58acfac0|Saída do Bitrix24 presente; muda só comentário|
|resgate/20261223/sync-kit-261215-77d91b7|77d91b709|Kit de tarefas em versão mais nova|
|resgate/20261223/w4116-NAO-COMMITADO-dc1d84c|dc1d84cd6|Exportação da lista de supressão retirada de propósito (#4146, regra ZAPP-07)|
|resgate/20261223/w4143-NAO-COMMITADO-c9e2ce2|c9e2ce2ed|Só arquivo gerado por automação|
|resgate/20261223/yb3824-d773a29|d773a2969|Busca de contatos: `20261210120000`, aplicada; medição trazida para o cartão W4-1 neste PR|
|resgate/20261223/yb3884-856dd56|856dd5649|Só texto de documento, em versão anterior à da `main`|
|resgate/20261223/yb3887-44b9570|44b957006|Tudo presente|
|resgate/20261223/yb3904-14f4631|14f463127|`AIProviderCredentialAlert`, ligado em `AIProvidersManager.tsx:64`|
|resgate/20261223/yb3941-225df13|225df139c|Cor da etiqueta em `src/lib/tag-colors.ts`, usada no filtro e na busca|
|resgate/20261223/yb4049-c78213d|c78213da0|Tudo presente|
|resgate/20261223/yb4141-8860c12|8860c12b0|`integration-messages/index.ts:220` já resolve a credencial por conexão|
|resgate/20261223/yb4150-87512f2|7cdf0459f|Só texto de documento, em versão anterior à da `main`|
|resgate/20261223/yb4158-e69d879|e69d87990|Só texto de documento, em versão anterior à da `main`|
|revisor/ledger-economia-e-tipografia-261214-1210|247060515|Só texto de documento, em versão anterior à da `main`|
|copilot/validacao-local-front-261226-0050|cee414335|Correções de tela e contratos presentes nos mesmos arquivos|
|resgate/20261223/NAO-COMMITADO-b4b1289|b4b1289c1|Cópia antiga da árvore; tudo existe em versão mais nova|
