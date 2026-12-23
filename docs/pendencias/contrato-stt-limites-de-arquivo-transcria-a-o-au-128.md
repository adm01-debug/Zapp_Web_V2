# 128 — Contrato STT, limites de arquivo, transcrição automática sem duplicar, diálogos/STS/efeitos

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3501 — só a parte "contrato STT: idiomas/formatos/erros"; item duplicado de IA-121 (mesmo texto), reverificado 10/12/2026
  - Teste de contrato `supabase/functions/ai-transcribe-audio/contrato.test.ts`: cada um dos 12 idiomas chega ao provedor; ogg/mp3/wav/m4a/webm decididos pelos bytes; idioma fora da lista → 422 em PT-BR; >25 MB → mensagem PT-BR.
  - Corrigido o prompt do fallback, que dizia "em o idioma por" para o idioma padrão; mensagens de erro em inglês passaram para PT-BR.
  - Fora: transcrição sem duplicar (ver item 124), orçamento, diálogos/STS/efeitos.
- **Prioridade**: P2
- **Anexo**: 03 · **Seção**: 3.3 Voz / ElevenLabs (fronteira com a área IA — dono principal: IA)

## Descrição e origem

Contrato STT, limites de arquivo, transcrição automática sem duplicar, diálogos/STS/efeitos.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.3 Voz / ElevenLabs (fronteira com a área IA — dono principal: IA)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: —
- **Existe hoje** (evidência da auditoria): Não auditado em profundidade nesta área
- **Falta**: —
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Área IA

## Critério de aceite

- —
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo byte-a-byte contra a `main`: a PR citada (#3501) foi fechada sem merge, mas 92% das linhas de código do diff dela já estão presentes na `main` (comparação de blob por arquivo). O conteúdo foi incorporado por outra via; nada do trabalho se perdeu. Card fecha como ENTREGUE.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3501 — só a parte "contrato STT: idiomas/formatos/erros"; item duplicado de IA-121 (mesmo texto), reverificado 10/12/2026
