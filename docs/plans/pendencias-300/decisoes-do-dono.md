# Decisões do dono

O dono aprovou em 2026-12-23 as recomendações de todas as perguntas. Onde a resposta traz uma condição, ela vale antes de executar. Onde a recomendação é não fazer, não faça. Aprovar a pergunta não dispensa as regras do AGENTS.md para migration em produção, segredos e CI.

## D01 🔒 (E317)
Pergunta e opções no anexo privado.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D02 (E341)
Quando o WhatsApp bloquear um número e depois liberar, o sistema deve voltar a enviar aos poucos sozinho?

- Sim: 2 horas só respondendo e 3 dias sem campanha (o que o manual já manda)
- Sim, com outros prazos (diga quais)
- Não, o manual seguido à mão basta

Recomendação: Sim, com os prazos do manual: evita um segundo bloqueio por esquecimento.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D03 (E342)
Quer preparar o robô de primeiro atendimento (lista oficial de assuntos, limite de repasses e um modo de teste em que ele só sugere e não envia)?

- Sim, com o modo de teste desligado até você ligar numa conexão
- Só a lista de assuntos e o limite de repasses, sem custo de IA
- Não usar robô

Recomendação: Sim, com o modo de teste desligado: permite avaliar o robô antes de ele falar com cliente; o custo de IA só existe quando ligar.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D04 (E497)
No gráfico de volume, de onde vem a capacidade máxima de atendimento?

- Somar o limite de conversas de cada atendente presente
- Um número fixo que você informa
- Não mostrar capacidade

Recomendação: Somar o limite de cada atendente presente: o número já existe no cadastro e se ajusta sozinho.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D05 (E498)
Os atendentes precisam enviar e ver um produto do catálogo como um cartão (foto, nome, preço e link) dentro da conversa?

- Sim
- Não, mandar foto e link basta

Recomendação: Sim, na forma simples (imagem, nome, preço e link). É melhoria de baixa prioridade.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D06 (E499)
O WhatsApp que usamos permite outros recursos. Quais valem a pena no sistema?

- Fixar, silenciar e marcar áudio como ouvido
- Esses e também carrossel, comunidade, canal e enquete
- Nenhum

Recomendação: Só fixar, silenciar e áudio ouvido: são os de uso diário no atendimento.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D07 (E500)
No quadro de tarefas, 'últimos 7 dias' deve ser 168 horas contadas de agora ou 7 dias do calendário?

- 7 dias do calendário
- 168 horas, como está hoje

Recomendação: 7 dias do calendário: é como as pessoas entendem e como o histórico da conversa já funciona.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D08 (E501)
Quer que o sistema leia o texto de fotos e documentos recebidos usando IA (tem custo por leitura)?

- Sim, só quando o atendente clicar, dentro do limite de gasto de IA
- Sim, automaticamente em tudo que chegar
- Não

Recomendação: Só quando o atendente clicar: o gasto fica controlado e dá para medir se é útil.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D09 🔒 (E343)
Pergunta e opções no anexo privado.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D10 (E526)
Quer ver a bolinha 'Online' do cliente na lista de conversas? Saber de todos exigiria pedir essa informação ao WhatsApp contato por contato, com risco de bloqueio do número.

- Mostrar só quando a informação já tiver chegado
- Pedir a informação de todos os contatos da lista
- Não mostrar na lista

Recomendação: Mostrar só o que já chega: sem custo e sem risco para o número.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D11 (E548)
O plano antigo previa poder trocar de sistema de clientes por configuração e criar grupos de contatos fora das campanhas. Ainda quer isso?

- Não: o Singu continua o único e os grupos ficam só nas campanhas
- Sim, quero trocar de sistema por configuração
- Sim, quero grupos de contatos na tela de contatos

Recomendação: Não: o Singu é o sistema de clientes e as campanhas já têm grupos.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D12 (E352)
Cada mensagem de disparo em massa (Multiplix) deve aparecer no histórico do cliente dentro do Singu?

- Sim, uma anotação por cliente em cada disparo
- Só quando o cliente responder
- Não

