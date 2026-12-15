# FID-53 — 18/22 checks funcionais por clique

- **Estado**: PARCIAL
- **Prioridade**: P2
- **Anexo**: 06 · **Seção**: 3.8 Inbox 360, Fidelidade Carvão, Coluna/Header

## Descrição e origem

18/22 checks funcionais por clique.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.8 Inbox 360, Fidelidade Carvão, Coluna/Header).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: E2E
- **Existe hoje** (evidência da auditoria): verificados "por leitura de código"
- **Falta**: E2E (reverificado 10/12/2026 — gap real confirmado (nenhum spec E2E clica nas 8 abas do painel de conversa nem nos 22 comportamentos da Fidelidade Carvão) — não é diff de 1-3 arquivos: exige bootstrap do ambiente E2E isolado (até 60min) e ~20-40 asserções novas cobrindo 7+ áreas funcionais. Decisão do dono: priorizar como frente única de QA E2E logado da Inbox (junto com os itens-irmãos 360-51/Fid-52/54/55) em vez de uma sessão isolada para só este item P2. Duplicata de 360-54/SL-077.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

idem

## Critério de aceite

- E2E
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).