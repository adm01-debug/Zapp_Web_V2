# X109 — Sub-abas "Prévia e Contatos" e "Sobreposição"

- **Estado**: PARCIAL (01/12/2026) — PR #3512
  - O painel de detalhes do segmento (`TalkXSegments.tsx`) ganha `SegmentAudienceTabs`: "Prévia e Contatos" (25 por página, Anterior/Próxima pelo cursor da RPC `talkx_resolve_audience` modo page, telefone mascarado no servidor) e "Sobreposição" (|A∩B| = A + B − A∪B, 3 contagens por par, só com a aba aberta, no máximo 10 segmentos). A amostra de 5 contatos continua no painel.
  - As regras vão montadas no cliente (as mesmas do "Público estimado"), nunca por `p_segment_ids`; segmento com setor/UF do CRM ou só com condições "em breve" aparece como "não calculável" na Sobreposição e como "Prévia indisponível" (com o motivo, sem "Tentar de novo") na Prévia. Público múltiplo exato de 25: a página vazia depois da última cheia mostra "Fim da lista".
  - Falta (por isso PARCIAL): as sub-abas no construtor (`TalkXSegmentBuilder.tsx` continua só com a amostra de 5) com a sub-aba na URL; Prévia com 25/50/100 por página, busca por nome/telefone e clique que abre o contato; Sobreposição com escolha de até 3 segmentos, % do outro, diagrama e a ação "Excluir este segmento do público" (`not_in_segment`); hoje compara no máximo 10 segmentos.
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.10 Talk X — Fase 9 · Segmentos (X099–X117: 1 concluído, 18 pendentes)

## Descrição e origem

Sub-abas "Prévia e Contatos" e "Sobreposição".

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.10 Talk X — Fase 9 · Segmentos (X099–X117: 1 concluído, 18 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Tabela paginada e overlap
- **Existe hoje** (evidência da auditoria): Nada
- **Falta**: Tudo
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Não se vê quem entra no segmento

## Dependências

X068

## Critério de aceite

- Tabela paginada e overlap
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).