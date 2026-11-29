Task t_ee3b4bcb: [refazer 1] fix(conexoes): canal em tempo real com tópico único, telefone validado, exclusão de instância já removida e
  status:    running
  assignee:  semisenior
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_ee3b4bcb
  max-retries: 2 (default)
  created:   2026-10-12 21:36 by user
  started:   2026-10-14 20:22

Body:
REFAZER (rodada 1 de 2). A entrega anterior deste trabalho foi RECUSADA e nada entrou.

MOTIVO DA RECUSA: O código está no escopo e os arquivos extras (`useEvolutionApiCore.ts`, `useEvolutionInstance.ts`) foram justificados. Mas o 'toast único de WhatsApp conectado' não se sustenta, porque a deduplicação vive em um `useRef` por instância do hook. Com o gerente e o banner montados, cada um anuncia o mesmo evento, e qualquer UPDATE de linha já conectada dispara o aviso.

O QUE CORRIGIR: 1) `conectadasRef` em `useConnectionsRealtime.ts` é por instância do hook: o gerente e o `EvolutionDisconnectBanner` montados juntos criam cada um o seu Set, e o mesmo evento gera dois toasts 'WhatsApp conectado!'. Mova a deduplicação para um escopo compartilhado (Set em módulo, ou anúncio só por quem pede via opção) e teste com dois consumidores montados ao mesmo tempo. 2) O Set começa vazio a cada montagem, e o hook chama `announceConnected` em todo UPDATE com `status==='connected'`. Um UPDATE de bateria ou health check numa conexão que já estava conectada dispara 'WhatsApp conectado!' sem ter havido transição. Anuncie só quando o `old.status` não era 'connected' (ou semeie o Set com o estado inicial) e cubra isso com teste. 3) O banner só precisa de `onChange` e hoje também anuncia toast. Adicione uma opção (ex.: `announce: false`) para ele não emitir aviso de conexão em todas as telas. 4) O teste de dedup (`useConnectionsRealtime.test.ts`) só exercita uma instância e não prova a regra 'um toast por transição' entre consumidores. Ajuste-o junto com os pontos 1 e 2. 5) Menor: remova a linha em branco dupla antes de `useConnectionsManager` e confirme se o `eslint-disable react-hooks/set-state-in-effect` que você adicionou no banner é mesmo necessário.

TRABALHO ANTERIOR (aproveite, não recomece): branch `v2/fix-conexoes-realtime-canal-unico-26101220452a8d` (commit ee32a1d54) no repositório; no workspace novo, traga os commits com `git cherry-pick` e corrija só o que foi apontado.

PEDIDO ORIGINAL:
ESPECIALISTA DA ÁREA: hugo (hooks, estado e dados no front). Abra a skill de área do seu perfil antes de editar. A PRIMEIRA LINHA do `.tmp/relato.md` deve ser EXATAMENTE `Especialista: hugo`; o relato diz o que mudou, o comando de verificação rodado e a linha de resultado (ex.: `Test Files 3 passed, Tests 27 passed`), sem 'parcial'.
CONTEXTO: auditoria de paridade V3 -> V2 dos docs 02-features-batch1 e 03-features-batch2 (plano em `docs/plans/PLANO_PARIDADE_V3_BATCH1_BATCH2_2026-10-12.md`; enquanto não integrado: `~/hermes-workspaces/.assets/paridade-b1b2/`). A V3 é só REFERÊNCIA (repositório em `~/projetos/Zapp_Web_V3`, leia com `git -C ~/projetos/Zapp_Web_V3 show origin/main:<caminho>`); a V2 costuma estar melhor: NÃO devolva o que a V2 já faz melhor. FORA DE ESCOPO (decisões do dono): tags/etiquetas de contato ou conversa (função excluída do sistema), exportar/importar/edição em massa, ciclo de vida de negócios (criar/editar/ganhar/perder deal), SLA de Resolução, webhook externo de alerta, persistir QR no navegador. Os achados abaixo foram CONFERIDOS no código da branch viva e no banco real em 12/10/2026; antes de editar, confirme no código ATUAL (a branch do dia muda) e, se algo já estiver feito, prove no relato.
REGRAS: o cartão compila e passa sozinho (`zapp-verify . --rapido` verde); atualize ou crie testes dos arquivos que tocar e liste-os no relato; sem dependência nova; migrations só ADITIVAS, com `-- Rollback:` completo no topo, `SET search_path` e grants explícitos, e PROVA no banco LOCAL com o papel real (agent/anon/service_role) mostrando o que passa e o que é negado; NADA vai para produção (quem aplica é o Joaquim). Texto de interface em pt-BR; nada novo que exporte, baixe, copie ou imprima dados; sem log de telefone, token ou texto de mensagem.

