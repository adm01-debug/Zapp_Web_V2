# Auditoria de branches — 31/12/2026

Branch padrão: `main`, analisada em `735e44b5ec204154321b50fe7fc0011a6bf2b139`. Inventário: 378 branches (`main` + 377).

| Veredito | Branches |
|---|---|
| EXCLUÍDA | 147 |
| MANTIDA | 220 |
| ATIVA (não tocada) | 10 |

## Como ler

- **P1**: `git rev-list --count main..B` = 0.
- **P2**: `git merge-tree --write-tree main B` devolve a árvore da `main`; mesclar não acrescentaria nada.
- **L**: cada linha que sobra no resíduo existe na versão atual do mesmo arquivo na `main` ou em uma versão anterior dele que a `main` já substituiu.
- **P3**: resíduo conferido à mão; ao lado, onde o equivalente está na `main` ou o commit que o substituiu.
- **NC**: não conferida linha a linha por ser grande; mantida por dúvida, com os maiores arquivos pendentes.
- PR: `a` aberta, `m` mergeada, `f` fechada.
- **D** nas provas = `main`.

Restaurar uma excluída: `git push origin <SHA>:refs/heads/<nome>`.

## Avisos

- As PRs #4697 e #4698 foram fechadas por engano durante a auditoria e reabertas em seguida. A descrição delas diz "não fechar"; as branches ficaram MANTIDAS.
- Oito das excluídas dependiam de trechos que faltavam na `main`. Eles entraram pela #4722, a mesma PR deste relatório, e as branches saíram depois do merge.
- A lista de edge functions publicadas não pôde ser lida (sem permissão no conector). A conferência usou o último `deploy-functions` com sucesso, no commit `78038105f`, que é o último a mexer em `supabase/functions`, e o ping de `external-send-message`, `eventos-inbox` e `tarefas-api`.
- Migrations citadas como aplicadas foram conferidas no ledger de produção, só leitura.

## Achados fora do escopo (nada foi corrigido)

1. Arquivar grupo do chat interno está quebrado: `src/hooks/team-chat/useTeamChatMutations.ts:434` chama `archive_team_conversation`, que não existe em produção. A migration está em `copilot/fix-kv-guard-4473-261223-0430`.
2. Rotas de instância do WhatsApp sem token próprio devolvem 400 fora da conexão padrão (E20). A ficha diz entregue, mas o código só existe em `copilot/feat-e20-token-instancia-rotas-261222-0630`.
3. O aviso de exclusão de contato diz "não pode ser desfeita", mas o contato vai para a Lixeira e pode ser restaurado (`src/components/contacts/ContactDialogs.tsx:199`).
4. `MultiplixView.tsx` roda dois salvamentos automáticos ao mesmo tempo (`:586` e `:604-699`).
5. `src/lib/security/screenProtection.ts` existe e nada o usa.
6. Ainda há exportação CSV em telas, apesar da regra de não exportar (`AdvancedReportsView.tsx:84`, `TalkXTemplates.tsx:413`).
7. Existe uma branch chamada `HEAD`, que confunde comandos do git.

## Criadas durante a auditoria

|Branch|SHA|PR|Veredito|
|---|---|---|---|
|claude/fix-residuo-branches-261231-0900|ver #4722|#4722|EXCLUÍDA após o merge (desta sessão)|
|claude/feat-historico-sem-contato-261231|bc02f5617|-|ATIVA (outro agente)|

## ATIVA

|Branch|SHA|PR|Prova|
|---|---|---|---|
|contexto|525b49519|-|commit < 24h|
|contexto-sync|43bab4742|#3434m #4265m #4678f|commit < 24h|
|copilot/chore-resgata-migrations-261231-0115|08e879a48|#4718a|commit < 24h|
|copilot/feat-edge-pendentes-261230-1200|bdf68125a|#4705a|commit < 24h|
|copilot/feat-lote-arquivar-avisos-261231-0105|92f822220|#4719a|commit < 24h|
|copilot/feat-lote-telas-arquivar-261230-0900|60fb579ad|#4701a|commit < 24h|
|copilot/feat-resgate-perf-tela-em-lote-261229|1e300e6c8|#4690a|commit < 24h|
|copilot/fix-guarda-vigencia-261231-0300|cbdc6b8b4|#4717a|commit < 24h|
|copilot/fix-rpcs-chat-arquivar-261230-0825|f2d6354b6|#4711f|commit < 24h|
|painel/portao-de-midia-261231-0530|3983c6603|#4720a|commit < 24h|

## EXCLUÍDA

