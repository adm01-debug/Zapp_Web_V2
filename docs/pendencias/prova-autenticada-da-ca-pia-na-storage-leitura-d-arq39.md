# ARQ-39 — Prova autenticada da cópia na Storage + leitura de mídia recebida

- **Estado**: ENTREGUE — IMPLEMENTADO (PR aberta ao dono)
- **Prioridade**: P1
- **Anexo**: 06 · **Seção**: 3.1 Arquivos — redesign 50 etapas (01/10) e "Próximos passos"

## Descrição e origem

Prova autenticada da cópia na Storage + leitura de mídia recebida.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.1 Arquivos — redesign 50 etapas (01/10) e "Próximos passos").

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Teste autenticado: copy permitido/negado e 4 prefixos de mídia recebida (image/,video/,document/,audio/)
- **Existe hoje** (evidência da auditoria): Limites 10×10 e confirmação ≥20 em src/lib/forward-limits.ts:10-13; policy aditiva em supabase/migrations/20261003142707_whatsapp_media_recebida_select_via_messages.sql; nenhum teste com storage.copy em e2e/ ou tests/
- **Falta**: Teste autenticado no banco local; confirmar apply da policy em produção
## Entregue (05/12/2026)

- `scripts/db-audit/whatsapp-media-select-scope.test.sh` ganhou o bloco autenticado que a auditoria
  pedia, rodando como o papel real `authenticated` (nunca como `postgres`):
  - **Cópia no Storage** (o `copy` do Storage é o INSERT do objeto de destino): agente copia para a
    pasta do próprio contato = permitido; para a pasta de contato alheio = recusado por RLS e nada
    é criado; quem não é dono da pasta também não lê o objeto copiado; admin copia para qualquer pasta.
  - **4 tipos de mídia recebida** (`image/`, `video/`, `document/`, `audio/`): o dono do contato lê
    cada objeto e outro agente não lê nenhum.
  - O setup passou a criar as policies de upload reais (`20260401003240`) e a conceder
    `INSERT/UPDATE/DELETE` em `storage.objects` a `authenticated` — sem esses GRANTs o Storage nem
    chega a avaliar a policy, e o teste provaria `permission denied` em vez de RLS.
- Os 11 casos anteriores do arquivo (vazamento entre contatos, caminho legado, mensagem forjada,
  ramo de saída) seguem verdes: 29 asserções no total.

Evidência: `bash scripts/db-audit/whatsapp-media-select-scope.test.sh` -> `[OK] contrato de escopo
de posse da midia privada do Storage verificado`; `whatsapp-media-policies-sem-curinga.test.sh` e
`storage-limits-whatsapp-audio-multiplix.test.sh` seguem verdes; `replay-local.sh` -> `REPLAY=verde`.

### O que ainda depende do dono

- Conferir em produção que a policy de escopo está aplicada (a migration é
  `20261011010000` + reaplicação `20261113170400`; DDL vai pelo caminho de release).

## Verificação byte-a-byte (histórico)

- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, RLS/permissões, integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Atendente não-supervisor pode não conseguir ver/encaminhar foto que o cliente mandou se a policy não estiver aplicada

## Dependências

lote diário de migrations (db-migrate) — produção não verificada

## Critério de aceite

- Teste autenticado: copy permitido/negado e 4 prefixos de mídia recebida (image/,video/,document/,audio/)
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (PR aberta ao dono)
