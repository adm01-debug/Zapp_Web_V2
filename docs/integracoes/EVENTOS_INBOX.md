# Porta de entrada de eventos — `eventos-inbox`

O Zapp é **consumidor** da malha de eventos do ecossistema Promo (kit `promo-tarefas` 0.19.6).
Esta edge recebe os eventos que outro sistema publica (`TAREFA` do coordenador, mural 14/12 22:57) e
grava na caixa de entrada; o efeito que o Zapp precisa hoje é manter o **espelho de colaboradores**
(`external_collaborators`) atualizado — sem ele, o aviso a colaborador do canal de envio não tem destino.

A borda é **cópia verbatim do kit** (`vendor-sync`; `supabase/functions/eventos-inbox/` é pasta do
promo-tarefas e `scripts/check-promo-tarefas.mjs` reprova edição local). O efeito do Zapp mora no banco,
num gatilho de `evento_inbox` — vale para a edge do kit, para o replay e para qualquer SQL manual.

## URL e método

```
POST https://<projeto>.supabase.co/functions/v1/eventos-inbox
```

`verify_jwt = false` em `supabase/config.toml`: quem chama é sistema, não usuário. A autenticação é o
HMAC do corpo (abaixo), e a função é **fail-closed** — sem segredo configurado ela recusa tudo.

Qualquer método diferente de `POST` responde `405`.

## Assinatura

Cabeçalhos obrigatórios em modo `obrigatorio`:

| Cabeçalho | Conteúdo |
|---|---|
| `x-timestamp` | segundos Unix do envio |
| `x-webhook-signature` | `sha256=<hex>` do HMAC-SHA256 de `"${x-timestamp}.${corpo}"` |

Segredo: `PROMO_EVENTOS_WEBHOOK_SECRETS` (lista separada por vírgula; aceita rotação com o segredo novo
primeiro). Janela de tolerância de 300 s contra replay. Assinatura ausente ou inválida → `401` e nada é gravado.

Os outros dois modos existem para migração e são ligados por env, não por request:
`PROMO_EVENTOS_ASSINATURA=transicao` (aceita sem assinatura, mas carimba) e `PROMO_EVENTOS_ASSINATURA=desligado`
(só para ambiente de teste).

## Envelope

```json
{
  "id": "9f1c1b8e-2a4f-4c1d-9a55-6d1f0e2c7b31",
  "tipo": "colaborador.atualizado",
  "origem": "dp",
  "ocorrido_em": "2026-12-18T12:00:00Z",
  "ids": { "dp_colaborador_id": "b2e1..." },
  "dados": {
    "colaborador_id": "b2e1...",
    "nome": "Fulana de Tal",
    "nome_social": null,
    "email_corporativo": "fulana@promobrindes.com.br",
    "status": "ativo",
    "departamento": "Comercial",
    "cargo": "Consultora",
    "data_admissao": "2024-03-11"
  }
}
```

`id` é a chave de idempotência: a PK de `evento_inbox` é `evento_id`, então reentrega do mesmo evento
responde `200` com `{"ok":true,"repetido":true}` e **não** reaplica efeito. Envelope inválido → `400`.

Envelope sem `id` só é aceito em `PROMO_EVENTOS_ENVELOPE=transicao`; nesse modo o carimbo é registrado em
`evento_inbox.ids._sem_carimbo` para auditoria.

## Tipos consumidos

| Tipo | Efeito |
|---|---|
| `colaborador.criado` | upsert no espelho, `active = true` |
| `colaborador.atualizado` | upsert no espelho, `active = true` |
| `colaborador.desligado` | upsert no espelho, `active = false` (a linha **não** é apagada) |
| `pedido.formalizado` | venda do Champions (e-mail, regra K7) vira conversão `source = 'deal'` no último envio ao contato dentro da janela de atribuição; sem vínculo, valor ou envio não inventa nada (X039/X041) |

Qualquer outro tipo é gravado na caixa e não tem efeito — é assim que o Zapp passa a receber tipos novos
sem deploy.

Contrato completo e versionado: `supabase/functions/_shared/promo-tarefas/contratos.gerado.ts`
(recorte `colaborador.*` exige `ids.dp_colaborador_id` e `dados.email_corporativo`).

## Telefone

