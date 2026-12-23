# FILA-PER — Alertas de fila persistidos

- **Estado**: PARCIAL — resgatado em PR própria (origem #3845 + #3893); migration pronta e testada, aguardando autorização do dono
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
- **Verificação byte-a-byte** (12/12/2026): `useState<Set<string>>` de dispensa em `QueuesView` era o único
  estado (confirmado no código); nenhuma tabela `queue*` de dispensa/histórico existia no banco (só
  `queue_goals`, `queue_members`, `queue_positions`, `queue_skill_requirements`, `queues`).

## Camadas afetadas

banco, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

O alerta volta ao recarregar; sem histórico

## Entrega (12/12/2026)

- `supabase/migrations/20261212070000_filaper_dispensa_alerta_de_fila.sql` — `public.queue_alert_dismissals`
  append-only (`kind` = `dismiss`/`restore`), com GRANT select/insert, RLS e políticas de leitura e inserção
  restritas ao próprio usuário (inserção também para admin/supervisor ou membro ativo da fila), mais índice
  `(queue_id, alert_type, profile_id, created_at desc)` para a busca do registro mais recente.
- `src/hooks/queues/useQueueAlertDismissals.ts` — carrega o histórico, monta o registro mais recente por
  fila/tipo, grava dispensa e reexibição e expõe `alertaDispensado()` com a regra: dispensa de "crítico"
  cobre "atenção"; dispensa de "atenção" **não** cobre "crítico" (alerta que piorou reaparece sozinho);
  `restore` sempre reexibe.
- `src/components/queues/QueuesView.tsx` — dispensa deixa de ser estado local; o filtro roda depois de a
  severidade existir e a tela passa a mostrar "N alerta(s) dispensado(s) por você" com botão **Reexibir**.
- `src/integrations/supabase/types.ts` — entrada da tabela nova.
- Testes: `src/hooks/queues/__tests__/useQueueAlertDismissals.test.tsx` (7) e
  `src/components/queues/__tests__/QueuesView.filaper.test.tsx` (3) — provam, na tela real, que a dispensa
  gravada antes do recarregamento continua escondendo o alerta, que dispensar grava
  `queue_id`/`alert_type`/`kind`/`severity`/`metric_value`/`threshold_value`/`profile_id` no banco e que
  reexibir grava a reexibição mantendo o histórico.

## Pendência de produção (regra 8)

A migration ainda **não foi aplicada** em produção: esta entrega está no código com a tela tolerando a
ausência da tabela (o histórico é lido em try/catch, sem quebrar a página de filas). Até a migration ir ao
banco, a dispensa funciona só na sessão; ao aplicar, passa a persistir.

## Dependências

Nenhuma registrada.

## Critério de aceite

- Alerta com histórico
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 14/12/2026

Antes de escrever a persistencia, a checagem de PRs abertas do repo achou duas PRs do mesmo
escopo, ja implementadas e travadas so pela regra 8:

- **#3845** (`claude/feat-filaper-alertas-fila-persistidos-261212-0705`) — cria
  `public.queue_alert_dismissals` append-only (`kind` = `dismiss`/`restore`), hook
  `useQueueAlertDismissals`, tela com "N alerta(s) dispensado(s) por voce" e botao Reexibir,
  `types.ts` e este card marcado IMPLEMENTADO. Regra de negocio: dispensa de "Atencao" NAO cobre
  "Critico", entao alerta que piora de faixa reaparece sozinho.
- **#3893** (`claude/fix-filaper-profile-id-fk-261212-2158`) — corrige o vinculo do
  `profile_id`: em `profiles` o id nao e o id de `auth.users` (0 de 11 linhas coincidem em
  producao), entao a policy da #3845 recusaria todo INSERT. Troca para `current_profile_id()`,
  normaliza por trigger e mantem append-only.

Verificado por leitura do corpo das duas PRs (nao do titulo): a entrega e mais completa que a
alternativa avaliada nesta sessao — guarda dispensa E restauracao, nao so a dispensa, e tolera
a tabela ausente antes da migration.

Portanto **nada falta em codigo**: o item continua PARCIAL apenas porque a DDL nao foi aplicada
em producao (regra 8). Autorizando as duas PRs, o alerta passa a ter historico de verdade.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