Recomendação: Sim: a equipe passa a ver no Singu que o cliente já foi contatado.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D13 (E356)
Como registrar a autorização do cliente para receber mensagens (LGPD)?

- Um só 'autorizado / não autorizado', guardando também por onde e por qual motivo, e o atendente pode registrar
- Separado por assunto (promoções, avisos etc.) e por canal
- Deixar como está: só administrador altera

Recomendação: A primeira: resolve o registro no dia a dia sem criar um cadastro complicado.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D14 (E345)
Quando uma mensagem ou um cliente é apagado, o registro das tentativas de envio deve continuar guardado?

- Sim, sem o texto e sem dados pessoais
- Sim, completo
- Não, apagar junto (como hoje)

Recomendação: Guardar sem dados pessoais: serve de prova de envio e respeita a LGPD.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D15 (E528)
Há uma tabela antiga de convites de departamento, vazia e sem uso. Pode apagar do banco?

- Apagar (só se estiver vazia) e criar a troca de departamento com controle
- Manter a tabela e criar só a troca de departamento
- Não mexer

Recomendação: Apagar, já que está vazia, e criar a troca de departamento.
Resposta: **aprovada a recomendação** (dono, 2026-12-23). Apagar somente se a tabela continuar vazia na hora.

## D16 (E547)
A tela do Google Agenda é só demonstração. Quer a integração de verdade?

- Não: remover a tela
- Sim: criar a integração (precisa de conta no Google e manutenção)
- Deixar como está

Recomendação: Remover: ninguém consegue usar hoje e a tela promete o que não faz.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D17 (E549)
O sistema deve enviar ao cliente a pesquisa 'de 0 a 10, quanto nos recomendaria?' (NPS)?

- Sim, desligada até você ligar, no máximo 1 a cada 90 dias por cliente
- Não enviar; só registrar respostas à mão
- Sim, ligada desde já

Recomendação: A primeira: fica pronta e você decide quando ligar.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D18 🔒 (E368)
Pergunta e opções no anexo privado.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D19 (E389)
Quando uma atualização do sistema falhar, quer receber aviso no seu WhatsApp?

- Sim, no meu número
- Sim, num grupo da TI
- Não, o registro no GitHub basta

Recomendação: Sim, no seu número: hoje a falha só fica registrada num lugar que você não acompanha, e o custo é zero (n8n e Evolution já existem).
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D20 (E391)
Qual atendente pode testar ligações com áudio real (cerca de 9 situações), e em que dia e horário?

- Indicar atendente e horário
- Você mesmo testa
- Adiar até a telefonia entrar em uso

Recomendação: Indicar um atendente por cerca de 1 hora antes de liberar ligações para a equipe.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D21 (E392)
Podemos apagar os áudios e arquivos de WhatsApp que ficaram guardados sem estar ligados a nenhuma mensagem?

- Primeiro só listar e você aprova antes de apagar
- Apagar automaticamente após 7 dias
- Não apagar nada

Recomendação: Primeiro listar e aprovar: apagar não tem volta.
Resposta: **aprovada a recomendação** (dono, 2026-12-23). Só listar; apagar exige nova aprovação sobre a lista.

## D22 (E567)
Quer que os pontos dos atendentes tenham histórico, com +20 por atendimento encerrado e +10 por primeira resposta dentro do prazo?

- Sim, com esses valores
- Sim, com outros valores
- Não, manter como está

Recomendação: Sim: além do histórico, impede ganhar pontos duas vezes ao reabrir a mesma conversa.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D23 (E568)
Quer contratar o Sentry (serviço externo que registra erros do sistema)?

- Não agora: retirar a tela que não funciona
- Sim, plano gratuito
- Sim, plano pago

Recomendação: Não agora: é um serviço externo a mais e o sistema ainda não tem usuários.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D24 🔒 (E569)
Pergunta e opções no anexo privado.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D25 (E570)
A empresa usa e-mail do Outlook/Microsoft no atendimento, além do Gmail?

- Não, só Gmail
- Sim, usa Outlook

Recomendação: Só Gmail, salvo se hoje existir caixa de atendimento no Outlook.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D26 (E396)
Para medir se a IA está ajudando: o que conta como sugestão aceita, e quem vê o painel?

- Aceita = enviada igual ou com pouca mudança; muito reescrita = editada; não enviada = descartada. Admin e supervisor veem os totais
- Aceita = só a enviada sem nenhuma mudança. Admin e supervisor veem
- Não criar o painel agora

Recomendação: A primeira: usa a medida de edição que o sistema já grava, e mostra totais sem expor o texto das mensagens.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D27 (E574)
O atendente precisa poder corrigir a transcrição de um áudio quando a IA erra?

- Sim: quem atende a conversa corrige, o texto original fica guardado e a correção é só interna. Vozes continuam na lista fechada atual
- Sim, e criar também um cadastro de vozes com responsável e cancelamento
- Não: fica só a transcrição automática

Recomendação: A primeira: corrige erros sem perder o original; a lista fechada de vozes já impede voz não autorizada.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D28 (E398)
Quais assistentes de IA para o negócio você quer: resumo do pedido (briefing), preço e margem, cotação de fornecedores, prazo, versões de arte, logística, financeiro, ajuda interna?

- Só o briefing comercial agora (finalidade, quantidade, orçamento, data); os outros depois que o briefing for usado
- Briefing e mais alguns (dizer quais); exigem ter os dados de preço, prazo e fornecedor no sistema
- Nenhum

Recomendação: A primeira: o briefing só precisa da conversa; os demais dependem de dados que o Zapp não tem hoje.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D29 (E397)
Para saber se as respostas da IA são confiáveis é preciso uma pessoa revisar 200 casos reais (sem nomes e telefones) e pagar as chamadas de IA do teste. Aprova, e quem revisa?

- Sim, com teto de gasto definido por você e um supervisor revisando em lotes de 50
- Começar só com 50 casos e decidir depois (a meta de 200 fica em aberto)
- Não medir agora

Recomendação: A primeira: sem isso nenhuma meta de qualidade pode ser dada como cumprida, e os lotes de 50 permitem parar se o custo ou o trabalho não compensar.
Resposta: **aprovada a recomendação** (dono, 2026-12-23). Falta o dono definir o teto de gasto; sem o teto, não rodar o teste.

## D30 (E575, E576)
Você quer que a IA execute ações no sistema depois que uma pessoa aprovar?

- Sim, começando só com criar tarefa e agendar retorno, sempre com aprovação
- Sim, com mais ações (dizer quais)
- Não: a IA só sugere texto, como hoje

Recomendação: A primeira: ações de baixo risco, reversíveis, sem enviar mensagem a cliente. Fica por último, depois de medir a qualidade.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D31 (E399)
Antes de liberar as funções de IA para todos, haverá um período de teste com poucas pessoas? Quem diz que está aprovado?

- Sim: 2 ou 3 atendentes por duas semanas, um supervisor ou você dá o aceite por função
- Liberar direto para todos, só com o botão de desligar testado
- Adiar até haver usuários no sistema

Recomendação: A primeira: é barato e permite desligar uma função com problema antes que afete todo mundo.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D32 (E395)
O administrador deve ver as contas de e-mail conectadas por todos (endereço, situação da conexão e erros, sem ler os e-mails)?

- Sim, só o administrador
- Sim, administrador e supervisor
- Não: cada um vê apenas a própria

Recomendação: Só o administrador: serve para perceber conta desconectada sem abrir o conteúdo de ninguém.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D33 (E403)
No painel da sala de crise, o que você quer chamar de transferência "parada"? Hoje, quando alguém transfere uma conversa, ela já passa direto para o novo atendente, sem ele precisar aceitar.

- Manter a transferência direta e mostrar as das últimas 24 horas que o novo atendente ainda não respondeu, as atrasadas e as que estouraram o prazo
- Criar um passo de aceite: o novo atendente precisa aceitar, e há escalonamento se demorar (muda o dia a dia da equipe e é bem maior)
- Não fazer esse painel

Recomendação: A primeira: resolve o acompanhamento sem criar um clique a mais para a equipe.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D34 (E410)
Para avisar quando o catálogo de produtos do fornecedor começar a falhar, você quer contratar o Sentry (serviço externo de monitoramento, com possível custo) ou usar os alertas que o próprio sistema já tem?

- Usar os alertas do próprio sistema, sem custo
- Ligar o Sentry (criar conta, informar a chave e aceitar o custo do plano)
- Não fazer alerta

Recomendação: Usar os alertas do próprio sistema.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D35 (E427)
O sistema guarda registros técnicos de desempenho (não são conversas nem clientes). Posso apagar automaticamente os que têm mais de 7 dias?

- Sim, apagar os com mais de 7 dias
- Sim, mas guardar 30 dias
- Não apagar automaticamente

Recomendação: Sim, mas guardar 30 dias
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D36 (E429)
Quer um serviço de fora que confira de minuto em minuto se o sistema está no ar e avise quando cair?

- Serviço gratuito (confere a cada 5 minutos)
- Serviço pago de 1 minuto (custo mensal pequeno)
- Não contratar; ficar com a verificação de hora em hora

Recomendação: Serviço gratuito (confere a cada 5 minutos)
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D37 (E438)
Dois testes só podem ser feitos num celular de verdade (teclado aberto na tela e som do vídeo no iPhone). Quem testa?

- Você, com um roteiro curto (uns 10 minutos)
- Outra pessoa da empresa que tenha iPhone
- Deixar registrado como não testado

Recomendação: Outra pessoa da empresa que tenha iPhone, com o roteiro
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D38 (E416)
Qual o menor tamanho de letra aceito no sistema? Hoje há rótulos de 9 e 10 pontos.

- Piso de 10 (mantém as telas compactas)
- Piso de 11 (mais legível, telas um pouco mais folgadas)

Recomendação: Piso de 10; em Contatos segue 11, como já planejado
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D39 (E607)
Um documento antigo propõe trocar o cabeçalho de todas as telas, pôr um fundo estrelado e reorganizar como o sistema carrega por dentro. Vale fazer?

- Não fazer; registrar que o padrão atual fica
- Fazer só o cabeçalho e o botão de voltar
- Fazer tudo, com plano próprio

Recomendação: Não fazer; registrar que o padrão atual fica
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D40 (E435)
Para liberar de vez os recursos de IA falta uma pessoa revisar 200 respostas e alguém decidir o que liga. Quem faz?

- Você revisa e decide
- Um atendente experiente revisa e você decide
- Adiar a liberação formal

Recomendação: Um atendente experiente revisa e você decide
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D41 (E613)
Quando duas mudanças entram juntas, o teste automático da anterior às vezes é cancelado. Testar todas custa um pouco mais de máquina. Nos últimos dias medidos não houve cancelamento. O que prefere?

- Manter como está
- Testar todas as mudanças

Recomendação: Manter como está
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D42 (E445, E463, E466, E467)
Para provar que os envios funcionam é preciso mandar mensagens de verdade para celulares da própria equipe (ensaio de campanha com 50 pessoas, teste de áudio e de botões). Podemos fazer? Quais números e por qual número de WhatsApp da empresa?

- Sim, 50 números da equipe saindo por um chip secundário
- Sim, saindo pelo número principal num sábado, bem devagar (4 por minuto)
- Não fazer envio real por enquanto

Recomendação: Primeira opção: protege o número principal. Informe os números da equipe (um Android e um iPhone entre eles).
Resposta: **aprovada a recomendação** (dono, 2026-12-23). Falta o dono informar os números da equipe e o chip secundário; sem isso, não enviar.

## D43 (E468)
Depois do ensaio dar certo, você autoriza uma primeira campanha pequena para clientes de verdade e, após 7 dias sem problema, marcar essa versão do Talk X como oficial?

- Sim: até 50 clientes que já conversam conosco
- Sim: outro público (informe qual)
- Ainda não

Recomendação: Até 50 clientes que já conversaram conosco e aceitam receber mensagens; você aprova o texto antes.
Resposta: **aprovada a recomendação** (dono, 2026-12-23). O texto da mensagem ainda precisa da aprovação do dono antes do envio; só depois do ensaio (D42) dar certo.

## D44 (E469)
Os testes automáticos de envio, CRM e campanha precisam de um usuário de teste, contatos fictícios e um número que possa receber mensagens. Podemos criar isso no sistema em uso?

- Sim, usuário de teste com pouco acesso e contatos marcados como teste
- Criar um ambiente separado só para testes (mais caro e demorado)
- Não criar; testes continuam sem provar o envio

Recomendação: Primeira opção, com envio permitido só para um número autorizado por você.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D45 (E439)
Quando o WhatsApp bane ou pausa um número, ele volta frágil. Por quantos dias o sistema deve impedir conversa nova e campanha nesse número (responder quem já fala continua liberado)?

- 3 dias
- 7 dias
- Não bloquear, só avisar

Recomendação: 7 dias, com um administrador podendo liberar antes, registrando o motivo.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D46 (E460)
Gerar voz por IA é cobrado por letra. Qual o limite de gasto por envio e por departamento? Acima dele o sistema pede uma confirmação.

- 20 mil caracteres por envio e 100 mil por departamento ao mês
- 50 mil por envio e 300 mil por departamento ao mês
- Sem limite, só mostrar a estimativa

Recomendação: 20 mil por envio e 100 mil por departamento ao mês; aumentar depois de ver o uso real.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D47 (E625)
Um item antigo pede central de notificações em vários canais, exportação automática e limpeza de arquivos sem uso. A exportação já é proibida no sistema. O que fazer com o resto?

- Só um relatório semanal dos arquivos sem uso, sem apagar nada
- Relatório e também apagar os arquivos sem uso (irreversível)
- Também construir a central de notificações (WhatsApp interno, e-mail)

Recomendação: Só o relatório. Os avisos atuais dentro do sistema já atendem.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D48 (E475, E628)
Os segmentos do Talk X (as listas de público) devem ter etiquetas próprias para organizar e filtrar? Em 12/10 você mandou não usar etiquetas, mas aquela ordem citava as de contato e de conversa.

- Não: sem etiquetas também nos segmentos
- Sim: etiquetas só nos segmentos, como nos modelos de mensagem

Recomendação: Não. Busca, origem, status e responsável já bastam e evita trazer de volta o que você mandou tirar.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D49 (E314)
A partir de que hora o Talk X deve parar de enviar mensagens à noite? Hoje está gravado 22h às 8h e domingo; o plano original dizia 21h às 8h e domingo.

- 21h às 8h
- Manter 22h às 8h

Recomendação: 21h às 8h: é o padrão documentado e reduz reclamação e risco de bloqueio do número. Se preferir manter 22h, a etapa não é feita.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## D50 (E492)
Dentro do Talk X, você quer só resolver os contatos que o sistema não conseguiu ligar ao CRM, ou também importar planilhas e contatos do CRM?

- Só resolver vínculos pendentes e conflitos
- Importação completa (planilha e CRM) com vínculo

Recomendação: Só resolver vínculos: a decisão de 12/10 (ADR-011) diz que o Zapp não importa nem exporta contatos.
Resposta: **aprovada a recomendação** (dono, 2026-12-23).

## Terceira rodada (planos do Hermes): respostas

Aprovadas em 2026-12-24, exceto a D67. Condições valem antes de executar; a aprovação não dispensa as regras do AGENTS.md para migration em produção, segredos, CI e exclusão de dados.

## D51 🔒 (E639)
Pergunta e opções no anexo privado.
Resposta: **aprovada a recomendação** (dono, 2026-12-24).

## D52 🔒 (E641)
Pergunta e opções no anexo privado.
Resposta: **aprovada a recomendação** (dono, 2026-12-24).

## D53 🔒 (E648)
Pergunta e opções no anexo privado.
Resposta: **aprovada a recomendação** (dono, 2026-12-24).

## D54 🔒 (E656)
Pergunta e opções no anexo privado.
Resposta: **aprovada a recomendação** (dono, 2026-12-24).

## D55 (E663)
Já está aprovado ensaiar com celulares da própria equipe. Podemos agora fazer o piloto do Multiplix com envios reais a fora da empresa (5 de Compras para fornecedores e 3 de Logística para transportadoras)? Quem opera em cada área e por qual número de WhatsApp?

- Sim, indico os operadores e o número
- Primeiro só para celulares da própria equipe
- Ainda não

