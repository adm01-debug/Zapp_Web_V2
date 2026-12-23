# Pedido formal ao Singu — CT-111 / CT-112

> **O que é**: o documento que faltava para o bloco Contatos por jornada (CT-012–017,
> CT-023/024, CT-071–080, CT-113, CT-114). Sem ele o Singu não sabe o que entregar e
> todos esses itens ficam com campo nulo.
>
> **De onde saiu**: não é invenção. Cada pedido abaixo vem do contrato que o código
> deste repositório **já consome hoje** — `src/types/contactSingu.ts`,
> `src/services/crm/singu-adapter.ts`, `src/hooks/crm/useExternalContact360Batch.ts`,
> `supabase/functions/_shared/crm-integration-contract.ts` e os espelhos de
> `supabase/migrations/_foreign/singu/`.
>
> **Card**: `docs/pendencias/documentos-pedido-ao-singu-dados-filtros-a-rea-p-ct111.md`
> (CT-111) e `…-ct112.md` (CT-112). Auditoria de origem:
> `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md:135`.

## 1. Onde o dado vive e por onde ele passa

| Peça | Valor | Evidência |
|---|---|---|
| Banco de origem | projeto Supabase `pgxfvjmuubtbowutlide` (Singu / Gestão de Clientes) | `supabase/functions/_shared/crm-integration-contract.ts:25` (`EXPECTED_EXTERNAL_PROJECT_REF`) · `docs/multiplix/PONTE_SINGU.md:24-27` |
| Única porta de entrada | edge `crm-integration`, com JWT do usuário | `src/lib/crmIntegration.ts:17-25` |
| O que pode ser chamado | `CRM_RPC_ALLOWLIST` e `CRM_TABLE_ALLOWLIST` | `supabase/functions/_shared/crm-integration-contract.ts:1-21` |
| Lote usado pelo módulo Contatos | `get_companies_by_phones_batch(p_phones)` | `supabase/functions/crm-integration/index.ts:840` · `src/hooks/crm/useExternalContact360Batch.ts` |
| Contrato de destino | `ContactSinguSummary` (15 campos, todos nuláveis) | `src/types/contactSingu.ts:19` |
| Tradução lote → contrato | `mapSinguBatchEntry` | `src/services/crm/singu-adapter.ts:79-101` |

Regra já decidida e que o Singu **não** pode quebrar: **campo ausente = `null`, nunca
erro** (`src/types/contactSingu.ts:1-8`). O lote pode omitir chave; omitir não é falha.

## 2. O que o lote entrega hoje (8 campos) e o que falta (7)

`get_companies_by_phones_batch` devolve, por telefone, um objeto com exatamente:

| Chave devolvida | Vira no contrato | Situação |
|---|---|---|
| `company_name` | `empresa` | ✅ entregue |
| `logo_url` | `logo` | ✅ entregue |
| `vendedor_nome` | `vendedor` | ✅ entregue |
| `cliente_ativado` | `ativo` | ✅ entregue |
| `total_pedidos` | `totalPedidos` | ✅ entregue |
| `valor_total_compras` | `valorTotal` | ✅ entregue |
| `rfm_segment` | `rfmSegmento` | ✅ entregue |
| `rfm_score` | `rfmScore` | ✅ entregue |

Fonte: `src/hooks/crm/useExternalContact360Batch.ts:17-26` e o mapeamento em
`src/services/crm/singu-adapter.ts:79-101` (as linhas com `// o lote não devolve …`).

**Faltam 7 campos** — são exatamente os `null` fixos do mapeamento:

| # | Chave pedida (nome exato) | Tipo | Vira no contrato | Quem consome quando existir |
|---|---|---|---|---|
| 1 | `apelido` | `text` | `apelido` | `ContactToolbar.tsx`, `ContactsTable.tsx` |
| 2 | `cargo` | `text` | `cargo` (só quando o `job_title` do Zapp é nulo) | `ContactListItem.tsx`, `ContactDetailPanel.tsx`, `contactDisplay.ts:143` |
| 3 | `departamento` | `text` | `departamento` | `ContactDetailPanel.tsx`, `contactDisplay.ts:152` |
| 4 | `ramo_atividade` | `text` | `ramo` | `CRMFiltersPanel.tsx` |
| 5 | `uf` | `text` (2 letras) | `uf` | `CRMFiltersPanel.tsx` |
| 6 | `dias_sem_comprar` | `integer` | `diasSemComprar` | ordenação comercial (CT-019) |
| 7 | `ultimo_pedido_data` + `ultimo_pedido_valor` | `date` (ISO `YYYY-MM-DD`) + `numeric` | `ultimoPedido.data` / `ultimoPedido.valor` | card/lista (CT-006) |

**Forma do pedido**: `CREATE OR REPLACE FUNCTION public.get_companies_by_phones_batch(...)`
com **as mesmas chaves de entrada e as mesmas 8 chaves atuais preservadas**, só
acrescentando as 7 novas. Renomear ou remover qualquer chave existente quebra
`mapSinguBatchEntry` e a tela passa a mostrar vazio em campo que hoje funciona.

## 3. Pedidos de filtro (CT-012–CT-017)

Os filtros por cargo/departamento não precisam de tabela nova no Zapp: precisam de
**domínio** — a lista de valores que existem na base. Pedido, no mesmo formato de
`multiplix_list_ramos` / `multiplix_list_ufs` (`supabase/migrations/_foreign/singu/multiplix_list_ramos.sql`):

