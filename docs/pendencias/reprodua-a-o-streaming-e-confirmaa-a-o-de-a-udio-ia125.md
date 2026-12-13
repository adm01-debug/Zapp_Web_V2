# IA-125 — Reprodução/streaming e confirmação de áudio enviado

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 03 · **Seção**: 3.3 Voz / ElevenLabs (fronteira com a área IA — dono principal: IA)

## Descrição e origem

Reprodução/streaming e confirmação de áudio enviado.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.3 Voz / ElevenLabs (fronteira com a área IA — dono principal: IA)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Estados separados gerado/prévia/enviado
- **Existe hoje** (evidência da auditoria): Testes novos VoiceChangerPicker.preview-send.test.tsx, playTtsAudio.ts alterado (#1900)
- **Falta**: ~~Fechar aceite do bloco~~ — VoiceChangerPicker.tsx já separa gerado/prévia/enviado (regressão #350, upload vai para bucket privado) e playTtsAudio.ts faz streaming em chunks com prefetch/interrupção (#341)/fallback. Código já existia antes da auditoria (PR #1900). Testes: 17/17 passaram. Duplicata de 126.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Estados separados gerado/prévia/enviado
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
