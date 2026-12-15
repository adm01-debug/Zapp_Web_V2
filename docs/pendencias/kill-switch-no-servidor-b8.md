# B8 — Kill switch no servidor

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.2 Registro de achados IA-003 / lacunas IA-004 (residuais)

## Descrição e origem

Kill switch no servidor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.2 Registro de achados IA-003 / lacunas IA-004 (residuais)).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`PARCIAL`) vinha da auditoria de
12/10/2026 e **não foi reverificado desde então**. A entrega foi feita depois, por outra
sessão, e o documento ficou para trás.

- **Lacuna que o documento declarava**: — (critério: Flags lidas no servidor)
- **Prova de hoje**: supabase/functions/_shared/ai-feature-flags.ts:1-2 ("Kill switch por CAPACIDADE de IA lido no SERVIDOR (IA-009; achado B8 da IA-003)") e :148 lê feature_flags com service role; aplicado em _shared/ai-guards.ts:198 e _shared/ai-auth.ts:98, mais 10 edges de voz (elevenlabs-tts/index.ts:26, elevenlabs-dialogue/index.ts:53, elevenlabs-sts/index.ts:55, voice-changer/index.ts:69, copilot-live/index.ts:65) e ai-proxy/index.ts:745; UI ligada em src/components/admin/AdminView.tsx:28 e :511 (<AiKillSwitchTab users={users} />); banco: public.feature_flags com 30 linhas (SELECT count no projeto tnnnlkbymytvtqngbbqh).

Conferido por reverificação com refutação adversarial: a afirmação "já está pronto" foi
submetida a duas lentes independentes (ligação ponta a ponta e cobertura do escopo) e
**nenhuma conseguiu derrubá-la**. Um item cujo componente existisse sem estar ligado, ou
cuja entrega cobrisse só parte do critério de aceite, teria voltado para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Flags lidas no servidor
- **Existe hoje** (evidência da auditoria): Ver IA-009
- **Falta**: —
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

- Flags lidas no servidor
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).