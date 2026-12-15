# IA-123 — Transcrição revisável (original + correção)

- **Estado**: NÃO IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 03 · **Seção**: 3.3 Voz / ElevenLabs (fronteira com a área IA — dono principal: IA)

## Descrição e origem

Transcrição revisável (original + correção).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.3 Voz / ElevenLabs (fronteira com a área IA — dono principal: IA)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Versão original preservada
- **Existe hoje** (evidência da auditoria): Nenhuma tabela/coluna de correção (grep vazio)
- **Falta**: Modelo de dados + UI (reverificado 10/12/2026 — confirmado NÃO IMPLEMENTADO: messages só tem transcription/transcription_status/transcribed_at, nenhuma coluna/tabela de versão original ou correção; nenhuma UI de edição. Item-gêmeo sob o mesmo ID IA-123 (transcria-a-o-revisa-vel-ia123.md) pede escopo DIFERENTE e mais amplo (original+correções+timestamps) — decisão do dono sobre modelo de dados (histórico versionado?), permissão (quem corrige?) e UX (visível ao contato no WhatsApp ou só interno?), com risco explícito de perda de dado se mal desenhado.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Correção humana apaga o original

## Dependências

Nenhuma registrada.

## Critério de aceite

- Versão original preservada
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Falta**: Modelo de dados + UI (reverificado 10/12/2026 — confirmado NÃO IMPLEMENTADO: messages só tem transcription/transcription_status/transcribed_at, nenhuma coluna/tabela de versão original ou correção; nenhuma UI de edição. Item-gêmeo sob o mesmo ID IA-123 (transcria-a-o-revisa-vel-ia123.md) pede escopo DIFERENTE e mais amplo (original+correções+timestamps) — decisão do dono sobre modelo de dados (histórico versionadoé), permissão (quem corrigeé) e UX (visível ao contato no WhatsApp ou só internoé), com risco explícito de perda de dado se mal desenhado.)  <!-- r4062 -->
