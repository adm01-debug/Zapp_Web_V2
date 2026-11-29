Especialista: hugo
- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 26s;OK lint 7s;OK migrations 1s

## FATOS MEDIDOS PELO FECHAR (15/10 18:10, gerados por máquina: valem mais que números escritos à mão)
```
 .../alerts/EvolutionDisconnectBanner.tsx           |  47 ++--
 .../EvolutionDisconnectBanner.realtime.test.tsx    | 205 ++++++++++++++++
 src/hooks/evolution/useEvolutionApiCore.ts         |   4 +-
 src/hooks/evolution/useEvolutionInstance.ts        |   5 +-
 .../__tests__/useConnectionsManager.b2.test.ts     | 260 +++++++++++++++++++++
 .../useConnectionsManager.novaConexao.test.ts      |   4 +-
 .../inbox/__tests__/useConnectionsRealtime.test.ts | 155 ++++++++++++
 src/hooks/inbox/useConnectionsManager.ts           | 226 +++++++++++++-----
 src/hooks/inbox/useConnectionsRealtime.ts          | 111 +++++++++
 9 files changed, 942 insertions(+), 75 deletions(-)
```
- Testes alterados neste cartão (4 arquivo[s]) rodados AGORA no seu commit: Test Files 4 passed (4);Tests 37 passed | 1 todo (38)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — padrão sensível: padrão:\.delete\(\)|\bDELET, padrão:verifyHmac|signature

