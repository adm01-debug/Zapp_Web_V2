# Decisão — cartão t_d65a5918 (integração das 5 correções em dia/2026-10-09)

## O que o cartão pede
Levar 5 pacotes já aprovados para a branch dia/2026-10-09 "pelo caminho do integrador/dono",
com 2 critérios de aceite verificáveis:
- CMD1: existir `supabase/migrations/20261005224959_inbound_message_effects_outbox.sql` em dia/2026-10-09
- CMD2: algum arquivo de dia/2026-10-09 conter `p_opt_out_decision`

## Estado medido agora (15/10/2026 23:40, leitura em ~/projetos/Zapp_Web_V2)
- CMD1 em dia/2026-10-09: `git cat-file -e ...` -> rc=128 (path does not exist)
- CMD2 em dia/2026-10-09: `git grep -l p_opt_out_decision dia/2026-10-09` -> rc=1 (nenhum arquivo)
- CMD1 em dia/2026-10-15 (ponta viva): rc=128 (continua ausente)
- CMD2 em dia/2026-10-15: vazio
- dia/2026-10-09 é ancestral de dia/2026-10-15 (rc=0; 572 commits à frente) -> o objeto outbox não
  existe em NENHUMA branch de dia integrada.
- Nenhuma branch v2/ das 5 entregas (shas d351539aef, 6c6e0cb3a2, fbcdcff1ad, aa8651233b, f4a97b0485)
  existe mais: workspaces foram limpos, as branches sumiram.

## Por que nenhum agente consegue cumprir
1. `integrador/integrar.sh` recusa agente por design (checa a variável das guardas e sai 75).
   Só Claude/timer roda a integração.
2. Push/merge/deploy em branch de dia é decisão e ação do Joaquim (regras 07-08/10). A guarda bloqueia
   o agente de escrever em ~/projetos e de mexer na branch de dia.
3. As 5 entregas aprovadas não existem mais como branches -> não há o que cherry-pickar/integrar.

## Opções (Joaquim decide)
A) Reintegrar: rodar o integrador como Claude/timer sobre os 5 cartões de origem e então conferir
   CMD1/CMD2 em dia/2026-10-09 (ou realinhar o critério para a ponta do dia).
B) Aposentar o cartão: o objetivo mudou de forma — os objetos não estão no dia e as branches morreram;
   o cartão pode ser fechado como obsoleto.
C) Repontar o cartão para a ponta viva (dia/2026-10-15) e reescrever os critérios de aceite.

Sem decisão, o cartão fica bloqueado (needs_input). Não é tarefa de agente.
