# IA-058 — Alerta de consumo anômalo

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Alerta de consumo anômalo.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Alerta deduplicado + bloqueio por capacidade
- **Existe hoje** (evidência da auditoria): Só docs/audits/PROJETO_IA058_ e tests/contracts/ia058-design-only.contract.test.ts; zero código
- **Falta**: Implementar sinais, incidente e bloqueio

### Veredicto (05/12/2026): ✅ IMPLEMENTADO

A auditoria acertou o diagnóstico: existia o projeto e nenhum mecanismo. O que a primeira leitura
não via é que o buraco era maior do que "falta a funcionalidade" — o desenho publicado também
não fechava. Estes foram os defeitos encontrados e corrigidos:

| # | Defeito encontrado | Correção |
|---|---|---|
| 1 | O tick avaliava **um sinal só** (erros por função). Gasto — o risco que a pendência diz existir — nunca era medido. | O tick passou a avaliar **gasto por usuário** e **erros por capacidade**, além do gasto por departamento. |
| 2 | Nenhum bloco de código lia `capacidade_por_funcao`, então o bloqueio nunca teria a quem se aplicar. | `ai_usage_snapshot` resolve a capacidade de cada linha por `ai_usage_capability_key(function_name, metadata)` e a expõe em `capacidade_por_funcao`. |
| 3 | O tick mandava só o nome da função e o registro fazia `split_part(alvo_id,'/')` para achar a capacidade — nenhuma chave bateria. | O tick resolve `(modalidade, finalidade)` antes de registrar e envia os dois campos em `detalhe.capacidade`. |
| 4 | A janela era `now() - 60min`, o que mistura hora cheia com hora em curso e deixa o alerta instável. | Janela **fechada**: `[date_trunc('hour', now()) - 60min, date_trunc('hour', now()))`. |
| 5 | Não havia agendamento: o mecanismo existiria e nunca rodaria. | `cron.schedule('ia058-alerta-consumo', '*/15 * * * *', 'select public.ai_alert_tick(60)')`. |
| 6 | Não havia como retomar uma capacidade pausada — a primeira exceção desligaria IA para sempre. | `ai_capability_unblock(modality, purpose, motivo)`: admin/supervisor, motivo obrigatório, grava quem liberou e fecha o incidente de origem. |
| 7 | O `ai-proxy` gravava `modality: 'text'` fixo. Bloqueio de visão nunca seria detectado, e bloquear `text/copilot` derrubaria texto em vez da modalidade afetada. | O proxy lê a modalidade real do pedido (`modalidadeDoPedido`) e grava a chave verdadeira. |
| 8 | Nenhuma edge consultava o bloqueio: `ai_capability_blocks` nasceria e nada o respeitaria. | `enforceAiCapabilityBlock` em `_shared/ai-guards.ts`: 503 `AI_CAPABILITY_BLOCKED`, fail-closed. |
| 9 | O operador não tinha tela: o incidente nascia no banco e a fatura era o único aviso. | Aba **Alertas** no `AIUsageDashboard`: capacidades pausadas com motivo, incidentes abertos, Reconhecer / Resolver / Liberar. |

## Camadas afetadas

Banco (`supabase/migrations/20261205185000_ia058_alerta_consumo_anomalo.sql`), Edge Functions
(`_shared/ai-guards.ts`, `ai-proxy`, `chatbot-l1`, `copilot-live`, `ai-conversation-analysis`,
`ai-conversation-summary`, `ai-enhance-message`), UI
(`src/components/admin/AIAnomaliasTab.tsx`, `src/hooks/analytics/useAIAnomalias.ts`), permissões
(admin/supervisor nas três tabelas e nas RPCs de operação).

## Regras de negócio aplicáveis

- O sinal só dispara com **amostra mínima**: uma chamada lenta não abre incidente.
- O incidente é **deduplicado** por `(escopo, alvo, sinal, janela)`; a repetição soma `ocorrencias` em vez
  de abrir outro — sem isso o painel viraria 96 linhas iguais por dia.
- Erro acima do limiar em `capacidade` **pausa** o par `(modalidade, finalidade)`; a mesma capacidade em outra
  modalidade continua atendendo.
- A **retomada é manual e com motivo obrigatório**: liberar sem tratar a causa apenas recoloca o gasto.
- Limiares são dados (`ai_alert_thresholds`), não código: mudar o percentual não exige deploy.

## Raio de impacto

Antes: gasto descontrolado só aparecia na fatura. Agora: o gasto anômalo vira incidente em até 15 minutos,
a capacidade que falha para de consumir e o operador tem o caminho de retomada na tela.

## Dependências

Nenhuma registrada.

## Critério de aceite

- [x] Alerta deduplicado — `ai_usage_incident_register` com chave `(escopo, alvo, sinal, janela)`.
- [x] Bloqueio por capacidade — `ai_capability_blocks` + `enforceAiCapabilityBlock` (503, fail-closed).
- [x] Integração de ponta a ponta: banco → functions → UI → permissões.

## Evidência verificada (Postgres descartável + testes)

| Caso | O que prova | Resultado |
|---|---|---|
| T1 | 1º tick com gasto acima do limiar cria incidente e **nenhum** bloqueio | ✅ |
| T2 | 2º tick na mesma janela não abre incidente novo (dedup) | ✅ |
| T3 | Erros altos em `ai-proxy` pausam **`text/copilot`** e deixam `summary` atendendo | ✅ |
| T4 | Reconhecer sem permissão → `42501` | ✅ |
| T5 | Liberar sem motivo → `42501`/`22023`, nada muda | ✅ |
| T6 | `anon` não executa o tick | ✅ |
| B1 | Migration aplica limpa (0 erros) em Postgres 16 com stubs de auth/RLS | ✅ |

Testes automatizados: `ai-guards-capability-block.test.ts` (5/5), `ai-proxy/index.test.ts` (9/9,
incluindo a modalidade real no log), `AIAnomaliasTab.ia058.test.tsx` (5/5) e
`tests/contracts/ia058-runtime.contract.test.ts` (8/8).

## Pendência de produção

A migration é DDL e aguarda promoção autorizada pelo dono. Sem ela, o código das edges consulta a RPC de
checagem (que devolve liberado quando a função não existe) e o tick não roda — nenhum comportamento atual
muda, mas nenhum alerta dispara.

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO
