# B15 — RLS de messages × ciclo de vida; bucket audio-memes público

- **Estado**: NÃO IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.2 Registro de achados IA-003 / lacunas IA-004 (residuais)

## Descrição e origem

RLS de messages × ciclo de vida; bucket audio-memes público.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.2 Registro de achados IA-003 / lacunas IA-004 (residuais)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Filtrar apagadas; bucket privado
- **Existe hoje** (evidência da auditoria): Bucket criado público (20260511233306_.sql:4); nenhuma migration posterior altera
- **Falta**: Bucket privado + filtro (reverificado 10/12/2026 — confirmado: bucket audio-memes continua público em produção por decisão já registrada na migration 20261016001136 ("a decisão de migrar para URL assinada é do dono"), nunca revertida desde então. Tornar privado hoje quebraria a reprodução de todo áudio-meme já enviado (URL pública gravada em audio_memes.audio_url/messages.media_url) sem useResolvedStorageUrl plugado para esse bucket — mudança de arquitetura com dado de produção em jogo, não diff de 1-3 arquivos.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, RLS/permissões

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Áudio de mensagem apagada acessível

## Dependências

Nenhuma registrada.

## Critério de aceite

- Filtrar apagadas; bucket privado
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).