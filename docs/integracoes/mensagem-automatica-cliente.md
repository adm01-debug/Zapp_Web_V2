# Mensagem automática a CLIENTE — contrato da porta (proposta do Zapp)

- **Estado**: PROPOSTA (aguardando o coordenador registrar e os consumidores aceitarem)
- **Tarefa de origem**: mural, 2026-12-15 00:55 — "CONTRATO QUE FALTA: MENSAGEM AUTOMÁTICA A CLIENTE"
  (toque de cadência do Champions, aviso de atraso do Loggi, cobrança do Finance).
- **Dono da comunicação**: Zapp Web V2. **Dono do dado do cliente**: Singu.
- **Nada foi codado**: esta é a proposta de contrato. A implementação tem DDL e segue a regra 8
  (PR aberta, aguardando o Joaquim).

## 1. Não é a porta de colaborador

A porta de colaborador/grupo é outra (`external-send-message`, PR #4017): ela endereça
`external_collaborators` e `external_groups`. Esta porta endereça **cliente do CRM** e **conversa do Zapp**.
Nenhuma das duas serve de atalho para a outra.

## 2. Regras do dono que o contrato tem de obedecer

1. Sai pela **conexão/conta do vendedor responsável** — não por um número genérico da empresa.
2. Fica **registrada na conversa do cliente** (aparece no inbox como mensagem do vendedor).
3. Só em **dia útil e dentro do expediente**.
4. Para conversa **viva** (o cliente está em atendimento / respondeu), não para contato frio.
5. Nenhum sistema manda mensagem a cliente por outro caminho (Evolution direta, `wa.me`, Bitrix).

## 3. Endpoint

```
POST https://tnnnlkbymytvtqngbbqh.supabase.co/functions/v1/cliente-mensagem
Authorization: (nenhuma — verify_jwt=false)
x-zapp-secret: <segredo do sistema chamador>       # um por sistema, guardado no Vault
Content-Type: application/json
```

Ações (`action`): `send` e `status`. Mesmo desenho da porta de colaborador: segredo por sistema,
allowlist em tabela, nenhum segredo compartilhado entre consumidores.

### 3.1 `send`

```json
{
  "action": "send",
  "sistema": "champions",
  "request_id": "8a1f0f52-9a0b-4f4f-9f0e-1c3d5b7a2e11",
  "cliente": { "singu_id": "48213", "telefone_e164": "5547999998888" },
  "motivo": "cadencia",
  "ref": { "tipo": "pedido", "id": "PED-2291" },
  "texto": "Oi Ana, tudo bem? Seu pedido saiu hoje...",
  "janela": { "inicio": "09:00", "fim": "18:00", "validade_horas": 72 }
}
```

| Campo | Obrigatório | Regra |
|---|---|---|
| `sistema` | sim | tem de estar na allowlist; define o segredo aceito |
| `request_id` | sim | UUID do chamador; é a **chave de idempotência** |
| `cliente.singu_id` | sim | identidade persistente do cliente (dono = Singu) |
| `cliente.telefone_e164` | não | só usado para **descobrir** o vínculo quando ele ainda não existe |
| `motivo` | sim | `cadencia` \| `atraso` \| `cobranca` \| `outro` — vai para a auditoria |
| `ref` | sim | ponteiro de negócio do chamador (`pedido`, `cobranca`, `tarefa`) |
| `texto` | sim | até 4.000 caracteres; sem `wa.me`, sem link de pagamento |

Resposta `200`:

```json
{
  "ok": true,
  "request_id": "8a1f0f52-...",
  "estado": "agendado",
  "zapp_contact_id": "…",
  "whatsapp_connection_id": "…",
  "remetente_user_id": "…",
  "agendado_para": "2026-12-15T12:00:00-03:00",
  "duplicado": false
}
```

`estado` ∈ `enfileirado` (entrou na fila agora) · `agendado` (fora da janela, em `scheduled_messages`) ·
`recusado` (com `motivo_recusa`, ver §6) · `duplicado` (mesmo `request_id` já processado; devolve o resultado
anterior com `duplicado: true`).

### 3.2 `status`

```json
{ "action": "status", "sistema": "champions", "request_id": "8a1f0f52-..." }
```

Resposta:

```json
{
  "ok": true,
  "estado": "enviado",
  "entregue_em": "2026-12-15T12:02:11-03:00",
  "lido_em": "2026-12-15T12:09:40-03:00",
  "respondido_em": "2026-12-15T12:31:02-03:00",
  "provider_message_id": "3EB0..."
}
```

Tradução do retorno, com o que existe hoje: `messages.status` do Zapp vai de `sent` → `delivered` → `read`
(medido em produção: 30 dias, 1.453 `read`, 1.000 `sent`, 379 `delivered` em mensagens de agente).
`respondido_em` é a primeira mensagem `sender='contact'` posterior ao envio naquele contato —
é o que sustenta "para quando o cliente responde".

## 4. Como o Zapp resolve o cliente (dono do dado: Singu)

```
cliente.singu_id
  → public.crm_contact_links.external_contact_id  (identidade persistente)
  → public.crm_contact_links.zapp_contact_id
  → public.contacts
```

- **Cobertura medida em produção hoje**: 92 contatos vinculados de 4.686 vivos (2%). Por isso o vínculo por
  telefone é obrigatório como descoberta, senão a porta nasce inútil para 98% da base.
- Sem vínculo e com `telefone_e164`: casa pelo telefone normalizado (`contacts.phone`, DDD 10/11 → 55) e, se
  houver **exatamente um** contato vivo, grava o vínculo com `link_source='phone_lookup'` e `verified_at` nulo
  (provisório, como o schema já prevê). Dois ou mais contatos com o mesmo telefone → **não** grava nada.
- Sem vínculo possível → `cliente_sem_vinculo` (**recusável e recuperável**: o chamador pode retentar depois,
  porque o cadastro nasce no Singu).
- O Zapp **não cria** cliente, não cria contato e não duplica identidade. Cliente novo entra pelo Singu.

## 5. Remetente e conexão (regra do dono: conta do vendedor responsável)

1. Vendedor responsável = `public.contacts.assigned_to` (perfil do atendente dono da conversa).
   Complemento: `public.conversation_ownership` quando existir linha viva (`held_until > now()`) — hoje a
   tabela está **vazia** em produção (0 linhas), então a fonte primária é `contacts.assigned_to`.
2. Conexão de envio:
   - `conversation_ownership.whatsapp_connection_id` da linha viva do mesmo responsável, se houver;
   - senão `contacts.whatsapp_connection_id`;
   - a resolução final é sempre `public.resolve_outbound_whatsapp_connection(contact_id, connection_id)`
     (migration `20261113130000`), que **não** faz fallback silencioso nem usa a fixture `E2E_FIXTURE`.
3. Contato **sem responsável** → `sem_responsavel` (recusa **definitiva** para esta porta: a mensagem não pode
   sair em nome de ninguém; vira tarefa visível para o time, não silêncio).
4. Responsável **sem conexão viva** → `remetente_sem_conexao` (recusa recuperável: retentar quando a conexão
   voltar; o chamador recebe a conexão que estava caída).

## 6. Códigos de recusa

| `motivo_recusa` | Recuperável | Significado |
|---|---|---|
| `cliente_sem_vinculo` | sim | cliente/telefone ainda não ligado ao Zapp |
| `cliente_ambiguo` | não | mais de um contato com o mesmo telefone |
| `sem_responsavel` | não | conversa sem vendedor dono |
| `remetente_sem_conexao` | sim | conexão do responsável caída |
| `conversa_encerrada` | sim | conversa `resolved`; nova mensagem exige reabertura pelo vendedor |
| `janela_vencida` | sim | `validade_horas` estourou antes de abrir o expediente |
| `texto_invalido` | não | vazio, > 4.000 caracteres, link de pagamento ou `wa.me` |
| `sistema_nao_autorizado` | não | segredo/allowlist |

Recuperável = o chamador pode retentar com o mesmo `request_id` sem duplicar nada.

## 7. Janela de envio (dia útil + expediente)

- A conta de dia útil e feriado é **do kit** `promo-tarefas` 0.19.4 (`_shared/promo-tarefas/horasUteis.ts`).
  O Zapp **não** cria segunda conta nem segunda tabela de feriado.
- Fora da janela: a mensagem vai para `public.scheduled_messages` (`scheduled_at`, `status`, `message_id`) e sai
  no primeiro instante útil. `validade_horas` (default 72) limita o atraso: passou disso → `janela_vencida`.
- Fuso: `America/Sao_Paulo`.

## 8. Idempotência e auditoria

- Chave: `request_id` do chamador, por `sistema`. Grava em `public.external_message_log`
  (`request_id`, `project`, `audience='cliente'`, `channel='whatsapp'`, `recipient_ref`, `instance_id`,
  `status`, `provider_message_id`, `error_code`, `metadata`), tabela que já existe em produção.
- Segunda barreira no banco: `client_message_id = request_id` e o índice único existente
  `ux_messages_contact_client_message_id (contact_id, client_message_id)`.
- Repetir o mesmo `request_id` devolve o resultado anterior (`duplicado: true`) e **não** envia de novo.
- O texto nunca é logado; só `metadata` com `motivo`, `ref` e contagens.

## 9. Registro na conversa

A mensagem entra na fila do Zapp (mesmo kernel `claim_outbound_message` / `message-delivery`), com:
- `messages.agent_id` = perfil do vendedor responsável (aparece como dele no inbox);
- `messages.sender = 'agent'`, `status = 'pending'` até o envio;
- `external_message_log.metadata.sistema = 'champions'` (origem rastreável, para o inbox não fingir digitação).

## 10. O que falta implementar (e o que é regra 8)

| Peça | Onde | Regra 8? |
|---|---|---|
| Edge `cliente-mensagem` (actions `send`/`status`) | `supabase/functions/cliente-mensagem/` | não |
| Migration: `cliente_message_secrets` (allowlist por sistema) + RPC `enqueue_outbound_message_as(...)` SECURITY DEFINER que enfileira **em nome do responsável** (a RPC pública exige `auth.role()='authenticated'` e `send_messages` do chamador — máquina não passa por ela) | `supabase/migrations/` | **sim** |
| Agendador da janela (drena `scheduled_messages` no primeiro instante útil) | cron + edge | **sim** (cron) |
| `deployment-manifest.json` + `config.toml` da edge nova | raiz | **sim** (`config.toml`) |

## 11. Perguntas abertas (para o coordenador/dono)

1. "só em dia útil e no expediente, **para quando o cliente responde**": leitura adotada aqui = conversa viva
   (última mensagem do cliente dentro de N dias, `conversation_status <> 'resolved'`). Qual é o N?
   (proposta: 30 dias; hoje 4.480 conversas abertas de 4.686 contatos vivos).
2. Cobrança do Finance é a mesma porta (mesmo `sistema='finance'`) ou é fluxo separado? Proposta: mesma porta,
   `motivo='cobranca'`, e o texto continua proibido de carregar link de pagamento (o link é do Finance, por
   outro canal).
3. Quem cadastra o `singu_id` do cliente no Champions/Loggi: o próprio consumidor guarda o id que recebeu do
   Singu, ou o Zapp expõe `GET /cliente-mensagem?telefone=` para descobrir? Proposta: consumidor guarda o id.

## 12. Aceite dos consumidores

| Sistema | Precisa de | Estado |
|---|---|---|
| Champions | toque de cadência (`motivo='cadencia'`) | aguardando aceite |
| Loggi_Flow | aviso de atraso (`motivo='atraso'`) | aguardando aceite |
| Finance | cobrança (`motivo='cobranca'`) | aguardando aceite |

Enquanto não houver aceite registrado no mural, nenhum consumidor troca o caminho atual — e o Zapp não codifica.