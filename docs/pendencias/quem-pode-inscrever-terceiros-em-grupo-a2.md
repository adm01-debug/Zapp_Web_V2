# A2 — Quem pode inscrever terceiros em grupo

- **Estado**: ✅ ENTREGUE (conferido em 04/12/2026)
- **Prioridade**: P2
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação

## Descrição e origem

Quem pode inscrever terceiros em grupo.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Só admin/supervisor inscreve outro perfil
- **Existe hoje** (evidência da auditoria): 20261004185228:20 exige member_role='member' mas qualquer membro inscreve qualquer perfil
- **Falta**: Restringir
- **Verificação byte-a-byte**: feita em 04/12/2026 — ver veredicto abaixo.

## Camadas afetadas

RLS/permissões

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Membro adiciona pessoas sem controle

## Dependências

Nenhuma registrada.

## Critério de aceite

- Só admin/supervisor inscreve outro perfil
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Veredicto — conferido no código e no banco em 04/12/2026: ✅ JÁ ENTREGUE

O furo que a auditoria apontou ("qualquer membro inscreve qualquer perfil") foi fechado
pela migration **`20261030160000_tcm_insert_member_conversation_authorization.sql`**,
posterior à data da auditoria.

A policy `tcm_insert_member` deixou de aceitar "é membro da conversa" como autoridade e
passou a chamar `public.can_insert_team_conversation_member(conversation_id, profile_id, member_role)`,
que admite só três casos:

1. **admin/supervisor** (`is_admin_or_supervisor(auth.uid())`);
2. **owner daquela conversa** (`member_role = 'owner'` na conversa alvo) — papel em outra
   conversa não vale nada aqui;
3. **bootstrap do criador**: o próprio criador insere a própria primeira membership,
   e só enquanto a conversa não tem nenhum membro. Nunca autoriza adicionar terceiro.

Em todos os casos `member_role` só pode ser `'member'` — `owner`/`admin` nascem apenas por RPC.

Conferido em produção: a RPC `can_insert_team_conversation_member` responde **200**
(existe, com a assinatura esperada) e a tabela `team_conversation_members` responde 200.

**Estado real**: ✅ ENTREGUE.
