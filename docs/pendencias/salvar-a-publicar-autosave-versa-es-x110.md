# X110 — Salvar × Publicar, autosave, versões

- **Estado**: ✅ ENTREGUE (implementado em 07/12/2026)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.10 Talk X — Fase 9 · Segmentos (X099–X117: 1 concluído, 18 pendentes)

## Entregue em 07/12/2026

- **Rascunho separado** (o critério deste item): veio na X101. "Salvar rascunho" grava `draft_rules` e o
  público publicado continua o da última versão — `src/components/talkx/segments/TalkXSegmentBuilder.tsx:182,229`
  e `src/components/talkx/TalkXSegments.tsx:314`. Publicar é o outro botão, e a regra só vai para o ar com
  revisão nova e versão gravada.
- **Versões** (a parte que faltava): a tabela `talkx_segment_versions` já era gravada a cada publicação
  (`supabase/migrations/20261207140000_x101_ciclo_vida_segmento.sql:247`) e **nenhuma tela lia**. Agora o
  painel de detalhes lista as revisões:
  `src/hooks/integrations/useTalkXSegmentVersions.ts` (leitura tipada, 20 últimas, `staleTime` 30 s) e
  `src/components/talkx/segments/SegmentVersionsBlock.tsx`, montado em
  `src/components/talkx/TalkXSegments.tsx` (rail de detalhes). A revisão que está no ar ganha o selo
  "no ar" e **não** oferece voltar (seria um no-op que apagaria a edição pendente).
- **Voltar a uma versão antiga** = carregar como rascunho (`TalkXSegments.tsx` `carregarVersao`): grava as
  regras daquela versão via `save_talkx_segment_draft` com a revisão de hoje. Nada muda no ar até alguém
  publicar; se outro operador publicou no meio, o servidor responde `stale_segment` em vez de sobrescrever.
- **Segurança**: a tabela já tinha `grant select` para `authenticated` e policy de leitura espelhando a de
  `talkx_segments` (`20261009054459_talkx_segments_lifecycle.sql:108-130`) — nenhuma DDL nova. Escrita de
  versão continua só pelo servidor (`security definer`), como antes.
- **Prova**: `src/components/talkx/__tests__/SegmentVersionsBlock.test.tsx` — 5 casos (esqueleto, lista com
  selo "no ar", carregar devolve a versão escolhida, vazio explicativo, erro com "tentar de novo"). Suíte
  `src/components/talkx src/hooks/integrations`: 284 arquivos / 2.498 testes verdes, `tsc` sem erro.
- **Falta (fora do critério)**: autosave por inatividade no construtor — hoje o rascunho é explícito, de
  propósito: gravar sozinho enquanto o operador ainda está pensando encheria o histórico de lixo.

## Descrição e origem

Salvar × Publicar, autosave, versões.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.10 Talk X — Fase 9 · Segmentos (X099–X117: 1 concluído, 18 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Rascunho separado
- **Existe hoje** (evidência da auditoria): Botão único "Publicar segmento/Salvar" (TalkXSegmentBuilder.tsx:118)
- **Falta**: Tudo
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Mudança vai direto para campanhas

## Dependências

X101

## Critério de aceite

- Rascunho separado
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).