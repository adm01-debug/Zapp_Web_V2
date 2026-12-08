# CT-020 — Abas por tipo legíveis no celular

- **Estado**: ENTREGUE em 06/12/2026
- **Prioridade**: P3
- **Anexo**: 04 · **Seção**: 3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)

## Descrição e origem

Abas por tipo legíveis no celular.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Indicar rolagem, sem corte
- **Existe hoje** (evidência da auditoria): 7 abas com overflow (ContactTypeTabs.tsx)
- **Falta**: Affordance de rolagem
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Implementação — 06/12/2026

- `src/components/contacts/ContactTypeTabs.tsx`: o trilho já rolava (`overflow-x-auto snap-x`), mas nada avisava que havia abas fora da tela. Agora o componente mede o trilho real (`scrollWidth - clientWidth` + `scrollLeft`) e desenha um degradê na borda com conteúdo escondido — à direita quando falta ver o fim, à esquerda depois de rolar. A dica some na ponta e é `aria-hidden` (puramente visual), entra no `requestAnimationFrame` e reage a `scroll`, `resize` e `ResizeObserver`. Não usa breakpoint: em desktop com espaço sobrando nenhuma dica aparece.
- Testes (`src/components/contacts/__tests__/ContactTypeTabs.test.tsx`): 3 casos novos — dica à direita com overflow, troca de lado após rolar, nenhuma dica sem overflow.
- Provas rodadas: `npx vitest run src/components/contacts/__tests__/ContactTypeTabs.test.tsx` → **6 verdes**; suíte de `src/components/contacts` + `src/pages` → **724 verdes / 0 falhas**; `tsc --noEmit` → **0 erros**; `eslint` nos 2 arquivos → limpo.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Indicar rolagem, sem corte
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).