DEPENDÊNCIA: este cartão parte do trabalho dos cartões pai, que podem estar done mas NÃO integrados. Se o que eles fazem não estiver no seu workspace, ache o commit em `~/hermes-workspaces/.v2-fila/*.json` (campo `cartao` = id do pai) e traga a FAIXA inteira: `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges <base_dia do JSON do pai>..<sha do pai>)`; se `git merge-base --is-ancestor <sha> HEAD` já for verdade, não traga. Só bloqueie se houver conflito que você não resolva, dizendo o arquivo.

PROBLEMA (evidência conferida)
`useConnectionsManager.ts:104-140` usa o tópico fixo 'whatsapp-connections-changes' e `EvolutionDisconnectBanner.tsx:41` usa 'disconnect-banner'; o hook é montado em 3 telas sob StrictMode (`main.tsx:46`): risco do erro 'cannot add postgres_changes callbacks after subscribe' (incidente 2026-07-02 da V3). Faltam: toast único 'WhatsApp conectado!', validação detalhada do telefone no cadastro (V3 `validatePhoneDetailed`: 67 DDDs, nono dígito; hoje `handleAddConnection` só checa não-vazio), tratamento do código `INSTANCE_GONE` na exclusão, e invalidação de `talkx-connection-status` e `catalog-send-readiness` (ficam 30 s defasados após desconectar/excluir/trocar padrão).

O QUE FAZER
1. Extraia `useConnectionsRealtime` com tópico único por montagem (sufixo aleatório), refs estáveis, `unsubscribe` + `removeChannel` no cleanup; aplique o mesmo ao banner de desconexão; `announceConnected` dispara 1 toast por transição para conectado.
2. Valide e normalize o telefone antes de chamar a Edge (porte `validatePhoneDetailed` ou reuse `calls/phone.ts`), mostrando o motivo ao usuário.
3. Em `handleDelete`, trate `code: 'INSTANCE_GONE'` como 'já removida' e prossiga para apagar a linha local.
4. Invalide as queries de Talk X e catálogo quando a conexão muda (ou assine o mesmo realtime).
5. Testes: realtime sob StrictMode (monta/desmonta 2x sem erro), telefone inválido, INSTANCE_GONE.

ARQUIVOS QUE PODE TOCAR
- src/hooks/inbox/useConnectionsManager.ts
- src/hooks/inbox/useConnectionsRealtime.ts (novo)
- src/components/alerts/EvolutionDisconnectBanner.tsx
- testes

CRITÉRIO DE PRONTO
1. Sem canal duplicado em StrictMode.
2. Telefone validado.
3. Exclusão de instância removida funciona.
4. Caches coerentes.
5. `zapp-verify . --rapido` verde.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo no relato como resolveu cada ponto da recusa.

Latest summary:
Sem workspace executável: dispatcher entregou path Windows (inutilizável no WSL), não há workspace para o cartão e hermes-tarefa-iniciar sai 75 (CONGELADO, sem MODO_V2). Decisão 20261014-202516-b80b-sem-tarefa aguarda operador (prover workspace, autorizar ciclo V2 ou re-despachar). Nenhum código alterado.

Comments (5):
  [2026-10-12 21:44] default: [jev-entrada] pré-filtro de ação externa: \bmerge\b → RETIDO (pede ação fora do repositório local)
  [2026-10-12 21:47] default: [revisor-entrada] [jev-entrada] claude liberou → senior: Trabalho restrito ao repositório local: corrigir deduplicação de toast no hook de realtime, opção do banner e testes, nos arquivos permitidos (hooks, banner, testes), sem tocar no ferramental da fábrica nem em segredos reais. Perfil complexo pela sutileza de estado compartilhado entre consumidores e transições de realtime.
  [2026-10-14 20:25] semisenior: Estacionei sem executar (bloqueio de ferramental, não do código). Diagnóstico verificado em 14/10 ~20:25:

