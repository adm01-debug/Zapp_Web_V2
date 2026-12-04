# X095 — Envio de arquivo no lugar da URL

- **Estado**: IMPLEMENTADO
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)

## Descrição e origem

Envio de arquivo no lugar da URL.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Dropzone 16 MB
- **Existe hoje** (evidência da auditoria): TalkXMediaDropzone.tsx:25-27 "ainda não está montado em nenhuma tela"; editor segue com URL (TalkXTemplateEditor.tsx:36,98)
- **Falta**: Montar após o bucket
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Usuário precisa hospedar mídia fora

## Dependências

X061

## Critério de aceite

- Dropzone 16 MB
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Implementado (2026-12-05)

`src/components/talkx/TalkXTemplateEditor.tsx`.

- **Causa raiz**: o `TalkXMediaDropzone` (dropzone de 16 MB + upload para o bucket
  `talkx-media`) foi escrito em X095, mas só o wizard de campanha o montava. O editor de
  template continuava com um `<Input>` de URL colada (`TalkXTemplateEditor.tsx:682`), então
  o usuário ainda precisava hospedar a mídia fora.
- **Correção**: o editor monta o MESMO dropzone quando o template tem mídia. O formulário
  continua gravando `media_url`/`media_type`; só a entrada mudou, e o caminho secundário
  "Usar link" preserva os templates antigos que já usam URL.
- **Verificado**: suíte completa 2120 arquivos / 17.877 testes verdes; `tsc --noEmit` limpo.
  Teste novo em `__tests__/TalkXTemplateEditor.campos.test.tsx` prova que o dropzone só
  aparece depois de escolher o tipo de mídia.
