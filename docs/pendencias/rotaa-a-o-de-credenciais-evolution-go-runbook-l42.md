# L-42 — Rotação de credenciais Evolution GO + runbook

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026)
- **Prioridade**: P2
- **Anexo**: 08 · **Seção**: 3.8 Segurança, LGPD e IA

## Descrição e origem

Rotação de credenciais Evolution GO + runbook.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.8 Segurança, LGPD e IA).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Issue #380
- **Existe hoje** (evidência da auditoria): Restart da VPS documentado (docs/runbooks/deploy.md:123-124); nenhum procedimento de rotação de EVOLUTION_API_KEY/EVOLUTION_INSTANCE_TOKEN
- **Falta**: ~~runbook + agenda~~ — docs/runbooks/evolution-go.md criado (issue #380): rotação de EVOLUTION_API_KEY (cadência trimestral, procedimento sem dual-key) + checklist de restart dos containers da VPS Hostinger. Cross-referenciado em docs/agentes/evolution-go.md e no checklist semestral de docs/runbooks/secret-rotation.md. A ROTAÇÃO EM SI (trocar o valor em produção) segue decisão do dono (item-gêmeo SEC-ROT, Classe D) — este item cobria só documentar o procedimento/cadência.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

functions, integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Chave vazada = WhatsApp da empresa exposto

## Dependências

Joaquim

## Critério de aceite

- Issue #380
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026)