- O dispatcher entregou `workspace_kind=scratch` com `workspace_path` do Windows (`C:\...\t_ee3b4bcb`), inutilizável no WSL.
- Não existe workspace nem entrada em `.por-cartao` para este cartão.
- `hermes-tarefa-iniciar` sai com EXIT=75 (CONGELADO presente, MODO_V2 ausente). A última adoção de workspace novo por qualquer cartão foi às 18:59 (t_f5fab47e); desde então só há trabalho em workspaces antigos.
- O workspace da entrega original pertence a outro cartão (t_b8ea21c0) e o refazer manda abrir workspace novo + cherry-pick; não toquei nele. Criar worktree à mão ou mexer em variável de guarda seria contornar bloqueio — não fiz (regras de 07–08/10).
- Decisão pendente registrada: `20261014-202516-b80b-sem-tarefa` (prover workspace novo a partir de dia/2026-10-13, autorizar ciclo V2, ou re-despachar).

Apontadores para a retomada (conferidos no commit recusado ee32a1d54, só leitura): P1/P4 — `conectadasRef` é `useRef` por instância em `useConnectionsRealtime.ts`; levar dedup para Set em escopo de módulo + teste com gerente+banner montados provando 1 toast. P2 — `announceConnected` dispara em todo UPDATE `connected`; anunciar só quando `old.status !== 'connected'` + teste de UPDATE sem transição. P3 — adicionar opção `announce` (default true) e banner passa `announce: false`. P5 — linha em branco dupla + reavaliar o `eslint-disable set-state-in-effect` no banner. Nada foi alterado em código; nenhum commit feito.
  [2026-10-14 20:35] coordenador: Triagem do sensor (t_06904e6c): mantido bloqueado. Causa verificada é guarda/infra — CONGELADO presente sem MODO_V2 (iniciar sai 75) + path Windows do dispatcher — não falha do executor nem do escopo. Desbloquear agora repetiria o 75; contornar a guarda é proibido. Aguarda o pedido 20261014-202516-b80b-sem-tarefa (Joaquim/Claude). Apontadores P1–P5 do refazer 1 preservados no comentário do semisenior. Especialista: coordenador.
  [2026-10-15 14:10] default: UNBLOCK: desbloqueio em lote: estava preso por infra (MODO_V2 ausente na guarda, exit 75), flag reposta em 15/10

Events (76):
  [2026-10-15 17:51] [run 18605] heartbeat
  [2026-10-15 17:53] [run 18605] heartbeat
  [2026-10-15 17:54] [run 18605] heartbeat
  [2026-10-15 17:55] [run 18605] heartbeat
  [2026-10-15 17:56] [run 18605] heartbeat
  [2026-10-15 17:57] [run 18605] heartbeat
  [2026-10-15 17:58] [run 18605] heartbeat
  [2026-10-15 17:59] [run 18605] heartbeat
  [2026-10-15 18:00] [run 18605] heartbeat
  [2026-10-15 18:01] [run 18605] heartbeat
  [2026-10-15 18:02] [run 18605] heartbeat
  [2026-10-15 18:03] [run 18605] heartbeat
  [2026-10-15 18:04] [run 18605] heartbeat
  [2026-10-15 18:05] [run 18605] heartbeat
  [2026-10-15 18:05] [run 18605] heartbeat {'note': 'Refazer 1 implementado (5 pontos + juiz); verificação zapp-verify --rapido em execução (~11 min), aguardando conclusão para fechar.'}
  [2026-10-15 18:06] [run 18605] heartbeat
  [2026-10-15 18:07] [run 18605] heartbeat
  [2026-10-15 18:08] [run 18605] heartbeat
  [2026-10-15 18:09] [run 18605] heartbeat
  [2026-10-15 18:10] [run 18605] heartbeat

Runs (2):
  #17841 blocked      @semisenior  199s  2026-10-14 20:22
        → Sem workspace executável: dispatcher entregou path Windows (inutilizável no WSL), não há workspace para o cartão e hermes-tarefa-iniciar sai 75 (CONGELADO, sem 
  #18605 running      @semisenior  active  2026-10-15 17:12
