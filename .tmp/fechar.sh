#!/usr/bin/env bash
WS=/home/joaquim_ataides/hermes-workspaces/Zapp_Web_V2/ci-db-guard-message-attempts-2610131909c7ad
cd "$WS" || exit 99
export HERMES_KANBAN_TASK=t_fad10863
hermes-tarefa-fechar "ci(db-guard): executar o teste de banco do message_attempts no db-guard" .tmp/relato.md > .tmp/fechar.log 2>&1
echo "RC=$?" >> .tmp/fechar.log
