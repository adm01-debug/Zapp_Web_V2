# DASH-024 — Estoque × fluxo

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026 e novamente em 04/12/2026)
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Estoque × fluxo.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`NÃO IMPLEMENTADO`) vinha da auditoria de
12/10/2026 e **não foi reverificado desde então**. A entrega foi feita depois, por outra
sessão, e o documento ficou para trás.

- **Lacuna que o documento declarava**: Separar estoque (abertas não filtradas por updated_at)
- **Prova de hoje**: pg_get_functiondef(dashboard_contact_counts) no banco oficial já traz a CTE "estoque AS MATERIALIZED (SELECT ... FROM contacts c, effective e WHERE (p_queue IS NULL OR c.queue_id = p_queue) AND (...agent...) AND c.deleted_at IS NULL)" — sem nenhum p_since/p_until; 'open', 'pending', 'myActive', waiting e in_service saem dessa CTE. O recorte de data ficou só em 'total' (contacts.updated_at) e no FLUXO (CTE sla_periodo, por conversation_sla.first_message_at). waiting/inService excluem 'resolved'/'archived'. Arquivo correspondente aplicado: supabase/migrations/20261129171000_dash024_estoque_x_fluxo.sql:38-52.

Conferido por reverificação com refutação adversarial: a afirmação "já está pronto" foi
submetida a duas lentes independentes (ligação ponta a ponta e cobertura do escopo) e
**nenhuma conseguiu derrubá-la**. Um item cujo componente existisse sem estar ligado, ou
cuja entrega cobrisse só parte do critério de aceite, teria voltado para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Abertas não filtradas por updated_at
- **Existe hoje** (evidência da auditoria): c.updated_at >= p_since (20261006064630_.sql:58-59)
- **Falta**: Separar estoque
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Conversa aberta desde ontem some do card

## Dependências

Nenhuma registrada.

## Critério de aceite

- Abertas não filtradas por updated_at
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

---

## Implementado (29/11/2026)

Causa: `dashboard_contact_counts` aplicava `p_since`/`p_until` sobre
`contacts.updated_at` no MESMO conjunto que produzia `pending`, `open`,
`waiting`, `inService` e `myActive`. Conversa aberta ontem e parada hoje
desaparecia do card de pendentes — mas continuava na fila.

- `supabase/migrations/20261129171000_dash024_estoque_x_fluxo.sql` reemite a RPC
  com dois conjuntos: **ESTOQUE** (estado agora: `open`, `pending`, `myActive`,
  `waiting`, `inService`) sem nenhum recorte de data; **FLUXO** (`avgResponse`,
  `slaRate`) recortado por `first_message_at` do SLA — o fato é a entrada da
  conversa, não o último toque. `total` mantém a semântica de funil (contatos
  criados/movidos no período). `waiting`/`inService` deixam de contar
  `resolved`/`archived`. Assinatura, retorno, `STABLE`, `search_path` e ACLs
  idênticos — nenhum GRANT/REVOKE.

**Validado em Postgres 16**: migration aplicada e reaplicada; base com conversa
aberta há 2 dias → `pending=1` mesmo com `p_since` de 1 dia (antes: 0);
conversa arquivada não entra em `inService`; `total` continua respeitando a data
(4 sem recorte, 1 com recorte de 1 dia); `slaRate`/`avgResponse` só aparecem
quando o SLA cai dentro do período.
