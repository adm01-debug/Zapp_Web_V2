# 057 — Scanner de arquivos (antivírus próprio)

<<<<<<< HEAD
- **Estado**: IMPLEMENTADO (E019) — falta apenas configurar o secret `VIRUSTOTAL_API_KEY` e o deploy
=======
- **Estado**: código pronto (E019); **o antivírus ainda não está instalado** — passos em `docs/security/scanner-de-arquivos-segredo.md`
>>>>>>> origin/main
- **Prioridade**: P2
- **Anexo**: 07 · **Seção**: 3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos

## Descrição e origem

Scanner de arquivos (VirusTotal).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): BLOQUEADO.
- **Planejado**: upload seguro
- **Existe hoje** (evidência da auditoria): quarentena UI; sem scanner
<<<<<<< HEAD
- **Falta**: configurar `VIRUSTOTAL_API_KEY` e fazer o deploy da edge (regra 8: segredo + edge)
=======
- **Falta**: servidor com 4 GB livres, stack ClamAV, segredos `CLAMAV_SCAN_URL`/`CLAMAV_SCAN_AUTH`, deploy e teste EICAR
>>>>>>> origin/main
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## O que foi feito (E019)

<<<<<<< HEAD
- Edge `supabase/functions/file-security-scanner` (contrato `file-security-scanner@v1`): auth antes de qualquer efeito, 5/min por usuário, consulta por SHA-256 antes da gravação, veredito falha fechada.
- Contrato do corpo em `supabase/functions/_shared/schemas.ts`; carrega só `contract` + `data_base64` (sem nome, sem caminho, sem contato).
- Front: `src/services/fileSecurityScanner.service.ts` chamado por `useFileUploadLogic.ts` (envio imediato e fila) e `ChatPanel.tsx` (anexo agendado), antes do `storage.upload`. Bloqueado não grava nada; liberado com aviso mostra o motivo.
- `supabase/config.toml` com `[functions.file-security-scanner] verify_jwt = true`.
- Segredo documentado em `docs/security/scanner-de-arquivos-segredo.md`.
=======
- Edge `supabase/functions/file-security-scanner` (contrato `file-security-scanner@v1`): auth antes de qualquer efeito, 5/min por usuário, varredura no ClamAV próprio antes da gravação, veredito falha fechada.
- Contrato do corpo em `supabase/functions/_shared/schemas.ts`; carrega só `contract` + `data_base64` (sem nome, sem caminho, sem contato).
- Front: `src/services/fileSecurityScanner.service.ts` chamado por `useFileUploadLogic.ts` (envio imediato e fila) e `ChatPanel.tsx` (anexo agendado), antes do `storage.upload`. Bloqueado não grava nada; liberado com aviso mostra o motivo.
- `supabase/config.toml` com `[functions.file-security-scanner] verify_jwt = true`.
- Instalação e segredos em `docs/security/scanner-de-arquivos-segredo.md`.
>>>>>>> origin/main
- Testes: `supabase/functions/file-security-scanner/index.test.ts` (15 cenários) e `src/services/__tests__/fileSecurityScanner.service.test.ts` + casos E019 em `src/components/inbox/__tests__/useFileUploadLogic.test.tsx`.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Arquivo malicioso recebido não é varrido

## Dependências

dono

## Critério de aceite

- upload seguro
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).