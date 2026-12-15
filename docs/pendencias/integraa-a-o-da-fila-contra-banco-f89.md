# F89 — Integração da fila contra banco

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.19 Multiplix — plano de finalização (F01–F100)

## Descrição e origem

Integração da fila contra banco.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.19 Multiplix — plano de finalização (F01–F100)).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`PARCIAL`) vinha da auditoria de
12/10/2026 e **não foi reverificado desde então**. A entrega foi feita depois, por outra
sessão, e o documento ficou para trás.

- **Lacuna que o documento declarava**: Cenário com blocos reais
- **Prova de hoje**: scripts/db-audit/multiplix-delivery-leases.test.sh:848 abre a seção '══ F89 (Bloco J) · CONFIRMA → DRENA → RECONCILIA contra o banco de teste' em Postgres descartável, com blocos reais inseridos em public.multiplix_blocks (:344-346) e as migrations carregadas do repo (F51 confirm, F55/F56 ordem por bloco :324, F89/TL-048 cast do enum :331). Asserções: :908-922 confirm materializa 4 itens (2 aptos x 2 blocos) e é idempotente no 2º clique; :949-951 drenagem com fila aberta não conclui; :976-997 fila inteira terminal conclui o disparo; e os casos de parcial/ACK descritos em :11-18.

Conferido por reverificação com refutação adversarial: a afirmação "já está pronto" foi
submetida a duas lentes independentes (ligação ponta a ponta e cobertura do escopo) e
**nenhuma conseguiu derrubá-la**. Um item cujo componente existisse sem estar ligado, ou
cuja entrega cobrisse só parte do critério de aceite, teria voltado para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Confirmar→drenar→concluir
- **Existe hoje** (evidência da auditoria): multiplix-delivery-leases.test.sh
- **Falta**: Cenário com blocos reais
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Defeito MX01 passou despercebido

## Dependências

MX01

## Critério de aceite

- Confirmar→drenar→concluir
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).