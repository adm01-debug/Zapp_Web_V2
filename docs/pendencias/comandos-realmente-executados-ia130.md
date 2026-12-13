# IA-130 — Comandos realmente executados

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 12/12/2026)
- **Prioridade**: P3
- **Anexo**: 03 · **Seção**: 3.3 Voz / ElevenLabs (fronteira com a área IA — dono principal: IA)

## Descrição e origem

Comandos realmente executados.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.3 Voz / ElevenLabs (fronteira com a área IA — dono principal: IA)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Mudança observável, não só toast
- **Existe hoje** (evidência da auditoria): src/components/layout/VoiceActionBridge.tsx + src/hooks/voice/voiceActionPlan.ts (navega)
- **Falta**: ~~Buscar/filtrar/ordenar ligados ao estado~~ — fechado 12/12/2026: busca/filtro/limpar mudam a query string que as views leem; ordenação é declarada indisponível (nenhuma lista ordena por URL) em vez de só mostrar toast.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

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

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
