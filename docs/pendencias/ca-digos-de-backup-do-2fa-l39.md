# L-39 — Códigos de backup do 2FA

- **Estado**: ENTREGUE
- **Prioridade**: P2
- **Anexo**: 08 · **Seção**: 3.8 Segurança, LGPD e IA

## Descrição e origem

Códigos de backup do 2FA.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.8 Segurança, LGPD e IA).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: FORGOTTEN 3.13 "2FA (completar)"
- **Existe hoje** (evidência da auditoria): MFABackupCodes.tsx gera códigos no navegador e não é importado por nenhuma tela; nenhuma tabela/validação de backup code no banco
- **Falta**: persistir hash + validar no login
- **Conferência byte-a-byte (07/12/2026)**: `MFABackupCodes.tsx` gerava `XXXX-XXXX` no navegador e **não tinha importador** nenhum (`grep -rn MFABackupCodes src` só achava o arquivo e os testes); nenhuma migration mencionava `backup_code`. Lacuna confirmada.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Agente que perde o celular fica trancado

## Dependências

Nenhuma registrada.

## Critério de aceite

- FORGOTTEN 3.13 "2FA (completar)"
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
---

## Resíduo fechado (07/12/2026) — persistência e validação no login

**Decisão de negócio:** o código de backup é a única forma de entrar na conta quando o
celular com o autenticador se perde. Sem persistência ele era enfeite: os códigos
existiam na tela e morriam ao fechar a aba.

### O que foi montado

| Camada | Peça | Arquivo |
|---|---|---|
| Banco | tabela `mfa_backup_codes` (bcrypt, `used_at`, `revoked_at`), RLS ligada e **sem policy** — só as RPCs tocam | `supabase/migrations/20261208140000_l39_codigos_backup_mfa.sql` |
| Banco | `mfa_gerar_codigos_backup(text[])` — grava só bcrypt, revoga o lote anterior, exige sessão | idem |
| Banco | `mfa_consumir_codigo_backup(text)` — atômica, queima o código, recusa reuso | idem |
| Banco | `mfa_backup_restantes()` — saldo do próprio usuário, recusa anônimo | idem |
| Front | `useBackupCodes` (gerar + falar com o servidor) e `useSaldoCodigosBackup` | `src/hooks/auth/useBackupCodes.ts` |
| UI | `MFASettings` ganhou o bloco "Códigos de backup" com saldo e botão Gerar/Trocar, e o diálogo que mostra os 10 códigos **uma vez** | `src/components/mfa/MFASettings.tsx` |
| UI | `MFABackupCodes` aceita códigos do servidor e tem estados de carregando / erro / vazio | `src/components/mfa/MFABackupCodes.tsx` |
| UI | `MFAVerify` ganhou "Perdi o celular — usar um código de backup", com recusa separada de falha de rede | `src/components/mfa/MFAVerify.tsx` |
| Tipos | RPCs registradas | `src/integrations/supabase/types.ts` |

### Por que bcrypt e não SHA-256

Um código `XXXX-XXXX` base36 tem ~2,8·10¹² combinações. Contra SHA-256 puro, um vazamento
de banco é quebrado em minutos numa GPU; com bcrypt cada tentativa custa dezenas de
milissegundos. A comparação varre só os códigos ativos do próprio usuário (10 por lote).

### Evidência de verificação

- `node --test scripts/db-audit/l39-codigos-backup-mfa.test.mjs` — **9/9** num Postgres 17
  descartável: gera 10 hashes bcrypt sem nenhum texto claro; código válido entra e queima;
  reuso recusado; código errado não gasta saldo; lote novo revoga o anterior; conta B não
  usa o código da conta A; anon recusado e `authenticated` não lê a tabela direto;
  quantidade fora de 5–20 e código curto recusados.
- `npx vitest run src/components/mfa` — **44/44** (inclui `MFASettings.codigosBackup-l39`
  4 casos e `MFAVerify.codigoBackup-l39` 4 casos).
- `npx tsc --noEmit` limpo; `eslint` sem erro nos arquivos novos.
- Suíte ampla `src/components src/hooks src/lib` — **17.011 verdes**, 0 falhas.
- `check-migration-drift.mjs` 1256 migrations válidas; `check-test-inventory.mjs` OK.

### Pendência de promoção

A migration só entra em produção pela PR (regra 8): `#3713`. Até a promoção, a tela mostra
"Nenhum código ativo" para quem já tem 2FA — o front degrada sem quebrar, mas o recurso só
passa a valer no login depois que a migration estiver aplicada.
