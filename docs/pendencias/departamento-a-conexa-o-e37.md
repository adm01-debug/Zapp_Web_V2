# E37 — Departamento → conexão

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO
- **Prioridade**: P1
- **Anexo**: 05 · **Seção**: 3.7 Multi-conexão Evolution GO (50)

## Descrição e origem

Departamento → conexão.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.7 Multi-conexão Evolution GO (50)).

## Estado conferido

- O upsert direto em `department_whatsapp_configs` (tabela inexistente) **já foi
  substituído** pela RPC canônica `set_department_whatsapp_config`
  (`useSaveDepartmentWhatsApp`, `src/hooks/team-chat/useDepartmentManagement.ts:245`).
  A leitura usa `get_department_whatsapp_config` (modo, `instance_id`, `has_api_key`; sem segredo);
  `get_department_whatsapp_mode` foi superada por ela. O nome da conexão ligada, mesmo
  desconectada ou removida, vem de `get_department_whatsapp_connection_name`
  (`useDepartmentWhatsAppConnectionName`).
- **Lacuna real encontrada**: a RPC recusa com `{ok:false, error}` em **HTTP 200**
  (`not_authorized`, `invalid_mode`, `department_not_found`) e a tela
  (`DepartmentWhatsAppView`) descartava o resultado — o botão voltava ao normal e o
  admin acreditava ter gravado. Sem `onError`/`isError`, qualquer recusa era silenciosa.

## O que foi feito

| Arquivo | Mudança |
| --- | --- |
| `src/components/team-chat/department-management/DepartmentWhatsAppView.tsx` | `mutate` recebe retorno: sucesso → toast "WhatsApp do departamento salvo" e campos de chave/token limpos (o segredo nunca fica na tela); erro → toast destrutivo com o código da recusa **e** linha `role="alert"` com o motivo. |

## Evidência (local, 05/12/2026)

- `DepartmentWhatsAppView.retorno-de-erro.test.tsx` — 4/4: payload com modo + chave
  digitada + autor, recusa aparece em toast e em `role="alert"`, sucesso em toast,
  modo salvo continua renderizado no caminho feliz.
- Diretório `src/components/team-chat/department-management`: **13/13**.
- `tsc` limpo, `eslint` limpo no diretório.

## Critério de aceite

- [x] Salvar usa o contrato real (RPC) e o botão informa sucesso ou recusa
- [x] Integração de ponta a ponta (banco → hook → UI), sem regressão

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO
