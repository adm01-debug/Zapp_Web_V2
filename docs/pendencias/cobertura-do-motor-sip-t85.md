# T85 — Cobertura do motor SIP

- **Estado**: PARCIAL
- **Prioridade**: P3
- **Anexo**: 03 · **Seção**: 3.1 Telefonia — plano vivo T01–T100 (+ itens operacionais)

## Descrição e origem

Cobertura do motor SIP.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.1 Telefonia — plano vivo T01–T100 (+ itens operacionais)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: 486/480/603, reconexão, DTMF; calls-access.test.ts sem todo; lib/calls 100 % branches
- **Existe hoje** (evidência da auditoria): Muitos testes (CallEngine, useSipClient, useSipConnection); calls-access.test.ts:259 e :263 ainda it.todo (escopo all e espera/transferência)
- **Falta**: Remover os 2 todo e medir cobertura
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Menos rede contra regressão

## Dependências

SL-111

## Critério de aceite

- 486/480/603, reconexão, DTMF; calls-access.test.ts sem todo; lib/calls 100 % branches
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Estado dos 2 `it.todo` ? 14/12/2026

`src/components/calls/__tests__/calls-access.test.ts` tem 14 `it()` verdes e 2 `it.todo`:

1. `:259` ? T43/T45: `useMyCalls` nunca envia `p_scope='all'` sem admin/supervisor.
   **Coberto em PR propria**: PR #3979 (`test(telefonia): prova o escopo do historico de
   chamadas`). Quando ela entra, este todo e removido.
2. `:263` ? espera, transferencia e conferencia de chamada. **Bloqueado por ausencia de
   feature, nao por falta de teste**: a API do motor
   (`src/lib/calls/WhatsAppCallEngine.ts:62-87`) expoe apenas `dial`, `answer`, `hangup`,
   `reject` e `on`. Nao existe `hold`, `transfer` ou `conference` em nenhuma camada
   (`grep -rni "hold|transfer|conference"` em `src/components/calls`, `src/hooks/calls`,
   `src/lib/calls`, `src/hooks/sip` nao retorna metodo de chamada).

   Escrever esse teste agora exigiria inventar a API. Ele continua `it.todo` ate a
   decisao de produto de implementar transferencia/conferencia (T43/T45 do plano de
   telefonia). Card permanece PARCIAL por esse item, com motivo registrado.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 4080 --> ## Conferencia de 13/12/2026
<!-- origem 4080 --> Dos dois `it.todo`, um virou teste real na PR #3979: o escopo do historico de chamadas (T43/T45) agora prova que o cliente repassa `p_scope` cru e que a RPC `search_my_calls` rebaixa `all` para `mine` quando o usuario nao e admin/supervisor (`supabase/migrations/20260926800000_calls_telefonia_v2.sql:169-171`). Continua aberto o outro todo: `espera, transferencia e conferencia de chamada`.
