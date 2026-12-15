# A11Y-06 — Barras de progresso sem nome

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.8 Resíduos/débitos do Dashboard e auditoria A11Y

## Descrição e origem

Barras de progresso sem nome.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.8 Resíduos/débitos do Dashboard e auditoria A11Y).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`NÃO IMPLEMENTADO`) vinha da auditoria de 12/10/2026 e **não foi
reverificado desde então**. A entrega foi feita depois, por outra sessão, e o documento
ficou para trás.

- **Lacuna que o documento declarava**: — (progress.tsx sem aria-label)
- **Prova de hoje**: /home/user/Zapp_Web_V2/src/components/ui/progress.tsx:18-20 define nome acessível padrão (`const accessibleName = props['aria-label'] || props['aria-labelledby'] ? {} : { 'aria-label': 'Progresso' }`) aplicado em :27 antes do spread de props; teste cobre o comportamento em /home/user/Zapp_Web_V2/src/components/ui/__tests__/progress.test.tsx:7-8 (`render(<Progress value={50} />)` → `screen.getByRole('progressbar', { name: 'Progresso' })`) e :26-28 para o caso indeterminado.

Conferido com refutação adversarial: a afirmação "já está pronto" foi submetida a lentes
independentes (ligação ponta a ponta e cobertura do critério de aceite) e **nenhuma
conseguiu derrubá-la** (? voto(s), 0 refutação(ões)). Um item cujo componente
existisse sem estar ligado, ou cuja entrega cobrisse só parte do critério, teria voltado
para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: —
- **Existe hoje** (evidência da auditoria): src/components/ui/progress.tsx sem aria-label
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

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Prova de hoje**: /home/user/Zapp_Web_V2/src/components/ui/progress.tsx:18-20 define nome acessível padrão (`const accessibleName = props['aria-label'] || props['aria-labelledby'] é {} : { 'aria-label': 'Progresso' }`) aplicado em :27 antes do spread de props; teste cobre o comportamento em /home/user/Zapp_Web_V2/src/components/ui/__tests__/progress.test.tsx:7-8 (`render(<Progress value={50} />)` → `screen.getByRole('progressbar', { name: 'Progresso' })`) e :26-28 para o caso indeterminado.  <!-- r4062 -->
- [r4062] conseguiu derrubá-la** (é voto(s), 0 refutação(ões)). Um item cujo componente
