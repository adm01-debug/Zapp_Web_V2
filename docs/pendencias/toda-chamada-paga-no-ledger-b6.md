# B6 — Toda chamada paga no ledger

- **Estado**: ✅ ENTREGUE (conferido em 04/12/2026)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.2 Registro de achados IA-003 / lacunas IA-004 (residuais)

## Descrição e origem

Toda chamada paga no ledger.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.2 Registro de achados IA-003 / lacunas IA-004 (residuais)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Ledger em todas as funções
- **Existe hoje** (evidência da auditoria): elevenlabs- agora registram; voice-changer não (voice-changer/index.ts sem logAiUsage)
- **Falta**: Ledger no voice-changer + teste que obrigue
- **Verificação byte-a-byte**: feita em 04/12/2026 — ver veredicto abaixo.

## Camadas afetadas

functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Custo de troca de voz invisível

## Dependências

Nenhuma registrada.

## Critério de aceite

- Ledger em todas as funções
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Veredicto — conferido no código em 04/12/2026: ✅ JÁ ENTREGUE

O `voice-changer` registra o consumo, e há teste que **obriga** — não depende de ninguém lembrar.

- `supabase/functions/voice-changer/index.ts:12` importa `logAiUsageDetached` e `:175` grava no ledger.
- `supabase/functions/_shared/__tests__/consumo-pago-no-ledger.test.ts` trava o inventário: toda `elevenlabs-*` que chama o provedor pago, `voice-agent` e as `classify-*` têm de registrar; a lista de dívida declarada (`PENDENTES_DECLARADAS`, linha 60) está **vazia**, e o inventário é fechado — função nova sem registro quebra o teste.
- Rodado: **4/4 verdes**.

**Estado real**: ✅ ENTREGUE.

