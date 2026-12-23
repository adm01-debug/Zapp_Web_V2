# IA-130 — Comandos realmente executados

- **Estado**: ENTREGUE (12/12/2026, reverificado)
- **Prioridade**: P3
- **Anexo**: 03 · **Seção**: 3.3 Voz / ElevenLabs (fronteira com a área IA — dono principal: IA)

## Descrição e origem

Comandos realmente executados.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.3 Voz / ElevenLabs (fronteira com a área IA — dono principal: IA)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Mudança observável, não só toast
- **Existe hoje**: `src/hooks/voice/voiceActionPlan.ts` (consumido por `src/components/layout/VoiceActionBridge.tsx`) devolve parâmetros que a tela realmente consome — `search` manda `q` para a inbox (:60-75, com o comentário de que a tela de contatos não lê `q` e por isso não é usada), `filter` traduz status/não lidas/tipo em `params` e separa `applied` de `ignored` (:77-129), `clear` remove os filtros ativos contando quantos saíram (:131-145).
- **Sort**: declarado indisponível de forma honesta (:118-123) — nenhuma lista lê parâmetro de ordenação pela URL, então o comando não anuncia o que não faz. Não é pendência de UI, é ausência de contrato de URL; quando existir, o mesmo switch passa a usá-lo.
- **Falta**: ~~Buscar/filtrar/ordenar ligados ao estado~~ — fechado 12/12/2026: busca/filtro/limpar mudam a query string que as views leem; ordenação é declarada indisponível (nenhuma lista ordena por URL) em vez de só mostrar toast.
- **Verificação byte-a-byte**: feita em 12/12/2026 — busca e filtro por voz mudam o estado real da inbox; nada pendente para o critério de aceite do item.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Mudança observável, não só toast
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Reverificação 12/12/2026

**IMPLEMENTADO** — `planVoiceAction` (`src/hooks/voice/voiceActionPlan.ts`) transforma `search` em `?q=`, `filter` em `?status/?tags/?agent/?from/?to/?type` (só os que a inbox consome) e `clear` na remoção desses params; `useVoiceAgent` grava na URL real (`setSearchParams`) antes de navegar. Quando a view não lê o parâmetro, o plano devolve `applied: false` com aviso, em vez de anunciar sucesso. `sort` é declarado indisponível de forma honesta (nenhuma lista ordena por URL). Cobertura: `src/hooks/voice/__tests__/voiceActionPlan.test.ts`.

## Histórico

- **12/12/2026** — Fechado ENTREGUE; sort registrado como fora de escopo por falta de contrato de URL.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 12/12/2026)
<!-- origem 3844 --> - **Existe hoje** (evidência da auditoria): src/components/layout/VoiceActionBridge.tsx + src/hooks/voice/voiceActionPlan.ts (navega)
<!-- origem 3844 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3977 --> - **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 12/12/2026)
<!-- origem 3977 --> ## Conferencia de 13/12/2026
<!-- origem 3977 --> Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
<!-- origem 3963 --> - **Estado**: IMPLEMENTADO (reverificado 12/12/2026)
<!-- origem 3963 --> - **Existe hoje** (evidência da auditoria): src/components/layout/VoiceActionBridge.tsx + src/hooks/voice/voiceActionPlan.ts (navega)
<!-- origem 3963 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 4034 --> - **Estado**: ENTREGUE (12/12/2026)
<!-- origem 4034 --> - **Existe hoje**: `src/hooks/voice/voiceActionPlan.ts` devolve parâmetros que a tela realmente consome — `search` manda `q` para a inbox (:60-75, com o comentário de que a tela de contatos não lê `q` e por isso não é usada), `filter` traduz status/não lidas/tipo em `params` e separa `applied` de `ignored` (:77-129), `clear` remove os filtros ativos contando quantos saíram (:131-145).
<!-- origem 4062 --> **IMPLEMENTADO** — `planVoiceAction` (`src/hooks/voice/voiceActionPlan.ts`) transforma `search` em `éq=`, `filter` em `éstatus/étags/éagent/éfrom/éto/étype` (só os que a inbox consome) e `clear` na remoção desses params; `useVoiceAgent` grava na URL real (`setSearchParams`) antes de navegar. Quando a view não lê o parâmetro, o plano devolve `applied: false` com aviso, em vez de anunciar sucesso. `sort` é declarado indisponível de forma honesta (nenhuma lista ordena por URL). Cobertura: `src/hooks/voice/__tests__/voiceActionPlan.test.ts`.
