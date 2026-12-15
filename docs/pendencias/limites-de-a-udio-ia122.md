# IA-122 — Limites de áudio

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Limites de áudio.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: MIME, tamanho, duração
- **Existe hoje** (evidência da auditoria): 5 MiB inline (_shared/ai-audio-input.ts:38), 25 MiB STT
- **Falta**: ~~Duração/canais~~ — `ai-audio-metadata.ts` lê duração/canais/taxa direto dos bytes (WAV/MP3); `ai-audio-input.ts` recusa `AUDIO_TOO_LONG` (>10min) e `AUDIO_FORMAT_UNSUPPORTED` (>2 canais) antes de pagar o provedor. 9/9 testes passando (`ai-audio-metadata.test.ts`, rodado nesta sessão).
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Áudio abusivo consome provedor

## Dependências

Nenhuma registrada.

## Critério de aceite

- MIME, tamanho, duração
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
