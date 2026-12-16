# GO-01 — Integrações por instância (Typebot, OpenAI, Dify, Flowise, Chatwoot, EvolutionBot)

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO
- **Prioridade**: P1
- **Anexo**: 05 · **Seção**: 3.8 Evolution GO — recursos da v2 sem equivalente na GO e botões que quebram

## Descrição e origem

Integrações por instância (Typebot, OpenAI, Dify, Flowise, Chatwoot, EvolutionBot).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.8 Evolution GO — recursos da v2 sem equivalente na GO e botões que quebram).

## Veredicto

O item como descrito **já não existe no código** e o restante do problema estava em outra
tela. Duas conclusões, cada uma com evidência:

1. **O `IntegrationsPanel` (6 abas) foi removido de propósito pela E43 (SL-075).**
   `src/components/connections/IntegrationsPanel.tsx` não existe mais; o menu
   "Integrações (IA/Bots)" do `ConnectionCard` foi retirado e o teste
   `ConnectionCard.sem-integracoes.test.tsx` **exige** que o item não apareça. O item da
   auditoria (`ConnectionCard.tsx:150`) apontava para um menu que nenhum provedor —
   v2 ou GO — consegue executar: `/typebot/`, `/openai/`, `/dify/`, `/flowise/`,
   `/chatwoot/`, `/evolutionBot/` não têm rota na Edge. Recolocar o painel seria regressão:
   voltaria a oferecer botões que quebram.
2. **O que ainda estava quebrado de fato era a aba "Config" do diálogo de configurações da
   instância.** Na Evolution GO a Edge responde `notSupported` para `get-settings`/`set-settings`
   (`supabase/functions/evolution-api/index.ts:1379-1383`, `goActionNotSupported`), e o
   `InstanceSettingsDialog` tratava a recusa como **falha de conexão**: mostrava
   "não foi possível carregar as configurações, verifique a conexão" + "Tentar de novo".
   O operador tentava de novo para sempre num recurso que o provedor não tem.

## O que foi feito

| Camada | Arquivo | Mudança |
| --- | --- | --- |
| Hook | `src/hooks/evolution/useUnsupportedActions.ts` | `get-settings` entrou na lista de ações que a GO não tem (mesmo mecanismo de `set-presence`, `send-template`, `toggle-ephemeral`, `invite-info`). |
| Diálogo | `src/components/connections/InstanceSettingsDialog.tsx` | `loadSettings` reconhece `err.notSupported` (o core já lança com essa marca): **não** vira erro de conexão, marca a ação e o componente re-renderiza. |
| Aba | `InstanceSettingsDialog.tsx` | Aba "Config" some do `TabsList` depois do primeiro `notSupported`; se o conteúdo ainda estiver montado, mostra a nota "Este provedor de WhatsApp não expõe as configurações da instância" em vez de formulário vazio. |
| Preservado | `InstanceSettingsDialog.tsx` | Falha real (timeout, 5xx, rede) continua mostrando o erro com "Tentar de novo" — nada foi afrouxado. |

O mesmo `markUnsupported` já é usado pela aba "Presença" (E43), então a decisão é
consistente entre as abas e o estado sobrevive a recarregar o diálogo dentro da aba do
navegador (sessionStorage).

## Evidência

- `src/components/connections/__tests__/InstanceSettingsDialog.config-go.test.tsx` (novo) — 2/2:
  `notSupported` não vira erro de conexão, a aba Config some e Perfil/Privacidade continuam;
  erro real mantém a aba e o botão "Tentar de novo".
- Suíte `src/components/connections/__tests__/InstanceSettingsDialog*`: **4 arquivos, 22 passed** (1 todo).
- `npx tsc -b --noEmit` limpo; `eslint` limpo nos 3 arquivos tocados.

## Por que o painel de integrações não volta

Recriar o `IntegrationsPanel` reintroduziria exatamente o problema que a E43 fechou:
6 abas de configuração para rotas que a Edge recusa em **todos** os provedores em uso. Se
algum dia a GO (ou a v2) expuser essas rotas, o painel volta em item próprio, com rota
real na Edge e teste de contrato — não por restauração.

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO
