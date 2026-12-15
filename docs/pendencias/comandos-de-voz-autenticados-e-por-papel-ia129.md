# IA-129 — Comandos de voz autenticados e por papel

- **Estado**: PARCIAL
- **Prioridade**: P2
- **Anexo**: 03 · **Seção**: 3.3 Voz / ElevenLabs (fronteira com a área IA — dono principal: IA)

## Descrição e origem

Comandos de voz autenticados e por papel.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.3 Voz / ElevenLabs (fronteira com a área IA — dono principal: IA)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Sessão + permissão + confirmação
- **Existe hoje** (evidência da auditoria): voice-copilot-action/index.ts:100-133 checa visibilidade e papel para atribuir
- **Falta**: Confirmação contextual de efeitos (reverificado 10/12/2026 — o prompt/schema de tools do agente ElevenLabs que decide SE/QUANDO pedir confirmação por voz é configurado no painel deles, fora deste repo; sem o time de IA coordenar essa mudança no schema da tool, um parâmetro `confirmed` aqui não teria efeito real ou quebraria o fluxo em produção. `assign_conversation`/`create_note` em `voice-copilot-action/index.ts` já checam visibilidade/papel mas gravam sem passo de confirmação. Dono principal desta fronteira: área IA, fora deste repo.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

RLS/permissões, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Sessão + permissão + confirmação
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).