|Branch|SHA|PR|Prova|
|---|---|---|---|
|claude/chore-ledger-anexo08-lote2-261213-0700|e218bb85f49521376bf3eb0ab94a5614d7b29b31|#3931f|L|
|claude/chore-ledger-c05-c17-fechados-261213-0312|e109a4f61984768b5af37ab836ef80a73489beab|#3928f|L|
|claude/chore-ledger-ce35-producao-261212-0640|0835f531f2ef4d6d973b283c0e83b98b253629bd|#3844f|P2|
|claude/chore-ledger-censo-261213-2045|f78ce5e3a30e08217caf9ff13a24aaa9374d5953|#3977f|P3: Todas as linhas já estão em D, na união de fichas 01b502529 (marcador 'origem 3977')|
|claude/chore-ledger-ct052-x054-261212-0540|3f38847720c8fadff6901bf68b413ddd64921ecc|#3853f|P3: Todas as linhas já estão em D via 01b502529 ('origem 3853'), ex.: cobertura-com-…|
|claude/chore-ledger-divergente-261213-0930|19c6472e475766a6c5b593ba0a3cf47a2ed44af4|#3921f|L|
|claude/chore-ledger-divergentes-fechados-261213-1135|07c8bfac6f6932804825c741b31d5ed82c828d4c|#3922f|L|
|claude/chore-ledger-entregues-261212-2308|d16b763a75b05d5b2840f4fe22ffaab92b304315|#3902f|L|
|claude/chore-ledger-fecha-evidencias2-261214-0945|7fc600f4a8b111128702d8b9089748dfdeaaa21d|#3982f|P3: Todas as linhas já estão em D via 01b502529 ('origem 3982'), ex.: external-db-bridge-c15.md:75-89|
|claude/chore-ledger-p1-nao-implementado-261212-1740|6bd52c60b0c1a4ff4806c8a838ccc901311bb240|#3870f|L|
|claude/chore-ledger-reconcilia-entregues-261213-1315|7ce20379b4773d8ccea80e3b1da3d9c4df849c31|#3942f|L|
|claude/chore-ledger-x097-ia108-l14-261213-1600|86a49bb6432ed45d326a49ca26dd93550e9453e7|#3947f|L|
|claude/chore-ledger-x120-x125-entregues-261212-0421|73827457724479f025607af29c0b63e0f37a68e1|#3849f|L|
|claude/chore-lote-docs-1-261215-2110|1742789d548cd6657b31e222cac798a82a094fb4|#4012f|L|
|claude/chore-lote-docs-2-261215-2145|e8508417a811f3602c9cf7e0b7c3050662118192|#4013f|P3: ct111/ct112: D já tem ENTREGUE 13/12 + BLOQUEADO por decisão do dono (linhas 3-4 das fichas). dash025: D…|
|claude/chore-x049-x111-x128-x089-x096-ledgers-261212-0710|5f406f9e0bafa56767d11f0f5a8cc823de35c00c|#3864f|P3: Só 1 linha difere (ia130 'Existe hoje') e D tem a mesma frase, mais completa, em…|
|claude/ci-fila-merge-5xx-de-borda-261218-1600|0673c2876458ffda783f8a1445c7a74730003c5e|#4247f|P2|
|claude/docs-auditoria-495-prs-fechadas-261213-1614|615ed2c26772d38ce6766b1a4fd65dfad51130ab|#3963f|L|
|claude/docs-auditoria-orfaos-261214-0255|6fe8716ea9ec8410f7314defd18abfa8fd230bfe|#3994f|L|
|claude/docs-csat-verificado-producao-261212-2130|b82e054c9b15a55f7f2408707031d4cfabc6143b|#3879f|L|
|claude/docs-ct086-producao-261213-1955|e01c62f2d36ecb0e1d1c30f20e0660d7e063c5f0|#3969f|L|
|claude/docs-ia108-e-dash022-reconciliados-261212-2006|01f42b05664757808d9c771fd3ca3815b0148221|#3883f|L|
|claude/docs-land-record-ct086-auditoria-261214-2130|62dc46809cfbe2ea3065d987054a9ffe857eb393|#4009f|L|
|claude/docs-verificacao-parcial-261213-2040|b6e7afc738bbc79a8948a4f6e6714d280caedc12|#3970f|P3: Linhas já em D via 01b502529 ('origem 3970'); a única ausente (F12 'Em andamento: PR #3817') foi…|
|claude/feat-alerta-credencial-ia-261213-0230|ab942b81c787e1da6773cb51be550ab151dfae77|#3904f|P3: Regras em settings/ai-providers/ai-provider-credential-alert.ts, consulta em src…|
|claude/feat-canal-projetos-ecossistema-261216-0010|6b9db44db2ad1098d7e7caed925db529bed9fd94|#4027f|P3: Canal refeito em 6ee9bfdd2/d25629944: catálogo external_projects (external-send-message/index.ts:59)…|
|claude/feat-canal-zapp-envio-261214-2200|f31a8aabb100392812a0702c620e731ab1af4a67|#4017f|P3: 2d25d9a30 (#4266), 5cc73792c (#4268)|
|claude/feat-departamento-membros-por-rpc-261212-0055|7edfd2fb39064733d83335d6cb6f9fffc7d866af|#3837f|P3: Mesmas 3 RPCs em 20261212000100 (3b2f55105); hook useDepartmentManagement.ts:216,230,248; testes…|
|claude/feat-f78-autosave-multiplix-261212-0439|ed4f629f3b7bbaad9c3f8b6e95a33ced7a81df76|#3850f|P3: Autosave em useMultiplixDraftAutosave.ts + MultiplixView.tsx:586-602 (3a42987e1, cfb4e2c07); testes…|
|claude/feat-ia069-historico-comparar-261212-0555|aa90e66ac3e6664e0f1ac5a57bede2a7e9034bda|#3860f|P3: card ia069 na main: "Falta: nada"; código já na main|
|claude/feat-ia074-verificador-promessas-261212-0355|8e8cdfd5afb4c50ad71a14af966616dc38caee09|#3842f|L|
|claude/feat-integration-messages-restauro-261219-2300|6c94f0aeb3d250d53b907a548431e7286dc00143|#4141f|P3: integration-messages/index.ts:219-222|
|claude/feat-mensagens-internas-zapp-261214-1902|8482c4a649ccbdbb76d85e28afffa875729bff74|#4016f|P3: Porta única entrou por 6ee9bfdd2; sync_collaborators (index.ts:1194) substitui upsert_collaborator…|
|claude/feat-meus-dados-perfil-261214-0125|036b6ccae04970e136a2ab07529799c516d63df2|#3986f|P3: AppearanceSettings.tsx:97|
|claude/feat-religa-orfaos-ui-261213-2230|c5b4b196fea83841401ef08e82248489ca0aff91|#3897f|P3: ContactStatsStrip trocado por JourneyStatsHero (JourneyTab.tsx:159); ConnectionAlertPreferencesCard em…|
|claude/feat-tag-color-hash-261212-0515|9d8d71d256855039cc618b6bd2f56494879803df|#3854f|L|
|claude/feat-x183-export-lista-completa-261212-1830|2ca4e275fa24e45bf7285a0679ff2acdbd4bf556|#3873f|P3: Exportar supressão removido de propósito por 4176b808a (ZAPP-07); TalkXSuppression.tsx:345-347 e teste…|
|claude/fix-alerta-backup-261227-1820|4ea36c04443b4f73a4efb8c9d4a24cb51fc77266|#4665f|P3: 20261229110000_lote_oito_consertos, aplicada|
|claude/fix-alteracao-de-perfil-261229-0815|44eda48d30f2ed83e280abbb4c6141421b4aba70|-|P3: Superada por 38e3e5e08 (#4704): migrations/20261229110000_lote_oito_consertos.sql, PARTE…|
|claude/fix-aviso-repetido-261227-1405|6d59f6188383a57a93a176f900a41c0b892f020a|-|P3: 478dcf682 (#4668) resolveu por outra ordem (mensagem antes, anexo depois): _shar…|
|claude/fix-business-hours-nome-do-argumento-261221-1430|190a4b5045aa407f3737587c4cb8441e4a8109ca|#4331f|L|
|claude/fix-catalogo-funcionalidades-anunciadas-261213-0645|1407ef266572bd026630395bc600787006e8836c|#3929f|P3: featuresSectionsData.ts:60 via #4722|
|claude/fix-conquistas-encerramento-261227-1840|573d20a086cbac887b901706fb6c88f9a77462e0|#4666f|P3: 20261229110000_lote_oito_consertos, aplicada|
|claude/fix-contacttrash-p-search-undefined-261215-1415|609647199352da4b9ec5d41a6cf551f1eb250f7d|#4136f|P2|
|claude/fix-copiloto-conversa-aberta-261229-0804|debdd69d4481c1c978876b0da55764ca3caeefd6|-|L|
|claude/fix-copiloto-transferencia-261227-1633|5c87fd57c6d464edb75d9716c12f602621acdb54|-|P3: 20261229110000_lote_oito_consertos, aplicada|
|claude/fix-e2e-vault-cliente-respondeu-261221-0147|db0f71299c265c5a2be0a3ce78c542af96763629|#4297f|L|
|claude/fix-estado-orfas-motor-cron-261218-2010|e076b12e36e9aa2d1b85b2e40de0e6e7a60d9ac9|#4256f|P3: Motivo de cada edge órfã já está em D: edges-orfas-sem-tela.md (21/12) e docs/ag…|
|claude/fix-excluir-fila-261227-1710|7c4dad1fd75952253aaa103de0eabe416010d94b|#4659f|P2|
|claude/fix-fechar-conversa-automacao-261227-1710|767568fa2b64a6fee2967eb7b15d27b5d1772d29|#4660f|P2|
|claude/fix-fila-merge-5xx-261213-1230|d513c9f35b4eceec4305b89032e00ac6dd7f1ac3|#3938f|P3: Retry de 5xx existe em D com regra equivalente e mais segura (scripts/ci/fila-merge.mjs erroTransitorio…|
|claude/fix-guard-outline-e-foco-261213-2128|64831ec4b6b38a450ec2faa6d940d95634cd966c|#3980f|P2|
|claude/fix-ledger-e70-x055-261213-2240|b0cc1a05fd7715df9bcac913b81ad15717f61cb8|#3972f|P2|
|claude/fix-mensagem-nao-some-261227-1538|b6cf85db947bc0204d9baace2e4ca96d1aaafeb1|-|P3: 478dcf682 (#4668): lid-held-messages.ts:19-25, openEnvelopes em unread-message-kinds.ts…|
|claude/fix-ranking-resolvidas-261227-1820|531546ea32111efb1aed672cd4886ee5fece9420|#4664f|P3: 20261229110000_lote_oito_consertos, aplicada|
|claude/fix-resposta-rapida-global-261227-1710|6df3a9a649aa9aa7302d9dfd50d162a6f639bf37|#4658f|P3: exclusao-template-alheio.test.tsx:2-36|
|claude/fix-sec05-trilha-credencial-sip-compartilhada-261218-1800|001ddcc32dc6a54a698532ea10bfa9c6aa8e3df3|#4251f|L|
|claude/fix-tarefas-api-verify-jwt-261223-0805|17d1a382c832a73605c061198ff020c0c533be75|#4481f|P3: 5ba8bd812 (#4559): config.toml:147-154 já tem verify_jwt=false para tarefas-api com a mesma…|
|claude/fix-teste-anexo-sem-mock-do-antivirus-261227-0030|d95699af7146efe0c9e1911fc6df3c108175261d|#4640f|P2|
|claude/infra-fix-postgres-digest-tag-261217-1300|6a69528acfea523067ee306a97daada882eee2bc|#4260f|P2|
|copilot/chore-auditoria-prs-fechadas-261218-1700|7dd97b229986d3598149d4a01b81f6dde4b1bb6e|#4078f|P2|
|copilot/chore-docs-auditoria-orfaos-261214-2226|67efd2560fc723b60cd33029a51d5020c4fd1784|#4045f|P2|
|copilot/chore-docs-drift-migrations-261215-0045|24193e670bbbb063717fbca755e569991a4411ce|#4065f|P2|
|copilot/chore-docs-e08-enforce-admins-ev-261215-0130|77b73f2a49e616bdbe260535e7556fcf9d380c13|#4043f|P3: Fichas e08 e me07 em D: ENTREGUE, com a mesma leitura da API por admin (enforce_admins true, strict…|
|copilot/chore-ledgers-conferencia-13-12-261214-2329|1c1460ff10a9cd1c3056bf36fe7a66fb04066abe|#4062f|P3: Resíduo é só corrupção de acento ('—' e '?' viraram 'é') em 58 arquivos; normalizando o texto, 0 linhas…|
|copilot/chore-resgate-auditorias-261214-2139|0a8f3b1e8afad4d1f6fe539b3b0add6ca9355fdc|#4037f|P3: Normalizando o texto, 0 linhas faltam em D ou no histórico. O que saiu depois (F12/R9) foi retirado de…|
|copilot/chore-resgate-lotes-nao-commitados-261218-1730|9a4db87aa89c9860b2ace1fa10ef43afda443c31|#4080f|P3: So docs/pendencias: comparacao linha a linha mostra todas as anotacoes ja em D sob marcas 'origem…|
|copilot/docs-ledgers-recuperados-261215-0700|caa0c5c0ddbf4be407c9e670725cb1b8961cff76|#4034f|P3: Só 1 linha difere (ia130) e D tem a mesma frase, mais completa, em comandos-real…|
|copilot/docs-recupera-vereditos-orfaos-261215-0240|0832dbbda63aa450e59bd3a2a640719208f19ced|#4047f|P3: ct111/ct112: D já registra ENTREGUE 13/12 com execução no Singu pendente e BLOQUEADO por decisão do dono…|
|copilot/feat-api-mensageria-zapp-261215-2340|c9c3d0a37bc8e50c4a1957c720434cab2aa34582|#4015f|P3: DEPLOYMENT.md (integration-messages) via #4722|
|copilot/feat-autosave-rascunho-multiplix-f78-261215-0640|3911d4bcdfc5809f03213d078d2a51b4da9e13cd|#4039f|L|
|copilot/feat-cor-etiqueta-hash-261214-2248|b86d4ca2485ee3e84d26eb37ba1b060292f83682|#4050f|P2|
|copilot/feat-deep-link-broadcast-grupos-261215-0120|288f045c7ad0e1a3a8506a4b66305d5f8198efe9|#4077f|P3: deepLinkZapp.ts, ad733cfbc (#4109)|
|copilot/feat-deeplink-colaborador-261216-1500|35f30e868d43d31a51f119592d4efee72a8e53b5|#4020f|P3: Versão maior já na main: EntradaDeepLinkZapp.tsx, broadcastPendente.ts, GroupsView.tsx:32-75 e testes…|
|copilot/feat-f78-autosave-consolidado-261218-1400|f96b6a66ff3876eccf54217dc301766478c4e57e|#4083f|P3: Hook e os testes de tela desta branch estão na main: useMultiplixDraftAutosave.ts e…|
|copilot/feat-ia084-busca-kb-compartilhada-261222-0750|057ebba6c158ce19fcfa1f654641a092489e990b|#4424f|L|
|copilot/feat-malha-eventos-kit-261215-0535|9bdff77eae39fa54155267201421ff4467d8a288|#4084f|P3: 20261219160300_eventos_inbox_colaborador.sql tem external_sync_colaborador e eve…|
|copilot/feat-pode-fechar-evento-kit-261215-0200|26d32780e6550fd9a5ded789acc0abe36118f7e1|#4079f|P3: Superada: _shared/pode-fechar.ts usa chave sinal:{messages.id} sem dado pessoal…|
|copilot/feat-res4-tarefas-limpeza-261215-2230|e60926835217eab14377df6138d0306c0637b811|#4145f|P3: Kit 0.15.4 superado por 4caf0f28f (hoje 0.19.26); TasksModule.tsx:3, useMyWorkItems.ts:162…|
|copilot/feat-team-mentions-261221-1820|991649ce40f565658cb75cd138b70fd476311cc9|#4359f|P3: d931d2372 trouxe useTeamMentions.ts, TeamMentionsDialog.tsx e o botão em TeamCon…|
|copilot/feat-x183-export-completo-e-import-txt-261214-2320|e4c5a9bac1a2fc1863d07ef27edb42cb7a59c04c|#4061f|P3: TalkXSuppression.importExport.test.tsx via #4722; export removido por 4176b808a|
|copilot/feat-x183-export-lista-completa-261214-2301|63643963a3526041d72982abb543eb2d5dc15d62|#4054f|P3: Exportar supressão removido de propósito por 4176b808a (ZAPP-07); TalkXSuppression.tsx:345-347.|
|copilot/fix-docs-sem-bom-e-mojibake-261219-1000|0f80ac429c7ec7e9b7bb38d715ec20e46d0788be|-|P3: fichas ct111/ct112 já corrigidas na main|
|copilot/fix-estado-orfas-motor-talkx-261222-0500|1a8d144e139eca5c8d2a0ea25e42aad592e33e16|#4416f|P3: Motivo de cada edge órfã já está em D: edges-orfas-sem-tela.md (21/12) e docs/ag…|
|copilot/fix-fila-merge-504-261215-0300|8c495e0b1923ce63bec63c6cf8a50a8fbbd2a5cd|#4063f|P3: Mesmo defeito resolvido em D: retry de 500/502/503/504 (scripts/ci/fila-merge.mjs erroTransitorio…|
|copilot/fix-fila-merge-504-resgate-261219-0500|3d0fab020f84659173cc5e7926ddb1b76f28ba65|#4098f|P3: Mesmo defeito resolvido em D: retry de 500/502/503/504 (scripts/ci/fila-merge.mjs erroTransitorio…|
|copilot/fix-fila-merge-consulta-leve-261222-0028|98bee34e09db6c2e19fb200a2944577d9ad2a7fb|#4422f|P3: Mesmo defeito resolvido em D: retry de 500/502/503/504 (scripts/ci/fila-merge.mjs erroTransitorio…|
|copilot/fix-foco-visivel-campos-261214-2306|52e66d9883648ab0b31367b982439437e87ddee6|#4056f|P2|
|copilot/fix-tarefas-api-verify-jwt-261221-1645|9744ff84261fbca028a42e575abb74b4981f7118|#4340f|P3: config.toml, 5ba8bd812 (#4559)|
|copilot/fix-teclado-chat-hook-261214-2152|5ae494b8abcd9ebdd703800bc59da284ad84a2bc|#4041f|L|
|copilot/porte-feat-ia060-utilidade-261222-1240|beec866c2b0edb26e5ce05044d05188883a10ad9|#4450f|P2|
|copilot/porte-tarefas-verify-jwt-261222-2330|554aa8762809da5966d50f258405b98d08510c08|#4468f|L|
|copilot/porte2-estado-talkx-261222-1930|5fa7b86f838af539c3059048d0e6d56a02b99465|#4461f|P1|
|copilot/resgate-canal-externo-producao-261219-1545|387c78a5a8ba36038fda9fdca7b054d27af25c0c|#4121f|P3: crm-outbox-cadastro-pendente.test.sh: versão antiga do bloco MUTACAO, trocada de propósito por 2d25d9a30…|
|copilot/resgate-restaurar-deno-lock-261215-0810|30341b29aa4cfa3e8a16db88d091fe2e4f40aef7|#4094f|P3: 2d25d9a30 (#4266), 5cc73792c (#4268)|
|copilot/resgate-tc005-auditoria-departamento-261222-0142|c404f35b07d46d3b7acf12c9d1d3c874d7327413|#4431f|P3: Hook useDepartmentManagement.ts:216,230,248, SQL 20261212000100 e os 4 casos de teste cobertos por…|
|copilot/resgate-x183-export-261215-0533|ceaa51a977d3f1580fc9e4384f5b130b9f4ea32f|#4105f|P3: Exportar supressão removido de propósito por 4176b808a (ZAPP-07); TalkXSuppression.tsx:345-347.|
|copilot/test-chore-porta-ct086-261218-1845|0f5b8615023ace9f05db34be339dfa481a0005f1|#4082f|P3: Coberto por scripts/db-audit/ct086-contact-trash.test.sh, ligado em db-guard.yml:1822. O teste da branch…|
|resgate/20261223/NAO-COMMITADO-0d53020|0d53020ab0e5bafb91331dcbaa1e5749c1e73e52|#4536f|P2|
|resgate/20261223/NAO-COMMITADO-100a363|100a3639c8549b82d7caa8e7a1a1c5662e9fd754|-|L|
|resgate/20261223/NAO-COMMITADO-3696454|36964549d8f2aa048fc28b2a6a10966ca289dc4f|-|L|
|resgate/20261223/NAO-COMMITADO-553eaee|553eaee7d502b46682ff9671de7f05d91efa5ceb|#4521f|L|
|resgate/20261223/NAO-COMMITADO-5c485ec|5c485ec200b3285d3c9c265f1595f0059f80a8d9|-|P3: DEPLOYMENT.md (integration-messages) via #4722|
|resgate/20261223/NAO-COMMITADO-708ccc9|708ccc95b35c427d78fdce77e9ed546d40a7e35b|-|L|
|resgate/20261223/NAO-COMMITADO-74bf825|d036d12eca1e7621f52651dd64b5e901f6a5da04|#4532f|L|
|resgate/20261223/NAO-COMMITADO-7b2d4d3|0880b43f4f5891084b3720e7e555de81fe33d446|#4531f|L|
|resgate/20261223/NAO-COMMITADO-7ea52fb|7ea52fbdb9af4d30fbb85c256eddca6d592732af|-|P3: 25 .merge_file_* são o mesmo blob do manifesto de deploy já no histórico (77b284c8d)…|
|resgate/20261223/NAO-COMMITADO-aaa0977|aaa09771c61c4777b026454584265ecd04bb62f6|#4522f|L|
|resgate/20261223/NAO-COMMITADO-b3c4471|b3c44710fffd60f50cb8f083053e36aedcdb9def|-|P3: ct111/ct112: D já tem ENTREGUE 13/12 + BLOQUEADO por decisão do dono (linhas 3-4 das fichas). dash025: D…|
|resgate/20261223/NAO-COMMITADO-bdaf393|bdaf39323607a386c5365540697731760b2c790f|-|P3: Registro do guard de foco existe em D com outro id (scripts/automation.config.json:449-477…|
|resgate/20261223/NAO-COMMITADO-bf3ac80|0f2af9d7ac217e4fc94a8f74b1007e11d78cb4b7|#4535f|L|
|resgate/20261223/NAO-COMMITADO-c096ad1|c096ad13a810c80a10ea6212cdf7554cabb5f50f|-|L|
|resgate/20261223/NAO-COMMITADO-f876c29|f876c2986c20f94ccf1ec37be698ac25eac50b30|-|L|
|resgate/20261223/NAO-COMMITADO-f973f71|99b127a7d395c52b25ebacb272c65744234aaeb2|#4533f|L|
|resgate/20261223/NAO-COMMITADO-fdd2518|118f14649f9ada3bdaf6f852fb1fe9fdfaca7aa0|#4526f|L|
|resgate/20261223/_main-probe-refs-heads-copilot-feat-cor-etiqueta-hash-261214-ac29cfe|ac29cfec504ede81052789b7f76aeb8b150ff648|-|L|
|resgate/20261223/_main-probe-refs-heads-copilot-fix-tarefas-api-verify-jwt-26-ea400f1|ea400f1459914245c746799250e223ed8f003cfd|-|P3: config.toml, 5ba8bd812 (#4559)|
|resgate/20261223/claude/chore-bitrix-onda1-remocao-codigo-261221-0730-15d0665|15d066571fdbf84ed6e7178ac682011b522aaad6|-|P3: CAPACIDADES.md:21; 26a0046dd (#4320)|
|resgate/20261223/copilot/chore-resgate-docs-auditoria-261222-0900-f2b5d7f|f2b5d7f020e61320315246b951d95adc684fa99a|-|P3: RESGATE-DOCS-AUDITORIA-2026-12-22.md via #4722|
|resgate/20261223/copilot/feat-chat-navegacao-teclado-261221-1940-f37d11c|f37d11c67595142d7bb2d38898fc908b027f315b|-|P2|
|resgate/20261223/copilot/feat-chat-trava-recarga-261221-1947-136b9bf|136b9bf30dafa4a0c36fd909773b0aab302ac78a|-|P2|
|resgate/20261223/copilot/feat-handoff-externo-auditoria-261221-1925-a1933d1|a1933d12890a131097fd1c94aa505f084a42b6f3|-|P2|
|resgate/20261223/copilot/feat-meus-dados-perfil-261214-2146-50fb514|50fb5141520590d9de5889c298ddbedbb7dd3330|-|P3: AppearanceSettings.tsx:97|
|resgate/20261223/copilot/feat-sla-aviso-escalonamento-261222-0930-92fa1f2|92fa1f2bc63b2a625cfae1dbc1cdecb4208e209e|-|P3: SLAEscalationPanel.test.tsx:120-131|
|resgate/20261223/copilot/feat-talkx-import-txt-261221-2010-6bef4e5|6bef4e54df55594c8fce5a15c9279ef1f8aa1a96|-|P3: TalkXSuppression.importExport.test.tsx via #4722; export removido por 4176b808a|
|resgate/20261223/copilot/fix-4468-rebase-261223-0700-a46ef3e|a46ef3e1f070652ad7d337c414f0563056063f0c|-|L|
|resgate/20261223/copilot/fix-estado-4469-261223-0500-d7091e1|d7091e1f78abdb4ff08781d59fcb0ca4865e8e50|-|L|
|resgate/20261223/copilot/fix-periodo-personalizado-popover-261221-1953-f29ee09|f29ee09ce951c701a39a049fe5cea52062a54f6c|-|P2|
|resgate/20261223/copilot/fix-periodo-personalizado-popover-261222-1230-be40d58|be40d5861e7c89942f24ecaeb24536ec40924878|-|P2|
|resgate/20261223/copilot/fix-teclado-chat-hook-261214-2152-e35d073|e35d0739d9ebe5be8685c04a41bc29df851e973b|-|L|
|resgate/20261223/copilot/porte-tarefas-verify-jwt-261222-2330-fd504b1|fd504b1af09cbb433d7b6eab370c53d788ded0bc|-|P3: config.toml, 5ba8bd812 (#4559)|
|resgate/20261223/copilot/porte2-estado-talkx-261222-1930-c5fcac1|c5fcac14e0b620cf9e807233f8ee49044aab3cdd|-|P3: ESTADO.md:127-138 (gerado)|
|resgate/20261223/copilot/resgate-x183-txt-261219-0900-1a69795|1a697951c34ee6f9a3551080e51ccd4de923e226|-|P3: TalkXSuppression.importExport.test.tsx via #4722; export removido por 4176b808a|
|resgate/20261223/pr4320-f58acfa|f58acfac08818aa866906a8dce86331a81f6f601|-|P3: CAPACIDADES.md:21; 26a0046dd (#4320)|
|resgate/20261223/sync-kit-261215-77d91b7|77d91b7099072913225c0da326a19682ea114e41|-|P3: Kit 0.19.26 superou o lock; as 6 RPCs existem em 20261219150000/20261219160000 e supabase-usage-guard…|
|resgate/20261223/w4116-NAO-COMMITADO-dc1d84c|dc1d84cd640b821d215c4512276921a10e94e6c5|-|P3: TalkXSuppression.importExport.test.tsx via #4722; export removido por 4176b808a|
|resgate/20261223/w4143-NAO-COMMITADO-c9e2ce2|c9e2ce2ed8e77229d92a49824a0a82d0e7009aa1|-|P3: So ESTADO.md: foto gerada a partir do codigo de outra base (e com acentos corrompidos). D tem tabela…|
|resgate/20261223/yb3824-d773a29|d773a2969a4fd71851079e10be7567c1afd60484|-|P3: Mesma migration em D, com corpo SQL igual e grants, reconstruída da produção em 20/12; só mudam…|
|resgate/20261223/yb3884-856dd56|856dd56495b9677a7b987ef62f956065a8c3de78|-|P3: ficha dash025:3; 20261209040000 aplicada|
|resgate/20261223/yb3887-44b9570|44b957006ef982057eb9f332d9b081a9ce529e3e|-|L|
|resgate/20261223/yb3904-14f4631|14f46312792160d0e990cd87dc0e754e36ab8e60|-|P3: Regras em settings/ai-providers/ai-provider-credential-alert.ts, consulta em src…|
|resgate/20261223/yb3941-225df13|225df139ce55cade289b2b236532015ccfef0db1|-|P3: src/lib/tag-colors.ts tem a mesma paleta de 10 tons 'consolidada a partir do E27 (branch de resgate)'…|
|resgate/20261223/yb4049-c78213d|c78213da0a1a6b017db79bb0c51b127977fc5889|-|L|
|resgate/20261223/yb4141-8860c12|8860c12b0d548b7ed22d2c25bcc4f86facaee037|-|L|
|resgate/20261223/yb4150-87512f2|7cdf0459f795760d7cd6dd109c661eebe26a1615|#4517f|L|
|resgate/20261223/yb4158-e69d879|e69d8799090e8bc4d359f58aa4d74a90db517efb|-|P3: So docs/pendencias: comparacao linha a linha mostra o texto ja em D sob marcas 'origem NNNN'; as 4…|
|revisor/ledger-economia-e-tipografia-261214-1210|2470605158e138fc77ac6597bb5744e8f665cd62|#3987f|L|

## MANTIDA

|Branch|SHA|PR|O que falta|
|---|---|---|---|
|HEAD|1b9f026c0|-|Falta a trava de fonte abaixo do piso (abaixoPiso/MIN_ARBITRARY_PX) em scripts/qa/medir-tipografia.cjs e…|
|automation/e2e-baselines-chromium-contacts-visual|22eac3bd8|#3273m #3961f|robô|
|automation/types-sync|437b0b6ab|#1007m #1034m #1050m|robô|
|claude/chore-bitrix-onda0t-sip-261222-0245|108729d28|#4397f|Quase tudo em 26a0046dd (get-sip-password/index.ts:10-17,134-142). Falta: tratar o literal "undefined" em…|
|claude/chore-ledger-consolidado-261213-1245|85628d42b|#3939f|Falta token por conexão (E20): sem ele evoFetch devolve 400 em conexão não-padrão. _shared/evolution-media.ts:328…|
|claude/chore-ledger-i1267-fechado-261213-0615|db9f3a751|#3910f|Falta token por conexão (E20): sem ele evoFetch devolve 400 em conexão não-padrão. _shared/evolution-media.ts:328…|
|claude/chore-ledger-p1-reconciliados-261213-1429|5b07685f7|#3953f|Falta SLA por fila: SLAQueueTable.tsx, slaRateBadge.ts, byQueue em useSLAMetrics.ts e migration…|
|claude/chore-lote1-telas-261226-1600|1055d7b47|-|MultiplixView.tsx:1299 ainda passa messageTemplate.trim().length ao seletor (botao em :578 conta sem trim); faltam…|
|claude/chore-lote4-scripts-docs-261226-1810|aece0ba4f|-|NC: 69 arq./5694 linhas; PLANO_PENDENCIAS_300_ETAPAS_2026-12-23.md, adiados.md|
|claude/chore-res4-limpeza-tarefas-261212-1719|5544d98fa|#3869f|Código superado (kit 0.19.26, 4caf0f28f; tarefas em realtime-publication-baseline.json). Falta só o status: RES-4 segue…|
|claude/chore-reslimpa-orfaos-dashboard-261213-1930|5b0442237|#3950f|NC: 16 arq./332 linhas; orfaos-vale-ligar-verificados-2026-12-13.md, anexos-no-contexto-da-ana-lise-ia139.md|
|claude/ci-desliga-verificacao-v3-261227-1155|48c9372f4|-|Falta espera do Postgres por TCP (pg_isready -h 127.0.0.1) em scripts/db-audit/{ia118-expedient…|
|claude/espera-dono-retrato-ramo-em-dia-261228|0a909e2ab|-|Falta: guarda de configurações que só lê e nunca escreve (scripts/ci/github-settings-guard.mjs, settings-guard.yml…|
|claude/feat-aa-delta-periodo-anterior-261212-1915|18d17a8a6|#3875f|Falta delta vs periodo anterior e menu Exportar CSV/Copiar resumo: GoalsDashboard.tsx:126 ainda tem delta={null}…|
|claude/feat-anexo-grande-261227-1743|7200af8a6|-|NC: 17 arq./629 linhas; whatsapp-large-media.ts, whatsapp-large-media.test.ts|
|claude/feat-aviso-chat-interno-261225|26e2a5a9e|#4577f|NC: 14 arq./626 linhas; 20261225160000_aviso_sistema_chat_interno.sql, aviso-sistema/index.ts|
|claude/feat-canal-externo-colaborador-261214-1930|e64624c1f|#4019f|NC: 7 arq./377 linhas; external-send-message/index.ts, canal-mensagens-zapp.md|
|claude/feat-canal-mensageria-zapp-261214-1920|01cad15ee|#4018f|NC: 7 arq./452 linhas; zapp-notify/index.ts, index.test.ts|
|claude/feat-conversa-sem-resposta-261226|747d11ddf|#4626f|Falta migration 20261226152000_sla_abre_ciclo_na_mensagem_do_cliente.sql e o cenario em scripts…|
|claude/feat-envio-interno-zapp-141214-2210|24918fe64|#4023f|NC: 4 arq./580 linhas; zapp-send/index.ts, index.test.ts|
|claude/feat-filaper-alertas-fila-persistidos-261212-0705|28c89fd75|#3845f|NC: 6 arq./328 linhas; useQueueAlertDismissals.ts, QueuesView.filaper.test.tsx|
|claude/feat-ia062-recorte-servidor-261212-0417|b82231fcc|#3848f|NC: 10 arq./349 linhas; ai-conversation-pipeline.ts, periodo-recorte.test.ts|
|claude/feat-ia069-historico-sem-gerar-261213-1345|f414d66b2|#3945f|NC: 5 arq./326 linhas; HistoryTab.tsx, AIConversationAssistant.ia069.test.tsx|
|claude/feat-ia089-motivo-transferencia-261212-0430|b2bf62447|#3843f|Falta o motivo da transferencia (conversation_events.metadata.note) na linha do tempo de SLA: src/lib/slaTimeline.ts…|
|claude/feat-lote-telas-arquivar-261227-0115|556a59d56|-|NC: 90 arq./1357 linhas; 20261227110000_lote_nada_se_apaga.sql, excluir-vira-arquivar.test.sh|
|claude/feat-motor-ledger-keyset-261213-1102|fe6646bf5|#3952f|NC: 26 arq./1350 linhas; chatbot-engine-runtime.ts, chatbot-engine.ts|
|claude/feat-pr-size-gate-008-sl121-261210-0800|841f5df3d|#3813a|Falta o gate de tamanho de PR: .github/workflows/pr-size-gate.yml não existe em D nem no histórico; fichas 008 e sl121…|
|claude/feat-recuperar-midia-do-arquivo-261227-1420|479380f37|-|NC: 10 arq./509 linhas; import-archived-media/index.ts, index.test.ts|
|claude/feat-s095-guarda-nada-sai-261213-1855|b044f49c8|#3973f|So docs: cards T2/T3/T33/T34/T39/T88, SL026, S14/SV001/S18 e S095 em docs/pendencias seguem parcial/nao implementado em…|
|claude/feat-telas-prontas-261227-1034|a82896ea8|-|NC: 28 arq./407 linhas; useTeamChatPanel.novas-abaixo.test.tsx, safeStorage.supabase.test.ts|
|claude/feat-vigia-le-merge-graphql-261228-1735|47656500a|-|Falta em scripts/ci/github-settings-guard.mjs: ler campos de merge pelo GraphQL (lerMergePeloGraphql) e sempre conferir…|
|claude/feat-voz-dado-real-261218-0700|5253e6bad|#4262f|Falta a ligacao do copiloto de voz ao dado real: functions/voice-agent/index.ts sem consult/write, useVoiceAgent.ts nao…|
|claude/fix-acesso-resolucoes-261227-1840|73755fb3e|#4667f|Falta migration 20261227260000_revoke_increment_agent_resolutions_cliente.sql: snapshot de prod…|
|claude/fix-bot-pausa-humano-na-main-261213-0030|206a05fac|#3896f|Migration 20261209181000 já é idêntica em D (3b2f55105). Faltam os testes scripts/ci/bot-pausa-humano.unit.mjs e…|
|claude/fix-dash059-variacao-por-periodo-261213-1315|1bf05bba4|#3943f|Codigo e teste ja em D (useLeaderboard.ts:82-147; useLeaderboard.test.tsx:488). Falta so atualizar…|
|claude/fix-docs-sem-anunciar-inexistente-261213-0730|32aa6215e|#3912f|Falta: ficha fechar-alerta-codeql-13-e33.md com a prova do Code Scanning (D ainda DIVERGENTE) e escaparRegex em…|
|claude/fix-f12-r9-profiles-role-rpc-policy-261210-0920|3d2f694e9|#3817f|NC: 6 arq./400 linhas; department-whatsapp-mode-is-admin-or-supervisor.test.sh, transfer-dept-and-dept-audit-is-admin.test.sh|
|claude/fix-ia059-redator-logs-edges-261221-2304|16f4dacb1|#4410f|Falta mascarar telefone/e-mail nos logs das edges (redactLogText/redactLogValue em _shared/redact-pii.ts, Logger de…|
|claude/fix-ia108-posse-pelo-aparelho-261212-0200|7d28b1b90|#3840f|RPC hold_conversation_from_device já em D (20261212100000), mas nenhuma edge a chama. Faltam ~18 linhas em…|
|claude/fix-laco-da-carga-inicial-261227-1754|0e2960dfa|-|Faltam enabled:!!user em App.tsx:109, manterSeIgual/perfilDaSessaoQuery em useAuth.tsx:136,165, retryOnMount em…|
|claude/fix-lixeira-preserva-copiloto-261226|d24e3ded2|#4624f|Falta migration 20261226150000_lixeira_preserva_historico_do_copiloto.sql e o cenario em script…|
|claude/fix-login-indisponivel-261227-1815|f16d756f2|-|functions/auth-login/index.ts:126-130 ainda trata qualquer 4xx (menos 429) como senha errada; falta…|
|claude/fix-sentry-telas-261227-1228|3da1354de|#4662f|Faltam src/lib/sentryMascara.ts, frames da pilha (D envia frames: []), e o host *.ingest.de.sentry.io no connect-src do…|
|claude/fix-whatsapp-media-documento-261229-0802|3a7dc7fdb|#4698a|conteúdo na main (20261229110000), mas a PR diz "não fechar"|
|claude/perf-rotinas-no-relogio-261229-0801|bdd335f5f|#4697a|conteúdo na main (20261229110000), mas a PR diz "não fechar"|
|claude/perf-tela-em-lote-261227-1601|d28534d52|-|NC: 83 arq./1182 linhas; pedidos-inbox.ts, pedidos-ao-abrir.spec.ts|
|claude/recupera-diag4122-manifest-261221-1253|d77c9b324|#4366f|NC: 36 arq./3401 linhas; integration-messages/index.ts, 20261216090000_integration_gateway_v1.sql|
|claude/resgate-lw-4345-261223-0930|2cb0fcb9d|-|NC: 836 arq./21981 linhas; integration-messages/index.ts, 20261216090000_integration_gateway_v1.sql|
|copilot/chore-arquivo-f78-autosave-261215-0105|1a120602c|-|NC: 2 arq./416 linhas; MultiplixView.autosave-261215-0900.tsx, MANIFEST.md|
|copilot/chore-arquivo-trabalho-parcial-261214-1953|18f86cd47|-|NC: 18 arq./2172 linhas; tracked.diff, tracked.snapshot-1953.diff|
|copilot/chore-docs-fechar-e33-go04-261215-0115|17c7c1f79|#4042f|Falta: fechar-alerta-codeql-13-e33.md IMPLEMENTADO com prova da API (D ainda DIVERGENTE / 'corrigir as duas linhas').…|
|copilot/chore-docs-fechar-lote-p1-261214-2235|c3a7f43c4|#4053f|dúvida: status de F12/R9 contraditório com a main|
|copilot/chore-ledger-consolidado-0-perdas-261219-0420|1daa3df79|#4091f|NC: 165 arq./827 linhas; _ordem.md, documentos-pedido-ao-singu-dados-filtros-a-rea-p-ct111.md|
|copilot/chore-ledger-vereditos-261218-0410|7278c830c|#4073f|Falta: FASE1 IMPLEMENTADO (D PARCIAL; previousPeriodRange não existe no código de D, GoalsDashboard.tsx:126 segue…|
|copilot/chore-migrations-resgatadas-261227|65624b7cd|#4651a|NC: 844 arq./44789 linhas; adiados.md, 20261216090000_integration_gateway_v1.sql|
|copilot/chore-resgate-auditoria-261217|d549fbb96|#4234f|NC: 95 arq./2043 linhas; zapp11-trilha-leitura-em-lote.test.sh, 20261219150000_aud_zapp21_mensagem_chat_interno_soft_delete.sql|
|copilot/chore-resgate-ci-261217|1917b327a|#4235f|Só falta 1 linha cosmética: stdio 'pipe' em scripts/db-audit/consolidar-veredito.test.mjs:168 (silencia stderr…|
|copilot/chore-resgate-docs-261217|d5d695df8|#4232f|NC: 139 arq./1176 linhas; _ordem.md, 20261214120000_team_chat_membros_e_convite_rpc.sql|
|copilot/chore-resgate-features-261217|7639b5007|#4230f|NC: 29 arq./1380 linhas; useQueueAlertDismissals.ts, QueuesView.dispensaPersistida.test.tsx|
|copilot/chore-resgate-features2-261217|2da3a675c|#4233f|NC: 36 arq./1024 linhas; HistoryTab.tsx, TalkXCampaignReport.email.test.tsx|
|copilot/chore-resgate-final-261217|fdc085a3b|#4236f|NC: 277 arq./3653 linhas; chatbot-engine-runtime.ts, chatbot-engine.ts|
|copilot/chore-resgate-integracoes-261217|4f10f6e68|#4237f|NC: 36 arq./3373 linhas; integration-messages/index.ts, 20261216090000_integration_gateway_v1.sql|
|copilot/chore-resgate-painel-261217|91ce6339e|#4231f|NC: 20 arq./2423 linhas; LimiaresTab.tsx, EventosTab.tsx|
|copilot/chore-resgate-ui-seg-261217|1d5a45cbb|#4229f|Falta: usar copiarTexto em ~15 telas (avisa 'copiado' sem ter copiado, ex. GroupsView.tsx:298), ligar a trilha da…|
|copilot/consolida-verdes-261219-1400|9f6dd4946|#4120f|NC: 18 arq./589 linhas; zapp-notify/index.ts, index.test.ts|
|copilot/docs-ledger-uniao-17-prs-261219-0900|2b80c34fc|#4100f|NC: 89 arq./679 linhas; 20261214120000_team_chat_membros_e_convite_rpc.sql, useDepartmentManagement.members-rpc.test.tsx|
|copilot/docs-plano-check-e024-261225|ba1722a13|-|NC: 16 arq./4592 linhas; PLANO_PENDENCIAS_300_ETAPAS_2026-12-23.md, adiados.md|
|copilot/feat-admin-painel-operacao-261222-1500|099f67cad|#4393f|NC: 18 arq./2706 linhas; LimiaresTab.tsx, EcossistemaTab.tsx|
|copilot/feat-automacoes-historico-261221-1751|5d0103251|#4356f|NC: 9 arq./440 linhas; AutomationExecutionsDialog.tsx, useAutomationExecutions.test.tsx|
|copilot/feat-e20-token-instancia-rotas-261222-0630|cebaf7f80|#4423f|D chama rotas de instância sem instanceToken e evoFetch (evolution-send.ts:57-80) devolve 400 fora da conexão padrão…|
|copilot/feat-e32-instancia-desconhecida-202-261222-1210|9fb166454|#4441f|Falta o 202 antecipado para instância desconhecida (evolution-webhook/index.ts, ~14 linhas), cache de ausência de 1 min…|
|copilot/feat-e32-webhook-instancia-desconhecida-261222-0038|9eb58b433|#4427f|Falta o 202 antecipado para instância desconhecida (evolution-webhook/index.ts, ~14 linhas), cache de ausência de 1 min…|
|copilot/feat-excluir-departamento-261221-1830|cc69bff2b|#4360f|NC: 5 arq./390 linhas; ExcluirDepartamentoDialog.tsx, useExcluirDepartamento.ts|
|copilot/feat-external-db-handler-261222-2330|6aa4844d7|#4406f|Falta teto de 100 linhas/offset 1000 e validação do select em external-db-bridge e external-db-proxy (D: bridge…|
|copilot/feat-fila-dispensa-alerta-261221-1850|39e4ba3c3|#4362f|NC: 5 arq./468 linhas; useQueueAlertDismissals.ts, QueuesView.dispensaPersistida.test.tsx|
|copilot/feat-ia069-historico-analises-261214-2256|cbb9b4db8|#4052f|AIConversationAssistant.tsx:383 so mostra o historico depois de gerar analise; falta o painel 'Analises anteriores' sem…|
|copilot/feat-ia074-verificador-promessas-261214-2246|5b6330c76|#4049f|Falta a tabela 'Desempenho por provedor' (agregarPorProvedor, disponibilidade, p50): AIProviderHealthPanel.tsx so…|
|copilot/feat-ia151-briefing-comercial-261221-1738|84fe857d6|#4355f|NC: 10 arq./364 linhas; index.test.ts, BriefingComercialCard.tsx|
|copilot/feat-integration-gateway-v1-261216-1000|727e781ec|#4025f|NC: 10 arq./1879 linhas; integration-messages/index.ts, 20261216090000_integration_gateway_v1.sql|
|copilot/feat-mencoes-team-chat-261222-1430|f59704579|#4392f|Menções e presença já na main (d931d2372, 7a207b552). Falta gestor por departamento: canManageDepartments como função…|
|copilot/feat-paineis-operacao-261230-1130|f3bcdc9b3|#4702a|NC: 30 arq./2745 linhas; LimiaresTab.tsx, EventosTab.tsx|
|copilot/feat-pode-fechar-avisa-formalizacao-261215-0035|b4ae0ecab|#4074f|NC: 6 arq./962 linhas; pode-fechar.ts, index.test.ts|
|copilot/feat-protecao-tela-auditoria-261221-1910|39cb4a861|#4363f|src/lib/security/screenProtection.ts (trilha em audit_logs) já existe em D (4b3d91273), mas nada o usa. Falta ligar em…|
|copilot/feat-resgate-anexo-grande-261229|de077fd51|#4691a|NC: 6 arq./407 linhas; whatsapp-large-media.ts, whatsapp-large-media.test.ts|
|copilot/feat-resgate-zapp-send-eventos-261229|e5282fdff|#4688a|NC: 24 arq./1756 linhas; promo_eventos_modelo.sql, zapp-send/index.ts|
|copilot/feat-sentry-transport-261215-0208|d7daf72b2|#4059f|Front já em D (dd4dc0f0e, errorReporter.ts:77). Falta ligar as edges: _shared/observability.ts (ramo status>=500) não…|
|copilot/feat-sla-visao-por-fila-1214-2120|4a8f21136|#4035f|Falta SLA por fila: SLAQueueTable.tsx ausente, useSLAMetrics.ts e SLADashboard.tsx sem byQueue; card dash022 diz que…|
|copilot/feat-tc005-gestores-departamento-261222-1530|87923d642|#4395f|NC: 19 arq./714 linhas; 20261219201000_tc005_gestor_de_departamento.sql, 20261219202000_tc005_gestor_operacoes_do_departamento.sql|
|copilot/feat-webhooks-saida-261216-2315|6e27a8a76|#4022f|NC: 7 arq./797 linhas; 20261216210000_api_webhooks_saida.sql, webhook-dispatch/index.ts|
|copilot/feat-zapp-notify-261214-1900|ea41ef69a|-|Edge zapp-notify não existe na main, mas docs/DEPLOYMENT.md:216-219 já a documenta. Sem prova de troca…|
|copilot/feat-zapp-notify-porta-unica-261215-0007|d9903f613|#4069f|Edge zapp-notify (index.ts + teste), registro em config.toml e em smoke-functions.mjs não estão na main…|
|copilot/feat-zapp16-base-conhecimento-arquivada-261222-1830|7e25450b8|#4398f|A main ainda apaga de verdade: sem deleted_at em useKnowledgeBase.ts. Faltam o hook que arquiva, os testes, types.ts e…|
|copilot/feat-zapp18-nota-arquivada-261222-1730|39960a963|#4396f|A main ainda apaga a nota: sem deleted_at em ContactNotes.tsx, contact.service.ts e useJourneyTimeline.ts. Faltam…|
|copilot/fix-4156-inventario-261215-2000|c791f146d|#4173f|Falta retirar exportações (ZAPP-23/24/25): D ainda exporta CSV em AdvancedReportsView.tsx:84, TalkXTemplates.tsx:413 e…|
|copilot/fix-acompanhamento-pesquisa-261230-1700|4016d93e8|#4709a|NC: 8 arq./1598 linhas; 20261229130000_automacao_uma_vez_por_conversa.volta.sql, 20261229130000_automacao_uma_vez_por_conversa.sql|
|copilot/fix-ai-endpoint-host-261225-0430|40ee8336d|#4571f|Falta lista positiva de host em ai_provider_endpoint_is_safe: migration 20261223150000_x360_end…|
|copilot/fix-avatar-bucket-privado-261222-1400|785f4637a|#4390f|Foto privada já assina em D (c3505e8f1, avatar.tsx:63-72). Falta só o cache/dedupe entre montagens…|
|copilot/fix-bot-pausa-humano-261214-2045|4d8d09ec2|#4010f|Migration 20261209181000 já é idêntica em D (3b2f55105). Faltam os testes scripts/ci/bot-pausa-humano.unit.mjs e…|
|copilot/fix-bot-pausa-humano-ia108-261214-2040|02625200b|#4024f|Migration 20261209181000 já é idêntica em D (3b2f55105). Faltam os testes scripts/ci/bot-pausa-humano.unit.mjs e…|
|copilot/fix-cors-origem-producao-rosy-261222-0400|3036cbbb1|#4414f|CORS: falta o padrão zapp-web-v2-*-promo-brindes-2027.vercel.app em _shared/cors-origins.ts; republica todas as edges|
|copilot/fix-e20-token-instancia-rotas-restantes-261214-2234|e110db6d8|#4046f|Mesmo código do porte E20 (usar copilot/feat-e20-token-instancia-rotas-261222-0630), mas só esta tem o teste…|
|copilot/fix-e20-token-rotas-instancia-261215-0610|e43165e99|#4032f|D chama rotas de instância sem instanceToken e evoFetch (evolution-send.ts:57-80) devolve 400 fora da conexão padrão…|
|copilot/fix-ia108c-bot-pausa-resgate-261215-0151|4b9998882|#4051f|Migration 20261209181000 já é idêntica em D (3b2f55105). Faltam os testes scripts/ci/bot-pausa-humano.unit.mjs e…|
|copilot/fix-ia108c-posse-consolidada-261218-2030|2255cbba4|#4085f|NC: 11 arq./591 linhas; bot-pausa-humano.test.sh, disputa-bot-a-atendente-ia108.md|
|copilot/fix-ia108c-posse-no-envio-261215-0120|ceb670e91|#4075f|NC: 7 arq./368 linhas; bot-pausa-humano.test.sh, disputa-bot-a-atendente-ia108.md|
|copilot/fix-ia111-inatividade-churn-261222-0117|00230febf|#4429f|churnRisk.ts:54 e ChurnPredictionDashboard.tsx:64-65 ainda medem inatividade por contact.updated_at; falta…|
|copilot/fix-job-atributos-crm-261221-1035|16718a711|#4326f|Falta migration 20261221140000_x036_despachante_nao_marca_job_sem_fonte.sql: em D talkx_run_data_jobs ainda carimba…|
|copilot/fix-kv-guard-4473-261223-0430|3661cc8c7|-|Falta a migration 20261215140000_aud_zapp03_grupo_arquiva_nao_apaga.sql: o front de D chama a RPC…|
|copilot/fix-oraculo-papeis-261225-0100|1d749e989|#4569f|NC: 2 arq./304 linhas; role-oracle.test.sh, 20261223130000_x358_oraculo_papeis_proprio_usuario.sql|
|copilot/fix-paineis-testes-261230-1230|f3bcdc9b3|-|mesma ponta de copilot/feat-paineis-operacao-261230-1130 (#4702)|
|copilot/fix-rpc-departamento-reconstruivel-261217-0130|cca6b0362|#4031f|SQL já na main (20261212000100). Falta o contrato em Postgres scripts/db-audit/rpc-departamento-reconstruivel.test.sh…|
|copilot/fix-zapp03-grupo-arquivar-261215-1330|fc49893c7|#4132f|NC: 26 arq./693 linhas; zapp-notify/index.ts, index.test.ts|
|copilot/fix-zapp14-midia-arquiva-261215-1220|db431879c|#4144f|NC: 24 arq./339 linhas; 20261215160000_aud_zapp14_midia_arquiva_nao_apaga.sql, 20261215150000_aud_zapp02_exclusao_contato_preserva_copiloto.sql|
|copilot/porte-fix-external-db-teto-leitura-261222-1600|b4e698061|#4443f|Falta teto de 100 linhas/offset 1000 e validação do select em external-db-bridge e external-db-proxy (D: bridge…|
|copilot/porte-fix-ia059-redacao-logs-edges-261222-1600|4383162dd|#4444f|Falta mascarar telefone/e-mail nos logs das edges (redactLogText/redactLogValue em _shared/redact-pii.ts, Logger de…|
|copilot/resgate-ia108-bot-pausa-261215-0530|2a9732321|#4104f|NC: 7 arq./368 linhas; bot-pausa-humano.test.sh, disputa-bot-a-atendente-ia108.md|
|copilot/resgate-l04-motor-fluxos-paineis-261222-1000|738b0fb6a|#4432f|NC: 39 arq./4375 linhas; chatbot-engine-runtime.ts, chatbot-engine.ts|
|copilot/resgate-l04-zappnotify-zapp03-261222-1205|e5ab5757c|#4436f|NC: 21 arq./1435 linhas; chatbot-engine-runtime.ts, chatbot-engine.ts|
|copilot/resgate-paineis-eventos-ecossistema-261222-1200|79d8ca56a|#4435f|NC: 11 arq./1600 linhas; EcossistemaTab.tsx, useEcossistemaIntegracoes.ts|
|copilot/validacao-local-front-261226-0050|cee414335|-|NC: 6 arq./502 linhas; rotas.json, ESTADO.md|
|resgate/20261223/NAO-COMMITADO-16dce87|16dce87c2|-|NC: 8 arq./510 linhas; zapp11-trilha-leitura-em-lote.test.sh, 20261219200000_aud_zapp11_trilha_leitura_em_lote.sql|
|resgate/20261223/NAO-COMMITADO-19a9c73|19a9c733e|-|NC: 53 arq./210 linhas; ranking-com-variaa-a-o-real-dash059.md, versionamento-de-registros-hista-rico-de-versa-e-l23.md|
|resgate/20261223/NAO-COMMITADO-25c33be|25c33bedf|-|NC: 10 arq./494 linhas; bun.lock, package.json|
|resgate/20261223/NAO-COMMITADO-2eae698|2eae69819|-|NC: 35 arq./3372 linhas; integration-messages/index.ts, 20261216090000_integration_gateway_v1.sql|
|resgate/20261223/NAO-COMMITADO-48c4982|48c498251|-|D ainda apaga e-mail de vez: GmailIntegrationCard.tsx:194 'Apagar dados de e-mail' + useGmailDataPurge.ts + RPC…|
|resgate/20261223/NAO-COMMITADO-52a9f2c|52a9f2ce2|-|Falta retirar exportações (ZAPP-23/24/25): D ainda exporta CSV em AdvancedReportsView.tsx:84, TalkXTemplates.tsx:413 e…|
|resgate/20261223/NAO-COMMITADO-6cd1c28|6cd1c2839|-|Falta retirar exportações (ZAPP-23/24/25): D ainda exporta CSV em AdvancedReportsView.tsx:84, TalkXTemplates.tsx:413 e…|
|resgate/20261223/NAO-COMMITADO-78e598f|78e598f8e|-|NC: 104 arq./3379 linhas; integration-messages/index.ts, 20261216090000_integration_gateway_v1.sql|
|resgate/20261223/NAO-COMMITADO-7bd83fe|7bd83fe79|-|Falta ligar o Sentry nas edges: _shared/observability.ts (+8 linhas) chamar enviarEventoSentry; em D o…|
|resgate/20261223/NAO-COMMITADO-8e2a131|8e2a131af|-|dúvida: RPC archive_team_conversation não existe em produção|
|resgate/20261223/NAO-COMMITADO-9148bae|9148bae1b|-|falta o aviso "vai para a Lixeira" (ContactDialogs.tsx:199) e o botão Lixeira (ContactsTitleBar.tsx)|
|resgate/20261223/NAO-COMMITADO-a1ea9c2|a1ea9c28d|-|Falta remover codigo morto purgeContacts/expurgar (contactTrash.service.ts:64, useContactsTrash.ts:44) e a migration…|
|resgate/20261223/NAO-COMMITADO-b02502d|b02502d2d|-|NC: 12 arq./743 linhas; 20261219160000_promo_eventos_barramento.sql, 20261219170000_integ_zapp_publica_cliente_respondeu.sql|
|resgate/20261223/NAO-COMMITADO-b4b1289|b4b1289c1|-|NC: 25 arq./2 linhas; deno.lock, BRANCHES-LOCAIS-E-WORKTREES-2026-12-18.md|
|resgate/20261223/NAO-COMMITADO-b6008ab|b6008ab8d|-|Falta teto de 100 linhas/offset 1000 e validação do select em external-db-bridge e external-db-proxy (D: bridge…|
|resgate/20261223/NAO-COMMITADO-bf6ec32|bf6ec3205|-|NC: 26 arq./605 linhas; zapp-notify/index.ts, index.test.ts|
|resgate/20261223/NAO-COMMITADO-d3bbc33|d3bbc331a|-|NC: 9 arq./294 linhas; b15-midia-de-mensagem-apagada.test.sh, 20261220000000_b15_midia_de_mensagem_apagada_deixa_de_liberar.sql|
|resgate/20261223/NAO-COMMITADO-d713d40|d713d4068|-|Migration 20261209181000 já é idêntica em D (3b2f55105). Faltam os testes scripts/ci/bot-pausa-humano.unit.mjs e…|
|resgate/20261223/NAO-COMMITADO-d8a7668|d8a7668a8|-|NC: 124 arq./1155 linhas; chatbot-engine-runtime.ts, chatbot-engine.ts|
|resgate/20261223/NAO-COMMITADO-e49b809|e49b80959|-|NC: 11 arq./1881 linhas; integration-messages/index.ts, 20261216090000_integration_gateway_v1.sql|
|resgate/20261223/_main-probe-refs-heads-copilot-chore-onda0t-bitrix-telefonia-bf39020|bf3902082|-|Onda 0-T não está em D: voip segue no menu (navigation.service.ts:62) e o login pede a linha SIP. Faltam getHiddenNav…|
|resgate/20261223/_main-probe-refs-heads-copilot-chore-resgate-auditoria-26121-6f8cc61|6f8cc6198|-|NC: 97 arq./2044 linhas; zapp11-trilha-leitura-em-lote.test.sh, 20261219150000_aud_zapp21_mensagem_chat_interno_soft_delete.sql|
|resgate/20261223/_main-probe-refs-heads-copilot-chore-resgate-features-261217-9969fa2|9969fa25e|-|NC: 28 arq./1369 linhas; useQueueAlertDismissals.ts, QueuesView.dispensaPersistida.test.tsx|
|resgate/20261223/_main-probe-refs-heads-copilot-feat-voz-dado-real-261222-032-ef2f82c|ef2f82c98|-|Falta a ligacao do copiloto de voz ao dado real: functions/voice-agent/index.ts sem consult/write, useVoiceAgent.ts nao…|
|resgate/20261223/_main-probe-refs-heads-rb4122-67d6771|67d67713a|-|NC: 34 arq./3210 linhas; integration-messages/index.ts, 20261216090000_integration_gateway_v1.sql|
|resgate/20261223/claude/fix-058-lgpd-purge-cron-service-role-261210-0330-fb48638|fb48638a0|-|D tem arquivo homônimo com outro conteúdo (3b2f55105, reconstrução que declara não cobrir a 058). O SQL real de…|
|resgate/20261223/copilot/chore-4107-sobre-4084-261215-0900-4518d54|4518d54af|-|NC: 6 arq./482 linhas; index.test.ts, 20261218092000_promo_eventos_inbox.sql|
|resgate/20261223/copilot/feat-aa-delta-periodo-anterior-261214-2312-bc2c5bb|bc2c5bb12|-|Falta delta vs periodo anterior e menu Exportar CSV/Copiar resumo: GoalsDashboard.tsx:126 ainda tem delta={null}…|
|resgate/20261223/copilot/feat-automacao-historico-execucoes-261221-2130-2293aec|2293aecf6|-|NC: 10 arq./444 linhas; AutomationExecutionsDialog.tsx, useAutomationExecutions.test.tsx|
|resgate/20261223/copilot/feat-ia-provider-health-261221-1924-52cad23|52cad235e|-|Falta a tabela 'Desempenho por provedor' (agregarPorProvedor, disponibilidade, p50): AIProviderHealthPanel.tsx so…|
|resgate/20261223/copilot/feat-ia062-recorte-periodo-servidor-261221-2005-f2b6219|f2b621971|-|NC: 12 arq./614 linhas; HistoryTab.tsx, AIConversationAssistant.ia069.test.tsx|
|resgate/20261223/copilot/feat-ia089-motivo-transferencia-sla-261222-1000-74edc49|74edc49c7|-|Falta o motivo da transferencia (conversation_events.metadata.note) na linha do tempo de SLA: src/lib/slaTimeline.ts…|
|resgate/20261223/copilot/feat-idempotencia-integration-messages-261222-0800-a097878|a097878e2|-|NC: 5 arq./316 linhas; index.test.ts, 20261219210000_integration_messages_ledger_idempotencia.sql|
|resgate/20261223/copilot/feat-resgate-4102-codigo-261222-0340-5a645c0|5a645c0ff|-|NC: 22 arq./725 linhas; useQueueAlertDismissals.ts, periodo-recorte.test.ts|
|resgate/20261223/copilot/feat-sec-saidas-informacao-261221-2100-2173a0d|2173a0d8b|-|externalHandoff.ts já em D (usado em ContactCard.tsx:20 e ContactListItem.tsx:17). Falta o mesmo de…|
|resgate/20261223/copilot/feat-sla-tempo-de-espera-fila-261222-1210-8f1bdb5|8f1bdb510|-|Falta SLA por fila: SLAQueueTable.tsx, slaRateBadge.ts, useSLAByQueue.ts (agruparPorFila) e byQueue em…|
|resgate/20261223/copilot/feat-whatsapp-fixar-silenciar-go-261221-1929-eefc96f|eefc96f23|-|Falta fixar/silenciar no WhatsApp (GO-10): ChatWhatsAppChatMenu.tsx + teste, ChatPanelHeader/ChatPanel…|
|resgate/20261223/copilot/fix-e20-token-instancias-restantes-261218-2345-5995487|5995487b0|-|Subconjunto do porte E20 (copilot/feat-e20-token-instancia-rotas-261222-0630), com 1 extra a levar junto: token no…|
|resgate/20261223/copilot/fix-gate-admin-lixeira-copy-261219-0730-f807698|f807698d7|-|falta o aviso "vai para a Lixeira" (ContactDialogs.tsx:199) e o botão Lixeira (ContactsTitleBar.tsx)|
|resgate/20261223/copilot/fix-religa-features-parciais-261219-0900-26e2132|26e2132ef|-|NC: 30 arq./1119 linhas; department-whatsapp-mode-is-admin-or-supervisor.test.sh, transfer-dept-and-dept-audit-is-admin.test.sh|
|resgate/20261223/copilot/porte-feat-gateway-v1-261222-1730-a5346eb|a5346eb4e|-|NC: 32 arq./3268 linhas; integration-messages/index.ts, 20261216090000_integration_gateway_v1.sql|
|resgate/20261223/copilot/porte-feat-resgate-l04-261222-1700-b27fdaf|b27fdaf5a|-|NC: 33 arq./4079 linhas; chatbot-engine-runtime.ts, chatbot-engine.ts|
|resgate/20261223/copilot/porte-gmail-part-id-261223-0010-2f1cd2c|2f1cd2ca2|-|Falta chave estável de anexo: migration 20261219346000_email_attachments_part_id_estavel.sql (fora de D e do ledger)…|
|resgate/20261223/copilot/porte-ia151-briefing-261222-2000-b4eb5bb|b4eb5bbc3|-|NC: 10 arq./364 linhas; index.test.ts, BriefingComercialCard.tsx|
|resgate/20261223/copilot/porte-resgate-4102-codigo-261222-1230-758b366|758b366ab|-|NC: 22 arq./725 linhas; useQueueAlertDismissals.ts, periodo-recorte.test.ts|
|resgate/20261223/copilot/porte-voz-dado-real-261223-0030-43a16e4|43a16e419|-|Falta a ligacao do copiloto de voz ao dado real: functions/voice-agent/index.ts sem consult/write, useVoiceAgent.ts nao…|
|resgate/20261223/copilot/porte2-cors-261222-1900-9329393|9329393d1|-|CORS: falta o padrão zapp-web-v2-*-promo-brindes-2027.vercel.app em _shared/cors-origins.ts; republica todas as edges|
|resgate/20261223/copilot/porte2-e20-261222-1900-825d526|825d5262c|-|D chama rotas de instância sem instanceToken e evoFetch (evolution-send.ts:57-80) devolve 400 fora da conexão padrão…|
|resgate/20261223/copilot/porte2-e32-261222-1900-c5f344e|c5f344e90|-|Falta o 202 antecipado para instância desconhecida (evolution-webhook/index.ts, ~14 linhas), cache de ausência de 1 min…|
|resgate/20261223/copilot/porte2-idemp-261222-1900-1d211f1|1d211f1dc|-|NC: 5 arq./316 linhas; index.test.ts, 20261219210000_integration_messages_ledger_idempotencia.sql|
|resgate/20261223/copilot/resgate-ia108-consolidado-261220-1600-31faae6|31faae659|-|NC: 11 arq./592 linhas; bot-pausa-humano.test.sh, disputa-bot-a-atendente-ia108.md|
|resgate/20261223/copilot/resgate-orfaos-dashboard-ia139-261219-0900-2debd06|2debd06ff|-|NC: 16 arq./320 linhas; orfaos-vale-ligar-verificados-2026-12-13.md, anexos-no-contexto-da-ana-lise-ia139.md|
|resgate/20261223/e021-webhook-auth-NAO-COMMITADO-7516eac|7516eacbd|-|Falta registrar no banco a rejeição de credencial do webhook (recordWebhookAuthFailure em evolution-webhook/index.ts)…|
|resgate/20261223/pr4176-fd8d1f3|fd8d1f3a1|-|Falta no scripts/db-audit/docker-shim: baseline de roles do cluster, rm com vários nomes e checagem de outro container…|
|resgate/20261223/rb4099-76f5bc9|76f5bc9d8|-|NC: 16 arq./425 linhas; ESTADO.md, orfaos-vale-ligar-verificados-2026-12-13.md|
|resgate/20261223/resgate-b5-e20-b-NAO-COMMITADO-9c03160|9c0316092|-|D chama rotas de instância sem instanceToken e evoFetch (evolution-send.ts:57-80) devolve 400 fora da conexão padrão…|
|resgate/20261223/resgate-keyset-l04-NAO-COMMITADO-f213fd5|f213fd555|-|NC: 21 arq./1275 linhas; chatbot-engine-runtime.ts, chatbot-engine.ts|
|resgate/20261223/s4099-NAO-COMMITADO-da6338f|da6338f65|-|NC: 14 arq./304 linhas; orfaos-vale-ligar-verificados-2026-12-13.md, anexos-no-contexto-da-ana-lise-ia139.md|
|resgate/20261223/s4449-NAO-COMMITADO-90cf94e|90cf94ea9|-|NC: 23 arq./726 linhas; useQueueAlertDismissals.ts, periodo-recorte.test.ts|
|resgate/20261223/s4458-NAO-COMMITADO-2af7f41|2af7f4178|-|D chama rotas de instância sem instanceToken e evoFetch (evolution-send.ts:57-80) devolve 400 fora da conexão padrão…|
|resgate/20261223/s4462-NAO-COMMITADO-b053de0|b053de0e4|-|NC: 11 arq./365 linhas; index.test.ts, BriefingComercialCard.tsx|
|resgate/20261223/s4471-NAO-COMMITADO-c935985|c935985e0|-|Falta a ligacao do copiloto de voz ao dado real: functions/voice-agent/index.ts sem consult/write, useVoiceAgent.ts nao…|
|resgate/20261223/w4099-NAO-COMMITADO-e778f65|e778f65ba|-|NC: 14 arq./304 linhas; orfaos-vale-ligar-verificados-2026-12-13.md, anexos-no-contexto-da-ana-lise-ia139.md|
|resgate/20261223/w4128-NAO-COMMITADO-93ffd9c|93ffd9c08|-|CORS: falta o padrão zapp-web-v2-*-promo-brindes-2027.vercel.app em _shared/cors-origins.ts; republica todas as edges|
|resgate/20261223/w4244-NAO-COMMITADO-cf4d2e0|cf4d2e093|-|NC: 4 arq./313 linhas; index.test.ts, 20261219210000_integration_messages_ledger_idempotencia.sql|
|resgate/20261223/w4449-NAO-COMMITADO-1f584aa|1f584aa1e|-|NC: 23 arq./726 linhas; useQueueAlertDismissals.ts, periodo-recorte.test.ts|
|resgate/20261223/w4456-NAO-COMMITADO-55de561|55de56194|-|Falta o 202 antecipado para instância desconhecida (evolution-webhook/index.ts, ~14 linhas), cache de ausência de 1 min…|
|resgate/20261223/w4458-NAO-COMMITADO-42e1649|42e16494f|-|D chama rotas de instância sem instanceToken e evoFetch (evolution-send.ts:57-80) devolve 400 fora da conexão padrão…|
|resgate/20261223/w4459-NAO-COMMITADO-aee1e74|aee1e74a8|-|CORS: falta o padrão zapp-web-v2-*-promo-brindes-2027.vercel.app em _shared/cors-origins.ts; republica todas as edges|
|resgate/20261223/w4460-NAO-COMMITADO-904cbf4|904cbf4b0|-|NC: 5 arq./316 linhas; index.test.ts, 20261219210000_integration_messages_ledger_idempotencia.sql|
|resgate/20261223/w4470-NAO-COMMITADO-421c70b|421c70bf9|-|Falta chave estável de anexo: migration 20261219346000_email_attachments_part_id_estavel.sql (fora de D e do ledger)…|
|resgate/20261223/w4471-NAO-COMMITADO-bc02dae|bc02daeb5|-|Falta a ligacao do copiloto de voz ao dado real: functions/voice-agent/index.ts sem consult/write, useVoiceAgent.ts nao…|
|resgate/20261223/yb3807-8364495|836449511|-|NC: 12 arq./371 linhas; index.test.ts, BriefingComercialCard.tsx|
|resgate/20261223/yb3813-d4799b2|d4799b2ba|#4498a|Falta o gate de tamanho de PR: .github/workflows/pr-size-gate.yml não existe em D nem no histórico; fichas 008 e sl121…|
|resgate/20261223/yb3876-f5f2b21|e429daf9c|#4500f|Falta a tabela 'Desempenho por provedor' (agregarPorProvedor, disponibilidade, p50): AIProviderHealthPanel.tsx so…|
|resgate/20261223/yb3878-b41b4c3|b41b4c33c|-|Falta trocar key por value em DepartmentManagementDialog.tsx:12-46 e TeamConversationList.tsx:28-142 (falso alarme de…|
|resgate/20261223/yb3881-d780cfd|d780cfdda|#4501f|Falta admin/supervisor abrir canal de outro departamento: TeamChatPanel.tsx:35 só aceita membro; teste nao-membro e…|
|resgate/20261223/yb3885-596cbd7|596cbd7f4|-|Tela ja em D (d931d2372; AdminTelemetriaPage.tsx:130,241). Falta so doc: card e53:3 ainda 'NAO IMPLEMENTADO' e a linha…|
|resgate/20261223/yb3898-04512f1|be635dcde|#4502f|CORS: falta o padrão zapp-web-v2-*-promo-brindes-2027.vercel.app em _shared/cors-origins.ts; republica todas as edges|
|resgate/20261223/yb3905-05ec60c|05ec60c83|#4503f|NC: 7 arq./327 linhas; 20261213130000_e052_end_reason_na_chamada.sql, calls-telefonia-contract.test.sh|
|resgate/20261223/yb3909-2be7d31|2be7d3170|-|D chama rotas de instância sem instanceToken e evoFetch (evolution-send.ts:57-80) devolve 400 fora da conexão padrão…|
|resgate/20261223/yb3911-5752c9b|4b514f27c|#4504f|Falta: ficha fechar-alerta-codeql-13-e33.md com a prova do Code Scanning (D ainda DIVERGENTE) e escaparRegex em…|
|resgate/20261223/yb3925-b9ad051|3c1054655|#4505f|Falta a trava de any explicito: scripts/ci/explicit-any-ratchet.mjs, baseline e teste ausentes (D so tem implicit-any)…|
|resgate/20261223/yb3927-3f0a5d3|afe685d5b|#4506f|evolution-webhook/index.ts:227 so trata connection.update; status.instance e logout.instance sao descartados. Faltam 2…|
|resgate/20261223/yb3945-d830774|1954074f7|#4507f|NC: 5 arq./326 linhas; HistoryTab.tsx, AIConversationAssistant.ia069.test.tsx|
|resgate/20261223/yb3988-12f5497|12f5497dd|-|So docs: F09/TC-18/R5 seguem PARCIAL em D (vocabulario ja em 20261007012808:58-70). O texto cita migration que nao…|
|resgate/20261223/yb3991-6826034|68260340d|#4511f|NC: 3 arq./326 linhas; ct086-contact-trash.test.sh, db-guard.yml|
|resgate/20261223/yb4011-bb24e4d|bb24e4dae|-|NC: 12 arq./1155 linhas; chatbot-engine-runtime.ts, chatbot-engine.ts|
|resgate/20261223/yb4036-e6a2948|e6a2948d6|#4512f|NC: 2 arq./13 linhas; fechar-alerta-codeql-13-e33.md, ci-local-lib.mjs|
|resgate/20261223/yb4044-03c4889|03c4889d0|#4513f|SQL já na main (20261212000100). Falta scripts/db-audit/rpc-departamento-reconstruivel.test.sh (~110 linhas, exige…|
|resgate/20261223/yb4059-fdf5219|fdf5219d0|-|Falta ligar o Sentry nas edges: ~9 linhas em _shared/observability.ts (na main só o teste importa sentry-transport.ts…|
|resgate/20261223/yb4064-7a85394|7a8539426|#4514f|NC: 9 arq./637 linhas; 20261215233000_lgpd2_direitos_titular.sql, DataSubjectRequestsSection.tsx|
|resgate/20261223/yb4068-34933b6|07671fbc9|#4515f|Falta em scripts/ci/github-settings-guard.mjs: ler merge.* por GraphQL e não pular security_and_analysis na leitura…|
|resgate/20261223/yb4072-10a595e|10a595e52|-|Código igual ao da main (20261212000100, 3b2f55105). Falta no card TC-005: admin não lê canal de outro departamento e…|
|resgate/20261223/yb4092-dc46de1|0a93a55fc|#4516f|Falta mandar o token da conexao em _shared/evolution-sync-actions.ts:32,227,303, evolution-sync/index.ts…|
|resgate/20261223/yb4096-1ec74c8|1ec74c854|-|NC: 53 arq./210 linhas; ranking-com-variaa-a-o-real-dash059.md, versionamento-de-registros-hista-rico-de-versa-e-l23.md|
|resgate/20261223/yb4100-89d73e2|89d73e2bd|-|NC: 89 arq./682 linhas; 20261214120000_team_chat_membros_e_convite_rpc.sql, useDepartmentManagement.members-rpc.test.tsx|
|resgate/20261223/yb4132-be83bc6|be83bc666|-|NC: 26 arq./693 linhas; zapp-notify/index.ts, index.test.ts|
|revisor/fix-fila-retry-502-261216-0340|6c2945f1e|#3996f|Falta só repetir a consulta em 'rate limit' (scripts/ci/fila-merge.mjs erroTransitorio não cobre). Retry de 5xx e…|
|revisor/team-chat-rpc-membros-261214-1245|0f6710365|#4029f|Faltam rótulos de ~10 verbos em DepartmentAuditView.tsx:17-30 (kick_member, accept_invite...), autorização por…|