| RPC pedida | Parâmetros | Retorno |
|---|---|---|
| `singu_list_cargos` | nenhum | `{ cargo text, total bigint }[]`, ordem por `total desc` |
| `singu_list_departamentos` | nenhum | `{ departamento text, total bigint }[]`, ordem por `total desc` |
| `singu_search_contacts` | `p_cargos text[]`, `p_departamentos text[]`, `p_vendedor_email text`, `p_ramo text`, `p_uf text`, `p_rfm text`, `p_ativo boolean`, `p_search text`, `p_page int`, `p_page_size int` | mesma projeção de `multiplix_search_audience` + `company_id`, `contact_id` |

Motivo de existir no servidor: a base tem mais contatos do que cabe no navegador; filtrar
no cliente sobre o lote de 100 por vez daria resultado errado (`useExternalContact360Batch`
chunka em lotes de 100 — `src/services/crm/external-crm.service.ts:14-24`).

## 4. Fluxo de edição com aprovação (CT-071–CT-080)

O Zapp hoje grava direto em `contacts` (`MUTABLE_FIELDS` em
`supabase/functions/_shared/crm-integration-contract.ts:29-40`). O desenho decidido é
"vendedor sugere, Singu aprova". Pedido:

| RPC pedida | Parâmetros | Retorno |
|---|---|---|
| `singu_submit_contact_change` | `p_contact_id uuid`, `p_changes jsonb`, `p_requested_by text`, `p_reason text` | `{ request_id uuid, status text }` com `status = 'pending'` |
| `singu_get_change_request` | `p_request_id uuid` | `{ request_id, status, decided_at, decided_by, reject_reason, changes jsonb }` |
| `singu_list_my_change_requests` | `p_requested_by text`, `p_page int`, `p_page_size int` | lista paginada da projeção acima |

Regras que o Singu precisa garantir do lado dele: `p_changes` só aceita as chaves de
`contacts` já liberadas no Zapp (`apelido`, `cargo`, `departamento`, `nome_tratamento`,
`data_nascimento`, `sexo`, `assinatura_contato`); toda submissão grava trilha com autor e
data; aprovação é idempotente por `request_id`; rejeição exige `reject_reason`.

## 5. Requisitos transversais (valem para todo pedido acima)

1. `SECURITY DEFINER` com `SET search_path TO 'public'` — padrão das 5 RPCs espelhadas
   (`supabase/migrations/_foreign/singu/README.md`).
2. **Sem `GRANT EXECUTE` para `anon` nem `authenticated`**: quem chama é a edge, com
   `service_role` (`docs/adr/ADR-007-MULTIPLIX.md:23`).
3. Escopo assinado por HMAC quando a RPC devolver dado de terceiro — padrão já aplicado em
   `supabase/migrations/_foreign/singu/20261001160000_singu_guard_hmac_escopo.sql`
   (cabeçalho, não parâmetro: mudar parâmetro muda a assinatura e o PostgREST devolve
   `PGRST202`).
4. Limites que o Zapp já impõe e que a resposta precisa respeitar: **100 contatos por
   chamada de lote** e **512 KB de resposta** (`supabase/functions/crm-integration/index.ts`,
   `resolveContactLookupBatch`).
5. Paginação por keyset (`p_after`), não por `offset`, nas RPCs de busca.
6. Nada de chave do Singu no navegador: só a edge conhece `EXTERNAL_SUPABASE_URL` /
   `EXTERNAL_SUPABASE_SERVICE_ROLE_KEY`.

## 6. Como o Zapp prova que o pedido foi atendido (CT-113)

- `src/services/crm/__tests__/singu-adapter.test.ts` — para cada campo novo, um caso:
  chave presente com valor → contrato preenchido; chave ausente → `null`, sem erro;
  valor de tipo errado → `null`, sem erro.
- `src/hooks/integrations/__tests__/useExternalContact360Batch` — o lote de 100 continua
  respeitado com as chaves novas.
- `docs/contexto/supabase/` — atualizar o espelho em `supabase/migrations/_foreign/singu/`
  com o `md5` de ida e volta, como manda o README daquele diretório.

## 7. O que este pedido NÃO inclui

- Escrita direta do Zapp no Singu fora do fluxo de aprovação (item 4).
- Envio de dado de cliente para fora do sistema: o pedido é de **leitura** e de
  **sugestão de alteração**; nada de exportação.
- Alterar as 5 RPCs do Multiplix (`multiplix_*`) — elas já estão espelhadas e medidas.

## 8. Estado deste documento

Escrito em 13/12/2026 a partir do código da `main` (`5d888a6237b`). Ele **fecha o
"Falta: Escrever"** de CT-111/CT-112. O que continua aberto é do lado do Singu: aplicar
os itens 2–4 no projeto `pgxfvjmuubtbowutlide` e avisar, para então os cards CT-012–017,
CT-023/024, CT-071–080 e CT-113 saírem do nulo.

### Achado colateral registrado (não é pendência deste documento)

`src/services/crm/singu-adapter.ts` (CT-002/CT-004) — com adaptador real, mock e testes —
**não tem chamador na UI**: nenhum componente popula `ContactDisplayExtras.singu`
(`src/components/contacts/contactDisplay.ts:41`). A situação comercial do cliente aparece
hoje apenas na busca avançada, via `CRMContactCard` (`AdvancedCRMSearch.tsx:120`). Ligar o
adaptador na lista/card do módulo é trabalho de CT-006, não deste pedido.
adaptador na lista/card do módulo é trabalho de CT-006, não deste pedido.
