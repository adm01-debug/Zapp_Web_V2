# IA-074 — Conferir promessas antes de sugerir

- **Estado**: PARCIAL (reverificado 12/12/2026)
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Conferir promessas antes de sugerir.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Checar estoque/entrega/desconto
- **Existe hoje** (evidência da auditoria): Nada
- **Falta**: Verificador contra fontes
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Sugestão promete o que a empresa não confirmou

## Dependências

IA-081

## Critério de aceite

- Checar estoque/entrega/desconto
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Reverificação 12/12/2026

A importação de promessas foi entregue por outra rodada (IA-093):

- `src/components/inbox/contact-details/ImportarPromessasBanner.tsx` — banner que oferece a importação ao atendente.
- `src/hooks/crm/useSincronizarPromessas.ts:26` → RPC `sincronizar_promessas_da_memoria`; cada item vira `contact_notes` de categoria `promise`, e a promessa de origem humana nasce `confirmada` enquanto a de IA nasce sem confirmação (`:6-7`).
- Migration `supabase/migrations/20261209031600_ia093_sincronizar_promessas_para_atendente.sql`.

**Falta (escopo real)**: o verificador que confere estoque, prazo e desconto no catálogo *antes* de a IA sugerir a promessa. Hoje a promessa de IA entra no registro sem confirmação e o humano confirma — o que já impede promessa de IA virar fato consumado, mas não impede a sugestão em si.

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: PARCIAL (reverificado 12/12/2026)
## Reverificação 12/12/2026
A importação de promessas foi entregue por outra rodada (IA-093):
- `src/components/inbox/contact-details/ImportarPromessasBanner.tsx` — banner que oferece a importação ao atendente.
- `src/hooks/crm/useSincronizarPromessas.ts:26` → RPC `sincronizar_promessas_da_memoria`; cada item vira `contact_notes` de categoria `promise`, e a promessa de origem humana nasce `confirmada` enquanto a de IA nasce sem confirmação (`:6-7`).
- Migration `supabase/migrations/20261209031600_ia093_sincronizar_promessas_para_atendente.sql`.
**Falta (escopo real)**: o verificador que confere estoque, prazo e desconto no catálogo *antes* de a IA sugerir a promessa. Hoje a promessa de IA entra no registro sem confirmação e o humano confirma — o que já impede promessa de IA virar fato consumado, mas não impede a sugestão em si.
