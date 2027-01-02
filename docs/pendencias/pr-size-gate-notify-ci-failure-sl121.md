# SL-121 — PR Size Gate + Notify CI Failure

- **Estado**: NÃO IMPLEMENTADO
- **Em andamento**: PR #3813 (trata deste item; conferir o estado antes de refazer)
- **Prioridade**: P2
- **Anexo**: 07 · **Seção**: 3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos

## Descrição e origem

PR Size Gate + Notify CI Failure.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Workflows dedicados + WhatsApp <2 min
- **Existe hoje** (evidência da auditoria): nenhum pr-size-gate/notify-ci-failure
- **Falta**: ~~Implementar~~ — PR size gate (label `size/XL` advisory em PRs >800 linhas) implementado em `.github/workflows/pr-size-gate.yml` (reverificado 10/12/2026, PR nova). Resta só a fração "Notify CI failure via WhatsApp": já existe substituto funcional hoje (`.github/workflows/notifica-falha-main.yml` abre issue no GitHub em falha na main), e o upgrade para WhatsApp é especificamente o item E90 (`docs/pendencias/notificar-falha-da-main-por-whatsapp-e90.md`), que já está BLOQUEADO aguardando decisão do dono (destino N8N vs Evolution GO, secret `CI_ALERT_WHATSAPP_JID`).
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Falhas na main sem aviso

## Dependências

E90

## Critério de aceite

- Workflows dedicados + WhatsApp <2 min
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Histórico

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3813 --> - **Estado**: PARCIAL (reverificado 10/12/2026 — PR size gate implementado nesta data; WhatsApp depende do dono)
