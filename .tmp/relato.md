Especialista: Íris (area-front-componentes)

## O que mudou e por quê
- `src/hooks/integrations/usePersonalStickers.ts` (a pasta pessoal vive aqui; o cartão citava `src/hooks/chat/usePersonalStickers.ts`, caminho que mudou de lugar na branch): a query de identidade passou a devolver o `auth.uid()` junto do perfil (`profile.authUserId`), e o `handleUpload` passou a gravar o arquivo em `auth.uid()/<uuid>.<ext>` e o `uploaded_by` como `auth.uid()`. O `owner_id` continua `profiles.id`, que é a coluna sobre a qual a lista pessoal filtra.
- O motivo é a policy, não o código: o INSERT do bucket `stickers` exige `(storage.foldername(name))[1] = auth.uid()::text` e a policy "Sticker insert with ownership" exige `uploaded_by = auth.uid()::text` (ou admin). Com o prefixo antigo `pessoal/<profiles.id>/...` e `uploaded_by = profiles.id`, os dois valores eram UUIDs diferentes de `auth.uid()` — ou seja, a gravação só passava por engano para admin/supervisor (ramo `is_admin_or_supervisor`) e era recusada para o atendente comum, deixando a pasta pessoal sem conseguir receber figurinha.
- Arquivo novo (o caminho próprio do usuário) também faz o DELETE e o UPDATE da própria figurinha passarem: as duas policies chaveiam por `auth.uid()`.
- Marquei nos comentários do código por que o primeiro segmento é `auth.uid()` e não `profiles.id`, para o próximo leitor não "consertar" de volta.

## Prova
- vermelho antes: com o hook na versão da base (`git show HEAD:src/hooks/integrations/usePersonalStickers.ts`) e os testes já atualizados: `npx vitest run src/hooks/integrations/__tests__/usePersonalStickers.identidade.test.tsx src/hooks/integrations/__tests__/usePersonalStickers.webp.test.tsx` → `Tests 3 failed | 6 passed`, com `expected 'u-1/…webp' to match /^u-1\/…webp$/` recebendo `"pessoal/p-1/4f9be725-7903-461c-9179-397453ae11aa.webp"` e `"uploaded_by": "p-agent"` em vez de `"user-agent"`.
- verde depois: `npx vitest run src/hooks/integrations/__tests__/usePersonalStickers.identidade.test.tsx src/hooks/integrations/__tests__/usePersonalStickers.webp.test.tsx src/hooks/integrations/__tests__/usePersonalStickers.uso.test.tsx` → `Test Files 3 passed (3); Tests 17 passed (17)`, zero pulados.
- Teste que prova o defeito do cartão (agente comum, sem papel de admin): `usePersonalStickers.identidade.test.tsx` → "atendente comum (não-admin) sobe figurinha com auth.uid() no caminho e em uploaded_by" — fixa o caminho `^user-agent/…` e `uploaded_by: 'user-agent'` para um perfil cujo `profiles.id` (`p-agent`) é diferente do `auth.uid()` (`user-agent`).
- Teste do admin também passa a conferir o caminho (`^user-admin/…`) e não só o payload; o teste de WebP confere `uploaded_by: 'u-1'` (auth.uid()) com `owner_id: 'p-1'` (profiles.id).

## CRITÉRIO DE PRONTO
- "Atendente comum consegue criar e usar figurinha pessoal": criar está provado no teste do agente comum acima; usar (o `incrementUseCount`/favoritar/remover da PRÓPRIA figurinha) depende do mesmo `uploaded_by = auth.uid()` que o teste fixa no INSERT — antes da correção a linha nascia com `uploaded_by = profiles.id` e a policy de UPDATE/DELETE a recusava depois.
- "zapp-verify --rapido verde": rodado no `hermes-tarefa-fechar` (bloco FATOS MEDIDOS).

## O que NÃO fiz e por quê
- Não mexi em `src/hooks/sticker-picker/useStickerPicker.ts` nem no bucket em si. Fica registrado em comentário no cartão (mesma classe de defeito, outro caminho e fora dos arquivos do cartão): o seletor do chat sobe a figurinha na RAIZ do bucket (`sticker_<ts>_<uuid>.webp`), sem primeiro segmento, então `(storage.foldername(name))[1] = auth.uid()::text` não casa e o INSERT também é recusado para atendente comum; e as figurinhas pessoais JÁ existentes continuam com `uploaded_by = profiles.id` e caminho `pessoal/<profiles.id>/…`, o que as torna não editáveis/removíveis pelo agente comum. Os dois pedem trilha de banco/hook próprio, não entram neste título.
- Não criei migration: o cartão é de front e não lista `supabase/migrations` nos arquivos que posso tocar (plano de front não traz DDL). A re-chave (`uploaded_by` das linhas antigas para `profiles.user_id`) e o caminho do seletor vão pedidos em `kanban_comment`.
- Nenhum arquivo já existente do usuário é apagado ou movido: a lista pessoal lê por `owner_id` e o bucket é público para leitura, então as figurinhas antigas seguem aparecendo e sendo enviadas.