Recomendação: Sim, com operador indicado, poucos destinatários por vez e você aprovando o texto do primeiro envio de cada área.
Resposta: **aprovada a recomendação** (dono, 2026-12-24). Antes de qualquer envio para fora da empresa: ensaio interno (D42) concluído, operador e número indicados pelo dono e texto do primeiro envio de cada área aprovado por ele.

## D56 (E663, E664)
Quem deve poder disparar no Multiplix até o piloto terminar, e depois dele?

- Durante o piloto só administradores e supervisores; depois, os atendentes também
- Atendentes, supervisores e administradores desde já
- Só administradores e supervisores, sempre

Recomendação: A primeira: o teste fica controlado e a volta se faz com um comando.
Resposta: **aprovada a recomendação** (dono, 2026-12-24).

## D57 (E671)
Por quanto tempo guardar os áudios e arquivos criados no Multiplix?

- O que foi enviado fica como o histórico; o que nunca foi enviado é listado após 30 dias para você aprovar a exclusão
- Apagar tudo após um prazo, inclusive o enviado
- Guardar tudo para sempre

Recomendação: A primeira: preserva a prova do que foi enviado e não acumula rascunhos; nada é apagado sem sua aprovação.
Resposta: **aprovada a recomendação** (dono, 2026-12-24). Excluir arquivo exige aprovação do dono sobre a lista.

## D58 (E672)
Se o contato responder no meio de um envio com várias mensagens, o sistema deve parar de mandar as que faltam?

- Quem cria o disparo escolhe (padrão: continuar)
- Sempre parar
- Sempre continuar

Recomendação: Quem cria escolhe: parar serve para acompanhamento, continuar serve para um conjunto de documentos.
Resposta: **aprovada a recomendação** (dono, 2026-12-24).

## D59 (E680)
Quer que as ligações por telefone (VoIP) sejam gravadas?

- Gravar só quando o novo provedor de telefonia gravar, avisando o cliente
- Não gravar (retirar o player)
- Deixar como está até contratar o provedor

Recomendação: A primeira: sem montar gravação própria, com aviso ao cliente por causa da LGPD.
Resposta: **aprovada a recomendação** (dono, 2026-12-24).

## D60 (E684)
Se alguma análise de IA demorar muito, ela pode rodar em segundo plano, com o aviso "processando"?

- Sim, só para as que medidamente passam de 20 segundos
- Não, o atendente espera na tela

Recomendação: A primeira: medir antes evita mexer sem necessidade.
Resposta: **aprovada a recomendação** (dono, 2026-12-24).

## D61 (E699)
Quer usar mais de um número de WhatsApp no sistema? Para testar antes é preciso um segundo chip da empresa.

- Sim: testar com um segundo chip e só então ligar
- Não por enquanto: manter um número só
- Ligar sem testar

Recomendação: A primeira: sem o teste há risco de resposta sair pelo número errado.
Resposta: **aprovada a recomendação** (dono, 2026-12-24). Condição: segundo chip disponível e teste aprovado antes de ligar.

## D62 🔒 (E700)
Pergunta e opções no anexo privado.
Resposta: **aprovada a recomendação** (dono, 2026-12-24).

## D63 (E708)
Quer ver no Multiplix quantas pessoas ouviram o áudio, além de quantas leram?

- Sim
- Não, 'Lida' basta

Recomendação: Sim: é barato e mostra se o áudio está funcionando.
Resposta: **aprovada a recomendação** (dono, 2026-12-24).

## D64 (E709)
É preciso mandar um arquivo diferente para cada contato no mesmo disparo (por exemplo, proposta individual)?

- Não: o arquivo é igual para todos, com aviso claro; o individual vai pela conversa
- Sim: ligar um arquivo a cada contato, com conferência antes

Recomendação: Não por agora: é trabalhoso e o erro seria mandar a proposta de um cliente a outro.
Resposta: **aprovada a recomendação** (dono, 2026-12-24).

## D65 (E712, E713)
Quer IA no Multiplix para resumir respostas, sugerir tarefas e ajudar a escrever a mensagem? (tem custo por uso)

