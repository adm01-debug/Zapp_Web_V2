Especialista: hugo
Especialista: Hugo (area-front-hooks)

# Aviso de novo dispositivo no login — uma vez por sessão Auth

ARQUIVO NOVO INDISPENSÁVEL: `src/lib/avisoDispositivo.ts` não está na lista do
cartão. Ele é obrigatório pelo portão: o lint ratchet do `zapp-verify . --rapido`
reprovou (rc 3) a 1ª versão, que mantinha os helpers dentro de `useAuth.tsx` —
exportar função não-componente de um `.tsx` cria 4 avisos novos de
`react-refresh/only-export-components`, e o próprio lint manda "Use a new file to
share constants or functions between components". Sem o arquivo novo o
`zapp-verify` fica VERMELHO em lint e nada é entregue. O arquivo só contém o
aviso de dispositivo, dentro da minha área (`src/lib/**`), e o resto dos arquivos
do cartão segue igual.

## O que o cartão pedia e o que foi feito
Antes, `detect-new-device` só era chamado quando o usuário abria a tela de
Segurança (`useDeviceDetection.checkDevice`), então o e-mail de "acesso de novo
dispositivo" nunca saía no momento em que ele importa: o roubo de credencial.

- `src/lib/avisoDispositivo.ts` (NOVO): `notificarDispositivoNovo(access_token)`
  chama a Edge `detect-new-device` UMA vez por sessão Auth. A guarda é o claim
  `session_id` do JWT de acesso — o mesmo que o servidor deriva do token —, com
  marcador + `device_id` em `sessionStorage` e promessa em voo por sessão (boot,
  SIGNED_IN e StrictMode não duplicam o alerta). Falha é silenciosa
  (`catch` → `log.warn`, devolve null): o login nunca é bloqueado pelo aviso.
- `src/hooks/auth/useAuth.tsx`: dispara o aviso no boot (sessão já aberta) e no
  `SIGNED_IN`, com `void` (não segura o lock do `onAuthStateChange`).
- `src/hooks/ui/useDeviceDetection.ts`: `checkDevice` deixou de chamar a Edge por
  conta própria e passou a reusar `notificarDispositivoNovo`, pegando o
  `device_id` devolvido — uma única chamada por sessão, e `currentDeviceId`
  continua chegando à tela. O fingerprint/agente/OS foram movidos para o módulo
  novo (mesma ordem de detecção do código antigo, nenhum contrato mudou: a Edge
  sempre derivou a sessão do JWT, nunca do corpo).
- Testes: `src/hooks/auth/__tests__/useAuth.aviso-dispositivo.test.tsx` (novo) e
  `src/hooks/__tests__/useDeviceDetection.test.tsx` (mock do módulo novo + teste
  de reuso, sem segunda chamada a `detect-new-device`).

## Prova
- VERMELHO antes (fontes da base `dia/2026-10-14` no lugar, só o teste novo):
  `Test Files 1 failed (1) | Tests 5 failed | 2 passed (7)` —
  `TypeError: notificarDispositivoNovo/extrairSessionIdDoToken is not a function`.
- VERDE depois: `npx vitest run` dos 3 arquivos →
  `Test Files 3 passed (3) | Tests 27 passed (27)`.
- Regressão de auth (o hook real + testes que renderizam o AuthProvider):
  `npx vitest run src/hooks/__tests__/useAuth.test.tsx src/hooks/auth/__tests__/
  src/hooks/__tests__/useDeviceDetection.test.tsx
  src/providers/__tests__/AppProviders.autoRecuperacao.test.tsx` →
  `Test Files 9 passed (9) | Tests 46 passed (46)`.
- Portão: `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO (49s)`
  (db_guard OK, tipos OK, lint OK, migrations OK).

## Por que um arquivo novo em src/lib
O 1º fechar reprovou o diff no lint ratchet: exportar funções não-componente em
`useAuth.tsx` gera 4 avisos novos de `react-refresh/only-export-components`
(o próprio lint pede "use a new file to share constants or functions"). Movi os
helpers para `src/lib/avisoDispositivo.ts` — dentro da minha área e o caminho que
o lint determina. Nenhum outro módulo foi tocado.

## O que NÃO fiz (e por quê)
- Não alterei a Edge `detect-new-device` (fora da minha área): ela já idempotenta
  o alerta por dispositivo.
- Não toquei em `AuthService` (fora do escopo): o módulo novo importa o cliente
  supabase direto.
- Sem migration, sem DDL, sem dependência nova.
