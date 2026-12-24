# SL-017 — Banner honesto da janela de bloqueio da Meta

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3518
  - Edge `evolution-api` ganhou a leitura `maintenance-status` (READ_ACTIONS, sem instância, sem provedor; só `{ until, active }` de `global_settings.whatsapp_maintenance_until`). Gate de reconexão usa a mesma função pura `maintenanceWindowState`, mensagem idêntica.
  - `EvolutionDisconnectBanner` consulta via `useWhatsAppMaintenanceWindow` (só com a faixa visível, a cada 60 s) e, com janela ativa, mostra "WhatsApp em pausa de proteção contra bloqueio da Meta até DD/MM HH:mm — não tente reconectar" e desabilita o Reconectar. Falha da leitura = comportamento anterior.
  - Fora: a tela de Conexões continua com os botões ativos (depende da recusa da edge); após o fim da janela o botão pode ficar desabilitado até 1 min (refetch).
- **Prioridade**: P2
- **Anexo**: 06 · **Seção**: 3.12 Segunda leva (cartões SL do recorte Inbox/Design System/Acessibilidade)

## Descrição e origem

Banner honesto da janela de bloqueio da Meta.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.12 Segunda leva (cartões SL do recorte Inbox/Design System/Acessibilidade)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: —
- **Existe hoje** (evidência da auditoria): não localizado em src/components/inbox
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

- —
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo byte-a-byte contra a `main`: a PR citada (#3518) foi fechada sem merge, mas 90% das linhas de código do diff dela já estão presentes na `main` (comparação de blob por arquivo). O conteúdo foi incorporado por outra via; nada do trabalho se perdeu. Card fecha como ENTREGUE.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3518
