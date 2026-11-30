# X118 — Gerenciador de links rastreáveis no editor

- **Estado**: NÃO IMPLEMENTADO
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)

## Descrição e origem

Gerenciador de links rastreáveis no editor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Lista/cria links com UTM
- **Existe hoje** (evidência da auditoria): RPCs talkx_upsert_link/talkx_delete_link existem (X021) sem tela; só aviso textual (TalkXCampaignWizard.tsx:514)
- **Falta**: Componente + hook
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Cliques/conversões não são medidos

## Dependências

X021

## Critério de aceite

- Lista/cria links com UTM
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Conferência de implementação (29/11/2026)

**JÁ ESTAVA IMPLEMENTADO — o registro estava defasado.**

- `src/components/talkx/links/TalkXLinksManager.tsx` — lista, cria e apaga links medidos,
  com os cinco campos UTM, mostrando a URL final e inserindo `{{link:rotulo}}` na posição
  do cursor.
- `src/hooks/integrations/useTalkXLinks.ts` — chama `talkx_upsert_link` / `talkx_delete_link`
  (X021, `SECURITY DEFINER` com gate admin/supervisor) e alimenta o editor com os rótulos
  conhecidos, para `{{link:rotulo}}` não ser acusado como variável desconhecida.
- Integrado em `src/components/talkx/TalkXCampaignWizard.tsx:710-716`, com `canEdit` vindo
  de `useCRMAdminAccess()` — o mesmo predicado da RPC.

Nada a fazer neste item.
