# LGPD-3 — DPO, RIPD, registro de atividades

- **Estado**: BLOQUEADO (12/12/2026 — decisão do dono)
- **Prioridade**: P1
- **Anexo**: 07 · **Seção**: 3.8 LGPD, backup, observabilidade e segurança operacional

## Descrição e origem

DPO, RIPD, registro de atividades.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.8 LGPD, backup, observabilidade e segurança operacional).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Processos e docs
- **Existe hoje** (evidência da auditoria): LGPD-RETENTION-POLICY.md:350 DPO "[A definir]"; checklist 0/14 com Status "Aprovado"
- **Falta**: Nomear DPO, RIPD
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, RLS/permissões

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Exigência legal sem responsável

## Dependências

dono

## Critério de aceite

- Processos e docs
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Reverificação 12/12/2026

Item documental e jurídico: nomear DPO, escrever RIPD e registro de atividades (art. 37 LGPD). `docs/LGPD-RETENTION-POLICY.md:350` ainda traz DPO "[A definir]".

**Falta**: o dono indicar quem é o DPO. Sem esse nome não há como fechar RIPD nem registro de atividades.

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: BLOQUEADO (12/12/2026 — decisão do dono)
## Reverificação 12/12/2026
Item documental e jurídico: nomear DPO, escrever RIPD e registro de atividades (art. 37 LGPD). `docs/LGPD-RETENTION-POLICY.md:350` ainda traz DPO "[A definir]".
**Falta**: o dono indicar quem é o DPO. Sem esse nome não há como fechar RIPD nem registro de atividades.
