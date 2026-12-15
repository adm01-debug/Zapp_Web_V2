# X101 — Ciclo de vida do segmento (rascunho, versões, tags)

- **Estado**: ✅ ENTREGUE (implementado em 07/12/2026)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.10 Talk X — Fase 9 · Segmentos (X099–X117: 1 concluído, 18 pendentes)

## Entregue em 07/12/2026

- **Lacuna que o documento declarava**: Migration + `save_talkx_segment_draft` / `publish_talkx_segment`
  (as duas funções não existiam no banco).
- **Banco**: `supabase/migrations/20261207140000_x101_ciclo_vida_segmento.sql` cria as 5 RPCs do ciclo de vida —
  `save_talkx_segment_draft` (:26), `publish_talkx_segment` (:175), `discard_talkx_segment_draft` (:267),
  `archive_talkx_segment` (:314), `restore_talkx_segment` (:356) — com `revoke` de `public, anon` e `grant`
  para `authenticated, service_role` (:396-406). Publicar grava `talkx_segment_versions` (:247), sobe
  `revision`, limpa o rascunho e reativa o segmento; o rascunho **não** toca `rules`, então o público que já
  recebe campanha não muda até alguém publicar.
- **Trava de uso**: arquivar/desativar passa pelo trigger real `talkx_segments_usage_guard`
  (`20261009054459_talkx_segments_lifecycle.sql`) e é recusado (`segment_in_use`) enquanto houver campanha
  usando o segmento — renomear, favoritar e salvar rascunho seguem livres.
- **Concorrência**: toda escrita exige `expected_revision`; quem salvou no meio faz a segunda gravação voltar
  `stale_segment` com a revisão do servidor, em vez de sobrescrever às cegas.
- **Hook**: `src/hooks/integrations/useTalkXSegments.ts:1021` (`segmentLifecycleErrorMessage`, traduz os 11
  códigos), `:1150` `saveSegmentDraft`, `:1167` `publishSegment`, `:1185` descarte, `:1197` arquivar,
  `:1205` restaurar. As RPCs respondem 200 com `{ok:false,error,detail}`, e o hook desembrulha — sem isso a
  recusa apareceria como sucesso.
- **UI**: `src/components/talkx/TalkXSegments.tsx:314` `saveDraft` ("Salvar rascunho"), `:354` `save`
  (rascunho → publicar, se a regra mudou; só rótulo segue por UPDATE), `:404-410` arquivar/restaurar/descartar
  no menu da linha, selos "Alterações não publicadas" / "Arquivado" na tabela, no card e no rail, e
  `MetaRow` com revisão publicada e rascunho salvo. Botão "Salvar rascunho" no construtor:
  `src/components/talkx/segments/TalkXSegmentBuilder.tsx:182,229`.
- **Prova**: `scripts/db-audit/talkx-segment-lifecycle.test.mjs` (Postgres 17 descartável, extrai a função
  **e o trigger reais** da migration) — **19/19 verdes**: rascunho não altera regra publicada (A2), segmento
  novo nasce `draft`/revisão 0 (A3), `stale_segment` (B1, C3), autorização e supervisor (B2/B3), rascunho sem nome (A4), payload
  inválido (B4), sessão ausente (B5), publicação grava versão (C1/C2), `no_draft_to_publish` (C2), duas
  versões seguidas (C4), descarte (D1/D2), arquivar barrado por campanha real (E1), arquivar/restaurar (E2/E3),
  `anon` sem `EXECUTE` (F1). Na tela:
  `src/components/talkx/__tests__/TalkXSegments.lifecycle.test.tsx` (4 casos) — rascunho não publica, aviso e
  descarte, arquivar/restaurar pela RPC e não por UPDATE.
- **Falta para fechar X110/X103** (não faz parte do critério deste item): tela de histórico de versões
  (as 20 versões já são gravadas em `talkx_segment_versions`) e `tags`/`icon`/`color` editáveis no construtor.

## Descrição e origem

Ciclo de vida do segmento (rascunho, versões, tags).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.10 Talk X — Fase 9 · Segmentos (X099–X117: 1 concluído, 18 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: save_talkx_segment_draft/publish_talkx_segment
- **Existe hoje** (evidência da auditoria): Ambos = 0
- **Falta**: Migration
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Edição publica direto

## Dependências

X100

## Critério de aceite

- save_talkx_segment_draft/publish_talkx_segment
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).