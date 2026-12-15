# MIG-16 — Hardening de SSH e firewall da VPS Hostinger (fechar 32771/48592)

- **Estado**: PARCIAL
- **Prioridade**: P2
- **Anexo**: 05 · **Seção**: 3.9 Migração fresh install (docs/migration) e handoffs antigos

## Descrição e origem

Hardening de SSH e firewall da VPS Hostinger (fechar 32771/48592).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.9 Migração fresh install (docs/migration) e handoffs antigos).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Gate
- **Existe hoje** (evidência da auditoria): —
- **Falta**: Conferência na VPS (reverificado 10/12/2026 — 100% infraestrutura da VPS Hostinger (SSH/firewall, fechar portas 32771/48592) — não há MCP HOSTINGER disponível nesta sessão para conferir ou corrigir, e seria ação destrutiva em infra de produção (hospeda a Evolution GO) sem o dono. Reauditoria de 05/12/2026 confirma o mesmo bloqueio.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Superfície de ataque da GO

## Dependências

Joaquim

## Critério de aceite

- Gate
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).