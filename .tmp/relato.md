Especialista: worker (testes) (area-testes-do-produto)

## O que mudou e por quê
- `src/hooks/inbox/__tests__/useContactQuickActions.test.tsx` (único arquivo do meu commit): o arquivo deixou de
  citar `tags` de contato — a fixture `makeContact` não declara mais marcador/etiqueta e nenhuma asserção depende
  deles. O teste passou a provar três coisas que o cartão pede:
  (a) o hook expõe SÓ `block` (`Object.keys(result.current) === ['block']`, sem VIP e sem addTag/removeTag/markVip);
  (b) bloquear e o Desfazer vão para a Evolution de verdade (`update-block-status`, status `block`/`unblock`,
  instância resolvida pelo fluxo real contacts.whatsapp_connection_id → whatsapp_connections.instance_id) e NÃO
  gravam nada em `contacts` — o `update` do cliente é espionado e fica provado que nunca é chamado em caminho
  nenhum (sucesso, Desfazer, sem-conexão resolvível, erro da edge e dois cliques concorrentes);
  (c) nenhum texto de etiqueta/marcador (`VIP`, `Bloqueado`, `etiqueta`) sai nos avisos — o aviso é
  "Maria Silva bloqueado" com Desfazer.
- Nenhum teste foi removido, pulado nem teve timeout aumentado pelo MEU commit; a cobertura do hook virou
  assertions mais fortes (de 6 para 7 casos), não menos. O `git diff dia...HEAD` mostra casos antigos removidos:
  são os testes acoplados a etiquetas de contato que o cartão PAI (t_7aaefc5d) apagou junto com a função de
  etiquetas (ordem do Joaquim de 12/10) — a remoção é dele, está na FAIXA DO PAI abaixo.

## GAP registrado (passo 4 do cartão)
O reconhecimento (card t_e71f3ba9) diz que `is_vip`/`blocked_at` NÃO existem no schema e este cartão proíbe
migration. Logo, a coluna dedicada do passo 2(a)/(b) não existe para ser testada: cobri a AUSÊNCIA da escrita em
etiquetas (`update` nunca chamado) e a ausência da ação de VIP. O selo VIP que ainda aparece no cabeçalho é legado
(derivado no `ContactHeaderSection`), tratado no cartão TG-A — fora daqui.

## FAIXA DO PAI
Esta branch foi cortada em cima da branch do cartão pai, que a `dia/2026-10-13` local ainda não tinha recebido:
- `ab6a87cacf` `refactor(inbox): useContactQuickActions não grava mais etiquetas de contato` — do cartão t_7aaefc5d
- `bf7bc41027` `docs(inbox): alinha comentários do useContactQuickActions ao código real` — do cartão t_7aaefc5d
- `87713e252d`, `23ca893998` `docs(inbox): relato ...` — relato do cartão t_7aaefc5d
NÃO são deste cartão. Este cartão contribui UM commit, só de teste.
Os arquivos que essa faixa carrega (e que a `dia/2026-10-13` local ainda não tem, por isso aparecem no
`git diff dia...HEAD`): `src/components/inbox/ContactDetails.tsx`,
`src/components/inbox/__tests__/ContactDetails.quickActions.test.tsx`,
`src/components/inbox/contact-details/ContactActionButtons.tsx`,
`src/components/inbox/contact-details/ContactHeaderSection.tsx`,
`src/hooks/inbox/useContactQuickActions.ts`. São a mudança do pai, já aprovada pelo revisor no cartão dele.

## Prova
- vermelho antes (com o hook anterior, que ainda usava etiquetas de contato): `
  git show dia/2026-10-13:src/hooks/inbox/useContactQuickActions.ts > src/hooks/inbox/useContactQuickActions.ts`
  + `npx vitest run src/hooks/inbox/__tests__/useContactQuickActions.test.tsx` → `Tests  4 failed | 3 passed (7)`.
- verde depois (restaurado o hook do cartão pai): mesmo comando → `Test Files  1 passed (1) | Tests  7 passed (7)`.
- `git grep -n "tags" -- src/hooks/inbox/__tests__/useContactQuickActions.test.tsx` → sem resultado (exit 1): o
  arquivo não cita etiquetas de contato.

## NÃO FECHADO — motivo e log (13/10 21:10)
A entrega está pronta e provada, mas o `hermes-tarefa-fechar` NÃO conclui: a verificação `zapp-verify`
reprova em `tipos` por OOM do host, não por defeito do código.
Log do último fechar (`.tmp/verify-26101319357711.log`):
```
OK      db_guard        0s
FALHOU  tipos         196s  (ver .../state/zapp-verify/901305190a83/tipos.log)
tc-rapido.sh: line 21: 3631799 Killed   node .../typescript/bin/tsc -p tsconfig.app.json --noEmit --incremental ...
tc-rapido: tsc saiu 137 em app (falha de execução, NÃO é aprovação)
tipos.sh: typecheck rápido falhou na EXECUÇÃO; refazendo com o ratchet completo
ERRO no typecheck ratchet: tsc -b falhou com exit null:
VERIFY: VERMELHO em tipos (196s)
```
Host medido agora (21:09): load average 44,9 em 24 CPUs; swap 100% (8191/8192 MB); memória disponível
2,1 GB. exit 137 = SIGKILL do OOM killer. As tentativas anteriores morreram no mesmo ponto.
Fator estrutural somado: o diff contra `dia/2026-10-13` (453e6b69f9) carrega 5 arquivos de produção do
cartão PAI t_7aaefc5d (aprovado e na fila do integrador desde 16:31, `.v2-fila/2610131403a663.json`,
mas ainda NÃO na branch do dia local), por isso o juiz acusa `weakened_test` e o portão pede "revisar"
("diff contradiz o relato"). É a FAIXA DO PAI já declarada acima; não muda a minha entrega.
Prova de que a entrega em si está boa (rodada AGORA, 21:10):
`npx vitest run src/hooks/inbox/__tests__/useContactQuickActions.test.tsx` →
`Test Files 1 passed (1); Tests 7 passed (7)` (2,38s); `git show --stat 41225d3e94` → só
`src/hooks/inbox/__tests__/useContactQuickActions.test.tsx` (77+/29-).