O recorte do DP **não carrega telefone** (LGPD, explícito no contrato). Quando o evento trouxer
`telefone`/`phone_e164` com 12 a 15 dígitos, ele entra em `external_collaborators.phone_e164`; quando não
trouxer, a coluna fica nula e o upsert **nunca apaga** um telefone já cadastrado
(`coalesce(excluded.phone_e164, c.phone_e164)`). DDD de 10/11 dígitos é normalizado com o prefixo `55`.

## Banco

- `public.evento_inbox` — caixa; só `service_role`. RLS ligado, `anon`/`authenticated` sem grant.
- `public.eventos_receber(...)` — RPC do kit, sem desvio: grava a caixa e devolve `true`/`false` para
  novo/repetido.
- `public.evento_inbox_colaborador` (gatilho `after insert` em `evento_inbox`) → chama
  `public.eventos_aplicar_efeito_colaborador(tipo, ids, dados)`, que traduz o envelope e chama
  `external_sync_colaborador`. Falha do efeito **não** derruba a caixa (vira `raise warning`) — o evento
  fica registrado e pode ser reaplicado.
- `public.external_sync_colaborador(...)` — upsert do espelho por `dp_colaborador_id`.
- `public.eventos_reaplicar_colaboradores(p_limite)` — replay manual dos eventos de colaborador já
  registrados, para quando o espelho foi criado depois da caixa.
- `public.evento_inbox_pedido_formalizado` (gatilho `after insert` em `evento_inbox`) → chama
  `public.eventos_aplicar_efeito_pedido_formalizado(tipo, ids, dados)` e, para `pedido.formalizado`, registra
  a venda em `public.talkx_compra_evento` via `public.talkx_registrar_venda_pedido(...)`. O desfecho
  (`atribuida`, `sem_contato`, `sem_valor`, `acima_do_teto`, `sem_envio_na_janela`, `duplicada`, `falhou`) fica
  na trilha mesmo quando nada é gravado em `talkx_conversions`.
- `public.talkx_contato_do_singu(singu_contato_id, singu_empresa_id)` — resolve o contato do Zapp por
  `crm_contact_links` (vínculo do contato primeiro; empresa só quando tem **um único** contato ligado).
- `public.eventos_reaplicar_pedidos(p_limite)` — replay dos `pedido.formalizado` ainda não processados.

`external_sync_colaborador` tolera a ausência de `external_collaborators` (`to_regclass`): a tabela nasce na
migration do canal de envio e a ordem entre as duas migrations não é garantida. Sem a tabela o efeito é
ignorado e a caixa continua gravada; depois do replay nada se perde.

### Lado emissor (fila de saída)

O Zapp **consome** nesta etapa, mas a malha só fecha se ele também puder emitir. A migration
`20261219160000_promo_eventos.sql` é a cópia literal do modelo do kit (`sql/promo_eventos_modelo.sql`,
RB-004 Parte 7 §3) e entrega:

- `public.evento_destinos` — quem assina quais tipos (guarda só o **nome** da env var do segredo).
- `public.outbox` + `public.outbox_entregas` — evento e uma entrega por destino, com `chave_unica` (idempotência
  do emissor) e `status` `pendente/enviando/enviado/erro/morto`.
- `public.eventos_publicar(...)`, `public.eventos_reservar_lote(p_limite)` (claim com `skip locked` + lease de
  5 min), `public.eventos_finalizar(...)`, `public.eventos_reenfileirar(...)`,
  `public.eventos_reprocessar_entrada(...)`, `public.eventos_reenviar_janela(...)`,
  `public.eventos_republicar_sem_destino(...)` — todos `security definer`, `search_path = ''`, execução só de
  `service_role`.
- `public.evento_publicacao_falha` — publicar tipo que nenhum destino assina não é mais silêncio.
- `public.evento_fila_saude` — pendentes, com erro, mortos, publicações sem destino e idade da fila por destino.

Sem desvio em relação ao modelo: o emissor é o do kit inteiro (`eventos_receber` inclusive). O efeito do
Zapp entra por gatilho, em migration separada, e sobrevive a qualquer `create or replace` do kit.

Para emitir: cadastrar a linha em `evento_destinos` (`nome`, `tipos`, `segredo_env`) e chamar
`select public.eventos_publicar('colaborador.atualizado', 'zapp', '<ids>'::jsonb, '<dados>'::jsonb)`. O despacho
(HMAC no destino) é do despachante do kit; o Zapp ainda não roda um — quem precisar de entrega de saída
contrata isso no mural.
## Diagnóstico

