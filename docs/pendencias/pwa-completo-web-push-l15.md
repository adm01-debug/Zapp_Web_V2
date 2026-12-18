# L-15 — PWA completo + Web Push

- **Estado**: OBSOLETO como bug — desligado por decisão registrada no código; UI já avisa e o catálogo in-app já marca como indisponível
- **Prioridade**: P2
- **Anexo**: 08 · **Seção**: 3.4 Notificações, PWA e idioma

## Descrição e origem

PWA completo + Web Push.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.4 Notificações, PWA e idioma).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: IMPROVEMENT P1.14 ✅; CSF 20.3/20.4/20.12/20.13 (public/sw.js) ✅
- **Existe hoje** (evidência da auditoria): SERVICE_WORKER_ENABLED = false e push derivado (src/config/service_worker.ts:7-8); useServiceWorker desregistra workers; public/sw.js não existe; inscrição push com VAPID fixo no cliente (src/hooks/system/usePushNotifications.ts:25,116) e nenhuma tabela/Edge guarda ou envia push
- **Falta**: nada além da decisão do dono: reativar (SW + tabela de inscrição + edge que envia) ou manter desligado
- **Verificação byte-a-byte**: conferido em 13/12/2026 — `src/config/service_worker.ts` tem `SERVICE_WORKER_ENABLED=false` com comentário do porquê; `public/sw.js` não existe (`ls` → No such file); `PushNotificationCard.tsx:34-48` mostra "Alertas do Navegador Indisponíveis / temporariamente desativado nesta versão" quando o gate está fechado; `featuresSectionsData.ts:391-397` (`FEATURE_GATES`) marca push/SW como `disabled` no catálogo in-app.

## Camadas afetadas

banco, functions, UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Agente não recebe alerta com a aba fechada

## Dependências

decisão registrada no código (desligado de propósito)

## Critério de aceite

- IMPROVEMENT P1.14 ✅; CSF 20.3/20.4/20.12/20.13 (public/sw.js) ✅
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conclusão da conferência (13/12/2026)

Não é regressão nem trabalho perdido: PWA/Web Push foi **desligado de propósito**, com o motivo escrito
no próprio código (`src/config/service_worker.ts`), e as duas telas que o ofereceriam já dizem isso ao
usuário — o cartão de alertas mostra "indisponível nesta versão" e o catálogo de funcionalidades marca os
cinco itens de push/SW como `disabled`. Nenhum arquivo de outro agente ficou pela metade: não há
`public/sw.js`, não há tabela de inscrição push e não há edge de envio.

**Para reativar** (decisão do dono, custo recorrente de infraestrutura): criar o service worker, trocar o
VAPID fixo por env, criar tabela de inscrições com RLS, uma edge que envie e ligar os dois gates.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: DIVERGENTE
<!-- origem 3844 --> - **Falta**: decidir: reativar (SW + armazenamento de inscrição + envio) ou retirar dos docs
<!-- origem 3844 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3963 --> - **Estado**: DIVERGENTE
<!-- origem 3963 --> - **Falta**: decidir: reativar (SW + armazenamento de inscrição + envio) ou retirar dos docs
<!-- origem 3963 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
