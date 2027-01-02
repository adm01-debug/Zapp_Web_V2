// GERADO por scripts/check-contratos.mjs. Nao edite a mao:
// `node scripts/check-contratos.mjs` reprova a PR se este arquivo estiver velho.
// Fonte: contratos/registro.json + contratos/eventos/<tipo>/v<n>.json

export interface EventoRegistrado {
  tipo: string;
  versao: number;
  evento_matriz: number;
  dono: string;
  destinos: string[];
  /** Formato da chave de negocio do publish (E015). Ver chaveNegocio.ts. */
  chave_negocio?: string;
  schema: string;
}

export interface Registro {
  versao_registro: number;
  atualizado_em: string;
  eventos: EventoRegistrado[];
}

export const REGISTRO: Registro = {
  "versao_registro": 1,
  "atualizado_em": "2026-12-24",
  "eventos": [
    {
      "tipo": "acesso.provisionar",
      "versao": 1,
      "evento_matriz": 47,
      "dono": "Departamento_Pessoal_V3",
      "destinos": [
        "todos os sistemas (receptor acesso-sync, componente promo-acessos)"
      ],
      "schema": "contratos/eventos/acesso.provisionar/v1.json"
    },
    {
      "tipo": "acesso.revogar",
      "versao": 1,
      "evento_matriz": 47,
      "dono": "Departamento_Pessoal_V3",
      "destinos": [
        "todos os sistemas (receptor acesso-sync, componente promo-acessos)"
      ],
      "schema": "contratos/eventos/acesso.revogar/v1.json"
    },
    {
      "tipo": "calendario.feriado.criado",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "Departamento_Pessoal_V3",
      "destinos": [
        "todos os sistemas (componente promo-tarefas, espelho tarefa_feriados)"
      ],
      "schema": "contratos/eventos/calendario.feriado.criado/v1.json"
    },
    {
      "tipo": "calendario.feriado.removido",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "Departamento_Pessoal_V3",
      "destinos": [
        "todos os sistemas (componente promo-tarefas, espelho tarefa_feriados)"
      ],
      "schema": "contratos/eventos/calendario.feriado.removido/v1.json"
    },
    {
      "tipo": "champions.pedido.status",
      "versao": 1,
      "evento_matriz": 42,
      "dono": "Promo_Champions_V2.1",
      "destinos": [
        "Zapp_Web_V2"
      ],
      "schema": "contratos/eventos/champions.pedido.status/v1.json"
    },
    {
      "tipo": "colaborador.atualizado",
      "versao": 1,
      "evento_matriz": 39,
      "dono": "Departamento_Pessoal_V3",
      "destinos": [
        "sistemas que guardam cadastro de pessoa (acesso, responsavel de tarefa, organograma)"
      ],
      "schema": "contratos/eventos/colaborador.atualizado/v1.json"
    },
    {
      "tipo": "colaborador.criado",
      "versao": 1,
      "evento_matriz": 39,
      "dono": "Departamento_Pessoal_V3",
      "destinos": [
        "sistemas que guardam cadastro de pessoa (acesso, responsavel de tarefa, organograma)"
      ],
      "schema": "contratos/eventos/colaborador.criado/v1.json"
    },
    {
      "tipo": "colaborador.desligado",
      "versao": 1,
      "evento_matriz": 39,
      "dono": "Departamento_Pessoal_V3",
      "destinos": [
        "sistemas que revogam acesso e fecham tarefa aberta do colaborador"
      ],
      "schema": "contratos/eventos/colaborador.desligado/v1.json"
    },
    {
      "tipo": "coleta.realizada",
      "versao": 1,
      "evento_matriz": 20,
      "dono": "Loggi_Flow_V2",
      "destinos": [
        "Estoki_V2"
      ],
      "schema": "contratos/eventos/coleta.realizada/v1.json"
    },
    {
      "tipo": "compra.emitida",
      "versao": 1,
      "evento_matriz": 15,
      "dono": "Promo_Supply_V2",
      "destinos": [
        "Promo_Champions_V2.1",
        "Estoki_V2"
      ],
      "schema": "contratos/eventos/compra.emitida/v1.json"
    },
    {
      "tipo": "compra.emitida",
      "versao": 2,
      "evento_matriz": 15,
      "dono": "Promo_Supply_V2",
      "destinos": [
        "Promo_Champions_V2.1",
        "Estoki_V2",
        "Singu_V2"
      ],
      "schema": "contratos/eventos/compra.emitida/v2.json",
      "chave_negocio": "compra:{supply_pedido_compra_id}:emitida"
    },
    {
      "tipo": "conta_pagar.criada",
      "versao": 1,
      "evento_matriz": 46,
      "dono": "Promo_Finance_V2",
      "destinos": [
        "Promo_Finance_V2 (quadro Contas a Pagar do componente promo-tarefas, cartao RB-024)"
      ],
      "schema": "contratos/eventos/conta_pagar.criada/v1.json"
    },
    {
      "tipo": "conta_pagar.liberada",
      "versao": 1,
      "evento_matriz": 46,
      "dono": "Promo_Finance_V2",
      "destinos": [
        "Promo_Finance_V2 (quadro Contas a Pagar do componente promo-tarefas, cartao RB-024)"
      ],
      "schema": "contratos/eventos/conta_pagar.liberada/v1.json"
    },
    {
      "tipo": "conversa.aberta",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "Zapp_Web_V2",
      "destinos": [
        "o sistema que pediu a conversa pelo deep link, pelo receptor eventos-inbox (Singu_V2, Promo_Champions_V2.1, Promo_Supply_V2, Promo_Finance_V2, Departamento_Pessoal_V3, Loggi_Flow_V2, Lalamove_V2, Promo_Gifts_V4, Hello_V3)"
      ],
      "chave_negocio": "conversa:{zapp_contato_id}:{origem_registro_id}",
      "schema": "contratos/eventos/conversa.aberta/v1.json"
    },
    {
      "tipo": "fornecedor.chave_pix.bloqueada",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "Singu_V2",
      "destinos": [
        "Promo_Finance_V2 (para o pagamento nessa chave)",
        "Promo_Supply_V2 (pedido de pagamento do fornecedor)"
      ],
      "schema": "contratos/eventos/fornecedor.chave_pix.bloqueada/v1.json"
    },
    {
      "tipo": "fornecedor.chave_pix.validada",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "Singu_V2",
      "destinos": [
        "Promo_Finance_V2 (tira a pendencia chave_pix_validada_ausente da conta a pagar)"
      ],
      "schema": "contratos/eventos/fornecedor.chave_pix.validada/v1.json"
    },
    {
      "tipo": "gravacao.concluida",
      "versao": 1,
      "evento_matriz": 24,
      "dono": "Fast_Gravacoes_V2",
      "destinos": [
        "Promo_Champions_V2.1",
        "Estoki_V2"
      ],
      "schema": "contratos/eventos/gravacao.concluida/v1.json"
    },
    {
      "tipo": "ligacao.registrada",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "Hello_V3",
      "destinos": [
        "Singu_V2",
        "o sistema que pediu a ligacao pelo deep link, pelo receptor eventos-inbox (Promo_Champions_V2.1, Promo_Supply_V2, Promo_Finance_V2, Departamento_Pessoal_V3, Loggi_Flow_V2, Lalamove_V2, Promo_Gifts_V4)"
      ],
      "chave_negocio": "ligacao:{hello_call_session_id}",
      "schema": "contratos/eventos/ligacao.registrada/v1.json"
    },
    {
      "tipo": "manuseio.concluido",
      "versao": 1,
      "evento_matriz": 25,
      "dono": "Fast_Gravacoes_V2",
      "destinos": [
        "Estoki_V2",
        "Promo_Champions_V2.1"
      ],
      "schema": "contratos/eventos/manuseio.concluido/v1.json"
    },
    {
      "tipo": "nf.autorizada",
      "versao": 1,
      "evento_matriz": 26,
      "dono": "Promo_Finance_V2",
      "destinos": [
        "Estoki_V2",
        "Loggi_Flow_V2",
        "Promo_Champions_V2.1"
      ],
      "schema": "contratos/eventos/nf.autorizada/v1.json"
    },
    {
      "tipo": "ocorrencia.aberta",
      "versao": 1,
      "evento_matriz": 22,
      "dono": "Estoki_V2",
      "destinos": [
        "Promo_Supply_V2",
        "Promo_Finance_V2",
        "Singu_V2"
      ],
      "schema": "contratos/eventos/ocorrencia.aberta/v1.json"
    },
    {
      "tipo": "orcamento.criado",
      "versao": 1,
      "evento_matriz": 4,
      "dono": "Promo_Gifts_V4",
      "destinos": [
        "Promo_Champions_V2.1"
      ],
      "schema": "contratos/eventos/orcamento.criado/v1.json"
    },
    {
      "tipo": "os.aberta",
      "versao": 1,
      "evento_matriz": 12,
      "dono": "Promo_Champions_V2.1",
      "destinos": [
        "Promo_Design_V2"
      ],
      "schema": "contratos/eventos/os.aberta/v1.json"
    },
    {
      "tipo": "os.fechada",
      "versao": 1,
      "evento_matriz": 13,
      "dono": "Promo_Design_V2",
      "destinos": [
        "Fast_Gravacoes_V2",
        "Promo_Supply_V2",
        "Promo_Champions_V2.1"
      ],
      "chave_negocio": "os:{id}:v{ciclo}",
      "schema": "contratos/eventos/os.fechada/v1.json"
    },
    {
      "tipo": "pagamento.efetuado",
      "versao": 1,
      "evento_matriz": 16,
      "dono": "Promo_Finance_V2",
      "destinos": [
        "Promo_Supply_V2",
        "Promo_Champions_V2.1",
        "Singu_V2"
      ],
      "chave_negocio": "compra:{oc}:parcela:{k}:pagamento:{pagamento_id}",
      "schema": "contratos/eventos/pagamento.efetuado/v1.json"
    },
    {
      "tipo": "pagamento.solicitado",
      "versao": 1,
      "evento_matriz": 16,
      "dono": "Promo_Supply_V2",
      "destinos": [
        "Promo_Finance_V2"
      ],
      "schema": "contratos/eventos/pagamento.solicitado/v1.json"
    },
    {
      "tipo": "pedido.alterado",
      "versao": 1,
      "evento_matriz": 33,
      "dono": "Promo_Champions_V2.1",
      "destinos": [
        "Promo_Design_V2",
        "Promo_Supply_V2",
        "Fast_Gravacoes_V2",
        "Estoki_V2",
        "Loggi_Flow_V2",
        "Lalamove_V2"
      ],
      "schema": "contratos/eventos/pedido.alterado/v1.json"
    },
    {
      "tipo": "pedido.cancelado",
      "versao": 1,
      "evento_matriz": 33,
      "dono": "Promo_Champions_V2.1",
      "destinos": [
        "Promo_Design_V2",
        "Promo_Supply_V2",
        "Fast_Gravacoes_V2",
        "Estoki_V2",
        "Loggi_Flow_V2",
        "Lalamove_V2",
        "Fator_X_V2"
      ],
      "schema": "contratos/eventos/pedido.cancelado/v1.json"
    },
    {
      "tipo": "pedido.criado",
      "versao": 1,
      "evento_matriz": 9,
      "dono": "Promo_Champions_V2.1",
      "destinos": [
        "Promo_Finance_V2",
        "Promo_Supply_V2",
        "Promo_Design_V2",
        "Estoki_V2",
        "Loggi_Flow_V2",
        "Singu_V2",
        "Promo_Gifts_V4"
      ],
      "chave_negocio": "venda:{id}",
      "schema": "contratos/eventos/pedido.criado/v1.json"
    },
    {
      "tipo": "pedido.despachado",
      "versao": 1,
      "evento_matriz": 29,
      "dono": "Loggi_Flow_V2",
      "destinos": [
        "Promo_Champions_V2.1",
        "Zapp_Web_V2"
      ],
      "chave_negocio": "pedido:{id}:remessa:{remessa_id}",
      "schema": "contratos/eventos/pedido.despachado/v1.json"
    },
    {
      "tipo": "pedido.entregue",
      "versao": 1,
      "evento_matriz": 30,
      "dono": "Loggi_Flow_V2",
      "destinos": [
        "Promo_Champions_V2.1",
        "Promo_Finance_V2"
      ],
      "chave_negocio": "pedido:{id}:remessa:{remessa_id}",
      "schema": "contratos/eventos/pedido.entregue/v1.json"
    },
    {
      "tipo": "produto.variante.indisponivel",
      "versao": 1,
      "evento_matriz": 33,
      "dono": "Promo_Gifts_V4",
      "destinos": [
        "Promo_Champions_V2.1",
        "Promo_Supply_V2",
        "Promo_Design_V2"
      ],
      "schema": "contratos/eventos/produto.variante.indisponivel/v1.json"
    },
    {
      "tipo": "romaneio.pronto",
      "versao": 1,
      "evento_matriz": 28,
      "dono": "Estoki_V2",
      "destinos": [
        "Loggi_Flow_V2"
      ],
      "schema": "contratos/eventos/romaneio.pronto/v1.json"
    },
    {
      "tipo": "singu.carteira.transferida",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "Singu_V2",
      "destinos": [
        "todos os sistemas com tarefa de cliente (componente promo-tarefas, espelho tarefa_carteira)"
      ],
      "chave_negocio": "carteira:{singu_empresa_id}:transferencia:{transferencia_id}",
      "schema": "contratos/eventos/singu.carteira.transferida/v1.json"
    },
    {
      "tipo": "tarefa.aviso",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "promo-tarefas (sistema dono da tarefa)",
      "destinos": [
        "Zapp_Web_V2"
      ],
      "chave_negocio": "robo:{execucao_id}:{ordem}",
      "schema": "contratos/eventos/tarefa.aviso/v1.json"
    },
    {
      "tipo": "tarefa.solicitada",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "promo-tarefas (sistema que pede)",
      "destinos": [
        "tarefas-inbox do sistema_destino (componente promo-tarefas)"
      ],
      "chave_negocio": "robo:{execucao_id}:{ordem}",
      "schema": "contratos/eventos/tarefa.solicitada/v1.json"
    },
    {
      "tipo": "tarefa.atrasada",
      "versao": 1,
      "evento_matriz": 46,
      "dono": "promo-tarefas (sistema dono da tarefa)",
      "destinos": [
        "Task_Gifts_V2",
        "Zapp_Web_V2"
      ],
      "chave_negocio": "tarefa:{id}:atraso:{dia}",
      "schema": "contratos/eventos/tarefa.atrasada/v1.json"
    },
    {
      "tipo": "tarefa.atualizada",
      "versao": 1,
      "evento_matriz": 46,
      "dono": "promo-tarefas (sistema dono da tarefa)",
      "destinos": [
        "Zapp_Web_V2"
      ],
      "schema": "contratos/eventos/tarefa.atualizada/v1.json"
    },
    {
      "tipo": "tarefa.cancelada",
      "versao": 1,
      "evento_matriz": 46,
      "dono": "promo-tarefas (sistema dono da tarefa)",
      "destinos": [
        "Zapp_Web_V2"
      ],
      "schema": "contratos/eventos/tarefa.cancelada/v1.json"
    },
    {
      "tipo": "tarefa.cancelada",
      "versao": 2,
      "evento_matriz": 46,
      "dono": "promo-tarefas (sistema dono da tarefa)",
      "destinos": [
        "Task_Gifts_V2",
        "Zapp_Web_V2"
      ],
      "chave_negocio": "tarefa:{id}:v{versao}",
      "schema": "contratos/eventos/tarefa.cancelada/v2.json"
    },
    {
      "tipo": "tarefa.concluida",
      "versao": 1,
      "evento_matriz": 46,
      "dono": "promo-tarefas (sistema dono da tarefa)",
      "destinos": [
        "Zapp_Web_V2"
      ],
      "schema": "contratos/eventos/tarefa.concluida/v1.json"
    },
    {
      "tipo": "tarefa.concluida",
      "versao": 2,
      "evento_matriz": 46,
      "dono": "promo-tarefas (sistema dono da tarefa)",
      "destinos": [
        "Task_Gifts_V2",
        "Zapp_Web_V2"
      ],
      "chave_negocio": "tarefa:{id}:v{versao}",
      "schema": "contratos/eventos/tarefa.concluida/v2.json"
    },
    {
      "tipo": "tarefa.criada",
      "versao": 1,
      "evento_matriz": 46,
      "dono": "promo-tarefas (sistema dono da tarefa)",
      "destinos": [
        "Zapp_Web_V2"
      ],
      "schema": "contratos/eventos/tarefa.criada/v1.json"
    },
    {
      "tipo": "tarefa.reaberta",
      "versao": 1,
      "evento_matriz": 46,
      "dono": "promo-tarefas (sistema dono da tarefa)",
      "destinos": [
        "Task_Gifts_V2",
        "Zapp_Web_V2"
      ],
      "chave_negocio": "tarefa:{id}:v{versao}",
      "schema": "contratos/eventos/tarefa.reaberta/v1.json"
    },
    {
      "tipo": "triagem.ok",
      "versao": 1,
      "evento_matriz": 22,
      "dono": "Estoki_V2",
      "destinos": [
        "Fast_Gravacoes_V2",
        "Promo_Finance_V2",
        "Promo_Supply_V2",
        "Promo_Champions_V2.1"
      ],
      "schema": "contratos/eventos/triagem.ok/v1.json"
    },
    {
      "tipo": "orcamento.enviado",
      "versao": 1,
      "evento_matriz": 7,
      "dono": "Promo_Gifts_V4",
      "destinos": [
        "Promo_Champions_V2.1",
        "Singu_V2"
      ],
      "schema": "contratos/eventos/orcamento.enviado/v1.json"
    },
    {
      "tipo": "pedido.formalizado",
      "versao": 1,
      "evento_matriz": 9,
      "dono": "Promo_Champions_V2.1",
      "destinos": [
        "Promo_Finance_V2",
        "Loggi_Flow_V2",
        "Promo_Design_V2",
        "Promo_Supply_V2",
        "Singu_V2",
        "Fator_X_V2"
      ],
      "schema": "contratos/eventos/pedido.formalizado/v1.json"
    },
    {
      "tipo": "calendario.feriado.alterado",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "Departamento_Pessoal_V3",
      "destinos": [
        "todos os sistemas (componente promo-tarefas, espelho tarefa_feriados)"
      ],
      "schema": "contratos/eventos/calendario.feriado.alterado/v1.json"
    },
    {
      "tipo": "cliente.sinalizou_fechamento",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "Zapp_Web_V2",
      "destinos": [
        "Promo_Champions_V2.1"
      ],
      "chave_negocio": "sinal:{zapp_mensagem_id}",
      "schema": "contratos/eventos/cliente.sinalizou_fechamento/v1.json"
    },
    {
      "tipo": "frete_final.apurado",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "Loggi_Flow_V2",
      "destinos": [
        "Promo_Champions_V2.1",
        "Promo_Finance_V2"
      ],
      "schema": "contratos/eventos/frete_final.apurado/v1.json"
    },
    {
      "tipo": "pedido.prazo_iniciado",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "Promo_Champions_V2.1",
      "destinos": [
        "Loggi_Flow_V2",
        "Promo_Supply_V2",
        "Promo_Gifts_V4"
      ],
      "chave_negocio": "pedido:{champions_pedido_id}:prazo_iniciado",
      "schema": "contratos/eventos/pedido.prazo_iniciado/v1.json"
    },
    {
      "tipo": "despacho.data_confirmada",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "Loggi_Flow_V2",
      "destinos": [
        "Promo_Champions_V2.1"
      ],
      "schema": "contratos/eventos/despacho.data_confirmada/v1.json"
    },
    {
      "tipo": "excecao_comercial.solicitada",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "Promo_Gifts_V4",
      "destinos": [
        "Promo_Champions_V2.1"
      ],
      "chave_negocio": "excecao:{gifts_excecao_id}:solicitada",
      "schema": "contratos/eventos/excecao_comercial.solicitada/v1.json"
    },
    {
      "tipo": "excecao_comercial.decidida",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "Promo_Champions_V2.1",
      "destinos": [
        "Promo_Gifts_V4"
      ],
      "chave_negocio": "excecao:{gifts_excecao_id}:decidida",
      "schema": "contratos/eventos/excecao_comercial.decidida/v1.json"
    },
    {
      "tipo": "cliente.respondeu",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "Zapp_Web_V2",
      "destinos": [
        "Promo_Champions_V2.1",
        "Promo_Gifts_V4"
      ],
      "chave_negocio": "resposta:{zapp_mensagem_id}",
      "schema": "contratos/eventos/cliente.respondeu/v1.json"
    },
    {
      "tipo": "compra.coleta_autorizada",
      "versao": 1,
      "evento_matriz": 18,
      "dono": "Promo_Supply_V2",
      "destinos": [
        "Loggi_Flow_V2",
        "Promo_Finance_V2"
      ],
      "chave_negocio": "compra:{supply_pedido_compra_id}:coleta_autorizada",
      "schema": "contratos/eventos/compra.coleta_autorizada/v1.json"
    },
    {
      "tipo": "recebimento.conferido",
      "versao": 1,
      "evento_matriz": 21,
      "dono": "Estoki_V2",
      "destinos": [
        "Promo_Finance_V2",
        "Promo_Supply_V2"
      ],
      "chave_negocio": "recebimento:{estoki_recebimento_id}:conferido",
      "schema": "contratos/eventos/recebimento.conferido/v1.json"
    },
    {
      "tipo": "ocorrencia.resolvida",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "Promo_Supply_V2",
      "destinos": [
        "Promo_Finance_V2",
        "Estoki_V2"
      ],
      "chave_negocio": "ocorrencia:{ocorrencia_id}:resolvida",
      "schema": "contratos/eventos/ocorrencia.resolvida/v1.json"
    },
    {
      "tipo": "empresa.criada",
      "versao": 1,
      "evento_matriz": 3,
      "dono": "Singu_V2",
      "destinos": [
        "Promo_Champions_V2.1",
        "Promo_Gifts_V4",
        "Zapp_Web_V2",
        "Promo_Finance_V2",
        "Loggi_Flow_V2"
      ],
      "chave_negocio": "empresa:{singu_empresa_id}:criada",
      "schema": "contratos/eventos/empresa.criada/v1.json"
    },
    {
      "tipo": "empresa.atualizada",
      "versao": 1,
      "evento_matriz": 3,
      "dono": "Singu_V2",
      "destinos": [
        "Promo_Champions_V2.1",
        "Promo_Gifts_V4",
        "Zapp_Web_V2",
        "Promo_Finance_V2",
        "Loggi_Flow_V2"
      ],
      "chave_negocio": "empresa:{singu_empresa_id}:atualizada:{versao}:{epoch}",
      "schema": "contratos/eventos/empresa.atualizada/v1.json"
    },
    {
      "tipo": "responsavel.alterado",
      "versao": 1,
      "evento_matriz": 3,
      "dono": "Singu_V2",
      "destinos": [
        "Promo_Champions_V2.1",
        "Promo_Gifts_V4",
        "Zapp_Web_V2",
        "Promo_Finance_V2",
        "Loggi_Flow_V2"
      ],
      "chave_negocio": "empresa:{singu_empresa_id}:responsavel:{versao}:{epoch}",
      "schema": "contratos/eventos/responsavel.alterado/v1.json"
    },
    {
      "tipo": "contato.criado",
      "versao": 1,
      "evento_matriz": 3,
      "dono": "Singu_V2",
      "destinos": [
        "Promo_Champions_V2.1",
        "Promo_Gifts_V4",
        "Zapp_Web_V2",
        "Promo_Finance_V2",
        "Loggi_Flow_V2"
      ],
      "chave_negocio": "contato:{singu_contato_id}:criado",
      "schema": "contratos/eventos/contato.criado/v1.json"
    },
    {
      "tipo": "contato.atualizado",
      "versao": 1,
      "evento_matriz": 3,
      "dono": "Singu_V2",
      "destinos": [
        "Promo_Champions_V2.1",
        "Promo_Gifts_V4",
        "Zapp_Web_V2",
        "Promo_Finance_V2",
        "Loggi_Flow_V2"
      ],
      "chave_negocio": "contato:{singu_contato_id}:atualizado:{versao}:{epoch}",
      "schema": "contratos/eventos/contato.atualizado/v1.json"
    },
    {
      "tipo": "kit.rota.teste",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "promo-tarefas (kit; publicado por qualquer sistema da malha)",
      "destinos": [
        "qualquer destino ativo de evento_destinos"
      ],
      "chave_negocio": "rota:{destino}:{rota_teste_id}",
      "schema": "contratos/eventos/kit.rota.teste/v1.json"
    }
  ]
};

