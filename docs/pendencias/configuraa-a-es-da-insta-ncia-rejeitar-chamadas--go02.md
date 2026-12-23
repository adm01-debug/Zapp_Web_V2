# GO-02 — Configurações da instância (rejeitar chamadas, sempre online, ler mensagens, ignorar grupos, sincronizar histórico completo)

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO
- **Prioridade**: P1
- **Anexo**: 05 · **Seção**: 3.8 Evolution GO — recursos da v2 sem equivalente na GO e botões que quebram

## Descrição e origem

Configurações da instância (rejeitar chamadas, sempre online, ler mensagens, ignorar grupos, sincronizar histórico completo).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.8 Evolution GO — recursos da v2 sem equivalente na GO e botões que quebram).

## Veredicto

O defeito do item é o mesmo do GO-01 do outro lado do diálogo: **a tela de Configurações
oferecia sete interruptores que a Evolution GO não sabe gravar** e, quando a Edge respondia
`notSupported`, o operador via erro de conexão em vez da verdade.

## O que foi feito

| Camada | Arquivo | Mudança |
| --- | --- | --- |
| Edge | `supabase/functions/evolution-api/index.ts:1375-1384` | `get-settings`/`set-settings` respondem `goActionNotSupported` quando o provedor é GO (já estava: contrato explícito, HTTP 200 com `notSupported:true`). |
| Leitura | `InstanceSettingsDialog.tsx` (`loadSettings`) | `err.notSupported` marca a ação e **não** vira "verifique a conexão"; a aba Config some. |
| Aba | `InstanceSettingsDialog.tsx` | `useIsUnsupported('get-settings')` esconde o gatilho da aba; se o conteúdo estiver montado, mostra a nota "Este provedor de WhatsApp não expõe as configurações da instância". |
| Preservado | `InstanceSettingsDialog.tsx` | Na v2 (provedor que tem a rota) nada muda: `get-settings`/`set-settings` continuam indo para `/settings/find|set`, `camposIndisponiveis` continua marcando só o campo que a Edge não devolveu, e erro real mantém "Tentar de novo". |
| Preservado | — | O GO **continua** oferecendo o que ele faz de verdade: as abas Perfil (nome, recado, foto) e Privacidade, que têm rota própria. |

## Evidência

- `src/components/connections/__tests__/InstanceSettingsDialog.config-go.test.tsx` — 2/2 (notSupported
  some com a aba Config e não vira erro; falha real mantém a aba e o botão "Tentar de novo").
- Suíte `src/components/connections/__tests__/InstanceSettingsDialog*`: **22 passed** (1 todo).
- `npx tsc -b --noEmit` e `eslint` limpos nos arquivos tocados.
- Contrato da Edge coberto em `supabase/functions/evolution-api/index.test.ts` (`goActionNotSupported`
  para `get-settings`/`set-settings`); suíte Edge local: **2958 passed, 0 failed**.

## Por que os interruptores não aparecem como "desligados"

Um interruptor desligado que o provedor ignora é pior que a ausência do interruptor: o operador
acha que desligou "Sempre online" e a conta continua online. A aba some inteira — a lista de
configurações só existe onde o `set-settings` funciona.

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO
