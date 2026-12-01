# 00 · Resumo para o dono

> Auditoria de qualidade do Zapp Web V2 · 22 e 23 de novembro de 2026 · somente leitura, nada foi alterado
> no sistema · commit auditado `d19cc8d0` · banco de produção `tnnnlkbymytvtqngbbqh`

> ## Antes de ler: o retrato é de 22 de novembro, mas foi todo reconferido em 1º de dezembro
>
> A auditoria olhou o sistema no dia 22/11. A publicação saiu em **01/12**, e nesse meio tempo entraram
> **156 mudanças** no sistema. Em 01/12 **todos os 114 problemas foram reconferidos** no sistema de hoje, e
> os que pareciam resolvidos passaram por uma segunda leitura feita para tentar derrubar essa conclusão (ela
> derrubou uma das oito). Em números:
>
> - **94 continuam exatamente como descritos.**
> - **11 mudaram de tamanho ou de lugar** — ainda são problemas, mas menores ou em outro ponto. Cinco deles
>   caíram de gravidade.
> - **4 acabaram**: o teste de qualidade de código passou a rodar no servidor e agora barra PR com problema
>   novo; a trava que impedia qualquer envio deixou de atrapalhar; a aba "Jornada" do contato foi ligada
>   (2.655 linhas que estavam construídas e desligadas agora rodam); e duas tarefas de CI fantasmas foram
>   fechadas.
> - **3 já não eram problema** e seguem assim.
> - **1 ficou pela metade** (o módulo de campanhas do Talk X: o envio foi arrumado, o editor de template não).
> - **1 não deu para verificar**: a limpeza de variáveis da Vercel, porque o acesso desta sessão não alcança
>   o projeto que hospeda o site. Depende do senhor liberar.
>
> **O que isso muda para o senhor:** o plano continua valendo quase inteiro. Cinco das 300 etapas ficaram sem
> sentido e estão marcadas para não serem executadas; outras 50 ganharam uma linha dizendo o que mudou; e uma
> (a 012) foi reescrita porque a auditoria tinha errado o mecanismo do problema. Duas já estão em PR aberta
> esperando sua resposta.

## Em uma frase

O sistema **não está quebrado** — ele recebe e envia mensagem todos os dias, o banco é mais bem protegido do
que a média e os testes passam inteiros. O que ele tem é outra coisa: **regras que o senhor decidiu e o
sistema não cumpre**, **permissões mais largas do que o combinado** e **muita coisa construída que nunca foi
ligada**.

## O que está bom (e não deve ser mexido)

Vale dizer primeiro, porque a lista de problemas abaixo é longa e sozinha dá uma impressão errada:

- **Receber e enviar mensagem funciona.** 8.636 mensagens nos últimos 7 dias; a última de cliente em 21/11 às
  16h06, a última de atendente em 22/11 às 15h19. O documento `docs/PRONTO_PRODUCAO.md` diz que esses fluxos
  estão quebrados desde 1º de novembro — **ele está desatualizado**, e isso por si só fez as prioridades
  ficarem erradas por três semanas.
- **O envio de mensagem é cuidadoso.** Duplo clique, duas abas abertas, internet caindo no meio: o sistema já
  trata os três e não manda a mensagem duas vezes.
- **O banco está bem fechado.** Nenhuma tabela sem controle de acesso, nenhuma função perigosa mal
  configurada, e quem não entrou no sistema só consegue pedir redefinição de senha.
- **O código compila limpo e os 16.816 testes passam** (rodei os dois).

## Os 10 maiores riscos, em ordem

1. **Um supervisor pode tirar o senhor do sistema.** Hoje qualquer um dos supervisores consegue desativar as
   contas de administrador. A regra diz "Admins can update any profile", mas o que está escrito no banco
   libera supervisor também. O senhor perderia o acesso e não teria como se reverter sozinho.
2. **Um supervisor pode apagar a conexão do WhatsApp e parar o atendimento.** Existe **uma única** conexão
   ligada. Religar exige um QR Code novo, que pela sua decisão só o administrador pode fazer.
3. **A senha mestra do banco está guardada numa ferramenta de automação de fora (N8N).** Ela ignora todas as
   permissões do sistema. Se aquela conta for invadida — ou se alguém que saiu ainda tiver acesso a ela — a
   pessoa lê e apaga tudo: os 4 mil contatos, todas as conversas, os usuários.
4. **Qualquer atendente apaga contatos em lote.** O senhor decidiu que exclusão em massa é só do
   administrador; o sistema autoriza o atendente a limpar de uma vez todos os contatos da fila dele. A tela só
   responde "N contatos removidos".
5. **"Excluir contato" não exclui — só esconde.** Telefone, conversas, áudios e gravações de chamada
   continuam no banco. Há **1.022 contatos** nesse estado, e **620 deles também estão numa cópia de backup**
   que ficou no banco desde outubro. Pedido de exclusão de dados (LGPD) atendido pelo botão da tela **não foi
   atendido de verdade**; e o botão "solicitar exclusão permanente" só grava uma linha de registro entre 89
   mil, que nenhuma tela mostra a ninguém.
6. **O atendente não vê quando o WhatsApp cai.** O aviso existe na tela, mas as permissões do banco só
   deixam o administrador e o supervisor lerem o estado da conexão. Resultado: o atendente digita, envia, o
   sistema recusa e o cliente fica sem resposta. **A conexão está nesse estado agora** (ligada e com
   degradação ao mesmo tempo, dois campos contando histórias diferentes).
7. **O indicador de SLA está medindo o prazo errado e não avisa ninguém.** O prazo configurado em produção é
   de **5 minutos**, não os 15/30 que o senhor decidiu; o relógio não para à noite nem no fim de semana (quem
   escreve sábado à noite já aparece atrasado na segunda); e nunca saiu um único aviso por celular ou e-mail —
   a tabela de alertas tem **zero** registros.
8. **474 contatos estão parados há quase dois meses esperando entrar no CRM**, e o painel de execuções mostra
   verde a cada 2 minutos. O trabalho não anda; o que o painel mede é só se a chamada saiu.
9. **Qualquer pessoa logada baixa a foto e a lista completa de identificadores dos 4 mil clientes.** O
   arquivo de foto fica num depósito cuja regra só pergunta "está logado?", e o nome de cada arquivo é o
   identificador do contato. É uma base pronta para sair da empresa. (De quebra, a foto de **3.279 contatos**
   está quebrada na tela por um endereço gravado errado.)
10. **Metade dos perfis do sistema são contas de teste, duas delas com poder de administrador ou
    supervisor** — uma delas com 99 acessos, 885 mensagens enviadas e **218 contatos de verdade** sob a
    responsabilidade dela. Além do risco, isso contamina toda contagem por pessoa: painel, relatório, SLA.

## Quantos problemas, por gravidade

| gravidade | quantos | o que significa |
|---|---|---|
| **Crítica** | 8 | perda ou vazamento de dado, falha de segurança, ou fluxo principal parado |
| **Alta** | 33 | função importante falha ou dá resultado errado |
| **Média** | 34 | funciona com defeito ou fragilidade |
| **Baixa** | 39 | acabamento e limpeza |
| **total** | **114** | |

**82 deles foram medidos** (rodei a consulta ou o comando e vi o resultado); 31 foram verificados lendo o
código que roda. Três ficaram como suspeita, e cada um diz exatamente o que faltou para fechar.

**Sobre a confiança destes números:** cada problema encontrado passou por uma segunda verificação,
independente, feita para **derrubá-lo**. Dessa segunda rodada, **19 foram derrubados** e 16 tiveram a
descrição corrigida — três deles estavam completamente errados, inclusive um que dizia que "4 dos 6
atendentes não conseguem trabalhar" (eram contas de teste) e outro que dizia que a reconciliação de envio
estava com endereço errado (o trecho nunca é executado). Esses erros estão registrados no relatório, com a
correção ao lado, de propósito: é o que impede a próxima auditoria de reabrir a mesma suspeita.

## Um problema que apareceu na hora de publicar — e que já foi resolvido

**Resolvido.** Guardo o relato porque explica de onde veio o item A-114 e porque mostra o padrão que o plano
ataca.



Ao enviar estes documentos para o repositório — um commit que **só adiciona arquivos de texto** —, a trava
local de qualidade recusou o envio, apontando um erro num arquivo de tela que eu não encostei. Fui conferir:
o erro entrou na versão principal pela própria entrega do redesenho de Contatos (PR #3325), e está lá desde
então. Como o teste de qualidade de código **não roda** no servidor de integração, ninguém barrou na hora; a
trava que existe fica no computador de quem envia e só reclama depois — com quem não teve nada a ver.

Na primeira tentativa, **nenhum agente conseguia publicar pelo caminho normal**. Em 01/12 isso já estava
consertado: a trava passou a olhar só os arquivos de quem está enviando, e o envio deste relatório passou
limpo. O mesmo conserto resolveu o problema maior (A-047): o teste de qualidade agora roda no servidor e
**barra PR com problema novo**, que era justamente o que faltava.

## O plano: 300 etapas, em oito ondas

| onda | tema | etapas |
|---|---|---|
| 1 | Segurança e risco de perda de dado | 001–046 |
| 2 | Fluxos principais quebrados | 047–086 |
| 3 | Integridade de dados e regras de negócio | 087–131 |
| 4 | Funcionalidades incompletas | 132–171 |
| 5 | Robustez: erros, estados, concorrência | 172–211 |
| 6 | Performance | 212–231 |
| 7 | Experiência de uso e consistência | 232–263 |
| 8 | Higiene: código morto, CI, observabilidade | 264–300 |

Cada etapa é uma mudança pequena, com uma PR só, e diz como provar que funcionou. **125 das 300 param e
esperam o senhor** antes de entrar no ar — são as que mexem em banco de produção, em segredo, em
infraestrutura, em exclusão de dado, ou que custam dinheiro. As outras 175 o agente executa e fecha sozinho.

**As decisões que vão chegar ao senhor** (não dá para o agente decidir): o que exatamente apagar numa
exclusão definitiva de contato; se o backup de outubro pode ser removido; se o copiloto de vendas continua
(ele falha em 68% das tentativas por limite de gasto); se vale pagar monitoramento de erro; se os anexos de
e-mail antigos podem ser descartados (são 59% do tamanho do banco); e o prazo de guarda da trilha de
auditoria.

## O que não foi coberto, e por quê

Honestidade sobre os limites desta auditoria:

- **A suíte de testes de interface não foi executada** — ela exige login de verdade, que grava sessão em
  produção, e esta auditoria não escreveu nada. Em vez disso, li o resultado dela no servidor de testes: ela
  está **vermelha na versão atual, com 6 testes quebrados**, e o aviso automático identifica os testes por
  código embaralhado, inútil para quem vai consertar.
- **Nenhuma função de servidor foi executada.** Chamar o envio de mensagem ou o disparo de campanha
  escreveria em produção. Elas foram avaliadas lendo o código.
- **A VPS do WhatsApp (Evolution GO) não foi inspecionada** — fora do alcance desta sessão.
- **O painel da Vercel não foi acessado:** a conta disponível nesta sessão tem zero projetos e não é a que
  hospeda o sistema. Por isso, uma suspeita sobre segredo guardado lá ficou **sem confirmação** (etapa 044).
- **Nada foi visto num navegador real** — o serviço de navegador falhou nesta sessão. Tudo sobre
  comportamento de tela foi verificado lendo o código, nunca clicando. A etapa 255 faz essa medição.
- **Os bancos externos (CRM e Catálogo) não foram inspecionados** do outro lado; só o contrato usado aqui.

## Onde está cada coisa

| arquivo | o que tem |
|---|---|
| `docs/qa/00-RESUMO.md` | este documento |
| `docs/qa/01-INVENTARIO.md` | o mapa do sistema e o que foi ou não revisado, item por item |
| `docs/qa/02-CENARIOS.md` | 90 situações verificadas por jornada, com o que se esperava e o que se encontrou (46 medidas, 42 rastreadas no código, 2 não cobertas) |
| `docs/qa/03-ACHADOS.md` | os 113 problemas, agrupados por causa, cada um com a evidência |
| `docs/qa/04-PLANO.md` | as 300 etapas, com as instruções para quem vai executar |
| `docs/qa/05-PROGRESSO.md` | a lista para o agente ir marcando, com os números de hoje para comparar depois |
