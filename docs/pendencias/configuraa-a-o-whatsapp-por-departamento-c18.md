# C-18 — Configuração WhatsApp por departamento

- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 5. Achados fora dos planos (varredura de código)

## Descrição e origem

Configuração WhatsApp por departamento.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (5. Achados fora dos planos (varredura de código)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: —
- **Existe hoje** (evidência da auditoria): get/set_department_whatsapp_config, get_department_whatsapp_api_key, get_department_whatsapp_credentials sem consumidor; front só lê get_department_whatsapp_mode (useDepartmentManagement.ts)
- **Falta**: nada de tela. Segredo = infra de edge (`get_department_whatsapp_credentials`/`_api_key`, service_role-only, sem consumidor até existir envio por departamento; ver `docs/agentes/evolution-go.md`). UI = `DepartmentWhatsAppView` (conexão + `get_department_whatsapp_connection_name`). Pendente de decisão de produto: roteamento de envio pelo `whatsapp_instance_id` do departamento.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

functions, integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Departamento não configura número próprio

## Dependências

Nenhuma registrada.

## Critério de aceite

- —
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Verificacao (13/12/2026)

O hook `src/hooks/team-chat/useDepartmentManagement.ts` consome as tres RPCs de configuracao por departamento:

- `:122` `get_department_whatsapp_config` (leitura de modo + instance_id + has_api_key)
- `:152` `get_department_whatsapp_connection_name` (nome da conexao exibido na tela)
- `:286` `set_department_whatsapp_config` (gravacao de modo, api_key e instance_id)

A tela que usa os tres e `src/components/team-chat/department-management/DepartmentWhatsAppView.tsx` (estados de erro cobertos por `__tests__/DepartmentWhatsAppView.retorno-de-erro.test.tsx`).

As RPCs de segredo (`get_department_whatsapp_credentials`, `get_department_whatsapp_api_key`) sao `service_role`-only e ficaram sem consumidor de proposito: a tela passou a usar `get_department_whatsapp_config` (que ja devolve `has_api_key` sem expor o segredo). O proprio teste `__tests__/useDepartmentWhatsAppCredentials.contrato-rpc.test.tsx` documenta essa troca. Edge-only sem chamador e o desenho correto, nao pendencia.

Nada mais a fazer no escopo do card. Roteamento de envio pelo `whatsapp_instance_id` do departamento continua dependendo de `docs/agentes/evolution-go.md` (infra), nao desta tela.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3963 --> - **Estado**: PARCIAL
