confere() {
  local obtido; obtido="$(psql_in -c "$3" 2>/dev/null)" || true
  [[ "$obtido" == "$2" ]] || fail "$1: esperado '$2', obtido '$obtido'"
  printf '[PASS] %s\n' "$1"
}

caso() { # $1=rotulo $2=pessoa $3=papel $4=motivo $5=esperado
  confere "$1" "$5" "SELECT public.encerra('$2', '$3', '$4')"
}
etiqueta() { # $1=rotulo $2=pessoa $3=papel $4=etiqueta $5=tira antes $6=esperado
  confere "$1" "$6" "SELECT public.etiqueta('$2', '$3', '$4', $5)"
}

atende=11111111-1111-1111-1111-111111111111; outra=22222222-2222-2222-2222-222222222222
caso 'quem atende resolve: sequencia e pesquisa' "$atende" authenticated resolved 'sequencia=1 pesquisa=1 aviso=0 fechada=1'
caso 'cliente resolveu sozinho: sequencia e pesquisa' "$atende" authenticated self_resolved 'sequencia=1 pesquisa=1 aviso=0 fechada=1'
caso 'automacao ou servidor resolve: sequencia, sem pesquisa' '' service_role resolved 'sequencia=1 pesquisa=0 aviso=0 fechada=1'
caso 'rotina do banco resolve: sequencia, sem pesquisa' '' '' resolved 'sequencia=1 pesquisa=0 aviso=0 fechada=1'
for motivo in spam duplicate transferred no_response inactivity; do
  caso "$motivo: nem sequencia nem pesquisa" "$atende" authenticated "$motivo" 'sequencia=0 pesquisa=0 aviso=0 fechada=1'
done
caso 'quem nao atende nao comeca a sequencia, e fica sabendo' "$outra" authenticated resolved 'sequencia=0 pesquisa=1 aviso=1 fechada=1'
etiqueta 'pessoa poe a etiqueta (outra caixa): o servidor encerra, sem autor e sem pesquisa' "$atende" authenticated resolvido false 'fila=1 fechada=1 autor=0 sequencia=1 pesquisa=0 aviso=0 pendente=0'
etiqueta 'servidor poe a etiqueta: roda na hora, sem fila' '' service_role resolvido false 'fila=0 fechada=1 autor=0 sequencia=1 pesquisa=0 aviso=0 pendente=0'
etiqueta 'etiqueta sem automacao nao dispara as outras' "$atende" authenticated vip false 'fila=0 fechada=0 autor=0 sequencia=0 pesquisa=0 aviso=0 pendente=0'
etiqueta 'servidor com etiqueta sem automacao nao dispara as outras' '' service_role vip false 'fila=0 fechada=0 autor=0 sequencia=0 pesquisa=0 aviso=0 pendente=0'
etiqueta 'automacao desligada nao entra na fila' "$atende" authenticated desligada false 'fila=0 fechada=0 autor=0 sequencia=0 pesquisa=0 aviso=0 pendente=0'
etiqueta 'etiqueta retirada antes da rotina nao dispara' "$atende" authenticated resolvido true 'fila=1 fechada=0 autor=0 sequencia=0 pesquisa=0 aviso=0 pendente=0'
etiqueta 'acao que falha avisa quem pos a etiqueta' "$atende" authenticated falha false 'fila=1 fechada=0 autor=0 sequencia=0 pesquisa=0 aviso=1 pendente=0'
etiqueta 'automacao que quebra avisa e nao trava a fila' "$atende" authenticated para false 'fila=1 fechada=0 autor=0 sequencia=0 pesquisa=0 aviso=1 pendente=0'
passos() { # $1=rotulo $2=pessoa $3=papel $4=etiqueta $5=passos $6=esperado [$7=atendente]
  confere "$1" "$6" "SELECT public.passos('$2', '$3', '$4', '$5', ${7:-'aa000000-0000-0000-0000-000000000001'})"
}
passos 'mesma conversa: tirar e por de novo nao repete' "$atende" authenticated lead EE 'mensagens=Ola avisados=-'
passos 'encerrada e ainda nao reaberta: nao repete' "$atende" authenticated lead EFE 'mensagens=Ola avisados=-'
passos 'conversa seguinte do mesmo cliente: roda de novo, uma vez' "$atende" authenticated lead EFREE 'mensagens=Ola+Ola avisados=-'
passos 'automacao que manda e encerra nao repete' "$atende" authenticated fim EE 'mensagens=Tchau avisados=-'
passos 'servidor repete a etiqueta: nao repete a mensagem' '' service_role lead EE 'mensagens=Ola avisados=-'
passos 'servidor, conversa seguinte: roda de novo' '' service_role lead EFRE 'mensagens=Ola+Ola avisados=-'
passos 'automacao criada depois roda, e a antiga nao repete' '' service_role lead ENE 'mensagens=Ola+Nova avisados=-'
passos 'notificacao chega ao login de quem atende, uma vez' "$atende" authenticated nota EE 'mensagens=- avisados=1'
passos 'notificacao sem atendente vai para o administrador' '' service_role nota E 'mensagens=- avisados=2' NULL

if psql_in -c "SET ROLE authenticated; SELECT public.contact_conversation_key(gen_random_uuid())" >/dev/null 2>&1; then fail 'pessoa logada nao deveria executar contact_conversation_key'; fi
printf '[PASS] pessoa logada nao executa contact_conversation_key\n'
for chamada in 'SELECT count(*) FROM public.automation_tag_events' 'SELECT public.run_automation_tag_events(1)' "SELECT public.enroll_followup_sequence(gen_random_uuid(), 'ticket_resolved')"; do
  if psql_in -c "SET ROLE authenticated; $chamada" >/dev/null 2>&1; then fail "pessoa logada nao deveria poder: $chamada"; fi
  printf '[PASS] pessoa logada nao executa: %s\n' "$chamada"
done

confere 'por, tirar e por antes da rotina: uma mensagem so' 'mensagens=Ola historico=1 pendente=0' "SELECT public.repete('$atende', 'authenticated', 'antes')"
confere 'tirar e por depois da rotina: nao repete a mensagem' 'mensagens=Ola historico=1 pendente=0' "SELECT public.repete('$atende', 'authenticated', 'depois')"

psql_in -c 'ALTER TABLE public.followup_executions ADD CONSTRAINT quebra CHECK (false) NOT VALID'
caso 'a sequencia quebra: a conversa fecha e quem encerrou e avisado' "$atende" authenticated resolved 'sequencia=0 pesquisa=1 aviso=1 fechada=1'

printf '\n[OK] contrato de acompanhamento, pesquisa e automacao por etiqueta verificado\n'
