# X095 — Envio de arquivo no lugar da URL

- **Estado**: ✅ IMPLEMENTADO (02/12/2026)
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

## Fechado em 02/12/2026

O que faltava era **só montar**. A trilha inteira já existia, escrita por outro agente:

| Peça | Estado conferido hoje |
|---|---|
| Bucket `talkx-media` | existe, **privado**, `file_size_limit = 16777216` (16 MB) — o "Dropzone 16 MB" do planejado |
| Colunas de metadados em `talkx_templates` | as 6: `media_url, media_type, media_file_name, media_size_bytes, media_width, media_height` |
| Módulo de upload (`useTalkXMediaUpload`) | valida 16 MB e os tipos do CAP-059, lê dimensões, envia ao bucket |
| Componente (`TalkXMediaDropzone`) | controlado (`value`/`onChange`), com o caminho secundário "Usar link" |
| Assinatura no envio (X062) | `talkx-send/process-recipient.ts:90-110` reconhece a referência nua `talkx-media/<caminho>` e assina por 300 s |
| **Montagem no editor de template** | **era a única peça faltando** |

Havia ainda uma armadilha: `TalkXTemplateEditor.save` exigia `^https://`, então mesmo montando o
componente **todo arquivo enviado seria recusado** — o upload grava a referência nua do bucket, não
uma URL. A validação passa a aceitar as duas formas.

O comentário do próprio `TalkXMediaDropzone.tsx` dizia "ainda não está montado em nenhuma tela";
estava velho em dobro (o wizard X129 já o montava em `TalkXCampaignWizard.tsx:726`). Corrigido.

### Testes (controle negativo conferido)

`src/components/talkx/__tests__/TalkXTemplateEditor.uploadMidia.test.tsx` (3 casos): o dropzone
aparece no lugar do campo de URL; arquivo enviado vira referência do bucket e o save a persiste;
template antigo com `https://` continua salvando. Com o editor da `main`, **2 dos 3 reprovam** — o
terceiro passa nos dois lados, que é a prova de que a URL antiga não regride.

### Fora do escopo (precisa do dono)

Gravar também `media_file_name`, `media_size_bytes`, `media_width` e `media_height` do template: as
colunas existem, mas nem `TemplateInput` nem a RPC de snapshot de versão (`p_media_url`,
`p_media_type`) têm esses parâmetros — é mudança de assinatura de RPC, ou seja DDL em produção.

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
