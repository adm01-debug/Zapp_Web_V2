# FILA-PER — Alertas de fila persistidos

- **Estado**: PARCIAL — codigo e migration escritos; falta promover a migration (regra 8)
- **Prioridade**: P3
- **Anexo**: 05 · **Seção**: 3.4 Filas, SLA, War Room e Distribuição

## Descrição e origem

Alertas de fila persistidos.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.4 Filas, SLA, War Room e Distribuição).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Alerta com histórico
- **Existe hoje** (evidência da auditoria): Dispensar é estado local (QueuesView.tsx:31)
- **Falta**: Tabela/estado persistente
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

O alerta volta ao recarregar; sem histórico

## Dependências

Nenhuma registrada.

## Critério de aceite

- Alerta com histórico
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Implementado em 14/12/2026

A dispensa de alerta de fila deixou de ser estado local (`useState` em `QueuesView`) e passou a
ser persistida, com historico de quem dispensou e com o valor medido no momento.

- Banco: `supabase/migrations/20261214090000_filaper_dispensas_de_alerta_de_fila.sql` cria
  `public.queue_alert_dismissals` (RLS: ve quem participa da fila ou admin/supervisor; insere
  apenas o proprio perfil; apaga o proprio autor para o botao "Reexibir").
- Hook: `src/hooks/queues/useQueueAlertDismissals.ts:79` `dispensaCobreAlerta` — guardar o valor
  e proposital: se a dispensa escondesse apenas a chave fila+tipo, uma fila que piorasse depois
  ficaria silenciada para sempre.
- UI: `src/components/queues/QueuesView.tsx` usa `dispensasPorChave` no lugar do `Set` local e
  `QueueAlertsDisplay` ganhou o bloco "Alertas dispensados (N)" com autor, data, valor e
  botao "Reexibir".
- Testes: `src/components/queues/__tests__/QueuesView.dispensaPersistida.test.tsx` (dispensa
  esconde, fila que piora reabre, regra de cobertura) + mocks de `queue_alert_dismissals` nos
  testes existentes de `QueuesView`.

Verificacao executada: `npx vitest run src/components/queues/__tests__/` = 18 arquivos / 59
testes verdes; `npx tsc -b --force` = 0 erros; `node scripts/ci/lint-ratchet.mjs --base
origin/main` = novas=0.

**Pendente**: a migration ainda NAO foi promovida a producao (DDL exige autorizacao do dono,
regra 8). Sem ela o hook le uma tabela inexistente e cai no caminho fail-open: o alerta aparece
e a dispensa nao persiste — sem regressao, mas sem o ganho.
