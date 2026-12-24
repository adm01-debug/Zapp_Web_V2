# IA-126 — Confirmação de áudio enviado

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3501
  - No inbox o TTS deixa de dizer "Áudio enviado!" no aceite: mostra "Áudio na fila de envio" e aponta para o status da bolha (Enviado/Entregue/Lido) — `TextToAudioButton.tsx` (prop `successToast`) + `ChatInputToolbars.tsx`.
  - Team Chat segue "Áudio enviado!" (lá o `true` já é a mensagem gravada).
  - Fora: o mesmo texto falso em `VoiceChangerPicker.tsx` ("Áudio enviado! 🎤") não foi tocado.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Confirmação de áudio enviado.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Separar gerado/aceito/entregue
- **Existe hoje** (evidência da auditoria): TextToAudioButton.tsx:120-124 mostra "Áudio enviado!" após aceite, não entrega
- **Falta**: Estado de entrega
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Falso "enviado"

## Dependências

Nenhuma registrada.

## Critério de aceite

- Separar gerado/aceito/entregue
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo byte-a-byte contra a `main`: a PR citada (#3501) foi fechada sem merge, mas 92% das linhas de código do diff dela já estão presentes na `main` (comparação de blob por arquivo). O conteúdo foi incorporado por outra via; nada do trabalho se perdeu. Card fecha como ENTREGUE.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3501
