# B15 — RLS de messages × ciclo de vida; bucket audio-memes público

- **Estado**: PARCIAL — parte 1 (filtrar mensagens apagadas) na PR #4209; parte 2 (bucket `audio-memes` privado + ramo por pasta) segue dependendo do dono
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

## Execução 16/12/2026 — parte 1 (PR #4209)
`messages.is_deleted` é soft delete e o texto já era filtrado em todo caminho de leitura; o binário
não era. As três policies de Storage de mídia privada (`whatsapp media readable via visible message`,
`Users can read assigned whatsapp media`, `Users can read assigned audio messages`) e
`is_contact_visible_to_user` não filtravam `is_deleted`. A migration
`20261220000000_b15_midia_de_mensagem_apagada_deixa_de_liberar.sql` recria as três com
`COALESCE(m.is_deleted, false) = false`, byte-idênticas ao corpo vivo fora essa linha, com teste em
PostgreSQL descartável (`scripts/db-audit/b15-midia-de-mensagem-apagada.test.sh`, 8/8) provando o
defeito antes e o fechamento depois.

**O que NÃO foi feito, e por quê:** o ramo "pasta do contato atribuído" libera o contato inteiro, não
uma linha de `messages`; fechar a mensagem apagada ali exige mudar o desenho da pasta de upload. O
bucket `audio-memes` continua público: torná-lo privado quebra a reprodução de todo áudio-meme já
enviado, porque a URL pública está gravada em `audio_memes.audio_url`/`messages.media_url` e não há
`useResolvedStorageUrl` plugado nele. As duas coisas são decisão do dono.