export const ESQUEMAS: Record<string, Record<string, unknown>> = {
  "acesso.provisionar@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/acesso.provisionar/v1","title":"Central de Acessos manda provisionar acesso (RB-161: em menos de 5 min)","description":"Evento 47 da matriz de integracoes. Dono: Departamento_Pessoal_V3.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_colaborador_id"],"properties":{"dp_colaborador_id":{"type":"string","minLength":1},"dp_cargo_id":{"type":"string","minLength":1},"dp_departamento_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["sistema","perfil","vigencia"],"properties":{"sistema":{"type":"string","minLength":1,"description":"qual sistema do ecossistema"},"perfil":{"type":"string","minLength":1,"description":"papel dentro do sistema"},"vigencia":{"type":"object","required":["inicio"],"additionalProperties":true,"properties":{"inicio":{"type":"string","format":"date-time"},"fim":{"type":"string","format":"date-time","description":"nulo = sem prazo"}}},"motivo":{"type":"string","minLength":1}},"additionalProperties":true}}},
  "acesso.revogar@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/acesso.revogar/v1","title":"Central de Acessos manda revogar acesso (RB-161: em menos de 5 min)","description":"Evento 47 da matriz de integracoes. Dono: Departamento_Pessoal_V3.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_colaborador_id"],"properties":{"dp_colaborador_id":{"type":"string","minLength":1},"dp_cargo_id":{"type":"string","minLength":1},"dp_departamento_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["sistema","vigencia"],"properties":{"sistema":{"type":"string","minLength":1,"description":"qual sistema do ecossistema"},"perfil":{"type":"string","minLength":1,"description":"papel dentro do sistema"},"vigencia":{"type":"object","required":["inicio"],"additionalProperties":true,"properties":{"inicio":{"type":"string","format":"date-time"},"fim":{"type":"string","format":"date-time","description":"nulo = sem prazo"}}},"motivo":{"type":"string","minLength":1}},"additionalProperties":true}}},
  "calendario.feriado.alterado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/calendario.feriado.alterado/v1","title":"DP V3 altera um feriado do calendario (RB-005: fonte unica de hora util)","description":"DD-89 / DEC-02. Dono: Departamento_Pessoal_V3 (tabela `feriados`). Mesmos ids e dados de calendario.feriado.criado, com os valores novos. Quem recebe atualiza a linha do espelho `tarefa_feriados` pelo `dp_feriado_id` e passa a contar hora util com a data nova.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_feriado_id"],"properties":{"dp_feriado_id":{"type":"string","minLength":1,"description":"feriados.id no DP V3"}},"additionalProperties":false},"dados":{"type":"object","required":["data"],"properties":{"data":{"type":"string","minLength":10,"description":"o dia que nao e util, em AAAA-MM-DD (o validador do kit so confere uuid e date-time)"},"nome":{"type":"string","minLength":1,"description":"feriados.descricao no DP V3"},"origem":{"type":"string","enum":["nacional","estadual","municipal"],"description":"feriados.tipo no DP V3"},"uf":{"type":"string","minLength":2},"cidade":{"type":"string","minLength":1}},"additionalProperties":true}}},
  "calendario.feriado.criado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/calendario.feriado.criado/v1","title":"DP V3 publica um feriado do calendario (RB-005: fonte unica de hora util)","description":"DD-89 / DEC-02. Dono: Departamento_Pessoal_V3 (tabela `feriados`). Quem recebe espelha em `tarefa_feriados` e passa a contar hora util com ele.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_feriado_id"],"properties":{"dp_feriado_id":{"type":"string","minLength":1,"description":"feriados.id no DP V3"}},"additionalProperties":false},"dados":{"type":"object","required":["data"],"properties":{"data":{"type":"string","minLength":10,"description":"o dia que nao e util, em AAAA-MM-DD (o validador do kit so confere uuid e date-time)"},"nome":{"type":"string","minLength":1,"description":"feriados.descricao no DP V3"},"origem":{"type":"string","enum":["nacional","estadual","municipal"],"description":"feriados.tipo no DP V3"},"uf":{"type":"string","minLength":2},"cidade":{"type":"string","minLength":1}},"additionalProperties":true}}},
  "calendario.feriado.removido@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/calendario.feriado.removido/v1","title":"DP V3 tira um feriado do calendario (RB-005: fonte unica de hora util)","description":"DD-89 / DEC-02. Dono: Departamento_Pessoal_V3 (tabela `feriados`). Quem recebe apaga o dia do espelho `tarefa_feriados` e volta a contar o dia como util.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_feriado_id"],"properties":{"dp_feriado_id":{"type":"string","minLength":1,"description":"feriados.id no DP V3"}},"additionalProperties":false},"dados":{"type":"object","required":["data"],"properties":{"data":{"type":"string","minLength":10,"description":"o dia que nao e util, em AAAA-MM-DD (o validador do kit so confere uuid e date-time)"},"nome":{"type":"string","minLength":1,"description":"feriados.descricao no DP V3"},"origem":{"type":"string","enum":["nacional","estadual","municipal"],"description":"feriados.tipo no DP V3"},"uf":{"type":"string","minLength":2},"cidade":{"type":"string","minLength":1}},"additionalProperties":true}}},
  "champions.pedido.status@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/champions.pedido.status/v1","title":"Etapa e prazo do pedido para a tela de quem atende o cliente","description":"Evento 42 da matriz de integracoes. Dono: Promo_Champions_V2.1.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"zapp_conversa_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["etapa","prazo_situacao"],"properties":{"etapa":{"type":"string","minLength":1,"description":"etapa atual na jornada"},"prazo_situacao":{"type":"string","enum":["normal","risco","atrasado"]},"previsao_entrega":{"type":"string","format":"date-time"},"atualizado_em":{"type":"string","format":"date-time"}},"additionalProperties":true}}},
  "cliente.respondeu@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/cliente.respondeu/v1","title":"Cliente respondeu numa conversa do Zapp","description":"Fora da matriz. Dono: Zapp_Web_V2. O cliente respondeu numa conversa; o consumidor PARA a cadencia automatica daquele cliente. SEM dado pessoal: nao leva texto da mensagem, telefone nem nome; so ids, a hora e o canal.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["zapp_mensagem_id","zapp_conversa_id"],"properties":{"zapp_mensagem_id":{"type":"string","minLength":1},"zapp_conversa_id":{"type":"string","minLength":1},"zapp_conexao_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"singu_contato_id":{"type":"string","minLength":1},"gifts_orcamento_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["recebido_em"],"properties":{"recebido_em":{"type":"string","format":"date-time"},"canal":{"type":"string","minLength":1}},"additionalProperties":false}}},
  "cliente.sinalizou_fechamento@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/cliente.sinalizou_fechamento/v1","title":"Cliente sinalizou na conversa do Zapp que quer fechar","description":"Dono: Zapp_Web_V2. cliente sinalizou na conversa que quer fechar; o consumidor cria TAREFA para o vendedor responsavel — o evento nunca formaliza venda (venda fechada e sempre por e-mail: pedido.formalizado). SEM dado pessoal: nao leva texto da mensagem, telefone nem nome; so ids e o gatilho.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["zapp_mensagem_id","zapp_conversa_id","zapp_conexao_id"],"properties":{"zapp_mensagem_id":{"type":"string","minLength":1},"zapp_conversa_id":{"type":"string","minLength":1},"zapp_conexao_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"singu_contato_id":{"type":"string","minLength":1},"champions_orcamento_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["gatilho","recebido_em"],"properties":{"gatilho":{"type":"string","minLength":1,"description":"nome da regra que disparou o sinal no Zapp; nunca o texto da mensagem"},"recebido_em":{"type":"string","format":"date-time"},"canal":{"type":"string","minLength":1}},"additionalProperties":false}}},
  "colaborador.atualizado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/colaborador.atualizado/v1","title":"DP V3 mudou algo do recorte publico do colaborador (evento #39)","description":"Dono: Departamento_Pessoal_V3 (gatilho AFTER UPDATE). So sai quando o recorte publico muda de fato: UPDATE que nao mexe em nenhum campo do recorte nao publica nada. Este e o unico dos tres tipos SEM chave de negocio (o produtor passa chave nula), porque o mesmo colaborador muda muitas vezes; quem consome tem de aceitar varios eventos para o mesmo colaborador e usar atualizado_em para ordenar. Conferido contra o produtor em producao: Departamento_Pessoal_V3/supabase/migrations/20261207130100_colaborador_eventos_e_leitura.sql — recorte publico em :70-94 (colaborador_contrato) e publicacao em :162 (eventos_publicar). Nulabilidade lida no DDL do mesmo repositorio (20250102000000_dp_production.sql e os ALTER TABLE posteriores). O recorte NAO leva CPF, salario, endereco, telefone, conta nem PIX. NULABILIDADE: `required` neste kit significa NAO-NULO (edge/_shared/promo-tarefas/contrato.ts:82-85), por isso so entram aqui os campos que o DDL garante nao-nulos; os outros vem na mesma chave com valor nulo.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_colaborador_id"],"additionalProperties":false,"properties":{"dp_colaborador_id":{"type":"string","minLength":1,"description":"colaboradores.id. Sempre presente."},"dp_empresa_id":{"type":"string","minLength":1,"description":"colaboradores.empresa_id. Ausente quando a coluna e nula (o produtor usa jsonb_strip_nulls)."},"dp_cargo_id":{"type":"string","minLength":1,"description":"cargos.id. Ausente quando o cargo nao foi casado pela tabela."},"dp_departamento_id":{"type":"string","minLength":1,"description":"departamentos.id. Ausente quando o departamento nao foi casado pela tabela."}}},"dados":{"type":"object","required":["atualizado_em","campos_alterados","cargo","colaborador_id","data_admissao","departamento"],"additionalProperties":true,"properties":{"colaborador_id":{"type":"string","format":"uuid","description":"colaboradores.id no DP V3 (PK, nunca nulo)."},"empresa_id":{"type":["string","null"],"description":"colaboradores.empresa_id; coluna nullable (ADD COLUMN sem NOT NULL), por isso pode vir nulo."},"matricula":{"type":["string","null"],"description":"colaboradores.matricula; coluna nullable."},"nome":{"type":["string","null"],"description":"colaboradores.nome_completo; coluna nullable (ADD COLUMN sem NOT NULL)."},"nome_social":{"type":["string","null"],"description":"colaboradores.nome_social; coluna nullable."},"email_corporativo":{"type":["string","null"],"description":"email_corporativo, ou o email pessoal quando termina em @promobrindes.com.br; nulo quando nao ha nenhum dos dois."},"status":{"type":["string","null"],"enum":["ativo","ferias","afastado","desligado","admissao"],"description":"colaboradores.status; mesmo dominio do CHECK da coluna. Nullable porque a coluna tem DEFAULT e nao NOT NULL."},"ativo":{"type":["boolean","null"],"description":"status em (ativo, ferias, afastado). No evento de remocao (DELETE) vem false, fixo."},"tipo_contrato":{"type":["string","null"],"description":"colaboradores.tipo_contrato; coluna nullable."},"data_admissao":{"type":"string","minLength":10,"description":"AAAA-MM-DD. Coluna NOT NULL, por isso nunca nulo (o validador do kit so confere uuid e date-time)."},"data_desligamento":{"type":["string","null"],"minLength":10,"description":"AAAA-MM-DD; nulo enquanto nao ha desligamento."},"cargo_id":{"type":["string","null"],"description":"cargos.id quando o cargo foi casado pela tabela; nulo quando so existe o texto livre."},"cargo":{"type":"string","minLength":1,"description":"Nome do cargo. Cai no texto livre colaboradores.cargo, que e NOT NULL, por isso nunca nulo."},"cargo_cbo":{"type":["string","null"],"description":"CBO do cargo; nulo quando nao cadastrado."},"cargo_nivel":{"type":["string","null"],"description":"nivel_hierarquico do cargo casado; nulo quando o cargo nao foi casado pela tabela."},"departamento_id":{"type":["string","null"],"description":"departamentos.id quando casado pelo nome; nulo quando so existe o texto livre."},"departamento":{"type":"string","minLength":1,"description":"Nome do departamento. Cai no texto livre colaboradores.departamento, que e NOT NULL."},"chefe_id":{"type":["string","null"],"description":"supervisor_id do colaborador ou responsavel_id do departamento, nunca ele mesmo; nulo quando nao ha chefe."},"atualizado_em":{"type":"string","format":"date-time","description":"colaboradores.updated_at (coluna NOT NULL). No evento de remocao (DELETE) vem now()."},"campos_alterados":{"type":"array","items":{"type":"string","minLength":1},"description":"Chaves do recorte publico cujo valor mudou, em ordem alfabetica. So existe quando o evento veio de um UPDATE."}}}}},
  "colaborador.criado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/colaborador.criado/v1","title":"DP V3 cadastrou um colaborador (evento #39)","description":"Dono: Departamento_Pessoal_V3 (tabela colaboradores, gatilho AFTER INSERT). Sai uma vez por colaborador novo, com chave de negocio dp:colaborador:<id>:criado, logo o mesmo INSERT reenviado nao duplica. Conferido contra o produtor em producao: Departamento_Pessoal_V3/supabase/migrations/20261207130100_colaborador_eventos_e_leitura.sql — recorte publico em :70-94 (colaborador_contrato) e publicacao em :162 (eventos_publicar). Nulabilidade lida no DDL do mesmo repositorio (20250102000000_dp_production.sql e os ALTER TABLE posteriores). O recorte NAO leva CPF, salario, endereco, telefone, conta nem PIX. NULABILIDADE: `required` neste kit significa NAO-NULO (edge/_shared/promo-tarefas/contrato.ts:82-85), por isso so entram aqui os campos que o DDL garante nao-nulos; os outros vem na mesma chave com valor nulo.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_colaborador_id"],"additionalProperties":false,"properties":{"dp_colaborador_id":{"type":"string","minLength":1,"description":"colaboradores.id. Sempre presente."},"dp_empresa_id":{"type":"string","minLength":1,"description":"colaboradores.empresa_id. Ausente quando a coluna e nula (o produtor usa jsonb_strip_nulls)."},"dp_cargo_id":{"type":"string","minLength":1,"description":"cargos.id. Ausente quando o cargo nao foi casado pela tabela."},"dp_departamento_id":{"type":"string","minLength":1,"description":"departamentos.id. Ausente quando o departamento nao foi casado pela tabela."}}},"dados":{"type":"object","required":["atualizado_em","cargo","colaborador_id","data_admissao","departamento"],"additionalProperties":true,"properties":{"colaborador_id":{"type":"string","format":"uuid","description":"colaboradores.id no DP V3 (PK, nunca nulo)."},"empresa_id":{"type":["string","null"],"description":"colaboradores.empresa_id; coluna nullable (ADD COLUMN sem NOT NULL), por isso pode vir nulo."},"matricula":{"type":["string","null"],"description":"colaboradores.matricula; coluna nullable."},"nome":{"type":["string","null"],"description":"colaboradores.nome_completo; coluna nullable (ADD COLUMN sem NOT NULL)."},"nome_social":{"type":["string","null"],"description":"colaboradores.nome_social; coluna nullable."},"email_corporativo":{"type":["string","null"],"description":"email_corporativo, ou o email pessoal quando termina em @promobrindes.com.br; nulo quando nao ha nenhum dos dois."},"status":{"type":["string","null"],"enum":["ativo","ferias","afastado","desligado","admissao"],"description":"colaboradores.status; mesmo dominio do CHECK da coluna. Nullable porque a coluna tem DEFAULT e nao NOT NULL."},"ativo":{"type":["boolean","null"],"description":"status em (ativo, ferias, afastado). No evento de remocao (DELETE) vem false, fixo."},"tipo_contrato":{"type":["string","null"],"description":"colaboradores.tipo_contrato; coluna nullable."},"data_admissao":{"type":"string","minLength":10,"description":"AAAA-MM-DD. Coluna NOT NULL, por isso nunca nulo (o validador do kit so confere uuid e date-time)."},"data_desligamento":{"type":["string","null"],"minLength":10,"description":"AAAA-MM-DD; nulo enquanto nao ha desligamento."},"cargo_id":{"type":["string","null"],"description":"cargos.id quando o cargo foi casado pela tabela; nulo quando so existe o texto livre."},"cargo":{"type":"string","minLength":1,"description":"Nome do cargo. Cai no texto livre colaboradores.cargo, que e NOT NULL, por isso nunca nulo."},"cargo_cbo":{"type":["string","null"],"description":"CBO do cargo; nulo quando nao cadastrado."},"cargo_nivel":{"type":["string","null"],"description":"nivel_hierarquico do cargo casado; nulo quando o cargo nao foi casado pela tabela."},"departamento_id":{"type":["string","null"],"description":"departamentos.id quando casado pelo nome; nulo quando so existe o texto livre."},"departamento":{"type":"string","minLength":1,"description":"Nome do departamento. Cai no texto livre colaboradores.departamento, que e NOT NULL."},"chefe_id":{"type":["string","null"],"description":"supervisor_id do colaborador ou responsavel_id do departamento, nunca ele mesmo; nulo quando nao ha chefe."},"atualizado_em":{"type":"string","format":"date-time","description":"colaboradores.updated_at (coluna NOT NULL). No evento de remocao (DELETE) vem now()."}}}}},
  "colaborador.desligado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/colaborador.desligado/v1","title":"DP V3 desligou (ou removeu) um colaborador (evento #39)","description":"Dono: Departamento_Pessoal_V3. Sai em dois casos: status virou 'desligado' (chave dp:colaborador:<id>:desligado:<data>) ou a linha foi apagada (chave dp:colaborador:<id>:removido, com ativo=false e motivo='removido'). Gancho de negocio: quem consome revoga acesso e fecha tarefa aberta do colaborador. Conferido contra o produtor em producao: Departamento_Pessoal_V3/supabase/migrations/20261207130100_colaborador_eventos_e_leitura.sql — recorte publico em :70-94 (colaborador_contrato) e publicacao em :162 (eventos_publicar). Nulabilidade lida no DDL do mesmo repositorio (20250102000000_dp_production.sql e os ALTER TABLE posteriores). O recorte NAO leva CPF, salario, endereco, telefone, conta nem PIX. NULABILIDADE: `required` neste kit significa NAO-NULO (edge/_shared/promo-tarefas/contrato.ts:82-85), por isso so entram aqui os campos que o DDL garante nao-nulos; os outros vem na mesma chave com valor nulo.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_colaborador_id"],"additionalProperties":false,"properties":{"dp_colaborador_id":{"type":"string","minLength":1,"description":"colaboradores.id. Sempre presente."},"dp_empresa_id":{"type":"string","minLength":1,"description":"colaboradores.empresa_id. Ausente quando a coluna e nula (o produtor usa jsonb_strip_nulls)."},"dp_cargo_id":{"type":"string","minLength":1,"description":"cargos.id. Ausente quando o cargo nao foi casado pela tabela."},"dp_departamento_id":{"type":"string","minLength":1,"description":"departamentos.id. Ausente quando o departamento nao foi casado pela tabela."}}},"dados":{"type":"object","required":["atualizado_em","cargo","colaborador_id","data_admissao","departamento"],"additionalProperties":true,"properties":{"colaborador_id":{"type":"string","format":"uuid","description":"colaboradores.id no DP V3 (PK, nunca nulo)."},"empresa_id":{"type":["string","null"],"description":"colaboradores.empresa_id; coluna nullable (ADD COLUMN sem NOT NULL), por isso pode vir nulo."},"matricula":{"type":["string","null"],"description":"colaboradores.matricula; coluna nullable."},"nome":{"type":["string","null"],"description":"colaboradores.nome_completo; coluna nullable (ADD COLUMN sem NOT NULL)."},"nome_social":{"type":["string","null"],"description":"colaboradores.nome_social; coluna nullable."},"email_corporativo":{"type":["string","null"],"description":"email_corporativo, ou o email pessoal quando termina em @promobrindes.com.br; nulo quando nao ha nenhum dos dois."},"status":{"type":["string","null"],"enum":["ativo","ferias","afastado","desligado","admissao"],"description":"colaboradores.status; mesmo dominio do CHECK da coluna. Nullable porque a coluna tem DEFAULT e nao NOT NULL."},"ativo":{"type":["boolean","null"],"description":"status em (ativo, ferias, afastado). No evento de remocao (DELETE) vem false, fixo."},"tipo_contrato":{"type":["string","null"],"description":"colaboradores.tipo_contrato; coluna nullable."},"data_admissao":{"type":"string","minLength":10,"description":"AAAA-MM-DD. Coluna NOT NULL, por isso nunca nulo (o validador do kit so confere uuid e date-time)."},"data_desligamento":{"type":["string","null"],"minLength":10,"description":"AAAA-MM-DD; nulo enquanto nao ha desligamento."},"cargo_id":{"type":["string","null"],"description":"cargos.id quando o cargo foi casado pela tabela; nulo quando so existe o texto livre."},"cargo":{"type":"string","minLength":1,"description":"Nome do cargo. Cai no texto livre colaboradores.cargo, que e NOT NULL, por isso nunca nulo."},"cargo_cbo":{"type":["string","null"],"description":"CBO do cargo; nulo quando nao cadastrado."},"cargo_nivel":{"type":["string","null"],"description":"nivel_hierarquico do cargo casado; nulo quando o cargo nao foi casado pela tabela."},"departamento_id":{"type":["string","null"],"description":"departamentos.id quando casado pelo nome; nulo quando so existe o texto livre."},"departamento":{"type":"string","minLength":1,"description":"Nome do departamento. Cai no texto livre colaboradores.departamento, que e NOT NULL."},"chefe_id":{"type":["string","null"],"description":"supervisor_id do colaborador ou responsavel_id do departamento, nunca ele mesmo; nulo quando nao ha chefe."},"atualizado_em":{"type":"string","format":"date-time","description":"colaboradores.updated_at (coluna NOT NULL). No evento de remocao (DELETE) vem now()."},"motivo":{"type":"string","enum":["removido"],"description":"So existe quando o evento veio de um DELETE na tabela. Ausente no desligamento por status."},"campos_alterados":{"type":"array","items":{"type":"string","minLength":1},"description":"Chaves do recorte publico cujo valor mudou, em ordem alfabetica. So existe quando o evento veio de um UPDATE."}}}}},
  "coleta.realizada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/coleta.realizada/v1","title":"Coleta no fornecedor realizada; abre o recebimento no Estoki","description":"Evento 20 da matriz de integracoes. Dono: Loggi_Flow_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["loggi_coleta_id","supply_pedido_compra_id"],"properties":{"loggi_coleta_id":{"type":"string","minLength":1},"supply_pedido_compra_id":{"type":"string","minLength":1},"singu_fornecedor_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["coletado_em","itens"],"properties":{"coletado_em":{"type":"string","format":"date-time"},"volumes":{"type":"integer"},"itens":{"type":"array","minItems":1,"items":{"type":"object","required":["champions_item_id","quantidade","peso_kg"],"properties":{"champions_item_id":{"type":"string","minLength":1},"quantidade":{"type":"number","description":"quantidade do item nesta remessa/coleta"},"peso_kg":{"type":"number","description":"peso real em kg, fonte do rateio de frete por peso (RN de rateio)"}},"additionalProperties":true}}},"additionalProperties":true}}},
  "compra.coleta_autorizada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/compra.coleta_autorizada/v1","title":"Compra liberada para coleta no fornecedor","description":"Evento 18 da matriz de integracoes. Dono: Promo_Supply_V2. O comprador marcou a compra como liberada para coleta no fornecedor: o Loggi planeja a coleta e o Finance libera a parcela cujo gatilho e coleta liberada. So ids, datas, numeros e codigos: nenhum texto livre, dado pessoal ou preco.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id"],"properties":{"supply_pedido_compra_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"singu_fornecedor_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["autorizada_em"],"properties":{"autorizada_em":{"type":"string","format":"date-time"},"volumes":{"type":"integer","minimum":1},"peso_kg":{"type":"number","minimum":0},"tipo_coleta":{"type":"string","enum":["interna","externa"]},"disponivel_a_partir_de":{"type":"string","minLength":10,"format":"date","description":"primeiro dia em que o material pode ser coletado no fornecedor, em AAAA-MM-DD"}},"additionalProperties":false}}},
  "compra.emitida@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/compra.emitida/v1","title":"Ordem de compra emitida ao fornecedor, com previsao de chegada","description":"Evento 15 da matriz de integracoes. Dono: Promo_Supply_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id","champions_pedido_id","singu_fornecedor_id"],"properties":{"supply_pedido_compra_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"singu_fornecedor_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"finance_centro_custo_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["numero","valor_total","previsao_chegada"],"properties":{"numero":{"type":"string","minLength":1},"valor_total":{"type":"number"},"previsao_chegada":{"type":"string","format":"date-time"},"moeda":{"type":"string","minLength":1},"itens":{"type":"array","minItems":1,"items":{"type":"object","required":["champions_item_id","quantidade"],"properties":{"champions_item_id":{"type":"string","minLength":1},"quantidade":{"type":"number"},"valor_unitario":{"type":"number"}},"additionalProperties":true}}},"additionalProperties":true}}},
  "compra.emitida@2": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/compra.emitida/v2","title":"Ordem de compra emitida ao fornecedor, com previsao de chegada","description":"Evento 15 da matriz de integracoes. Dono: Promo_Supply_V2. v2 (13/12/2026, regra N2 do dono): uma ordem de compra pode juntar itens de varios pedidos do Champions. Por isso ids.champions_pedido_id deixa de ser obrigatorio (vai so quando a OC tem uma origem) e cada item passa a levar champions_pedido_id e champions_item_id obrigatorios; dados.itens passa a ser obrigatorio. sku e opcional: o Estoki so cria lote previsto do item que trouxer sku.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id","singu_fornecedor_id"],"properties":{"supply_pedido_compra_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"singu_fornecedor_id":{"type":"string","minLength":1},"finance_centro_custo_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["numero","valor_total","previsao_chegada","itens"],"properties":{"numero":{"type":"string","minLength":1},"valor_total":{"type":"number"},"previsao_chegada":{"type":"string","format":"date-time"},"moeda":{"type":"string","minLength":1},"itens":{"type":"array","minItems":1,"items":{"type":"object","required":["champions_pedido_id","champions_item_id","quantidade"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"sku":{"type":"string","minLength":1},"quantidade":{"type":"number"},"valor_unitario":{"type":"number"},"supply_pedido_item_id":{"type":"string","minLength":1}},"additionalProperties":true}}},"additionalProperties":true}}},
  "conta_pagar.criada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/conta_pagar.criada/v1","title":"O Finance abriu a conta a pagar da parcela (gancho da tarefa \"Pagar fornecedor\")","description":"Evento 46 da matriz (gatilho -> tarefa, DD-88). Dono: Promo_Finance_V2. Sai uma vez por parcela quando `pagamento.solicitado` do Supply vira conta a pagar. Conferido contra o produtor em producao: Promo_Finance_V2/supabase/migrations/20261214100100_recebe_pagamento_solicitado.sql:570-580 (publish) e :551-580 (tabela pagamento_solicitado_parcelas, que da a nulabilidade de cada campo).","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id"],"properties":{"supply_pedido_compra_id":{"type":"string","format":"uuid","description":"OC do Supply que pediu o pagamento; e por ele que o Supply reencontra a conta."}},"additionalProperties":false},"dados":{"type":"object","required":["conta_pagar_id","parcela","total_parcelas","gatilho","liberada","valor","credito_abatido","empresa_id","fornecedor_id","pendencias"],"properties":{"conta_pagar_id":{"type":"string","format":"uuid","description":"Linha de public.contas_pagar no Finance."},"parcela":{"type":"integer","minimum":1},"total_parcelas":{"type":"integer","minimum":1},"gatilho":{"type":"string","enum":["entrada","triagem_aprovada","recebimento_conferido","coleta_liberada"],"description":"O que destrava o pagamento desta parcela. Mesmo dominio do CHECK da coluna gatilho."},"liberada":{"type":"boolean","description":"true quando ja pode pagar (entrada, ou o evento do gatilho ja tinha chegado)."},"valor":{"type":"number","minimum":0,"description":"O que sobra a pagar depois do credito do fornecedor; 0 quando o credito quitou a parcela."},"credito_abatido":{"type":"number","minimum":0},"empresa_id":{"type":"string","format":"uuid","description":"Empresa pagadora no Finance, resolvida pelo CNPJ do evento."},"fornecedor_id":{"type":"string","format":"uuid","description":"Fornecedor no Finance; o produtor cadastra na hora quando o CNPJ ainda nao existe."},"pendencias":{"type":"array","items":{"type":"string","minLength":1},"description":"O que falta para pagar com seguranca (ex.: chave_pix_validada_ausente, banco_pagador_ausente). Lista vazia quando nao falta nada."},"prioridade":{"type":"string","enum":["urgente","diaria"],"description":"Ausente quando o pedido do Supply nao trouxe."},"solicitante_supply_id":{"type":"string","format":"uuid","description":"Usuario do Supply que pediu. Quem pede nao aprova. Ausente quando o pedido nao trouxe."}},"additionalProperties":true}}},
  "conta_pagar.liberada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/conta_pagar.liberada/v1","title":"O gatilho da parcela chegou e a conta a pagar foi liberada","description":"Evento 46 da matriz (gatilho -> tarefa, DD-88). Dono: Promo_Finance_V2. Sai uma vez por parcela que sai de 'aguardando_gatilho' para 'liberada'. Conferido contra o produtor em producao: Promo_Finance_V2/supabase/migrations/20261214100100_recebe_pagamento_solicitado.sql:258-265 (publish) e :551-580 (tabela pagamento_solicitado_parcelas, que da a nulabilidade de cada campo).","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id"],"properties":{"supply_pedido_compra_id":{"type":"string","format":"uuid","description":"OC do Supply que pediu o pagamento."}},"additionalProperties":false},"dados":{"type":"object","required":["conta_pagar_id","parcela","gatilho","empresa_id","fornecedor_id"],"properties":{"conta_pagar_id":{"type":"string","format":"uuid","description":"Linha de public.contas_pagar que perdeu a tag aguardando_<gatilho>."},"parcela":{"type":"integer","minimum":1},"gatilho":{"type":"string","enum":["entrada","triagem_aprovada","recebimento_conferido","coleta_liberada"],"description":"O gatilho que chegou. Mesmo dominio do CHECK da coluna gatilho."},"empresa_id":{"type":"string","format":"uuid"},"fornecedor_id":{"type":"string","format":"uuid"}},"additionalProperties":true}}},
  "contato.atualizado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/contato.atualizado/v1","title":"Singu mudou a identidade ou os canais de um contato (evento #3)","description":"Dono: Singu_V2 (tabela contacts, gatilho AFTER UPDATE). Sai so quando muda um campo da lista de identidade; leva o contato inteiro como ficou e campos_alterados. EXCLUSAO chega aqui: campos_alterados contem deleted_at e removido_em vem preenchido (nao existe contato.removido). Chave contato:<id>:atualizado:<version>:<epoch de updated_at>. DADO PESSOAL: leva nome e canais do contato (e-mail, telefone, WhatsApp, LinkedIn, Instagram); o consumidor guarda so o que usa e nunca em log. Nao leva CPF, nascimento, notas pessoais nem perfil comportamental. Conferido contra o produtor: Singu_V2/supabase/migrations/20261209190000_barramento_produtor_cadastro.sql — recorte em :127-151 e publicacao em :299-309. O produtor passa o recorte por jsonb_strip_nulls: campo nulo na tabela NAO vem no evento (chave ausente), por isso so e `required` o que o banco garante nao-nulo. `dados` fica aberto para o Singu acrescentar campo sem subir versao.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["singu_contato_id"],"additionalProperties":false,"properties":{"singu_contato_id":{"type":"string","minLength":1,"description":"contacts.id no Singu."},"singu_empresa_id":{"type":"string","minLength":1,"description":"contacts.company_id; ausente quando o contato nao tem empresa."}}},"dados":{"type":"object","required":["responsavel_id","versao_registro","campos_alterados"],"additionalProperties":true,"properties":{"nome_completo":{"type":"string","description":"contacts.full_name."},"primeiro_nome":{"type":"string","description":"contacts.first_name."},"ultimo_nome":{"type":"string","description":"contacts.last_name."},"apelido":{"type":"string","description":"contacts.apelido."},"nome_tratamento":{"type":"string","description":"contacts.nome_tratamento."},"cargo":{"type":"string","description":"contacts.role_title ou, na falta, contacts.cargo."},"departamento":{"type":"string","description":"contacts.departamento."},"email":{"type":"string","description":"contacts.email."},"telefone":{"type":"string","description":"contacts.phone."},"whatsapp":{"type":"string","description":"contacts.whatsapp."},"linkedin":{"type":"string","description":"contacts.linkedin."},"instagram":{"type":"string","description":"contacts.instagram."},"responsavel_id":{"type":"string","format":"uuid","description":"contacts.user_id: usuario do Singu (profiles.id) dono do contato; coluna NOT NULL, sempre presente. NAO e o colaboradores.id do DP."},"criado_em":{"type":"string","format":"date-time","description":"contacts.created_at."},"atualizado_em":{"type":"string","format":"date-time","description":"contacts.updated_at."},"removido_em":{"type":"string","format":"date-time","description":"contacts.deleted_at; presente so quando o contato foi apagado (soft delete)."},"versao_registro":{"type":"integer","minimum":0,"description":"contacts.version (NOT NULL, monotonica; sobe de 2 em 2): versao mais velha que chega depois nao desfaz a nova."},"campos_alterados":{"type":"array","minItems":1,"items":{"type":"string","minLength":1},"description":"Colunas da tabela do Singu (nome da COLUNA, nao da chave do payload) que mudaram, em ordem alfabetica. Na data deste contrato a lista de identidade e: company_id, full_name, first_name, last_name, apelido, cargo, role_title, departamento, email, phone, whatsapp, deleted_at."}}}}},
  "contato.criado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/contato.criado/v1","title":"Singu cadastrou um contato (evento #3)","description":"Dono: Singu_V2 (tabela contacts, gatilho AFTER INSERT z_eventos_cadastro_contacts). Sai uma vez por contato novo, com chave contato:<id>:criado. NAO sai para sincronismo do Bitrix (bitrix_contact_id preenchido), carga em massa (app.bulk_import_mode) nem linha que ja nasce apagada. DADO PESSOAL: leva nome e canais do contato (e-mail, telefone, WhatsApp, LinkedIn, Instagram); o consumidor guarda so o que usa e nunca em log. Nao leva CPF, nascimento, notas pessoais nem perfil comportamental. Conferido contra o produtor: Singu_V2/supabase/migrations/20261209190000_barramento_produtor_cadastro.sql — recorte em :127-151 (fn_evento_contato_dados) e publicacao em :278-287. O produtor passa o recorte por jsonb_strip_nulls: campo nulo na tabela NAO vem no evento (chave ausente), por isso so e `required` o que o banco garante nao-nulo. `dados` fica aberto para o Singu acrescentar campo sem subir versao.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["singu_contato_id"],"additionalProperties":false,"properties":{"singu_contato_id":{"type":"string","minLength":1,"description":"contacts.id no Singu."},"singu_empresa_id":{"type":"string","minLength":1,"description":"contacts.company_id; ausente quando o contato nao tem empresa."}}},"dados":{"type":"object","required":["responsavel_id","versao_registro"],"additionalProperties":true,"properties":{"nome_completo":{"type":"string","description":"contacts.full_name."},"primeiro_nome":{"type":"string","description":"contacts.first_name."},"ultimo_nome":{"type":"string","description":"contacts.last_name."},"apelido":{"type":"string","description":"contacts.apelido."},"nome_tratamento":{"type":"string","description":"contacts.nome_tratamento."},"cargo":{"type":"string","description":"contacts.role_title ou, na falta, contacts.cargo."},"departamento":{"type":"string","description":"contacts.departamento."},"email":{"type":"string","description":"contacts.email."},"telefone":{"type":"string","description":"contacts.phone."},"whatsapp":{"type":"string","description":"contacts.whatsapp."},"linkedin":{"type":"string","description":"contacts.linkedin."},"instagram":{"type":"string","description":"contacts.instagram."},"responsavel_id":{"type":"string","format":"uuid","description":"contacts.user_id: usuario do Singu (profiles.id) dono do contato; coluna NOT NULL, sempre presente. NAO e o colaboradores.id do DP."},"criado_em":{"type":"string","format":"date-time","description":"contacts.created_at."},"atualizado_em":{"type":"string","format":"date-time","description":"contacts.updated_at."},"removido_em":{"type":"string","format":"date-time","description":"contacts.deleted_at; presente so quando o contato foi apagado (soft delete)."},"versao_registro":{"type":"integer","minimum":0,"description":"contacts.version (NOT NULL, monotonica; sobe de 2 em 2): versao mais velha que chega depois nao desfaz a nova."}}}}},
  "conversa.aberta@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/conversa.aberta/v1","title":"O Zapp abriu uma conversa de WhatsApp pedida por outro sistema","description":"Fora da matriz (evento_matriz 0). Dono: Zapp_Web_V2. Espelho de ligacao.registrada para o canal WhatsApp: nasce quando a conversa que chegou pelo deep link (?view=inbox&telefone=&origem=&ref=) vira contato atendido no Zapp, e devolve ao sistema de origem que o contato foi procurado, para o historico ficar onde o usuario trabalha.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["zapp_contato_id"],"properties":{"zapp_contato_id":{"type":"string","format":"uuid","description":"linha de public.contacts no Zapp: e ela que agrupa a conversa (public.messages.contact_id)"},"origem_registro_id":{"type":"string","minLength":1,"description":"o `ref` do deep link: id do registro no sistema de origem (contato, O.S., pedido)"},"zapp_mensagem_id":{"type":"string","format":"uuid","description":"primeira mensagem enviada nessa abertura, quando houve"},"singu_contato_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["telefone","origem_sistema"],"properties":{"telefone":{"type":"string","minLength":8,"description":"numero da conversa, so digitos"},"origem_sistema":{"type":"string","enum":["singu","champions","supply","finance","dp","loggi","lalamove","estoki","hello","gifts"],"description":"mesma lista do whitelist do receptor do Zapp; `hello` no lugar de `zapp` porque aqui o Zapp e o dono, nao a origem"},"canal":{"type":"string","enum":["whatsapp"],"description":"public.messages.channel_type; hoje so whatsapp, o enum cresce com os canais novos"},"com_texto_pronto":{"type":"boolean","description":"true quando o deep link trouxe `texto` e a conversa abriu com a mensagem ja escrita"},"mensagem_enviada":{"type":"boolean","description":"true quando o operador chegou a enviar a primeira mensagem; false e so abertura de tela"},"nome":{"type":"string","minLength":1,"description":"nome que o deep link trouxe, usado quando o contato ainda nao existia no Zapp"},"agente":{"type":"string","minLength":1,"description":"quem abriu a conversa no Zapp"},"aberta_em":{"type":"string","format":"date-time"},"primeira_mensagem_em":{"type":"string","format":"date-time"}},"additionalProperties":true}}},
  "despacho.data_confirmada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/despacho.data_confirmada/v1","title":"A logistica confirmou ou ajustou a data-limite de despacho do pedido","description":"Fora da matriz (acrescimo da politica de prazo de entrega, 15/12/2026). Dono: Loggi_Flow_V2. Resposta ao despacho_limite_sugerido de pedido.prazo_iniciado. Sem chave de negocio: o fato se repete a cada ajuste. So ids, datas e codigos: nenhum texto livre.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"loggi_entrega_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["despacho_limite","ajustada","confirmado_em"],"properties":{"despacho_limite":{"type":"string","minLength":10,"format":"date","description":"ultimo dia de despacho confirmado pela logistica, em AAAA-MM-DD"},"ajustada":{"type":"boolean","description":"true quando a data difere da sugerida pelo Champions"},"confirmado_em":{"type":"string","format":"date-time"},"motivo_codigo":{"type":"string","minLength":1,"description":"codigo do motivo do ajuste (nunca texto livre); esperado quando ajustada=true"}},"additionalProperties":false}}},
  "empresa.atualizada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/empresa.atualizada/v1","title":"Singu mudou a identidade de uma empresa (evento #3)","description":"Dono: Singu_V2 (tabela companies, gatilho AFTER UPDATE). Sai so quando muda um campo da lista de identidade (enriquecimento da Receita, lead_score e busca nao publicam); leva a empresa inteira como ficou e campos_alterados. EXCLUSAO chega aqui: campos_alterados contem deleted_at e removida_em vem preenchido (nao existe empresa.removida). Chave empresa:<id>:atualizada:<version>:<epoch de updated_at>. Conferido contra o produtor: Singu_V2/supabase/migrations/20261209190000_barramento_produtor_cadastro.sql — recorte em :86-119 e publicacao em :217-224. Nao leva inteligencia interna (DISC/VAK, lead_score, notas). O produtor passa o recorte por jsonb_strip_nulls: campo nulo na tabela NAO vem no evento (chave ausente), por isso so e `required` o que o banco garante nao-nulo. `dados` fica aberto para o Singu acrescentar campo sem subir versao.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["singu_empresa_id"],"additionalProperties":false,"properties":{"singu_empresa_id":{"type":"string","minLength":1,"description":"companies.id no Singu."}}},"dados":{"type":"object","required":["nome_crm","versao_registro","campos_alterados"],"additionalProperties":true,"properties":{"cnpj":{"type":"string","description":"companies.cnpj so com digitos (o produtor tira a pontuacao); ausente quando vazio."},"cnpj_base":{"type":"string","description":"companies.cnpj_base (raiz do CNPJ)."},"razao_social":{"type":"string","description":"companies.razao_social."},"nome_fantasia":{"type":"string","description":"companies.nome_fantasia."},"nome_crm":{"type":"string","description":"companies.nome_crm; coluna NOT NULL, sempre presente."},"status":{"type":"string","enum":["ativo","inativo","suspenso"],"description":"companies.status; mesmo dominio do enum company_status."},"ramo_atividade":{"type":"string","description":"companies.ramo_atividade."},"grupo_economico":{"type":"string","description":"companies.grupo_economico (nome)."},"grupo_economico_id":{"type":"string","format":"uuid","description":"companies.grupo_economico_id."},"is_matriz":{"type":"boolean","description":"companies.is_matriz."},"matriz_id":{"type":"string","format":"uuid","description":"companies.matriz_id: companies.id da matriz."},"e_cliente":{"type":"boolean","description":"companies.is_customer."},"e_fornecedor":{"type":"boolean","description":"companies.is_supplier."},"e_transportadora":{"type":"boolean","description":"companies.is_carrier."},"website":{"type":"string","description":"companies.website."},"inscricao_estadual":{"type":"string","description":"companies.inscricao_estadual."},"inscricao_municipal":{"type":"string","description":"companies.inscricao_municipal."},"natureza_juridica":{"type":"string","description":"companies.natureza_juridica (Receita Federal)."},"porte_rf":{"type":"string","description":"companies.porte_rf (Receita Federal)."},"situacao_rf":{"type":"string","description":"companies.situacao_rf (Receita Federal)."},"regime_tributario":{"type":"string","description":"companies.regime_tributario."},"responsavel_id":{"type":"string","format":"uuid","description":"companies.user_id: usuario do Singu (profiles.id) que responde pela empresa; ausente quando a empresa esta sem responsavel. NAO e o colaboradores.id do DP."},"criada_em":{"type":"string","format":"date-time","description":"companies.created_at."},"atualizada_em":{"type":"string","format":"date-time","description":"companies.updated_at."},"removida_em":{"type":"string","format":"date-time","description":"companies.deleted_at; presente so quando a empresa foi apagada (soft delete)."},"versao_registro":{"type":"integer","minimum":0,"description":"companies.version (NOT NULL, monotonica): versao mais velha que chega depois nao desfaz a nova."},"campos_alterados":{"type":"array","minItems":1,"items":{"type":"string","minLength":1},"description":"Colunas da tabela do Singu (nome da COLUNA, nao da chave do payload) que mudaram, em ordem alfabetica. Na data deste contrato a lista de identidade e: cnpj, cnpj_base, razao_social, nome_fantasia, nome_crm, status, ramo_atividade, grupo_economico_id, is_customer, is_supplier, is_carrier, is_matriz, matriz_id, deleted_at."}}}}},
  "empresa.criada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/empresa.criada/v1","title":"Singu cadastrou uma empresa (evento #3)","description":"Dono: Singu_V2 (tabela companies, gatilho AFTER INSERT z_eventos_cadastro_companies). Sai uma vez por empresa nova, com chave empresa:<id>:criada. NAO sai para carga em massa (importacao_bitrix preenchida ou app.bulk_import_mode ligado) nem para linha que ja nasce apagada. Conferido contra o produtor: Singu_V2/supabase/migrations/20261209190000_barramento_produtor_cadastro.sql — recorte em :86-119 (fn_evento_empresa_dados) e publicacao em :199-205. Nao leva inteligencia interna (DISC/VAK, lead_score, notas). O produtor passa o recorte por jsonb_strip_nulls: campo nulo na tabela NAO vem no evento (chave ausente), por isso so e `required` o que o banco garante nao-nulo. `dados` fica aberto para o Singu acrescentar campo sem subir versao.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["singu_empresa_id"],"additionalProperties":false,"properties":{"singu_empresa_id":{"type":"string","minLength":1,"description":"companies.id no Singu."}}},"dados":{"type":"object","required":["nome_crm","versao_registro"],"additionalProperties":true,"properties":{"cnpj":{"type":"string","description":"companies.cnpj so com digitos (o produtor tira a pontuacao); ausente quando vazio."},"cnpj_base":{"type":"string","description":"companies.cnpj_base (raiz do CNPJ)."},"razao_social":{"type":"string","description":"companies.razao_social."},"nome_fantasia":{"type":"string","description":"companies.nome_fantasia."},"nome_crm":{"type":"string","description":"companies.nome_crm; coluna NOT NULL, sempre presente."},"status":{"type":"string","enum":["ativo","inativo","suspenso"],"description":"companies.status; mesmo dominio do enum company_status."},"ramo_atividade":{"type":"string","description":"companies.ramo_atividade."},"grupo_economico":{"type":"string","description":"companies.grupo_economico (nome)."},"grupo_economico_id":{"type":"string","format":"uuid","description":"companies.grupo_economico_id."},"is_matriz":{"type":"boolean","description":"companies.is_matriz."},"matriz_id":{"type":"string","format":"uuid","description":"companies.matriz_id: companies.id da matriz."},"e_cliente":{"type":"boolean","description":"companies.is_customer."},"e_fornecedor":{"type":"boolean","description":"companies.is_supplier."},"e_transportadora":{"type":"boolean","description":"companies.is_carrier."},"website":{"type":"string","description":"companies.website."},"inscricao_estadual":{"type":"string","description":"companies.inscricao_estadual."},"inscricao_municipal":{"type":"string","description":"companies.inscricao_municipal."},"natureza_juridica":{"type":"string","description":"companies.natureza_juridica (Receita Federal)."},"porte_rf":{"type":"string","description":"companies.porte_rf (Receita Federal)."},"situacao_rf":{"type":"string","description":"companies.situacao_rf (Receita Federal)."},"regime_tributario":{"type":"string","description":"companies.regime_tributario."},"responsavel_id":{"type":"string","format":"uuid","description":"companies.user_id: usuario do Singu (profiles.id) que responde pela empresa; ausente quando a empresa esta sem responsavel. NAO e o colaboradores.id do DP."},"criada_em":{"type":"string","format":"date-time","description":"companies.created_at."},"atualizada_em":{"type":"string","format":"date-time","description":"companies.updated_at."},"removida_em":{"type":"string","format":"date-time","description":"companies.deleted_at; presente so quando a empresa foi apagada (soft delete)."},"versao_registro":{"type":"integer","minimum":0,"description":"companies.version (NOT NULL, monotonica): versao mais velha que chega depois nao desfaz a nova."}}}}},
  "excecao_comercial.decidida@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/excecao_comercial.decidida/v1","title":"A alcada aprovou ou recusou a excecao a politica de frete ou de prazo","description":"Fora da matriz (acrescimo das politicas de frete e de prazo, 15/12/2026). Dono: Promo_Champions_V2.1. Resposta a excecao_comercial.solicitada, pelo mesmo gifts_excecao_id. So ids, valores e codigos: nenhum texto livre, nenhum valor de politica.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["gifts_orcamento_id","gifts_excecao_id","dp_colaborador_id"],"properties":{"gifts_orcamento_id":{"type":"string","minLength":1},"gifts_excecao_id":{"type":"string","minLength":1,"description":"o pedido de excecao no Gifts, vindo de excecao_comercial.solicitada"},"dp_colaborador_id":{"type":"string","minLength":1,"description":"colaboradores.id (DP V3) de quem decidiu"}},"additionalProperties":false},"dados":{"type":"object","required":["tipo","decisao","decidido_em"],"properties":{"tipo":{"type":"string","enum":["frete","prazo"]},"decisao":{"type":"string","enum":["aprovada","recusada"]},"decidido_em":{"type":"string","format":"date-time"},"valor_aprovado":{"type":"number","description":"frete: valor em reais que a Promo absorve; prazo: dias uteis aprovados"},"motivo_codigo":{"type":"string","minLength":1,"description":"codigo do motivo da decisao (nunca texto livre)"}},"additionalProperties":false}}},
  "excecao_comercial.solicitada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/excecao_comercial.solicitada/v1","title":"O vendedor pediu excecao a politica de frete ou de prazo num orcamento","description":"Fora da matriz (acrescimo das politicas de frete e de prazo, 15/12/2026). Dono: Promo_Gifts_V4. O Champions leva o pedido a alcada e responde em excecao_comercial.decidida. So ids, valores e codigos: nenhum texto livre, nenhum valor de politica.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["gifts_orcamento_id","gifts_excecao_id","dp_colaborador_id"],"properties":{"gifts_orcamento_id":{"type":"string","minLength":1},"gifts_excecao_id":{"type":"string","minLength":1,"description":"o pedido de excecao no Gifts; o mesmo id volta em excecao_comercial.decidida"},"dp_colaborador_id":{"type":"string","minLength":1,"description":"colaboradores.id (DP V3) de quem solicitou"}},"additionalProperties":false},"dados":{"type":"object","required":["tipo","solicitado_em"],"properties":{"tipo":{"type":"string","enum":["frete","prazo"]},"solicitado_em":{"type":"string","format":"date-time"},"valor_solicitado":{"type":"number","description":"frete: valor em reais que a Promo absorveria; prazo: dias uteis pedidos"},"motivo_codigo":{"type":"string","minLength":1,"description":"codigo do motivo do pedido (nunca texto livre)"}},"additionalProperties":false}}},
  "fornecedor.chave_pix.bloqueada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/fornecedor.chave_pix.bloqueada/v1","title":"Singu bloqueou a chave PIX do fornecedor (pagamento tem de parar)","description":"Dono: Singu_V2. Sai uma vez por chave, com chave de negocio chave_pix:<id>:bloqueada; bloqueio e final (a chave nao volta). Gancho de negocio: quem consome para pagamento pendente nessa chave. Uma chave pode ser bloqueada sem nunca ter sido validada, por isso titular_documento, liberada_em e os campos de gravacao podem vir nulos aqui — ao contrario do evento de validacao. Conferido contra o produtor em producao: Singu_V2/supabase/migrations/20261207015300_chave_pix_fornecedor.sql — payload em :206-236, ids em :237, chave de negocio em :238, e os dois tipos disparados em :276 e :278. A nulabilidade de cada campo vem dos CHECK da mesma migration (:69-107). LIMITE CONHECIDO: na data deste contrato o Singu NAO tem despachante do outbox, logo o evento e gravado e nao sai do Singu.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["singu_fornecedor_id","singu_chave_pix_id"],"additionalProperties":false,"properties":{"singu_fornecedor_id":{"type":"string","minLength":1,"description":"companies.id no Singu (coluna NOT NULL)."},"singu_chave_pix_id":{"type":"string","minLength":1,"description":"pix_accounts.id no Singu."}}},"dados":{"type":"object","required":["cnpj","pix_tipo","tipo_chave","chave_pix","status","cadastrada_em","bloqueada_em","motivo_bloqueio"],"additionalProperties":true,"properties":{"cnpj":{"type":"string","description":"CNPJ do fornecedor (companies.cnpj) so com digitos; string vazia quando a empresa nao tem CNPJ gravado."},"titular_documento":{"type":["string","null"],"description":"CNPJ do titular da chave, 14 digitos (CHECK na coluna). Garantido nao-nulo quando status='validada'."},"pix_tipo":{"type":"string","enum":["cnpj","cpf","email","telefone","aleatoria"],"description":"Tipo da chave como o Singu guarda; coluna NOT NULL com CHECK."},"tipo_chave":{"type":"string","enum":["CNPJ","CPF","EMAIL","PHONE","EVP"],"description":"O mesmo tipo no vocabulario do banco/Financeiro. Derivado de pix_tipo, que e NOT NULL, por isso nunca nulo."},"chave_pix":{"type":"string","minLength":1,"description":"A chave PIX em si (coluna NOT NULL). Dado sensivel: quem consome guarda com o mesmo cuidado do cadastro bancario."},"favorecido":{"type":["string","null"],"description":"pix_favorecido — nome de quem recebe; coluna nullable."},"status":{"type":"string","enum":["cadastrada","em_validacao","validada","bloqueada"],"description":"pix_accounts.status; coluna NOT NULL com CHECK."},"cadastrada_em":{"type":"string","format":"date-time","description":"created_at (NOT NULL)."},"cadastrada_por":{"type":["string","null"],"description":"created_by; nulo quando o cadastro nao veio de um usuario autenticado."},"liberada_em":{"type":["string","null"],"description":"Cadastro + 24 h: antes disso a chave nao pode ser validada. Garantido nao-nulo quando status='validada'."},"video_validacao_ref":{"type":["string","null"],"description":"gravacao_url, ou o caminho no bucket privado quando nao ha URL. Garantido nao-nulo quando status='validada' (CHECK da coluna)."},"gravacao_url":{"type":["string","null"],"description":"Link da videochamada gravada; comeca com https:// (CHECK)."},"gravacao_arquivo":{"type":["string","null"],"description":"Caminho no bucket privado fornecedor-gravacoes-pix."},"gravacao_plataforma":{"type":["string","null"],"enum":["google_meet","whatsapp_video","outro"],"description":"Onde a validacao foi gravada. Garantido nao-nulo quando status e 'em_validacao' ou 'validada' (CHECK)."},"gravacao_realizada_em":{"type":["string","null"],"description":"Quando a videochamada aconteceu. Garantido nao-nulo quando status='validada'."},"gravacao_registrada_por":{"type":["string","null"],"description":"Quem de Compras registrou a gravacao. Garantido nao-nulo quando status='validada'."},"validada_por":{"type":["string","null"],"description":"Quem do Financeiro validou. Nunca e a mesma pessoa que cadastrou nem a que registrou a gravacao (CHECK)."},"validada_em":{"type":["string","null"],"description":"Quando o Financeiro validou."},"bloqueada_por":{"type":["string","null"],"description":"Quem bloqueou; o CHECK de bloqueio nao exige esta coluna, por isso pode vir nula."},"bloqueada_em":{"type":["string","null"],"description":"Quando a chave foi bloqueada."},"motivo_bloqueio":{"type":["string","null"],"description":"Por que foi bloqueada; pelo menos 5 caracteres quando status='bloqueada' (CHECK)."}}}}},
  "fornecedor.chave_pix.validada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/fornecedor.chave_pix.validada/v1","title":"Singu validou a chave PIX do fornecedor (libera o pagamento no Financeiro)","description":"Dono: Singu_V2 (tabela pix_accounts, gatilho AFTER no status). Sai uma vez por chave, com chave de negocio chave_pix:<id>:validada. Gancho de negocio: enquanto este evento nao chega, conta_pagar.criada do Finance sai com a pendencia chave_pix_validada_ausente. Pelos CHECK da tabela, quando este evento sai a chave tem titular, 24 h cumpridas, gravacao da validacao e validador diferente de quem cadastrou e de quem gravou. Conferido contra o produtor em producao: Singu_V2/supabase/migrations/20261207015300_chave_pix_fornecedor.sql — payload em :206-236, ids em :237, chave de negocio em :238, e os dois tipos disparados em :276 e :278. A nulabilidade de cada campo vem dos CHECK da mesma migration (:69-107). LIMITE CONHECIDO: na data deste contrato o Singu NAO tem despachante do outbox, logo o evento e gravado e nao sai do Singu.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["singu_fornecedor_id","singu_chave_pix_id"],"additionalProperties":false,"properties":{"singu_fornecedor_id":{"type":"string","minLength":1,"description":"companies.id no Singu (coluna NOT NULL)."},"singu_chave_pix_id":{"type":"string","minLength":1,"description":"pix_accounts.id no Singu."}}},"dados":{"type":"object","required":["cnpj","titular_documento","pix_tipo","tipo_chave","chave_pix","status","cadastrada_em","liberada_em","video_validacao_ref","gravacao_plataforma","gravacao_realizada_em","gravacao_registrada_por","validada_por","validada_em"],"additionalProperties":true,"properties":{"cnpj":{"type":"string","description":"CNPJ do fornecedor (companies.cnpj) so com digitos; string vazia quando a empresa nao tem CNPJ gravado."},"titular_documento":{"type":["string","null"],"description":"CNPJ do titular da chave, 14 digitos (CHECK na coluna). Garantido nao-nulo quando status='validada'."},"pix_tipo":{"type":"string","enum":["cnpj","cpf","email","telefone","aleatoria"],"description":"Tipo da chave como o Singu guarda; coluna NOT NULL com CHECK."},"tipo_chave":{"type":"string","enum":["CNPJ","CPF","EMAIL","PHONE","EVP"],"description":"O mesmo tipo no vocabulario do banco/Financeiro. Derivado de pix_tipo, que e NOT NULL, por isso nunca nulo."},"chave_pix":{"type":"string","minLength":1,"description":"A chave PIX em si (coluna NOT NULL). Dado sensivel: quem consome guarda com o mesmo cuidado do cadastro bancario."},"favorecido":{"type":["string","null"],"description":"pix_favorecido — nome de quem recebe; coluna nullable."},"status":{"type":"string","enum":["cadastrada","em_validacao","validada","bloqueada"],"description":"pix_accounts.status; coluna NOT NULL com CHECK."},"cadastrada_em":{"type":"string","format":"date-time","description":"created_at (NOT NULL)."},"cadastrada_por":{"type":["string","null"],"description":"created_by; nulo quando o cadastro nao veio de um usuario autenticado."},"liberada_em":{"type":["string","null"],"description":"Cadastro + 24 h: antes disso a chave nao pode ser validada. Garantido nao-nulo quando status='validada'."},"video_validacao_ref":{"type":["string","null"],"description":"gravacao_url, ou o caminho no bucket privado quando nao ha URL. Garantido nao-nulo quando status='validada' (CHECK da coluna)."},"gravacao_url":{"type":["string","null"],"description":"Link da videochamada gravada; comeca com https:// (CHECK)."},"gravacao_arquivo":{"type":["string","null"],"description":"Caminho no bucket privado fornecedor-gravacoes-pix."},"gravacao_plataforma":{"type":["string","null"],"enum":["google_meet","whatsapp_video","outro"],"description":"Onde a validacao foi gravada. Garantido nao-nulo quando status e 'em_validacao' ou 'validada' (CHECK)."},"gravacao_realizada_em":{"type":["string","null"],"description":"Quando a videochamada aconteceu. Garantido nao-nulo quando status='validada'."},"gravacao_registrada_por":{"type":["string","null"],"description":"Quem de Compras registrou a gravacao. Garantido nao-nulo quando status='validada'."},"validada_por":{"type":["string","null"],"description":"Quem do Financeiro validou. Nunca e a mesma pessoa que cadastrou nem a que registrou a gravacao (CHECK)."},"validada_em":{"type":["string","null"],"description":"Quando o Financeiro validou."},"bloqueada_por":{"type":["string","null"],"description":"Quem bloqueou; o CHECK de bloqueio nao exige esta coluna, por isso pode vir nula."},"bloqueada_em":{"type":["string","null"],"description":"Quando a chave foi bloqueada."},"motivo_bloqueio":{"type":["string","null"],"description":"Por que foi bloqueada; pelo menos 5 caracteres quando status='bloqueada' (CHECK)."}}}}},
  "frete_final.apurado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/frete_final.apurado/v1","title":"Frete final do pedido apurado com o peso real: estimado no orcamento x real","description":"Fora da matriz (acrescimo da politica de frete ao cliente, 14/12/2026). Dono: Loggi_Flow_V2. O Loggi recota com o peso real do romaneio e avisa o Champions e o Financeiro (Promo_Finance_V2, decisao do dono em 15/12/2026: o Financeiro recebe o frete que a empresa assumiu em cada pedido); a diferenca fica registrada por pedido.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"loggi_entrega_id":{"type":"string","minLength":1},"singu_endereco_id":{"type":"string","minLength":1,"description":"destino da apuracao quando o pedido tem mais de um destino"},"gifts_orcamento_id":{"type":"string","minLength":1,"description":"orcamento de onde veio o frete estimado"},"singu_transportadora_id":{"type":"string","minLength":1,"description":"transportadora do frete real, no cadastro do Singu; corrida urbana sem transportadora cadastrada fica sem o campo"}},"additionalProperties":false},"dados":{"type":"object","required":["frete_estimado","frete_real","diferenca","apurado_em"],"properties":{"frete_estimado":{"type":"number","minimum":0,"description":"custo de frete estimado no orcamento, em reais"},"frete_real":{"type":"number","minimum":0,"description":"custo de frete recotado com peso e volumes reais do romaneio, em reais"},"diferenca":{"type":"number","description":"frete_real - frete_estimado; negativa quando o real saiu menor"},"apurado_em":{"type":"string","format":"date-time"},"frete_cobrado":{"type":"number","minimum":0,"description":"parte do frete cobrada do cliente no orcamento, em reais (espelha orcamento.enviado.dados.frete.cobrado)"},"frete_assumido_previsto":{"type":"number","minimum":0,"description":"parte do frete que a Promo ja tinha assumido no orcamento, em reais (espelha orcamento.enviado.dados.frete.assumido)"},"frete_assumido_final":{"type":"number","minimum":0,"description":"parte do frete que a Promo assume de fato, em reais: frete_real - frete_cobrado, com piso zero"}},"additionalProperties":true}}},
  "gravacao.concluida@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/gravacao.concluida/v1","title":"Gravacao do item concluida no Fast","description":"Evento 24 da matriz de integracoes. Dono: Fast_Gravacoes_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["fast_ordem_id","champions_pedido_id","champions_item_id"],"properties":{"fast_ordem_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"design_os_id":{"type":"string","minLength":1},"gifts_tecnica_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["concluido_em","quantidade"],"properties":{"concluido_em":{"type":"string","format":"date-time"},"quantidade":{"type":"number"},"refugo":{"type":"number"}},"additionalProperties":true}}},
  "kit.rota.teste@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/kit.rota.teste/v1","title":"Teste de rota do barramento (não é fato de negócio)","description":"Dono: promo-tarefas (kit; publicado por qualquer sistema da malha). Sai de eventos_rota_testar() para provar que a rota até um destino entrega: percorre outbox, despachante assinado, POST e recebedor como um fato real. O recebedor grava na caixa de entrada já como processado e não aciona nenhum tratador. Sem dado de negócio nem dado pessoal. Chave rota:{destino}:{rota_teste_id}: cada teste é um aviso novo.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["rota_teste_id"],"additionalProperties":false,"properties":{"rota_teste_id":{"type":"string","description":"Identificador do teste (o mesmo evento_id do aviso).","format":"uuid"}}},"dados":{"type":"object","required":["destino"],"additionalProperties":false,"properties":{"destino":{"type":"string","description":"evento_destinos.nome, no sistema que envia, do destino testado.","minLength":1}}}}},
  "ligacao.registrada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/ligacao.registrada/v1","title":"O Hello encerrou uma ligacao","description":"Fora da matriz (evento_matriz 0). Dono: Hello_V3. Nasce no fim de toda ligacao: feita ou recebida, atendida ou perdida. O Singu guarda no historico do contato (DD-45); o sistema que pediu a ligacao por deep link (/calls?tel=&origem=&ref=) recebe o que aconteceu com o registro dele.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["hello_call_session_id"],"properties":{"hello_call_session_id":{"type":"string","format":"uuid","description":"linha de public.call_sessions no Hello"},"origem_registro_id":{"type":"string","minLength":1,"description":"o `ref` do deep link: id do registro no sistema de origem (contato, O.S., pedido)"},"singu_contato_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"hello_contact_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["telefone","origem_sistema","status"],"properties":{"telefone":{"type":"string","minLength":8,"description":"numero discado, so digitos"},"origem_sistema":{"type":"string","enum":["singu","champions","supply","finance","dp","loggi","lalamove","estoki","zapp","gifts","hello"],"description":"quem pediu a ligacao: a lista ORIGENS do receptor do Hello, ou `hello` quando a ligacao foi discada ou recebida direto no Hello"},"status":{"type":"string","enum":["completed","missed","abandoned"],"description":"desfecho gravado em call_sessions.status"},"direcao":{"type":"string","enum":["inbound","outbound"]},"duracao_segundos":{"type":"integer","minimum":0},"agente":{"type":"string","minLength":1,"description":"nome de quem atendeu no Hello"},"iniciada_em":{"type":"string","format":"date-time"},"encerrada_em":{"type":"string","format":"date-time"}},"additionalProperties":true}}},
  "manuseio.concluido@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/manuseio.concluido/v1","title":"Manuseio/embalagem concluido; remessa pronta para expedicao","description":"Evento 25 da matriz de integracoes. Dono: Fast_Gravacoes_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["fast_ordem_id","champions_pedido_id","champions_item_id"],"properties":{"fast_ordem_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"design_os_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["concluido_em","quantidade"],"properties":{"concluido_em":{"type":"string","format":"date-time"},"quantidade":{"type":"number"},"volumes":{"type":"integer"}},"additionalProperties":true}}},
  "nf.autorizada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/nf.autorizada/v1","title":"NF autorizada pela SEFAZ: libera expedicao e despacho","description":"Evento 26 da matriz de integracoes. Dono: Promo_Finance_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["finance_nf_id","champions_pedido_id","finance_empresa_id"],"properties":{"finance_nf_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"finance_empresa_id":{"type":"string","minLength":1},"finance_titulo_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["numero","chave","autorizada_em","valor_total"],"properties":{"numero":{"type":"string","minLength":1},"serie":{"type":"string","minLength":1},"chave":{"type":"string","minLength":1,"description":"chave de 44 digitos"},"autorizada_em":{"type":"string","format":"date-time"},"valor_total":{"type":"number"},"danfe_url":{"type":"string","minLength":1},"modo_fiscal":{"type":"string","minLength":1}},"additionalProperties":true}}},
  "ocorrencia.aberta@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/ocorrencia.aberta/v1","title":"Divergencia no recebimento: retem o saldo do fornecedor (RN-34)","description":"Evento 22 da matriz de integracoes. Dono: Estoki_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id","champions_item_id"],"properties":{"supply_pedido_compra_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"singu_fornecedor_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["ocorrencia_id","quantidade_divergente","motivo"],"properties":{"ocorrencia_id":{"type":"string","minLength":1,"description":"id da ocorrencia no Estoki"},"quantidade_divergente":{"type":"number"},"motivo":{"type":"string","minLength":1},"aberta_em":{"type":"string","format":"date-time"}},"additionalProperties":true}}},
  "ocorrencia.resolvida@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/ocorrencia.resolvida/v1","title":"Ocorrencia de fornecedor encerrada pelo Compras","description":"Par de ocorrencia.aberta (evento 22). Dono: Promo_Supply_V2. O Compras encerrou a ocorrencia; o Finance tira a retencao do saldo do fornecedor so quando nao restar ocorrencia aberta na compra, e o Estoki fecha a dele. Com desfecho 'abatimento' ou 'conserto_cobrado', valor_abatimento vem preenchido e o saldo nao sai cheio: sem o valor, o consumidor mantem a retencao e abre tarefa. So ids, datas, numeros e codigos: nenhum texto livre nem dado pessoal.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id"],"properties":{"supply_pedido_compra_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"singu_fornecedor_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["ocorrencia_id","resolvida_em","desfecho"],"properties":{"ocorrencia_id":{"type":"string","minLength":1,"description":"o mesmo dados.ocorrencia_id de ocorrencia.aberta (id da ocorrencia no Estoki)"},"resolvida_em":{"type":"string","format":"date-time"},"desfecho":{"type":"string","enum":["reposicao","abatimento","conserto_cobrado","devolucao","aceito_sem_ajuste"]},"valor_abatimento":{"type":"number","minimum":0}},"additionalProperties":false}}},
  "orcamento.criado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/orcamento.criado/v1","title":"Orcamento montado no Gifts chega ao Champions com itens","description":"Evento 4 da matriz de integracoes. Dono: Promo_Gifts_V4.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["gifts_orcamento_id","singu_empresa_id"],"properties":{"gifts_orcamento_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"singu_contato_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["numero","validade","itens"],"properties":{"numero":{"type":"string","minLength":1,"description":"ORC-..."},"validade":{"type":"string","format":"date-time","description":"fim da validade do orcamento"},"valor_total":{"type":"number"},"itens":{"type":"array","minItems":1,"items":{"type":"object","required":["gifts_produto_id","quantidade"],"properties":{"gifts_produto_id":{"type":"string","minLength":1},"gifts_variante_id":{"type":"string","minLength":1},"gifts_tecnica_id":{"type":"string","minLength":1},"gifts_area_id":{"type":"string","minLength":1},"quantidade":{"type":"number"},"valor_unitario":{"type":"number"}},"additionalProperties":true}}},"additionalProperties":true}}},
  "orcamento.enviado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/orcamento.enviado/v1","title":"Orcamento enviado ao cliente pelo Gifts (WhatsApp, e-mail ou os dois) e espelhado no Champions","description":"Evento 7 da matriz. Dono: Promo_Gifts_V4 (decisao do dono em 14/12/2026: o envio e feito no Gifts; o Champions espelha para follow-up, cadencia e conversao em venda; o Singu registra no historico).","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["gifts_orcamento_id","singu_empresa_id"],"properties":{"gifts_orcamento_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"singu_contato_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1},"champions_cadencia_id":{"type":"string","minLength":1,"description":"cadencia de follow-up escolhida pelo vendedor entre as pre-configuradas no Champions (decisao do dono, 14/12/2026); ausente = Champions aplica a padrao e abre tarefa para o vendedor escolher"}},"additionalProperties":false},"dados":{"type":"object","required":["numero","canais","enviado_em"],"properties":{"numero":{"type":"string","minLength":1,"description":"ORC-..."},"canais":{"type":"array","minItems":1,"items":{"type":"string","enum":["whatsapp","email"]},"description":"regra do dono (14/12/2026): orcamento sai por WhatsApp, e-mail ou os dois"},"enviado_em":{"type":"string","format":"date-time"},"validade":{"type":"string","format":"date-time"},"valor_total":{"type":"number"},"frete":{"type":"object","description":"frete do orcamento conforme a politica de frete ao cliente (15/12/2026), em reais; opcional","properties":{"estimado":{"type":"number","minimum":0,"description":"custo de frete estimado no orcamento"},"cobrado":{"type":"number","minimum":0,"description":"parte do frete cobrada do cliente"},"assumido":{"type":"number","minimum":0,"description":"parte do frete que a Promo absorve"},"champions_frete_avaliacao_id":{"type":"string","minLength":1,"description":"registro da politica de frete aplicada, no Champions"}},"additionalProperties":false},"prazo":{"type":"object","description":"prazo de entrega prometido no orcamento conforme a politica de prazo (15/12/2026), em dias uteis; opcional","properties":{"dias_uteis_min":{"type":"integer","minimum":0},"dias_uteis_max":{"type":"integer","minimum":0},"champions_prazo_avaliacao_id":{"type":"string","minLength":1,"description":"registro da politica de prazo aplicada, no Champions"}},"additionalProperties":false}},"additionalProperties":true}}},
  "os.aberta@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/os.aberta/v1","title":"Item do pedido abre a O.S. de arte no Design","description":"Evento 12 da matriz de integracoes. Dono: Promo_Champions_V2.1.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id","champions_item_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"design_os_id":{"type":"string","minLength":1},"gifts_produto_id":{"type":"string","minLength":1},"gifts_area_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["prazo"],"properties":{"prazo":{"type":"string","format":"date-time","description":"prazo da arte"},"observacoes":{"type":"string","minLength":1},"tecnica":{"type":"string","minLength":1}},"additionalProperties":true}}},
  "os.fechada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/os.fechada/v1","title":"Arte aprovada fecha a O.S. e libera a producao","description":"Evento 13 da matriz de integracoes. Dono: Promo_Design_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["design_os_id","champions_pedido_id","champions_item_id"],"properties":{"design_os_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"gifts_area_id":{"type":"string","minLength":1},"fast_ordem_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["arte_url","mockup_url","cores"],"properties":{"arte_url":{"type":"string","minLength":1,"description":"arquivo no armazenamento do dono; nunca o arquivo dentro do evento"},"mockup_url":{"type":"string","minLength":1},"cores":{"type":"array","minItems":1,"items":{"type":"string","minLength":1}},"pedido_numero":{"type":"string","minLength":1},"aprovado_em":{"type":"string","format":"date-time"}},"additionalProperties":true}}},
  "pagamento.efetuado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pagamento.efetuado/v1","title":"Parcela do fornecedor paga: o Supply para de cobrar e a compra anda","description":"Evento 16 da matriz de integracoes. Dono: Promo_Finance_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id"],"properties":{"supply_pedido_compra_id":{"type":"string","minLength":1},"singu_fornecedor_id":{"type":"string","minLength":1},"finance_titulo_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["parcela_numero","pagamento_id","valor","comprovante"],"properties":{"parcela_numero":{"type":"integer"},"pagamento_id":{"type":"string","minLength":1,"description":"id do pagamento no Finance"},"valor":{"type":"number"},"comprovante":{"type":"string","minLength":1,"description":"link do comprovante no armazenamento do Finance"},"pago_em":{"type":"string","format":"date-time"},"chave_pix_id":{"type":"string","minLength":1,"description":"qual chave validada do Singu foi usada (DD-43)"}},"additionalProperties":true}}},
  "pagamento.solicitado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pagamento.solicitado/v1","title":"Compras pede o pagamento do fornecedor ao Finance (o Supply pede, o Finance paga)","description":"Evento 16 da matriz de integracoes. Dono: Promo_Supply_V2. Conferido contra o produtor em producao: Promo_Supply_V2/supabase/migrations/20261207010000_supply_pede_pagamento_ao_finance.sql:323-363.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id"],"properties":{"supply_pedido_compra_id":{"type":"string","format":"uuid"},"singu_fornecedor_id":{"type":"string","minLength":1},"finance_empresa_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["compra","favorecido","empresa_pagadora","prioridade","solicitante_id","parcelas"],"properties":{"compra":{"type":"object","required":["id","numero","valor_total","moeda"],"properties":{"id":{"type":"string","format":"uuid"},"numero":{"type":"string","minLength":1},"valor_total":{"type":"number"},"moeda":{"type":"string","minLength":1}},"additionalProperties":true},"favorecido":{"type":"object","required":["tipo","fornecedor_id"],"properties":{"tipo":{"type":"string","enum":["fornecedor"]},"fornecedor_id":{"type":"string","format":"uuid"},"cnpj":{"type":"string","minLength":1},"razao_social":{"type":"string","minLength":1}},"additionalProperties":true,"description":"Por referencia ao cadastro: chave PIX e conta saem do cadastro validado do Singu, nunca deste evento (A10/DD-43)."},"empresa_pagadora":{"type":"object","required":["tenant_id"],"properties":{"tenant_id":{"type":"string","format":"uuid"},"cnpj":{"type":"string","minLength":1},"razao_social":{"type":"string","minLength":1},"empresa_codigo":{"type":"string","minLength":1}},"additionalProperties":true},"prioridade":{"type":"string","enum":["urgente","diaria"]},"solicitante_id":{"type":"string","format":"uuid","description":"Quem pede nao aprova: o Finance recusa a aprovacao deste usuario."},"parcelas":{"type":"array","minItems":1,"items":{"type":"object","required":["parcela","idempotency_key","pagamento_id","numero","percentual","valor","gatilho","vencimento"],"properties":{"parcela":{"type":"integer","minimum":1},"idempotency_key":{"type":"string","minLength":1,"description":"<pedido_id>:<parcela>; e a trava contra pagar a mesma parcela 2x"},"pagamento_id":{"type":"string","format":"uuid","description":"id da linha de pagamentos no Supply"},"numero":{"type":"string","minLength":1},"percentual":{"type":"number"},"valor":{"type":"number"},"gatilho":{"type":"string","enum":["entrada","triagem_aprovada","recebimento_conferido","coleta_liberada"]},"vencimento":{"type":"string","minLength":1,"description":"data (AAAA-MM-DD); o produtor preenche quando o pedido nao traz"}},"additionalProperties":true}},"banco_pagador":{"type":"string","minLength":1},"centro_custo":{"type":"object","additionalProperties":true},"forma_pagamento":{"type":"string","minLength":1}},"additionalProperties":true}}},
  "pedido.alterado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pedido.alterado/v1","title":"Pedido alterado depois de comecar: quem ja gastou precisa saber o que fazer com o sinal","description":"Evento 33 da matriz de integracoes. Dono: Promo_Champions_V2.1.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id","champions_item_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"design_os_id":{"type":"string","minLength":1},"supply_pedido_compra_id":{"type":"string","minLength":1},"fast_ordem_id":{"type":"string","minLength":1},"loggi_coleta_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["fase_em_que_cancelou","motivo","custo_incorrido","destino_do_sinal"],"properties":{"fase_em_que_cancelou":{"type":"string","minLength":1,"description":"arte, compra, gravacao, expedicao, transporte"},"motivo":{"type":"string","minLength":1},"custo_incorrido":{"type":"number","description":"quanto ja foi gasto; 0 quando nada foi gasto, nunca ausente"},"destino_do_sinal":{"type":"string","enum":["devolver","retido","credito_cliente","abater_em_outro_pedido"]},"alterado_para":{"type":"object","additionalProperties":true,"properties":{"quantidade":{"type":"number"},"prazo":{"type":"string","format":"date-time"}}}},"additionalProperties":true}}},
  "pedido.cancelado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pedido.cancelado/v1","title":"Pedido cancelado depois de comecar: quem ja gastou precisa saber o que fazer com o sinal","description":"Evento 33 da matriz de integracoes. Dono: Promo_Champions_V2.1.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id","champions_item_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"design_os_id":{"type":"string","minLength":1},"supply_pedido_compra_id":{"type":"string","minLength":1},"fast_ordem_id":{"type":"string","minLength":1},"loggi_coleta_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["fase_em_que_cancelou","motivo","custo_incorrido","destino_do_sinal"],"properties":{"fase_em_que_cancelou":{"type":"string","minLength":1,"description":"arte, compra, gravacao, expedicao, transporte"},"motivo":{"type":"string","minLength":1},"custo_incorrido":{"type":"number","description":"quanto ja foi gasto; 0 quando nada foi gasto, nunca ausente"},"destino_do_sinal":{"type":"string","enum":["devolver","retido","credito_cliente","abater_em_outro_pedido"]},"alterado_para":{"type":"object","additionalProperties":true,"properties":{"quantidade":{"type":"number"},"prazo":{"type":"string","format":"date-time"}}}},"additionalProperties":true}}},
  "pedido.criado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pedido.criado/v1","title":"Pedido formalizado no Champions por item, com valor e prazo","description":"Evento 9 da matriz de integracoes. Dono: Promo_Champions_V2.1.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id","champions_item_id","singu_empresa_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"gifts_orcamento_id":{"type":"string","minLength":1},"singu_contato_id":{"type":"string","minLength":1},"singu_endereco_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["numero","valor_total","prazo_dias","item"],"properties":{"numero":{"type":"string","minLength":1},"valor_total":{"type":"number","description":"valor do pedido; sem ele o Supply trava na triagem (V2-OP-11)"},"valor_liquido":{"type":"number"},"prazo_dias":{"type":"integer","description":"prazo acordado em dias"},"cnpj":{"type":"string","minLength":1},"empresa":{"type":"string","minLength":1},"solicitante_email":{"type":"string","minLength":1},"item":{"type":"object","required":["gifts_produto_id","quantidade"],"additionalProperties":true,"properties":{"gifts_produto_id":{"type":"string","minLength":1},"gifts_variante_id":{"type":"string","minLength":1},"gifts_tecnica_id":{"type":"string","minLength":1},"quantidade":{"type":"number"},"valor_unitario":{"type":"number"},"gifts_item_id":{"type":"string","minLength":1,"description":"id do item vendido no Gifts (linha do orcamento); com gifts_variante_id (cor/variante) diz o que foi vendido sem texto livre"},"personalizacoes":{"type":"array","description":"pares tecnica x area de gravacao x quantidade do item, um objeto por gravacao (em vez de texto livre 'A + B'); cada objeto traz os tres campos (nao estao em `required` porque a trava de compatibilidade nao aceita obrigatorio novo na v1); ausente = item sem personalizacao ou produtor antigo, que segue mandando gifts_tecnica_id","items":{"type":"object","additionalProperties":true,"properties":{"gifts_tecnica_id":{"type":"string","minLength":1},"gifts_area_id":{"type":"string","minLength":1,"description":"area de gravacao do produto no Gifts (o local), por id — sem texto livre"},"quantidade":{"type":"number","description":"pecas que recebem esta tecnica neste local"}}}}}}},"additionalProperties":true}}},
  "pedido.despachado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pedido.despachado/v1","title":"Remessa despachada ao cliente","description":"Evento 29 da matriz de integracoes. Dono: Loggi_Flow_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id","loggi_entrega_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"loggi_entrega_id":{"type":"string","minLength":1},"loggi_coleta_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"singu_endereco_id":{"type":"string","minLength":1},"finance_nf_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["remessa_id","despachado_em","entrega_total","itens"],"properties":{"remessa_id":{"type":"string","minLength":1,"description":"um pedido sai em varias remessas"},"despachado_em":{"type":"string","format":"date-time"},"entrega_total":{"type":"boolean","description":"true quando esta remessa completa o pedido (RN-10)"},"transportadora":{"type":"string","minLength":1},"rastreio":{"type":"string","minLength":1},"itens":{"type":"array","minItems":1,"items":{"type":"object","required":["champions_item_id","quantidade"],"properties":{"champions_item_id":{"type":"string","minLength":1},"quantidade":{"type":"number","description":"quantidade do item nesta remessa"}},"additionalProperties":true}}},"additionalProperties":true}}},
  "pedido.entregue@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pedido.entregue/v1","title":"Remessa entregue com comprovante; o vencimento conta da entrega completa (RN-10)","description":"Evento 30 da matriz de integracoes. Dono: Loggi_Flow_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id","loggi_entrega_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"loggi_entrega_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"finance_titulo_id":{"type":"string","minLength":1},"finance_nf_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["remessa_id","entregue_em","entrega_total","itens"],"properties":{"remessa_id":{"type":"string","minLength":1},"entregue_em":{"type":"string","format":"date-time"},"entrega_total":{"type":"boolean","description":"true quando esta remessa completa o pedido; so entao o prazo de cobranca comeca"},"comprovante_url":{"type":"string","minLength":1},"recebido_por":{"type":"string","minLength":1},"itens":{"type":"array","minItems":1,"items":{"type":"object","required":["champions_item_id","quantidade"],"properties":{"champions_item_id":{"type":"string","minLength":1},"quantidade":{"type":"number","description":"quantidade do item nesta remessa"}},"additionalProperties":true}}},"additionalProperties":true}}},
  "pedido.formalizado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pedido.formalizado/v1","title":"Venda fechada: o cliente deu o de acordo por e-mail","description":"Evento 9 da matriz. Dono: Promo_Champions_V2.1. Regra do dono (14/12/2026) e DD-20: venda fechada e sempre por e-mail.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id","singu_empresa_id","singu_contato_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"singu_contato_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1},"dp_sdr_colaborador_id":{"type":"string","minLength":1,"description":"colaboradores.id (DP V3) do SDR que originou a venda; ausente quando nao houve SDR. O Fator X credita tokens de IA tambem a ele (dp_colaborador_id segue sendo o vendedor)"}},"additionalProperties":false},"dados":{"type":"object","required":["numero","formalizado_em","meio"],"properties":{"numero":{"type":"string","minLength":1},"formalizado_em":{"type":"string","format":"date-time"},"meio":{"type":"string","enum":["email_link","email_resposta","email_anexado"],"description":"regra do dono (14/12/2026) e DD-20: venda fechada e sempre por e-mail; WhatsApp nao formaliza"},"email_corporativo":{"type":"boolean","description":"false exige liberacao do coordenador comercial (DD-20)"},"valor_total":{"type":"number"}},"additionalProperties":true}}},
  "pedido.prazo_iniciado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pedido.prazo_iniciado/v1","title":"A contagem do prazo prometido ao cliente comecou","description":"Fora da matriz (acrescimo da politica de prazo de entrega, 15/12/2026). Dono: Promo_Champions_V2.1. Pedido formalizado e condicoes cumpridas: o Champions avisa Loggi, Supply e Gifts da data prometida e do despacho-limite sugerido. So ids, datas e codigos: nenhum texto livre.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"gifts_orcamento_id":{"type":"string","minLength":1,"description":"orcamento de onde veio o prazo prometido"},"champions_prazo_avaliacao_id":{"type":"string","minLength":1,"description":"registro da politica de prazo aplicada, no Champions"}},"additionalProperties":false},"dados":{"type":"object","required":["contagem_iniciada_em","entrega_prometida_ate","despacho_limite_sugerido","prioridade"],"properties":{"contagem_iniciada_em":{"type":"string","format":"date-time"},"entrega_prometida_ate":{"type":"string","minLength":10,"format":"date","description":"ultimo dia da entrega prometida ao cliente, em AAAA-MM-DD"},"despacho_limite_sugerido":{"type":"string","minLength":10,"format":"date","description":"ultimo dia de despacho sugerido pelo Champions; a logistica confirma ou ajusta em despacho.data_confirmada, em AAAA-MM-DD"},"prioridade":{"type":"string","enum":["normal","prioridade","urgente"]},"dias_uteis_prometidos":{"type":"integer","minimum":0}},"additionalProperties":false}}},
  "produto.variante.indisponivel@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/produto.variante.indisponivel/v1","title":"Fornecedor deixou de vender a variante: estoque zero no Gifts, nunca apagada (2.6)","description":"Evento 33 da matriz de integracoes. Dono: Promo_Gifts_V4.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["gifts_produto_id","gifts_variante_id","singu_fornecedor_id"],"properties":{"gifts_produto_id":{"type":"string","minLength":1},"gifts_variante_id":{"type":"string","minLength":1},"singu_fornecedor_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["sku","variante","fornecedor","visto_em_carga"],"properties":{"sku":{"type":"string","minLength":1},"variante":{"type":"string","minLength":1},"fornecedor":{"type":"string","minLength":1},"visto_em_carga":{"type":"string","format":"date-time","description":"quando a carga do fornecedor deixou de trazer a variante"}},"additionalProperties":true}}},
  "recebimento.conferido@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/recebimento.conferido/v1","title":"Recebimento da compra conferido no estoque","description":"Evento 21 da matriz de integracoes. Dono: Estoki_V2. O recebimento da compra foi conferido no estoque; para produto liso, sem triagem, e o gatilho do saldo do fornecedor no Finance. So ids, datas, numeros e codigos: nenhum texto livre, dado pessoal ou preco.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id","estoki_recebimento_id"],"properties":{"supply_pedido_compra_id":{"type":"string","minLength":1},"estoki_recebimento_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["conferido_em","com_divergencia"],"properties":{"conferido_em":{"type":"string","format":"date-time"},"com_divergencia":{"type":"boolean"},"volumes_recebidos":{"type":"integer","minimum":0},"quantidade_recebida":{"type":"number","minimum":0}},"additionalProperties":false}}},
  "responsavel.alterado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/responsavel.alterado/v1","title":"Singu trocou o responsavel por uma empresa (evento #3)","description":"Dono: Singu_V2 (tabela companies, gatilho AFTER UPDATE, quando companies.user_id muda: ganha, troca ou perde responsavel). Chave empresa:<id>:responsavel:<version>:<epoch de updated_at>; alterado_em decide a ordem. Os ids de responsavel sao usuarios do Singu (profiles.id), NAO colaboradores.id do DP: quem precisa do colaborador casa pelo cadastro de acesso. Diferente de singu.carteira.transferida, que e o contrato do espelho tarefa_carteira e o Singu ainda nao publica. DADO PESSOAL: leva o nome dos dois responsaveis (profiles.full_name). Conferido contra o produtor: Singu_V2/supabase/migrations/20261209190000_barramento_produtor_cadastro.sql — :227-244. O produtor passa o recorte por jsonb_strip_nulls: campo nulo na tabela NAO vem no evento (chave ausente), por isso so e `required` o que o banco garante nao-nulo. `dados` fica aberto para o Singu acrescentar campo sem subir versao.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["singu_empresa_id"],"additionalProperties":false,"properties":{"singu_empresa_id":{"type":"string","minLength":1,"description":"companies.id no Singu."}}},"dados":{"type":"object","required":["nome_crm","alterado_em"],"additionalProperties":true,"properties":{"cnpj":{"type":"string","description":"companies.cnpj so com digitos (o produtor tira a pontuacao); ausente quando vazio."},"razao_social":{"type":"string","description":"companies.razao_social."},"nome_crm":{"type":"string","description":"companies.nome_crm; coluna NOT NULL, sempre presente."},"responsavel_anterior_id":{"type":"string","format":"uuid","description":"companies.user_id de antes; ausente quando a empresa nao tinha responsavel."},"responsavel_anterior_nome":{"type":"string","description":"profiles.full_name do responsavel anterior; ausente quando nao havia ou o perfil nao tem nome."},"responsavel_id":{"type":"string","format":"uuid","description":"companies.user_id novo; ausente quando a empresa ficou sem responsavel."},"responsavel_nome":{"type":"string","description":"profiles.full_name do responsavel novo; ausente quando nao ha ou o perfil nao tem nome."},"alterado_em":{"type":"string","format":"date-time","description":"companies.updated_at da troca (now() quando nulo). Sempre presente."}}}}},
  "romaneio.pronto@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/romaneio.pronto/v1","title":"Romaneio pronto com peso real: abre a coleta de entrega","description":"Evento 28 da matriz de integracoes. Dono: Estoki_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"finance_nf_id":{"type":"string","minLength":1},"singu_endereco_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["romaneio_id","volumes","itens"],"properties":{"romaneio_id":{"type":"string","minLength":1},"volumes":{"type":"integer"},"peso_total_kg":{"type":"number"},"itens":{"type":"array","minItems":1,"items":{"type":"object","required":["champions_item_id","quantidade","peso_kg"],"properties":{"champions_item_id":{"type":"string","minLength":1},"quantidade":{"type":"number","description":"quantidade do item nesta remessa/coleta"},"peso_kg":{"type":"number","description":"peso real em kg, fonte do rateio de frete por peso (RN de rateio)"}},"additionalProperties":true}}},"additionalProperties":true}}},
  "singu.carteira.transferida@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/singu.carteira.transferida/v1","title":"Singu mudou o vendedor dono da carteira de uma empresa (plano 200, A-10)","description":"Dono: Singu_V2 (carteira por vendedor, decisao 06/12). Sai quando a empresa ganha, troca ou perde o vendedor dono da carteira. Quem consome guarda o espelho local (promo-tarefas: tarefa_carteira) e manda as tarefas do cliente (follow-up, cobranca, pos-venda) para esse vendedor; nenhuma regra nem robo do consumidor troca o vendedor (trava-K2). Ordem: transferida_em decide; transferencia mais velha que chega depois nao desfaz a nova. LIMITE CONHECIDO: na data deste contrato o Singu ainda NAO publica este evento (contrato do consumidor, para o Singu implementar); ate la o espelho fica vazio e as tarefas de carteira vao para a fila do time.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["singu_empresa_id"],"additionalProperties":false,"properties":{"singu_empresa_id":{"type":"string","minLength":1,"description":"companies.id no Singu (chave do dono da empresa)."},"dp_colaborador_id":{"type":"string","minLength":1,"description":"colaboradores.id (DP V3) do vendedor novo. Ausente quando a empresa ficou sem dono."}}},"dados":{"type":"object","required":["transferencia_id","transferida_em"],"additionalProperties":true,"properties":{"transferencia_id":{"type":"string","minLength":1,"description":"Id da transferencia no Singu (cada transferencia e um fato novo)."},"vendedor_colaborador_id":{"type":["string","null"],"format":"uuid","description":"colaboradores.id (DP V3) do vendedor dono; nulo = empresa sem dono (volta para a fila)."},"vendedor_anterior_colaborador_id":{"type":["string","null"],"format":"uuid","description":"Vendedor que deixou a carteira; nulo quando a empresa nao tinha dono."},"transferida_em":{"type":"string","format":"date-time","description":"Quando a transferencia passou a valer no Singu. Decide a ordem."},"motivo":{"type":["string","null"],"description":"Por que mudou (rodizio, desligamento, pedido do vendedor, decisao do coordenador)."}}}}},
  "tarefa.atrasada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/tarefa.atrasada/v1","title":"Tarefa aberta e atrasada, apurada uma vez por dia util pelo sistema dono (DD-88)","description":"Evento 46 da matriz. Dono: promo-tarefas (sistema dono da tarefa). Destinos: Task_Gifts_V2 (consumidor de pontos, recebe DIRETO do sistema dono, nao via Zapp) e Zapp_Web_V2. Penalidade DIARIA: public.tarefas_varrer_atrasos() roda em dia util (pg_cron 'promo-tarefas-varrer-atrasos', 08:15 de Brasilia) e publica um evento por tarefa com status fora de done/cancelled e prazo vencido; a chave tarefa:{id}:atraso:{dia} (dia = AAAA-MM-DD local) faz a segunda varredura do mesmo dia nao duplicar. Fim de semana e feriado do espelho nao geram evento. Sem destino ativo que assine tarefa.atrasada a varredura nao publica nada. Atraso medido pelo DONO na regua de tarefas_prazo_horas_uteis (fuso America/Sao_Paulo, expediente 08:00-18:00 seg-sex, feriados do espelho tarefa_feriados; espelho vazio = horas corridas). O consumidor NUNCA recalcula. NULABILIDADE: `required` neste kit significa NAO-NULO (edge/_shared/promo-tarefas/contrato.ts); os opcionais vem AUSENTES quando nao ha valor (o produtor usa jsonb_strip_nulls).","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["tarefa_dono_id"],"properties":{"tarefa_dono_id":{"type":"string","format":"uuid","description":"tarefas.id no sistema dono."},"dp_colaborador_id":{"type":"string","format":"uuid","description":"Responsavel da tarefa (colaborador do DP V3). Ausente quando a tarefa esta sem responsavel."}},"additionalProperties":false},"dados":{"type":"object","required":["atraso_horas_uteis","dia","dias_uteis_atraso","prazo","sistema_dono","tipo","titulo","versao_dono"],"properties":{"sistema_dono":{"type":"string","minLength":1,"description":"tarefas.sistema: qual sistema e o dono da tarefa (tambem e a origem do envelope)."},"versao_dono":{"type":"integer","minimum":1,"description":"tarefas.versao depois da mudanca; entra na chave de negocio."},"titulo":{"type":"string","minLength":1},"tipo":{"type":"string","minLength":1,"description":"tarefas.tipo (tipo da tarefa, ex.: pagar_fornecedor). Quem pontua decide a regra por este campo."},"origem":{"type":"string","enum":["regra","propria","atribuida"],"description":"Origem da tarefa (0.15.1), calculada pelo dono no momento do evento: 'regra' = nasceu de regra ou sem criador; 'propria' = a pessoa criou para si mesma (criado_por = responsavel); 'atribuida' = criada por uma pessoa para outra ou para a fila. Regra de negocio: tarefa 'propria' NAO da ponto nem penalidade. Ausente so em produtor anterior a 0.15.1: quem pontua trata ausente como 'propria' (nao pontua)."},"prazo":{"type":"string","format":"date-time","description":"tarefas.prazo (sempre presente: so tarefa com prazo atrasa)."},"dia":{"type":"string","format":"date-time","description":"Inicio (00:00, America/Sao_Paulo) do dia util apurado. Um evento por tarefa por dia util."},"dias_uteis_atraso":{"type":"integer","minimum":1,"description":"Dias uteis iniciados depois do prazo ate o dia apurado, inclusive: conta o dia util D quando D 08:00 (abertura do expediente) ja e depois do prazo. Sobe 1 por dia util; so ha evento com 1 ou mais. Prazo vencido antes das 08:00 conta o proprio dia; vencido depois das 08:00 so gera evento a partir do dia util seguinte, com 1."},"atraso_horas_uteis":{"type":"number","minimum":0,"description":"Horas uteis entre o prazo e o momento da varredura (tarefas_horas_uteis_entre), 2 casas."},"responsavel_colaborador_id":{"type":"string","format":"uuid","description":"tarefas.responsavel_id. Ausente = tarefa sem responsavel: ninguem pontua."}},"additionalProperties":true}}},
  "tarefa.atualizada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/tarefa.atualizada/v1","title":"Tarefa atualizada no sistema dono (DD-88)","description":"Evento 46 da matriz de integracoes. Dono: promo-tarefas (sistema dono da tarefa).","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["tarefa_dono_id"],"properties":{"tarefa_dono_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"supply_pedido_compra_id":{"type":"string","minLength":1},"design_os_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["sistema_dono","versao_dono","titulo"],"properties":{"sistema_dono":{"type":"string","minLength":1,"description":"qual sistema e o dono da tarefa"},"versao_dono":{"type":"integer","description":"versao da tarefa no dono; o Zapp manda versao_esperada nos comandos"},"titulo":{"type":"string","minLength":1},"situacao":{"type":"string","minLength":1},"responsavel_colaborador_id":{"type":"string","minLength":1},"prazo":{"type":"string","format":"date-time"}},"additionalProperties":true}}},
  "tarefa.aviso@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/tarefa.aviso/v1","title":"Robô de tarefa pediu um aviso a uma pessoa (plano 200, A-20)","description":"Dono: promo-tarefas (sistema dono da tarefa). Sai quando um robô de coluna roda a acao 'avisar' com um modelo APROVADO (tarefa_modelos_aviso.aprovado_em). O texto ja vem preenchido com os campos da tarefa; quem entrega (Zapp_Web_V2: WhatsApp ou aviso interno; e-mail) so envia, nao monta texto. Chave robo:{execucao_id}:{ordem}: a mesma acao da mesma execucao nunca avisa duas vezes; outra execucao (a tarefa entrou de novo na coluna) e fato novo. Destinatario sem colaborador (tarefa na fila) nao publica: o passo fica 'pulado' no historico do robo.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["tarefa_dono_id","dp_colaborador_id"],"additionalProperties":false,"properties":{"tarefa_dono_id":{"type":"string","description":"tarefas.id no sistema dono.","format":"uuid"},"dp_colaborador_id":{"type":"string","description":"Quem recebe o aviso (colaborador do DP V3): o responsavel ou quem criou a tarefa.","format":"uuid"}}},"dados":{"type":"object","required":["sistema_dono","titulo","modelo_id","canal","texto","robo_id"],"additionalProperties":true,"properties":{"sistema_dono":{"type":"string","description":"Sistema dono da tarefa.","minLength":1},"titulo":{"type":"string","description":"Titulo da tarefa.","minLength":1},"modelo_id":{"type":"string","description":"tarefa_modelos_aviso.id (aprovado).","format":"uuid"},"modelo_nome":{"type":"string","description":"Nome do modelo."},"canal":{"type":"string","enum":["interno","whatsapp","email"],"description":"Canal pedido pelo modelo."},"texto":{"type":"string","description":"Texto final, ja preenchido.","minLength":1},"robo_id":{"type":"string","description":"tarefa_robos.id que pediu o aviso.","format":"uuid"},"robo_nome":{"type":"string","description":"Nome do robo."}}}}},
  "tarefa.cancelada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/tarefa.cancelada/v1","title":"Tarefa cancelada no sistema dono (DD-88)","description":"Evento 46 da matriz de integracoes. Dono: promo-tarefas (sistema dono da tarefa).","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["tarefa_dono_id"],"properties":{"tarefa_dono_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"supply_pedido_compra_id":{"type":"string","minLength":1},"design_os_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["sistema_dono","versao_dono","titulo"],"properties":{"sistema_dono":{"type":"string","minLength":1,"description":"qual sistema e o dono da tarefa"},"versao_dono":{"type":"integer","description":"versao da tarefa no dono; o Zapp manda versao_esperada nos comandos"},"titulo":{"type":"string","minLength":1},"situacao":{"type":"string","minLength":1},"responsavel_colaborador_id":{"type":"string","minLength":1},"prazo":{"type":"string","format":"date-time"}},"additionalProperties":true}}},
  "tarefa.cancelada@2": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/tarefa.cancelada/v2","title":"Tarefa cancelada no sistema dono, com o que o Task Gifts precisa para pontuar (DD-88)","description":"Evento 46 da matriz, versao 2. Dono: promo-tarefas (sistema dono da tarefa). Destinos: Task_Gifts_V2 (consumidor de pontos, recebe DIRETO do sistema dono, nao via Zapp) e Zapp_Web_V2. Sai quando o status vai para 'cancelled'. Troca direta entre done e cancelled publica tarefa.reaberta (status_anterior = o final de antes) e o novo final na MESMA transacao, com o MESMO versao_dono: um evento final SUBSTITUI o final anterior da mesma tarefa, entao quem pontua guarda o efeito por tarefa_dono_id e vale o de maior versao_dono (a entrega nao garante ordem). Atraso medido pelo DONO na regua de tarefas_prazo_horas_uteis (fuso America/Sao_Paulo, expediente 08:00-18:00 seg-sex, feriados do espelho tarefa_feriados; espelho vazio = horas corridas). O consumidor NUNCA recalcula. Produtor: sql/promo_tarefas_modelo.sql (tarefas_publicar_ponte, chamada pelo gatilho tarefas_registrar_evento na MESMA transacao da mudanca de status; so publica quando o kit de eventos esta instalado). NULABILIDADE: `required` neste kit significa NAO-NULO (edge/_shared/promo-tarefas/contrato.ts); os opcionais vem AUSENTES quando nao ha valor (o produtor usa jsonb_strip_nulls).","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["tarefa_dono_id"],"properties":{"tarefa_dono_id":{"type":"string","format":"uuid","description":"tarefas.id no sistema dono."},"dp_colaborador_id":{"type":"string","format":"uuid","description":"Responsavel da tarefa (colaborador do DP V3). Ausente quando a tarefa esta sem responsavel."}},"additionalProperties":false},"dados":{"type":"object","required":["concluida_em","sistema_dono","tipo","titulo","versao_dono"],"properties":{"sistema_dono":{"type":"string","minLength":1,"description":"tarefas.sistema: qual sistema e o dono da tarefa (tambem e a origem do envelope)."},"versao_dono":{"type":"integer","minimum":1,"description":"tarefas.versao depois da mudanca; entra na chave de negocio."},"titulo":{"type":"string","minLength":1},"tipo":{"type":"string","minLength":1,"description":"tarefas.tipo (tipo da tarefa, ex.: pagar_fornecedor). Quem pontua decide a regra por este campo."},"origem":{"type":"string","enum":["regra","propria","atribuida"],"description":"Origem da tarefa (0.15.1), calculada pelo dono no momento do evento: 'regra' = nasceu de regra ou sem criador; 'propria' = a pessoa criou para si mesma (criado_por = responsavel); 'atribuida' = criada por uma pessoa para outra ou para a fila. Regra de negocio: tarefa 'propria' NAO da ponto nem penalidade. Ausente so em produtor anterior a 0.15.1: quem pontua trata ausente como 'propria' (nao pontua)."},"concluida_em":{"type":"string","format":"date-time","description":"Data do cancelamento: tarefas.concluida_em, que o gatilho tarefas_antes_de_gravar carimba tambem no cancelamento (e de novo na troca direta vinda de done)."},"prazo":{"type":"string","format":"date-time","description":"Prazo contra o qual o atraso foi medido: o de ANTES do update que fechou a tarefa (mudar o prazo no mesmo update nao muda a medida). Ausente quando a tarefa nao tem prazo."},"responsavel_colaborador_id":{"type":"string","format":"uuid","description":"tarefas.responsavel_id. Ausente = tarefa sem responsavel: ninguem pontua."},"atraso_horas_uteis":{"type":"number","minimum":0,"description":"Horas uteis entre o prazo (o deste evento) e concluida_em (tarefas_horas_uteis_entre), 2 casas. 0 = no prazo. Ausente quando a tarefa nao tem prazo ou o prazo nao tem medida (mais de 4000 dias)."},"regra_id":{"type":"string","format":"uuid","description":"regras_tarefa.id quando a tarefa nasceu de regra."},"motivo_cancelamento":{"type":"string","minLength":1,"description":"tarefas.motivo_cancelamento, quando informado."}},"additionalProperties":true}}},
  "tarefa.concluida@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/tarefa.concluida/v1","title":"Tarefa concluida no sistema dono (DD-88)","description":"Evento 46 da matriz de integracoes. Dono: promo-tarefas (sistema dono da tarefa).","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["tarefa_dono_id"],"properties":{"tarefa_dono_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"supply_pedido_compra_id":{"type":"string","minLength":1},"design_os_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["sistema_dono","versao_dono","titulo"],"properties":{"sistema_dono":{"type":"string","minLength":1,"description":"qual sistema e o dono da tarefa"},"versao_dono":{"type":"integer","description":"versao da tarefa no dono; o Zapp manda versao_esperada nos comandos"},"titulo":{"type":"string","minLength":1},"situacao":{"type":"string","minLength":1},"responsavel_colaborador_id":{"type":"string","minLength":1},"prazo":{"type":"string","format":"date-time"}},"additionalProperties":true}}},
  "tarefa.concluida@2": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/tarefa.concluida/v2","title":"Tarefa concluida no sistema dono, com o que o Task Gifts precisa para pontuar (DD-88)","description":"Evento 46 da matriz, versao 2. Dono: promo-tarefas (sistema dono da tarefa). Destinos: Task_Gifts_V2 (consumidor de pontos, recebe DIRETO do sistema dono, nao via Zapp) e Zapp_Web_V2. Sai quando o status vai para 'done'; reabrir e concluir de novo publica OUTRO evento (chave tarefa:{id}:v{versao}). Troca direta entre done e cancelled publica tarefa.reaberta (status_anterior = o final de antes) e o novo final na MESMA transacao, com o MESMO versao_dono: um evento final SUBSTITUI o final anterior da mesma tarefa, entao quem pontua guarda o efeito por tarefa_dono_id e vale o de maior versao_dono (a entrega nao garante ordem). Atraso medido pelo DONO na regua de tarefas_prazo_horas_uteis (fuso America/Sao_Paulo, expediente 08:00-18:00 seg-sex, feriados do espelho tarefa_feriados; espelho vazio = horas corridas). O consumidor NUNCA recalcula. Produtor: sql/promo_tarefas_modelo.sql (tarefas_publicar_ponte, chamada pelo gatilho tarefas_registrar_evento na MESMA transacao da mudanca de status; so publica quando o kit de eventos esta instalado). NULABILIDADE: `required` neste kit significa NAO-NULO (edge/_shared/promo-tarefas/contrato.ts); os opcionais vem AUSENTES quando nao ha valor (o produtor usa jsonb_strip_nulls).","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["tarefa_dono_id"],"properties":{"tarefa_dono_id":{"type":"string","format":"uuid","description":"tarefas.id no sistema dono."},"dp_colaborador_id":{"type":"string","format":"uuid","description":"Responsavel da tarefa (colaborador do DP V3). Ausente quando a tarefa esta sem responsavel."}},"additionalProperties":false},"dados":{"type":"object","required":["concluida_em","sistema_dono","tipo","titulo","versao_dono"],"properties":{"sistema_dono":{"type":"string","minLength":1,"description":"tarefas.sistema: qual sistema e o dono da tarefa (tambem e a origem do envelope)."},"versao_dono":{"type":"integer","minimum":1,"description":"tarefas.versao depois da mudanca; entra na chave de negocio."},"titulo":{"type":"string","minLength":1},"tipo":{"type":"string","minLength":1,"description":"tarefas.tipo (tipo da tarefa, ex.: pagar_fornecedor). Quem pontua decide a regra por este campo."},"origem":{"type":"string","enum":["regra","propria","atribuida"],"description":"Origem da tarefa (0.15.1), calculada pelo dono no momento do evento: 'regra' = nasceu de regra ou sem criador; 'propria' = a pessoa criou para si mesma (criado_por = responsavel); 'atribuida' = criada por uma pessoa para outra ou para a fila. Regra de negocio: tarefa 'propria' NAO da ponto nem penalidade. Ausente so em produtor anterior a 0.15.1: quem pontua trata ausente como 'propria' (nao pontua)."},"concluida_em":{"type":"string","format":"date-time","description":"tarefas.concluida_em: data DESTA conclusao (o gatilho tarefas_antes_de_gravar carimba de novo na troca direta vinda de cancelled)."},"prazo":{"type":"string","format":"date-time","description":"Prazo contra o qual o atraso foi medido: o de ANTES do update que fechou a tarefa (mudar o prazo no mesmo update nao muda a medida). Ausente quando a tarefa nao tem prazo."},"responsavel_colaborador_id":{"type":"string","format":"uuid","description":"tarefas.responsavel_id. Ausente = tarefa sem responsavel: ninguem pontua."},"atraso_horas_uteis":{"type":"number","minimum":0,"description":"Horas uteis entre o prazo (o deste evento) e concluida_em (tarefas_horas_uteis_entre), 2 casas. 0 = no prazo. Ausente quando a tarefa nao tem prazo ou o prazo nao tem medida (mais de 4000 dias)."},"regra_id":{"type":"string","format":"uuid","description":"regras_tarefa.id quando a tarefa nasceu de regra."}},"additionalProperties":true}}},
  "tarefa.criada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/tarefa.criada/v1","title":"Tarefa criada no sistema dono (DD-88)","description":"Evento 46 da matriz de integracoes. Dono: promo-tarefas (sistema dono da tarefa).","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["tarefa_dono_id"],"properties":{"tarefa_dono_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"supply_pedido_compra_id":{"type":"string","minLength":1},"design_os_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["sistema_dono","versao_dono","titulo"],"properties":{"sistema_dono":{"type":"string","minLength":1,"description":"qual sistema e o dono da tarefa"},"versao_dono":{"type":"integer","description":"versao da tarefa no dono; o Zapp manda versao_esperada nos comandos"},"titulo":{"type":"string","minLength":1},"situacao":{"type":"string","minLength":1},"responsavel_colaborador_id":{"type":"string","minLength":1},"prazo":{"type":"string","format":"date-time"}},"additionalProperties":true}}},
  "tarefa.reaberta@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/tarefa.reaberta/v1","title":"Tarefa concluida ou cancelada voltou a ficar aberta no sistema dono (DD-88)","description":"Evento 46 da matriz. Dono: promo-tarefas (sistema dono da tarefa). Destinos: Task_Gifts_V2 (consumidor de pontos, recebe DIRETO do sistema dono, nao via Zapp) e Zapp_Web_V2. Sai quando o status sai de 'done' ou 'cancelled' para qualquer outro, inclusive na troca direta entre os dois: ai vem na MESMA transacao do novo tarefa.concluida/tarefa.cancelada e com o MESMO versao_dono (estorno explicito do final anterior; a entrega nao garante ordem, vale o maior versao_dono). Quem pontuou a conclusao estorna aqui; a proxima conclusao chega como tarefa.concluida nova (outra versao_dono). Produtor: sql/promo_tarefas_modelo.sql (tarefas_publicar_ponte, chamada pelo gatilho tarefas_registrar_evento na MESMA transacao da mudanca de status; so publica quando o kit de eventos esta instalado). NULABILIDADE: `required` neste kit significa NAO-NULO (edge/_shared/promo-tarefas/contrato.ts); os opcionais vem AUSENTES quando nao ha valor (o produtor usa jsonb_strip_nulls).","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["tarefa_dono_id"],"properties":{"tarefa_dono_id":{"type":"string","format":"uuid","description":"tarefas.id no sistema dono."},"dp_colaborador_id":{"type":"string","format":"uuid","description":"Responsavel da tarefa (colaborador do DP V3). Ausente quando a tarefa esta sem responsavel."}},"additionalProperties":false},"dados":{"type":"object","required":["reaberta_em","sistema_dono","status_anterior","tipo","titulo","versao_dono"],"properties":{"sistema_dono":{"type":"string","minLength":1,"description":"tarefas.sistema: qual sistema e o dono da tarefa (tambem e a origem do envelope)."},"versao_dono":{"type":"integer","minimum":1,"description":"tarefas.versao depois da mudanca; entra na chave de negocio."},"titulo":{"type":"string","minLength":1},"tipo":{"type":"string","minLength":1,"description":"tarefas.tipo (tipo da tarefa, ex.: pagar_fornecedor). Quem pontua decide a regra por este campo."},"origem":{"type":"string","enum":["regra","propria","atribuida"],"description":"Origem da tarefa (0.15.1), calculada pelo dono no momento do evento: 'regra' = nasceu de regra ou sem criador; 'propria' = a pessoa criou para si mesma (criado_por = responsavel); 'atribuida' = criada por uma pessoa para outra ou para a fila. Regra de negocio: tarefa 'propria' NAO da ponto nem penalidade. Ausente so em produtor anterior a 0.15.1: quem pontua trata ausente como 'propria' (nao pontua)."},"reaberta_em":{"type":"string","format":"date-time","description":"tarefas.status_mudou_em da reabertura."},"status_anterior":{"type":"string","enum":["done","cancelled"],"description":"De onde a tarefa saiu."},"responsavel_colaborador_id":{"type":"string","format":"uuid","description":"tarefas.responsavel_id. Ausente = tarefa sem responsavel: ninguem pontua."},"prazo":{"type":"string","format":"date-time","description":"tarefas.prazo. Ausente quando a tarefa nao tem prazo."}},"additionalProperties":true}}},
  "tarefa.solicitada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/tarefa.solicitada/v1","title":"Um sistema pede para outro criar uma tarefa (plano 200, A-20)","description":"Dono: promo-tarefas do sistema que PEDE (robo de coluna, acao 'criar_tarefa' com 'sistema' diferente do dono). Destino: o tarefas-inbox do sistema_destino, que cria a tarefa (tarefas_processar_evento) com tarefa_mae_sistema/tarefa_mae_id apontando para a tarefa que pediu e resolve o responsavel LA (fixo, campo, papel, chefe imediato, rodizio, carteira ou fila; responsavel invalido vai para a fila). Idempotencia: o mesmo pedido (sistema_dono + solicitacao_id) vira uma tarefa so, mesmo reenviado com outro evento_id. Chave robo:{execucao_id}:{ordem} = solicitacao_id.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["tarefa_mae_id"],"additionalProperties":false,"properties":{"tarefa_mae_id":{"type":"string","description":"tarefas.id, no sistema que pede, da tarefa que originou o pedido.","format":"uuid"},"pedido_id":{"type":"string","description":"Pedido ligado a tarefa, quando houver.","format":"uuid"}}},"dados":{"type":"object","required":["sistema_destino","sistema_dono","solicitacao_id","titulo"],"additionalProperties":true,"properties":{"sistema_destino":{"type":"string","description":"Sistema que deve criar a tarefa (ex.: finance).","minLength":1},"sistema_dono":{"type":"string","description":"Sistema que pede (dono da tarefa mae).","minLength":1},"solicitacao_id":{"type":"string","description":"Id do pedido (robo:{execucao_id}:{ordem}); com sistema_dono, decide a idempotencia.","minLength":1},"titulo":{"type":"string","description":"Titulo da tarefa a criar, ja preenchido.","minLength":1},"descricao":{"type":["string","null"],"description":"Descricao, ja preenchida."},"tipo":{"type":["string","null"],"description":"Tipo da tarefa no destino (padrao 'solicitada')."},"time_id":{"type":["string","null"],"description":"Time/departamento do destino que recebe a fila."},"responsavel":{"type":["object","null"],"description":"Regra de responsavel no formato de regras_tarefa.responsavel (resolvida no destino)."},"prioridade":{"type":["string","null"],"enum":["low","medium","high","urgent",null]},"prazo_horas_uteis":{"type":["number","null"],"description":"Prazo em horas uteis contado no destino (calendario do DP)."},"robo_id":{"type":["string","null"],"description":"tarefa_robos.id que pediu."}}}}},
  "triagem.ok@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/triagem.ok/v1","title":"Triagem aprova o material: libera gravacao e a parcela do fornecedor (RN-21)","description":"Evento 22 da matriz de integracoes. Dono: Estoki_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id","champions_pedido_id","champions_item_id"],"properties":{"supply_pedido_compra_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"singu_fornecedor_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["aprovado_em","quantidade_aprovada"],"properties":{"aprovado_em":{"type":"string","format":"date-time"},"quantidade_aprovada":{"type":"number"},"quantidade_recebida":{"type":"number"},"lote":{"type":"string","minLength":1}},"additionalProperties":true}}},
};
