Especialista: worker

## O que mudou e por quê

Cartão puramente documental (docs), sem código de produto tocado.

- `docs/CONEXOES_WHATSAPP_RUNBOOK.md` (novo): ciclo de vida da conexão de
  WhatsApp na V2 — criação atômica (`create-connection`), leitura de QR e
  pareamento, reconexão (banner + store), o monitor automático
  `connection-health-check` (cron de 5 min), janela de manutenção da Meta,
  os DOIS tipos de 401, roteiro curto de incidente, lacunas conhecidas e
  comandos de verificação. Cada afirmação aponta `arquivo:linha` conferido no
  código atual.
- `docs/HEALTH_SCORE.md` (novo): como a nota 0–100 do card "Saúde do Sistema"
  é montada — os 3 sinais e seus pesos (`systemHealth.ts:41-107`), de onde vêm
  as consultas (`useSystemHealthSignals.ts:31-48`), as faixas de grade e o que
  a nota NÃO mede. Registra que a V3 calculava no servidor (RPC) e a V2 deriva
  no cliente.
- `docs/adr/ADR-009-arquitetura-sla-canonica.md` (novo): SLA canônico na V2 —
  `conversation_sla` como fonte de medição, `sla_configurations`/`sla_rules`
  como política, tela de dashboard e de filas lendo o MESMO hook, e a regra
  "sem amostra a taxa é 0" (R2-SLA-001).
- `docs/adr/ADR-010-dashboard-sla-sem-dados.md` (novo): decisão de mostrar
  "Sem dados" em vez do fallback `?? 100` (`SLAMetricsDashboard.tsx:41`).
  Status Proposed porque a V2 ainda tem o fallback.
- `docs/adr/README.md` — **NÃO alterado**: o índice do diretório pede a atualização
  (`docs/adr/README.md:36`), mas o arquivo não está em ARQUIVOS QUE PODE TOCAR;
  os dois ADRs novos ficam na pasta e o índice continua em 008. Fica como
  pendência conhecida (uma linha no índice), sem entrar neste diff.

Numeração dos ADRs: próximo livre em `docs/adr/` era 009 (o diretório tem
001–008), conforme a instrução do cartão.

## Prova

Como o entregável é documento (sem teste unitário aplicável), a prova é a
verificação de que todo caminho citado existe de verdade no repositório —
nenhum link/referência morta:

```
$ for f in <16 caminhos citados nos docs>; do [ -e "$f" ] && echo "OK $f" || echo "MISSING $f"; done
OK src/components/dashboard/SLAMetricsDashboard.tsx
OK src/components/dashboard/sla/slaRate.ts
OK src/components/queues/SLADashboard.tsx
OK src/components/dashboard/__tests__/systemHealth.test.ts
OK src/components/dashboard/__tests__/SystemHealthCard.test.tsx
OK src/hooks/connections/__tests__/useConnectionsHealth.test.ts
OK supabase/functions/connection-health-check/index.test.ts
OK src/components/alerts/__tests__/EvolutionDisconnectBanner.janela-manutencao.test.tsx
OK src/components/connections/__tests__/ConnectionsView.trava-multiconexao.test.tsx
OK docs/runbooks/bloqueio-meta.md
OK docs/runbooks/cron-secret-rotation.md
OK src/lib/fetchAllRows.ts
OK src/hooks/sla/slaFirstResponse.ts
OK src/hooks/sla/useSLAHistory.ts
OK src/hooks/sla/useApplicableSLA.ts
```
(todos `OK`, nenhum `MISSING`)

Higiene de conteúdo sensível nos 4 arquivos novos:

```
$ grep -nE '@|Bearer|apikey|token=|senha|password|CPF|5511|55[0-9]{10}' docs/CONEXOES_WHATSAPP_RUNBOOK.md docs/HEALTH_SCORE.md docs/adr/ADR-009-*.md docs/adr/ADR-010-*.md
(sem saída — exit=1, nenhuma ocorrência)
```

## O que NÃO fiz e por quê

- NÃO alterei código de produto: o cartão pede só documentos; nenhuma
  implementação do ADR-010 nem do SLA entra neste diff.
- NÃO toquei `docs/README.md` nem `docs/adr/README.md` (índices): nenhum dos
  dois está em ARQUIVOS QUE PODE TOCAR. O índice dos ADRs fica com uma linha
  pendente (009/010), registrada aqui.
- NÃO corrigi as lacunas listadas no runbook (L1–L4); estão registradas como
  lacunas conhecidas para virarem cartão próprio.