## O que mudou e por quê
- src/hooks/inbox/useConnectionsRealtime.ts (trazido do trabalho anterior + ajuste deste refazer): hook de canal único — tópico com sufixo aleatório por montagem (reaproveita `uniqueRealtimeTopic`), cleanup em dois passos (`unsubscribe` + `removeChannel`). Ajuste: opção `announce` (padrão true) e `announceConnected` só anuncia TRANSIÇÃO para `connected` (UPDATE com `old.status === 'connected'` não anuncia). Sem isso, faixa + gerente montados juntos anunciavam "WhatsApp conectado!" em dobro (cada montagem tem seu próprio Set) e qualquer UPDATE de linha conectada reanunciava.
- src/components/alerts/EvolutionDisconnectBanner.tsx: usa o hook com `announce: false` (só refetch filtrado; o dono do aviso é o gerente) e `onChange` filtrado por conexão/situação ANTES de `fetchStatus` (INSERT só `disconnected`; UPDATE só entra/sai; DELETE só se era exibida, via ref da lista).
- src/hooks/inbox/useConnectionsManager.ts: `validarTelefoneConexao` exportada (documenta que é a única porta — `handleAddConnection` é o único chamador de `createConnection` — e que a Edge `create-connection` não valida DDD, só exige campos não vazios); `isInstanceGone` cobre os três formatos (`code`, `apiStatus`/`status` 404, mensagem "não encontrada"/"not found") porque a Edge real devolve `{ error: true, status: 404 }` sem `code`; `handleDelete` usa o predicado.
- src/hooks/evolution/useEvolutionApiCore.ts e useEvolutionInstance.ts (trazidos do trabalho anterior, sem alteração): `code`/`apiStatus` no erro; `deleteInstance` sem `withToast` (dono do anúncio é o gerente).
- Testes: banner realtime (11 testes: tópico único, refetch filtrado, reconnect anuncia o erro real, faixa não anuncia "conectado"); hook realtime (7 testes: canal único, transição/dedup, `announce:false`, dois consumidores anunciam 1 vez); gerente b2 (validador direto, formato real 404, sem toast duplo + invalidação de queries); ajuste de expectativa E.164 em `novaConexao.test.ts` (comportamento B2, teste antigo esperava o número cru).
## Prova (linhas de saída reais, sem número à mão)
- Foco (4 arquivos): `Test Files 4 passed (4)` / `Tests 37 passed | 1 todo (38)`.
- Adjacentes (banner a11y/behavior/janela + gerente qrIdentity/setDefault/tra005 + payloads + evolution groups/messaging): todos verdes (10 arquivos com 59 testes + 1 todo; 3 arquivos com 121 testes + 3 `expected fail` + 1 todo).
- RED sem a correção do filtro: `Test Files 1 failed (1)` / `Tests 2 failed | 8 skipped (10)`. RED sem o `isInstanceGone` real: `Test Files 1 failed (1)` / `Tests 1 failed | 12 skipped (13)`. RED sem o `announce`/transição: `Test Files 1 failed (1)` / `Tests 2 failed | 5 passed (7)`.
- Patch total contra a base: 9 arquivos, abaixo do teto de 90 mil caracteres; sem referência a banco de produção.
## Ponto 1 — canal único de realtime
Hook existe e é usado pelos dois consumidores (gerente e faixa); tópico único por montagem com cleanup em dois passos; dois consumidores recebem o mesmo evento e o aviso sai uma única vez (teste "dois consumidores (gerente + faixa) anunciam a transição uma vez só").
## Ponto 2 — faixa filtra por conexão antes de refazer a leitura
`onChange` da faixa retorna cedo para INSERT/UPDATE/DELETE fora de `disconnected` (testes "ignora UPDATE de conexão alheia" e "ignora DELETE de conexão que não estava na lista"); o QR dialog do gerente já filtrava por `connectionId`; o aviso "conectado" agora exige transição (`old.status`, teste "via evento real: UPDATE sem transição não anuncia").
## Ponto 3 — botão "Reconectar" anuncia o erro real, sem duplo e sem silêncio
`handleReconnect` mostra `toast.error` com a mensagem da Edge no erro lógico, `toast.success` único no aceite e erro no transporte (3 testes); a faixa não emite o aviso "conectado" (`announce: false`, teste dedicado).
## Ponto 4 — telefone validado em todos os caminhos de criação
`validarTelefoneConexao` exportada com testes diretos (DDD inexistente, curto, máscara/+55/nono dígito); `handleAddConnection` é o único chamador de `createConnection` no front (grep) e a Edge não valida DDD — o front barra com motivo; `novaConexao.test.ts` atualizado para o E.164 que o B2 grava. Não mexi na Edge (fora dos arquivos que a recusa permite).
## Ponto 5 — dono único do erro em evolution/instance
`deleteInstance` segue sem `withToast`; `isInstanceGone` reconhece o formato REAL da Edge (`{ error: true, status: 404 }`, sem `code`); gerente e faixa são os únicos chamadores de `deleteInstance`/`disconnectInstance` (grep) e o teste "sem toast duplo" proíbe os títulos antigos do `withToast`. Linha em branco dupla removida; `eslint` nos 3 arquivos fonte: 0 erros (1 aviso pré-existente de import do client no componente, fora do escopo). Necessidade do `eslint-disable set-state-in-effect` provada: removendo a linha, o lint acusa 1 erro (`Avoid calling setState() directly within an effect`); com ela, 0 erros.
## O que NÃO fiz
- Edge `delete-instance` devolver `code: 'INSTANCE_GONE'`: fora dos arquivos que a recusa permite; resolvido no front com `isInstanceGone` (cobre o formato real).
- Duplo `toast.error` no `handleDisconnect` (`disconnectInstance` com `withToast` + `catch` do gerente): pré-existente na base, fora do escopo — registrado como achado no cartão, sem correção.
- Pontos do juiz resolvidos com prova: linha em branco dupla removida do gerente; `eslint` nos 3 arquivos fonte com 0 erros (o `eslint-disable` do banner tem justificativa e o único aviso é pré-existente, fora do escopo). Necessidade do `eslint-disable` provada: sem a linha, 1 erro; com ela, 0.
- Nota ao juiz sobre `useEvolutionApiCore.ts`/`useEvolutionInstance.ts`: ambos constam em "ARQUIVOS QUE PODE TOCAR" do cartão; as mudanças neles vêm da entrega anterior (sem alteração minha neste refazer) e o ponto 5 as exige (`deleteInstance` sem `withToast`, campo `code` no erro).
