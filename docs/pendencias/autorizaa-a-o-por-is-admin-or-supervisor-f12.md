# F12 — Autorização por is_admin_or_supervisor

- **Estado**: ✅ IMPLEMENTADO (14/12/2026)
- **Prioridade**: P2
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação

## Descrição e origem

Autorização por is_admin_or_supervisor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).

## Situação

Parte entregue; o restante é uma troca pequena, já planejada. O detalhe e o acompanhamento ficam com a coordenação, fora do repositório.

## Critério de aceite

- Toda autorização do módulo passa por `public.is_admin_or_supervisor()`.
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