```sql
-- o que chegou e ainda não teve efeito aplicado
select tipo, count(*) from public.evento_inbox where processado_em is null group by 1;

-- espelho vs caixa
select count(*) filter (where active) as ativos, count(*) filter (where not active) as inativos
from public.external_collaborators;

-- reaplicar depois que a tabela do espelho existir
select public.eventos_reaplicar_colaboradores(500);
```

## Testes

A borda é do kit, então os testes dela são os do kit (`supabase/functions/_shared/promo-tarefas/*.test.ts`:
assinatura, envelope, contrato e dialeto do recebedor). O efeito do Zapp é banco e só pode ser conferido
depois do `APROVADO` da migration — a checagem pós-deploy é:

```sql
-- gatilho instalado e revogado de anon/authenticated
select tgname from pg_trigger where tgrelid = 'public.evento_inbox'::regclass and not tgisinternal;
select proname, proacl from pg_proc where proname in
  ('external_sync_colaborador','eventos_aplicar_efeito_colaborador','eventos_reaplicar_colaboradores');
-- efeito real: publicar um colaborador.atualizado e conferir o espelho
select public.eventos_aplicar_efeito_colaborador('colaborador.atualizado',
  '{"dp_colaborador_id":"teste-efeito"}'::jsonb,
  '{"email_corporativo":"teste@promobrindes.com.br","nome":"Teste","telefone":"11999999999"}'::jsonb);
select dp_colaborador_id, email, phone_e164, active from public.external_collaborators
 where dp_colaborador_id = 'teste-efeito';
```
## Quem olha a malha no app (Admin → Eventos)

Desde a migration `20261219206000_painel_eventos_operacao.sql` a malha tem tela:
**Admin → Eventos** (`src/components/admin/EventosTab.tsx`, hook
`src/hooks/admin/useMalhaDeEventos.ts`). Só administrador: cada RPC chama
`public.eventos_painel_guarda()`, que exige sessão e `is_admin(auth.uid())` (42501 para
supervisor e atendente) — as tabelas da malha seguem com RLS habilitada **sem policy**,
nada foi afrouxado.

| O que a tela mostra | De onde vem |
|---|---|
| Saúde por destino (na fila, com erro, desistiu, espera máxima) | `eventos_painel_fila()` → view `evento_fila_saude` |
| Entregas que ainda não saíram, com o último erro do destino | `eventos_painel_entregas(status, limite)` |
| Eventos recebidos de outro sistema e se já foram processados | `eventos_painel_entradas(limite)` |
| Falhas de publicação, com "tem destino ligado hoje" | `eventos_painel_falhas(limite)` |
| Sinais "pode fechar" (sem texto da mensagem; telefone mascarado) | `eventos_painel_sinais(limite)` |

As quatro ações de conserto que antes só existiam em SQL de `service_role` passaram a ter
botão, cada uma delegando à rotina original e gravando trilha em `audit_logs`:
`eventos_admin_reenfileirar`, `eventos_admin_reprocessar_entrada`,
`eventos_admin_republicar_sem_destino` e `eventos_admin_reenviar_janela` (janela limitada
a 24 h, com confirmação na tela, porque o destino pode receber o mesmo evento outra vez).

## Como atualizar o kit

`src/vendor/promo-tarefas` está pinado na **0.3.1** — é o que a tela em produção usa — enquanto as pastas de
edge e de SQL seguem o kit (0.19.6). O lock não guarda versão por pasta, então a `versao` registrada é a do
kit mais novo, não a de `src`. Sincronize **sempre com escopo explícito**:

```bash
node ~/projetos/promo-tarefas/scripts/vendor-sync.mjs . \
  --pastas=edge/_shared/promo-tarefas,edge/eventos-inbox,edge/eventos-despachante,sql
```

Sem `--pastas` o `vendor-sync` substitui `src/vendor/promo-tarefas` inteiro pela versão do kit e regride a
UI; a atualização de `src` é frente própria. Depois de sincronizar, reinjete o registro `src` do lock da
`main`, senão `scripts/check-promo-tarefas.mjs` reprova os arquivos daquela pasta, e rode o check.