- Sim, só quando alguém clicar, dentro do limite de gasto de IA, depois do piloto
- Só a ajuda para escrever
- Não

Recomendação: Sim, só sob clique e depois do piloto: o gasto fica controlado.
Resposta: **aprovada a recomendação** (dono, 2026-12-24). Condição: teto de gasto definido (D29).

## D66 (E721)
Quer criar um lembrete de retorno direto de uma ligação?

- Sim, como tarefa ligada à ligação
- Não

Recomendação: Sim: é pequeno e evita retorno esquecido.
Resposta: **aprovada a recomendação** (dono, 2026-12-24).

## D67 (E722)
Quer exportar a lista de ligações para planilha?

- Sim, só administrador e supervisor com permissão de download
- Não

Recomendação: Sim, restrito a essas pessoas, porque o arquivo leva nome e telefone de clientes.
Resposta: _pendente_ — a recomendação contraria o ADR-011 (o Zapp não exporta nem importa); o dono precisa decidir se abre exceção.

## D68 (E729)
Quer registrar na ficha como o cliente prefere ser atendido (canal, horário, tratamento, formato)?

- Sim, preenchido só pelo atendente
- Não

Recomendação: Sim: é simples e a IA não adivinha nada.
Resposta: **aprovada a recomendação** (dono, 2026-12-24).

## D69 (E730)
O que o "rascunho de campanha por IA" deve montar?

- Nome, texto e sugestão de público; você revisa e agenda
- Também escolher mídia e horário
- Não fazer: a variação de texto basta

Recomendação: A primeira: o que afeta o envio continua na sua mão.
Resposta: **aprovada a recomendação** (dono, 2026-12-24).

## D70 (E732)
Quer um resumo automático da operação? Com que frequência e para quem?

- Todo dia útil de manhã, para o supervisor de cada equipe, dentro do sistema
- Semanal, só para admin
- Não fazer

Recomendação: A primeira.
Resposta: **aprovada a recomendação** (dono, 2026-12-24).

## D71 (E733, E734, E735, E736)
A E501 deixa para "depois de medir o uso" comparar anexos, buscar fotos e documentos, achar produto por foto e conferir arte. Quando fazer?

- Depois que "Ler conteúdo" estiver em uso: primeiro divergências e busca por texto, depois foto e arte
- Fazer tudo junto com a leitura de arquivos
- Não fazer

Recomendação: A primeira: só há gasto maior se a leitura se mostrar útil.
Resposta: **aprovada a recomendação** (dono, 2026-12-24).

## D72 (E736, E737, E738, E739, E740, E741)
Os assistentes de preço, cotação, prazo, arte, logística, financeiro e ajuda interna ficaram para depois que o briefing for usado (sua decisão D28). Quando chegar a hora, de onde vêm os dados?

- O próprio vendedor informa dentro do Zapp; sem integração
- Buscar no ERP/Bitrix (projeto de integração)
- Não fazer esses assistentes

Recomendação: A primeira: começa sem custo de integração e mostra quais valem a pena.
Resposta: **aprovada a recomendação** (dono, 2026-12-24).

## D73 (E754)
Um teste de invasão é uma empresa de fora tentando entrar no sistema para achar falhas. É pago. Quer contratar?

- Não agora: revisão interna a cada 3 meses e rever antes de abrir o sistema a mais gente
- Sim, contratar agora
- Não, e não rever

Recomendação: A primeira: ainda não há usuários; vale rever antes de abrir o sistema a mais gente.
Resposta: **aprovada a recomendação** (dono, 2026-12-24).

## D74 (E755)
O repositório tem 533 ramos de trabalho antigos. Posso apagar os que não são mais necessários, guardando antes uma cópia de todos no seu computador?

- Sim: guardar cópia, apagar os já aproveitados e me mostrar a lista do resto
- Sim: guardar cópia e apagar todos os antigos sem trabalho aberto
- Não apagar nada

Recomendação: A primeira: limpa a maior parte sem risco de perder trabalho ainda não aproveitado.
Resposta: **aprovada a recomendação** (dono, 2026-12-24). Aprovados a cópia e a lista; apagar só depois de o bundle ser verificado e o dono aprovar a lista.

