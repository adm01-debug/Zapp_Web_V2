- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 6s;OK lint 1s;OK migrations 0s

## FATOS MEDIDOS PELO FECHAR (17/10 14:52, gerados por máquina: valem mais que números escritos à mão)
```
 .../realtime/__tests__/messageSender.reply.test.ts    | 19 +++++++++++++++++++
 src/hooks/realtime/messageSender.ts                   |  7 ++++++-
 2 files changed, 25 insertions(+), 1 deletion(-)
```
- Testes alterados neste cartão (1 arquivo[s]) rodados AGORA no seu commit: Test Files 1 passed (1);Tests 4 passed (4)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — risco: p(Alto)=0.99

Especialista: complexo (area-front-hooks)
## O que mudou e por quê
- src/hooks/realtime/messageSender.ts: trazidos da origin/main os 2 hunks de `sendMessageToContact` (parametro opcional `clientMessageId?: string` e repasse ao `sendOutboundMessage`) — é o único arquivo do lote B08-hooks-37 com dependência real de invokeEdge/evolution (via `@/services/outbound-message.service`, merge t_2504549b). Arquivo final byte-idêntico à origin. O serviço da dia já aceita `clientMessageId?: string`, então nenhum outro arquivo precisou mudar.
- src/hooks/realtime/__tests__/messageSender.reply.test.ts: novo bloco B08 com 2 testes (repasse do id fixo como `p_client_message_id`; geração de id quando ausente).
## Prova
- vermelho antes (produção na versão dia, teste novo): `npx vitest run src/hooks/realtime/__tests__/messageSender.reply.test.ts` → `Test Files 1 failed (1); Tests 1 failed | 3 passed (4)` (esperava `p_client_message_id: 'cli-fixo-1'`, recebeu id gerado).
- verde depois: mesmo comando → `Test Files 1 passed (1); Tests 4 passed (4)`.
- `npx tsc --noEmit -p tsconfig.json` → saída vazia, exit 0 (zero erro novo).
- `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO` (db_guard, tipos, lint, migrations OK; banco_local não se aplica — sem mudança de banco).
## O que NÃO fiz e por quê
- realtimeUtils.ts (hunk `whatsapp_group_id`) e demais 35 arquivos B08: fora do escopo — nenhum importa invokeEdge/evolution (grep na origin retorna zero além de comentário); o hunk do realtimeUtils não depende dos módulos-pai. A dia fica, sem conflito.
- Claude Code com limite semanal (reseta 22/10): implementação feita pelo complexo e registrada aqui.
## Faixa do pai
- Nenhum commit de outro cartão trazido (faixas t_c648ae3a invokeEdge e t_2504549b evolution consumidas como dependência lógica; o serviço da dia já tinha o campo).
