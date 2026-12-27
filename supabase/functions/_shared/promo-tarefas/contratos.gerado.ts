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
  /** Versao ainda aceita, com data para sair. Ver versionamento.ts. */
  descontinuado?: Descontinuacao;
}

export interface Descontinuacao {
  /** AAAA-MM-DD: desde quando os receptores avisam (cabecalho Deprecation). */
  desde: string;
  /** AAAA-MM-DD: data prometida para a saida (cabecalho Sunset). */
  remover_apos: string;
  /** Versao que substitui esta: do mesmo tipo ou, com `substituto_tipo`, do outro. */
  substituto: number;
  /** Outro tipo que passou a cobrir o mesmo fato (ex.: pedido.criado -> pedido.formalizado). */
  substituto_tipo?: string;
}

export interface Registro {
  versao_registro: number;
  atualizado_em: string;
  eventos: EventoRegistrado[];
}

export const REGISTRO: Registro = {
  "versao_registro": 1,
  "atualizado_em": "2026-12-26",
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
        "Estoki_V2",
        "Loggi_Flow_V2"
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
        "Singu_V2",
        "Loggi_Flow_V2"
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
        "Estoki_V2",
        "Fast_Gravacoes_V2 (quadro Manuseio do componente promo-tarefas)"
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
        "Promo_Champions_V2.1",
        "Loggi_Flow_V2"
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
        "Lalamove_V2",
        "Promo_Finance_V2"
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
        "Fator_X_V2",
        "Promo_Finance_V2"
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
      "schema": "contratos/eventos/pedido.criado/v1.json",
      "descontinuado": {
        "desde": "2026-12-26",
        "remover_apos": "2027-06-30",
        "substituto": 2,
        "substituto_tipo": "pedido.formalizado"
      }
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
        "Zapp_Web_V2",
        "Promo_360"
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
        "Zapp_Web_V2",
        "Promo_360"
      ],
      "schema": "contratos/eventos/tarefa.atualizada/v1.json"
    },
    {
      "tipo": "tarefa.cancelada",
      "versao": 1,
      "evento_matriz": 46,
      "dono": "promo-tarefas (sistema dono da tarefa)",
      "destinos": [
        "Zapp_Web_V2",
        "Promo_360"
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
        "Zapp_Web_V2",
        "Promo_360"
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
        "Zapp_Web_V2",
        "Promo_360"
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
        "Zapp_Web_V2",
        "Promo_360"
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
        "Zapp_Web_V2",
        "Promo_360"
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
        "Zapp_Web_V2",
        "Promo_360"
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
      "schema": "contratos/eventos/pedido.formalizado/v1.json",
      "descontinuado": {
        "desde": "2026-12-26",
        "remover_apos": "2027-06-30",
        "substituto": 2
      }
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
        "Promo_Supply_V2",
        "Estoki_V2 (quadro Triagem do componente promo-tarefas)"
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
    },
    {
      "tipo": "lead.captado",
      "versao": 1,
      "evento_matriz": 1,
      "dono": "cada porta de entrada publica o que captou: Zapp_Web_V2, Hello_V3, Fuxico_V2, Promo_Brindes_V1, Promo_Brindes_Premium_V1 e Promo_Lux_V2",
      "destinos": [
        "Singu_V2"
      ],
      "chave_negocio": "lead:{lead_captado_id}:captado",
      "schema": "contratos/eventos/lead.captado/v1.json"
    },
    {
      "tipo": "lead.criado",
      "versao": 1,
      "evento_matriz": 1,
      "dono": "Singu_V2",
      "destinos": [
        "Promo_Champions_V2.1"
      ],
      "chave_negocio": "lead:{singu_lead_id}:criado",
      "schema": "contratos/eventos/lead.criado/v1.json"
    },
    {
      "tipo": "lead.atribuido",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "Promo_Champions_V2.1",
      "destinos": [
        "Promo_Champions_V2.1 (quadro Leads do componente promo-tarefas)",
        "Singu_V2",
        "Zapp_Web_V2"
      ],
      "chave_negocio": "lead:{singu_lead_id}:atribuicao:{atribuicao_id}",
      "schema": "contratos/eventos/lead.atribuido/v1.json"
    },
    {
      "tipo": "interacao.registrada",
      "versao": 1,
      "evento_matriz": 35,
      "dono": "Zapp_Web_V2 (WhatsApp, ligacao de WhatsApp e SMS), Fuxico_V2 (e-mail) e Hello_V3 (SMS)",
      "destinos": [
        "Singu_V2"
      ],
      "chave_negocio": "interacao:{origem_sistema}:{interacao_origem_id}",
      "schema": "contratos/eventos/interacao.registrada/v1.json"
    },
    {
      "tipo": "mensagem.status",
      "versao": 1,
      "evento_matriz": 34,
      "dono": "Zapp_Web_V2 (WhatsApp e SMS) e Fuxico_V2 (e-mail)",
      "destinos": [
        "o sistema que pediu o envio (Promo_Champions_V2.1, Promo_Gifts_V4, Promo_Supply_V2, Promo_Finance_V2, Loggi_Flow_V2, Lalamove_V2)",
        "Singu_V2 (so situacao descadastro)"
      ],
      "chave_negocio": "mensagem:{mensagem_id}:{situacao}",
      "schema": "contratos/eventos/mensagem.status/v1.json"
    },
    {
      "tipo": "singu.consentimento.alterado",
      "versao": 1,
      "evento_matriz": 41,
      "dono": "Singu_V2",
      "destinos": [
        "Zapp_Web_V2",
        "Promo_Champions_V2.1",
        "Promo_Finance_V2",
        "Fuxico_V2"
      ],
      "chave_negocio": "consentimento:{singu_contato_id}:{canal}:{epoch}",
      "schema": "contratos/eventos/singu.consentimento.alterado/v1.json"
    },
    {
      "tipo": "credito.solicitado",
      "versao": 1,
      "evento_matriz": 10,
      "dono": "Promo_Champions_V2.1",
      "destinos": [
        "Promo_Finance_V2"
      ],
      "chave_negocio": "credito:{champions_credito_id}:solicitado",
      "schema": "contratos/eventos/credito.solicitado/v1.json"
    },
    {
      "tipo": "credito.decidido",
      "versao": 1,
      "evento_matriz": 11,
      "dono": "Promo_Finance_V2",
      "destinos": [
        "Promo_Champions_V2.1"
      ],
      "chave_negocio": "credito:{champions_credito_id}:decidido",
      "schema": "contratos/eventos/credito.decidido/v1.json"
    },
    {
      "tipo": "pedido.decisao_solicitada",
      "versao": 1,
      "evento_matriz": 33,
      "dono": "Promo_Champions_V2.1",
      "destinos": [
        "Promo_Supply_V2",
        "Promo_Design_V2",
        "Fast_Gravacoes_V2",
        "Estoki_V2",
        "Loggi_Flow_V2",
        "Promo_Finance_V2"
      ],
      "chave_negocio": "pedido:{champions_pedido_id}:decisao:{champions_decisao_id}:solicitada",
      "schema": "contratos/eventos/pedido.decisao_solicitada/v1.json"
    },
    {
      "tipo": "pedido.decisao_tomada",
      "versao": 1,
      "evento_matriz": 33,
      "dono": "Promo_Champions_V2.1",
      "destinos": [
        "Promo_Supply_V2",
        "Promo_Design_V2",
        "Fast_Gravacoes_V2",
        "Estoki_V2",
        "Loggi_Flow_V2",
        "Promo_Finance_V2"
      ],
      "chave_negocio": "pedido:{champions_pedido_id}:decisao:{champions_decisao_id}:tomada",
      "schema": "contratos/eventos/pedido.decisao_tomada/v1.json"
    },
    {
      "tipo": "pedido.dados_incompletos",
      "versao": 1,
      "evento_matriz": 9,
      "dono": "Promo_Champions_V2.1",
      "destinos": [
        "Promo_Champions_V2.1 (quadro Pedidos do componente promo-tarefas)"
      ],
      "chave_negocio": "pedido:{champions_pedido_id}:dados_incompletos:{epoch}",
      "schema": "contratos/eventos/pedido.dados_incompletos/v1.json"
    },
    {
      "tipo": "pedido.formalizado",
      "versao": 2,
      "evento_matriz": 9,
      "dono": "Promo_Champions_V2.1",
      "destinos": [
        "Promo_Finance_V2",
        "Promo_Supply_V2",
        "Promo_Design_V2",
        "Loggi_Flow_V2",
        "Estoki_V2",
        "Singu_V2",
        "Fator_X_V2",
        "Promo_Gifts_V4",
        "Zapp_Web_V2"
      ],
      "chave_negocio": "pedido:{champions_pedido_id}:formalizado",
      "schema": "contratos/eventos/pedido.formalizado/v2.json"
    },
    {
      "tipo": "pedido.completo",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "Estoki_V2",
      "destinos": [
        "Promo_Finance_V2",
        "Loggi_Flow_V2",
        "Promo_Champions_V2.1"
      ],
      "chave_negocio": "pedido:{champions_pedido_id}:completo:{remessa_id}",
      "schema": "contratos/eventos/pedido.completo/v1.json"
    },
    {
      "tipo": "pedido_portal.criado",
      "versao": 1,
      "evento_matriz": 38,
      "dono": "Brindes_Sicoob_V2",
      "destinos": [
        "Promo_Champions_V2.1"
      ],
      "chave_negocio": "pedido_portal:{portal_pedido_id}:criado",
      "schema": "contratos/eventos/pedido_portal.criado/v1.json"
    },
    {
      "tipo": "layout.solicitado",
      "versao": 1,
      "evento_matriz": 5,
      "dono": "Promo_Gifts_V4 e Promo_Champions_V2.1 (quem pede)",
      "destinos": [
        "Promo_Design_V2"
      ],
      "chave_negocio": "layout:{layout_id}:solicitado",
      "schema": "contratos/eventos/layout.solicitado/v1.json"
    },
    {
      "tipo": "layout.entregue",
      "versao": 1,
      "evento_matriz": 6,
      "dono": "Promo_Design_V2",
      "destinos": [
        "Promo_Design_V2 (quadro Criacao do componente promo-tarefas)",
        "Promo_Champions_V2.1",
        "Promo_Gifts_V4"
      ],
      "chave_negocio": "layout:{layout_id}:{situacao}:v{ciclo}",
      "schema": "contratos/eventos/layout.entregue/v1.json"
    },
    {
      "tipo": "primeira_peca.registrada",
      "versao": 1,
      "evento_matriz": 23,
      "dono": "Fast_Gravacoes_V2 (gravacao interna) e Promo_Supply_V2 (fornecedor ou gravadora)",
      "destinos": [
        "Promo_Champions_V2.1",
        "Promo_Design_V2"
      ],
      "chave_negocio": "primeira_peca:{primeira_peca_id}:registrada",
      "schema": "contratos/eventos/primeira_peca.registrada/v1.json"
    },
    {
      "tipo": "primeira_peca.decidida",
      "versao": 1,
      "evento_matriz": 23,
      "dono": "Promo_Champions_V2.1 (vendedor e cliente), Promo_Design_V2 (criacao); Fast_Gravacoes_V2 e Promo_Supply_V2 publicam o resultado do lote",
      "destinos": [
        "Fast_Gravacoes_V2",
        "Promo_Supply_V2",
        "Promo_Champions_V2.1",
        "Promo_Design_V2"
      ],
      "chave_negocio": "primeira_peca:{primeira_peca_id}:{aprovador}",
      "schema": "contratos/eventos/primeira_peca.decidida/v1.json"
    },
    {
      "tipo": "titulo.pago",
      "versao": 1,
      "evento_matriz": 31,
      "dono": "Promo_Finance_V2",
      "destinos": [
        "Promo_Finance_V2 (quadro Contas a Receber do componente promo-tarefas)",
        "Promo_Champions_V2.1"
      ],
      "chave_negocio": "titulo:{finance_titulo_id}:pago:{pagamento_id}",
      "schema": "contratos/eventos/titulo.pago/v1.json"
    },
    {
      "tipo": "aviso.financeiro.boleto",
      "versao": 1,
      "evento_matriz": 45,
      "dono": "Promo_Finance_V2",
      "destinos": [
        "Promo_Finance_V2 (quadro Contas a Receber do componente promo-tarefas)",
        "Zapp_Web_V2"
      ],
      "chave_negocio": "aviso_boleto:{finance_titulo_id}:{dia}",
      "schema": "contratos/eventos/aviso.financeiro.boleto/v1.json"
    },
    {
      "tipo": "pagamento.estornado",
      "versao": 1,
      "evento_matriz": 16,
      "dono": "Promo_Finance_V2",
      "destinos": [
        "Promo_Supply_V2"
      ],
      "chave_negocio": "compra:{oc}:parcela:{k}:pagamento:{pagamento_id}:estornado",
      "schema": "contratos/eventos/pagamento.estornado/v1.json"
    },
    {
      "tipo": "comissao.apurada",
      "versao": 1,
      "evento_matriz": 32,
      "dono": "Promo_Champions_V2.1",
      "destinos": [
        "Departamento_Pessoal_V3",
        "Promo_Finance_V2"
      ],
      "chave_negocio": "comissao:{champions_comissao_id}:{situacao}",
      "schema": "contratos/eventos/comissao.apurada/v1.json"
    },
    {
      "tipo": "comissao.percentual.definido",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "Departamento_Pessoal_V3",
      "destinos": [
        "Promo_Champions_V2.1"
      ],
      "chave_negocio": "colaborador:{dp_colaborador_id}:comissao:{definido_em}",
      "schema": "contratos/eventos/comissao.percentual.definido/v1.json"
    },
    {
      "tipo": "corrida.solicitada",
      "versao": 1,
      "evento_matriz": 19,
      "dono": "Loggi_Flow_V2",
      "destinos": [
        "Lalamove_V2"
      ],
      "chave_negocio": "corrida:{loggi_corrida_id}:solicitada",
      "schema": "contratos/eventos/corrida.solicitada/v1.json"
    },
    {
      "tipo": "corrida.status",
      "versao": 1,
      "evento_matriz": 19,
      "dono": "Lalamove_V2",
      "destinos": [
        "Loggi_Flow_V2",
        "Promo_Champions_V2.1"
      ],
      "chave_negocio": "lalamove:corrida:{lalamove_corrida_id}:{status}",
      "schema": "contratos/eventos/corrida.status/v1.json"
    },
    {
      "tipo": "devolucao.solicitada",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "Promo_Champions_V2.1",
      "destinos": [
        "Estoki_V2",
        "Loggi_Flow_V2",
        "Promo_Supply_V2",
        "Promo_Finance_V2"
      ],
      "chave_negocio": "devolucao:{champions_devolucao_id}:solicitada",
      "schema": "contratos/eventos/devolucao.solicitada/v1.json"
    },
    {
      "tipo": "devolucao.recebida",
      "versao": 1,
      "evento_matriz": 0,
      "dono": "Estoki_V2",
      "destinos": [
        "Promo_Champions_V2.1",
        "Promo_Finance_V2",
        "Promo_Supply_V2"
      ],
      "chave_negocio": "devolucao:{champions_devolucao_id}:recebida:{estoki_recebimento_id}",
      "schema": "contratos/eventos/devolucao.recebida/v1.json"
    },
    {
      "tipo": "colaborador.cargo.alterado",
      "versao": 1,
      "evento_matriz": 39,
      "dono": "Departamento_Pessoal_V3",
      "destinos": [
        "sistemas que guardam cadastro de pessoa (acesso, responsavel de tarefa, organograma)"
      ],
      "schema": "contratos/eventos/colaborador.cargo.alterado/v1.json"
    },
    {
      "tipo": "ferias.solicitada",
      "versao": 1,
      "evento_matriz": 39,
      "dono": "Departamento_Pessoal_V3",
      "destinos": [
        "sistemas com responsavel de tarefa ou carteira (componente promo-tarefas, espelho tarefa_ferias)"
      ],
      "schema": "contratos/eventos/ferias.solicitada/v1.json"
    },
    {
      "tipo": "ferias.aprovada",
      "versao": 1,
      "evento_matriz": 39,
      "dono": "Departamento_Pessoal_V3",
      "destinos": [
        "sistemas com responsavel de tarefa ou carteira (componente promo-tarefas, espelho tarefa_ferias)"
      ],
      "schema": "contratos/eventos/ferias.aprovada/v1.json"
    },
    {
      "tipo": "ferias.iniciada",
      "versao": 1,
      "evento_matriz": 39,
      "dono": "Departamento_Pessoal_V3",
      "destinos": [
        "sistemas com responsavel de tarefa ou carteira (componente promo-tarefas, espelho tarefa_ferias)"
      ],
      "schema": "contratos/eventos/ferias.iniciada/v1.json"
    },
    {
      "tipo": "ferias.concluida",
      "versao": 1,
      "evento_matriz": 39,
      "dono": "Departamento_Pessoal_V3",
      "destinos": [
        "sistemas com responsavel de tarefa ou carteira (componente promo-tarefas, espelho tarefa_ferias)"
      ],
      "schema": "contratos/eventos/ferias.concluida/v1.json"
    },
    {
      "tipo": "ferias.cancelada",
      "versao": 1,
      "evento_matriz": 39,
      "dono": "Departamento_Pessoal_V3",
      "destinos": [
        "sistemas com responsavel de tarefa ou carteira (componente promo-tarefas, espelho tarefa_ferias)"
      ],
      "schema": "contratos/eventos/ferias.cancelada/v1.json"
    },
    {
      "tipo": "ferias.alterada",
      "versao": 1,
      "evento_matriz": 39,
      "dono": "Departamento_Pessoal_V3",
      "destinos": [
        "sistemas com responsavel de tarefa ou carteira (componente promo-tarefas, espelho tarefa_ferias)"
      ],
      "schema": "contratos/eventos/ferias.alterada/v1.json"
    }
  ]
};

export const ESQUEMAS: Record<string, Record<string, unknown>> = {
  "acesso.provisionar@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/acesso.provisionar/v1","title":"Central de Acessos manda provisionar acesso (RB-161: em menos de 5 min)","description":"Evento 47 da matriz de integracoes. Dono: Departamento_Pessoal_V3.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_colaborador_id"],"properties":{"dp_colaborador_id":{"type":"string","minLength":1},"dp_cargo_id":{"type":"string","minLength":1},"dp_departamento_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["sistema","perfil","vigencia"],"properties":{"sistema":{"type":"string","minLength":1,"description":"qual sistema do ecossistema"},"perfil":{"type":"string","minLength":1,"description":"papel dentro do sistema"},"vigencia":{"type":"object","required":["inicio"],"additionalProperties":true,"properties":{"inicio":{"type":"string","format":"date-time"},"fim":{"type":"string","format":"date-time","description":"nulo = sem prazo"}}},"motivo":{"type":"string","minLength":1}},"additionalProperties":true}}},
  "acesso.revogar@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/acesso.revogar/v1","title":"Central de Acessos manda revogar acesso (RB-161: em menos de 5 min)","description":"Evento 47 da matriz de integracoes. Dono: Departamento_Pessoal_V3.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_colaborador_id"],"properties":{"dp_colaborador_id":{"type":"string","minLength":1},"dp_cargo_id":{"type":"string","minLength":1},"dp_departamento_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["sistema","vigencia"],"properties":{"sistema":{"type":"string","minLength":1,"description":"qual sistema do ecossistema"},"perfil":{"type":"string","minLength":1,"description":"papel dentro do sistema"},"vigencia":{"type":"object","required":["inicio"],"additionalProperties":true,"properties":{"inicio":{"type":"string","format":"date-time"},"fim":{"type":"string","format":"date-time","description":"nulo = sem prazo"}}},"motivo":{"type":"string","minLength":1}},"additionalProperties":true}}},
  "aviso.financeiro.boleto@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/aviso.financeiro.boleto/v1","title":"Boleto do cliente vence amanha, vence hoje ou esta atrasado","description":"Evento 45 da matriz (DD-42): vespera, no dia e a cada dia de atraso. Regra 31: a primeira vez abre \"Cobrar boleto\"; as seguintes nao duplicam. O Zapp avisa o cliente e o vendedor pelos ids; sem telefone nem e-mail aqui.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["finance_titulo_id"],"properties":{"finance_titulo_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"singu_contato_id":{"type":"string","minLength":1,"description":"contato financeiro do cliente"},"dp_colaborador_id":{"type":"string","minLength":1,"description":"vendedor da carteira"}},"additionalProperties":false},"dados":{"type":"object","required":["numero","valor","vencimento","momento","dia"],"properties":{"numero":{"type":"string","minLength":1},"valor":{"type":"number","minimum":0},"vencimento":{"type":"string","format":"date"},"momento":{"type":"string","enum":["vespera","no_dia","atrasado"]},"dias_atraso":{"type":"integer","minimum":0},"dia":{"type":"string","format":"date","description":"dia deste aviso"},"parcela_numero":{"type":"integer","minimum":1},"cliente_nome":{"type":"string","minLength":1,"description":"razao social"}},"additionalProperties":false}}},
  "calendario.feriado.alterado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/calendario.feriado.alterado/v1","title":"DP V3 altera um feriado do calendario (RB-005: fonte unica de hora util)","description":"DD-89 / DEC-02. Dono: Departamento_Pessoal_V3 (tabela `feriados`). Mesmos ids e dados de calendario.feriado.criado, com os valores novos. Quem recebe atualiza a linha do espelho `tarefa_feriados` pelo `dp_feriado_id` e passa a contar hora util com a data nova.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_feriado_id"],"properties":{"dp_feriado_id":{"type":"string","minLength":1,"description":"feriados.id no DP V3"}},"additionalProperties":false},"dados":{"type":"object","required":["data"],"properties":{"data":{"type":"string","minLength":10,"description":"o dia que nao e util, em AAAA-MM-DD (o validador do kit so confere uuid e date-time)"},"nome":{"type":"string","minLength":1,"description":"feriados.descricao no DP V3"},"origem":{"type":"string","enum":["nacional","estadual","municipal"],"description":"feriados.tipo no DP V3"},"uf":{"type":"string","minLength":2},"cidade":{"type":"string","minLength":1}},"additionalProperties":true}}},
  "calendario.feriado.criado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/calendario.feriado.criado/v1","title":"DP V3 publica um feriado do calendario (RB-005: fonte unica de hora util)","description":"DD-89 / DEC-02. Dono: Departamento_Pessoal_V3 (tabela `feriados`). Quem recebe espelha em `tarefa_feriados` e passa a contar hora util com ele.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_feriado_id"],"properties":{"dp_feriado_id":{"type":"string","minLength":1,"description":"feriados.id no DP V3"}},"additionalProperties":false},"dados":{"type":"object","required":["data"],"properties":{"data":{"type":"string","minLength":10,"description":"o dia que nao e util, em AAAA-MM-DD (o validador do kit so confere uuid e date-time)"},"nome":{"type":"string","minLength":1,"description":"feriados.descricao no DP V3"},"origem":{"type":"string","enum":["nacional","estadual","municipal"],"description":"feriados.tipo no DP V3"},"uf":{"type":"string","minLength":2},"cidade":{"type":"string","minLength":1}},"additionalProperties":true}}},
  "calendario.feriado.removido@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/calendario.feriado.removido/v1","title":"DP V3 tira um feriado do calendario (RB-005: fonte unica de hora util)","description":"DD-89 / DEC-02. Dono: Departamento_Pessoal_V3 (tabela `feriados`). Quem recebe apaga o dia do espelho `tarefa_feriados` e volta a contar o dia como util.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_feriado_id"],"properties":{"dp_feriado_id":{"type":"string","minLength":1,"description":"feriados.id no DP V3"}},"additionalProperties":false},"dados":{"type":"object","required":["data"],"properties":{"data":{"type":"string","minLength":10,"description":"o dia que nao e util, em AAAA-MM-DD (o validador do kit so confere uuid e date-time)"},"nome":{"type":"string","minLength":1,"description":"feriados.descricao no DP V3"},"origem":{"type":"string","enum":["nacional","estadual","municipal"],"description":"feriados.tipo no DP V3"},"uf":{"type":"string","minLength":2},"cidade":{"type":"string","minLength":1}},"additionalProperties":true}}},
  "champions.pedido.status@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/champions.pedido.status/v1","title":"Etapa e prazo do pedido para a tela de quem atende o cliente","description":"Evento 42 da matriz de integracoes. Dono: Promo_Champions_V2.1.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"zapp_conversa_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["etapa","prazo_situacao"],"properties":{"etapa":{"type":"string","minLength":1,"description":"etapa atual na jornada"},"prazo_situacao":{"type":"string","enum":["normal","risco","atrasado"]},"previsao_entrega":{"type":"string","format":"date-time"},"atualizado_em":{"type":"string","format":"date-time"}},"additionalProperties":true}}},
  "cliente.respondeu@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/cliente.respondeu/v1","title":"Cliente respondeu numa conversa do Zapp","description":"Fora da matriz. Dono: Zapp_Web_V2. O cliente respondeu numa conversa; o consumidor PARA a cadencia automatica daquele cliente. SEM dado pessoal: nao leva texto da mensagem, telefone nem nome; so ids, a hora e o canal.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["zapp_mensagem_id","zapp_conversa_id"],"properties":{"zapp_mensagem_id":{"type":"string","minLength":1},"zapp_conversa_id":{"type":"string","minLength":1},"zapp_conexao_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"singu_contato_id":{"type":"string","minLength":1},"gifts_orcamento_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["recebido_em"],"properties":{"recebido_em":{"type":"string","format":"date-time"},"canal":{"type":"string","minLength":1}},"additionalProperties":false}}},
  "cliente.sinalizou_fechamento@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/cliente.sinalizou_fechamento/v1","title":"Cliente sinalizou na conversa do Zapp que quer fechar","description":"Dono: Zapp_Web_V2. cliente sinalizou na conversa que quer fechar; o consumidor cria TAREFA para o vendedor responsavel — o evento nunca formaliza venda (venda fechada e sempre por e-mail: pedido.formalizado). SEM dado pessoal: nao leva texto da mensagem, telefone nem nome; so ids e o gatilho.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["zapp_mensagem_id","zapp_conversa_id","zapp_conexao_id"],"properties":{"zapp_mensagem_id":{"type":"string","minLength":1},"zapp_conversa_id":{"type":"string","minLength":1},"zapp_conexao_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"singu_contato_id":{"type":"string","minLength":1},"champions_orcamento_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["gatilho","recebido_em"],"properties":{"gatilho":{"type":"string","minLength":1,"description":"nome da regra que disparou o sinal no Zapp; nunca o texto da mensagem"},"recebido_em":{"type":"string","format":"date-time"},"canal":{"type":"string","minLength":1}},"additionalProperties":false}}},
  "colaborador.atualizado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/colaborador.atualizado/v1","title":"DP V3 mudou algo do recorte publico do colaborador (evento #39)","description":"Dono: Departamento_Pessoal_V3 (gatilho AFTER UPDATE). So sai quando o recorte publico muda de fato: UPDATE que nao mexe em nenhum campo do recorte nao publica nada. Este e o unico dos tres tipos SEM chave de negocio (o produtor passa chave nula), porque o mesmo colaborador muda muitas vezes; quem consome tem de aceitar varios eventos para o mesmo colaborador e usar atualizado_em para ordenar. Conferido contra o produtor em producao: Departamento_Pessoal_V3/supabase/migrations/20261207130100_colaborador_eventos_e_leitura.sql — recorte publico em :70-94 (colaborador_contrato) e publicacao em :162 (eventos_publicar). Nulabilidade lida no DDL do mesmo repositorio (20250102000000_dp_production.sql e os ALTER TABLE posteriores). O recorte NAO leva CPF, salario, endereco, telefone pessoal, conta nem PIX. NULABILIDADE: `required` neste kit significa NAO-NULO (edge/_shared/promo-tarefas/contrato.ts:82-85), por isso so entram aqui os campos que o DDL garante nao-nulos; os outros vem na mesma chave com valor nulo.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_colaborador_id"],"additionalProperties":false,"properties":{"dp_colaborador_id":{"type":"string","minLength":1,"description":"colaboradores.id. Sempre presente."},"dp_empresa_id":{"type":"string","minLength":1,"description":"colaboradores.empresa_id. Ausente quando a coluna e nula (o produtor usa jsonb_strip_nulls)."},"dp_cargo_id":{"type":"string","minLength":1,"description":"cargos.id. Ausente quando o cargo nao foi casado pela tabela."},"dp_departamento_id":{"type":"string","minLength":1,"description":"departamentos.id. Ausente quando o departamento nao foi casado pela tabela."}}},"dados":{"type":"object","required":["atualizado_em","campos_alterados","cargo","colaborador_id","departamento"],"additionalProperties":true,"properties":{"colaborador_id":{"type":"string","format":"uuid","description":"colaboradores.id no DP V3 (PK, nunca nulo)."},"empresa_id":{"type":["string","null"],"description":"colaboradores.empresa_id; coluna nullable (ADD COLUMN sem NOT NULL), por isso pode vir nulo."},"matricula":{"type":["string","null"],"description":"colaboradores.matricula; coluna nullable."},"nome":{"type":["string","null"],"description":"colaboradores.nome_completo; coluna nullable (ADD COLUMN sem NOT NULL)."},"nome_social":{"type":["string","null"],"description":"colaboradores.nome_social; coluna nullable."},"email_corporativo":{"type":["string","null"],"description":"email_corporativo, ou o email pessoal quando termina em @promobrindes.com.br; nulo quando nao ha nenhum dos dois."},"status":{"type":["string","null"],"enum":["ativo","ferias","afastado","desligado","admissao","pendente"],"description":"colaboradores.status. 'pendente' = cadastro que o RH ainda vai completar; a pessoa ja trabalha e vem com ativo = true (DP 20261225130000)."},"ativo":{"type":["boolean","null"],"description":"status em (ativo, ferias, afastado). No evento de remocao (DELETE) vem false, fixo."},"tipo_contrato":{"type":["string","null"],"description":"colaboradores.tipo_contrato; coluna nullable."},"data_admissao":{"type":["string","null"],"minLength":10,"description":"AAAA-MM-DD; nulo enquanto o cadastro esta incompleto (a coluna deixou de ser NOT NULL no DP em 20261225130000)."},"data_desligamento":{"type":["string","null"],"minLength":10,"description":"AAAA-MM-DD; nulo enquanto nao ha desligamento."},"cargo_id":{"type":["string","null"],"description":"cargos.id quando o cargo foi casado pela tabela; nulo quando so existe o texto livre."},"cargo":{"type":"string","minLength":1,"description":"Nome do cargo. Cai no texto livre colaboradores.cargo, que e NOT NULL, por isso nunca nulo."},"cargo_cbo":{"type":["string","null"],"description":"CBO do cargo; nulo quando nao cadastrado."},"cargo_nivel":{"type":["string","null"],"description":"nivel_hierarquico do cargo casado; nulo quando o cargo nao foi casado pela tabela."},"departamento_id":{"type":["string","null"],"description":"departamentos.id quando casado pelo nome; nulo quando so existe o texto livre."},"departamento":{"type":"string","minLength":1,"description":"Nome do departamento. Cai no texto livre colaboradores.departamento, que e NOT NULL."},"chefe_id":{"type":["string","null"],"description":"supervisor_id do colaborador ou responsavel_id do departamento, nunca ele mesmo; nulo quando nao ha chefe."},"atualizado_em":{"type":"string","format":"date-time","description":"colaboradores.updated_at (coluna NOT NULL). No evento de remocao (DELETE) vem now()."},"campos_alterados":{"type":"array","items":{"type":"string","minLength":1},"description":"Chaves do recorte publico cujo valor mudou, em ordem alfabetica. So existe quando o evento veio de um UPDATE."},"telefone":{"type":["string","null"],"minLength":10,"description":"Telefone CORPORATIVO, so digitos, nunca o pessoal (dono, 15/12/2026: o DP e a fonte). Ausente ate o DP passar a mandar."}}}}},
  "colaborador.cargo.alterado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/colaborador.cargo.alterado/v1","title":"O colaborador mudou de cargo ou de departamento","description":"Dono: Departamento_Pessoal_V3 (gatilho em colaboradores, 20261220170000). Sai NO LUGAR de colaborador.atualizado quando cargo, nivel ou departamento muda: quem escuta so o atualizado perde a troca e fica com o papel antigo. Mesmo recorte de colaborador.atualizado mais o anterior; o kit aplica os dois pelo mesmo caminho (tarefas_aplicar_colaborador). Sem CPF, salario nem endereco.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_colaborador_id"],"properties":{"dp_colaborador_id":{"type":"string","minLength":1,"description":"colaboradores.id. Sempre presente."},"dp_empresa_id":{"type":"string","minLength":1,"description":"colaboradores.empresa_id. Ausente quando a coluna e nula (o produtor usa jsonb_strip_nulls)."},"dp_cargo_id":{"type":"string","minLength":1,"description":"cargos.id. Ausente quando o cargo nao foi casado pela tabela."},"dp_departamento_id":{"type":"string","minLength":1,"description":"departamentos.id. Ausente quando o departamento nao foi casado pela tabela."}},"additionalProperties":false},"dados":{"type":"object","required":["atualizado_em","campos_alterados","cargo","colaborador_id","departamento"],"properties":{"colaborador_id":{"type":"string","format":"uuid","description":"colaboradores.id no DP V3 (PK, nunca nulo)."},"empresa_id":{"type":["string","null"],"description":"colaboradores.empresa_id; coluna nullable (ADD COLUMN sem NOT NULL), por isso pode vir nulo."},"matricula":{"type":["string","null"],"description":"colaboradores.matricula; coluna nullable."},"nome":{"type":["string","null"],"description":"colaboradores.nome_completo; coluna nullable (ADD COLUMN sem NOT NULL)."},"nome_social":{"type":["string","null"],"description":"colaboradores.nome_social; coluna nullable."},"email_corporativo":{"type":["string","null"],"description":"email_corporativo, ou o email pessoal quando termina em @promobrindes.com.br; nulo quando nao ha nenhum dos dois."},"status":{"type":["string","null"],"enum":["ativo","ferias","afastado","desligado","admissao","pendente"],"description":"colaboradores.status. 'pendente' = cadastro que o RH ainda vai completar; a pessoa ja trabalha e vem com ativo = true (DP 20261225130000)."},"ativo":{"type":["boolean","null"],"description":"status em (ativo, ferias, afastado). No evento de remocao (DELETE) vem false, fixo."},"tipo_contrato":{"type":["string","null"],"description":"colaboradores.tipo_contrato; coluna nullable."},"data_admissao":{"type":["string","null"],"minLength":10,"description":"AAAA-MM-DD; nulo enquanto o cadastro esta incompleto (a coluna deixou de ser NOT NULL no DP em 20261225130000)."},"data_desligamento":{"type":["string","null"],"minLength":10,"description":"AAAA-MM-DD; nulo enquanto nao ha desligamento."},"cargo_id":{"type":["string","null"],"description":"cargos.id quando o cargo foi casado pela tabela; nulo quando so existe o texto livre."},"cargo":{"type":"string","minLength":1,"description":"Nome do cargo. Cai no texto livre colaboradores.cargo, que e NOT NULL, por isso nunca nulo."},"cargo_cbo":{"type":["string","null"],"description":"CBO do cargo; nulo quando nao cadastrado."},"cargo_nivel":{"type":["string","null"],"description":"nivel_hierarquico do cargo casado; nulo quando o cargo nao foi casado pela tabela."},"departamento_id":{"type":["string","null"],"description":"departamentos.id quando casado pelo nome; nulo quando so existe o texto livre."},"departamento":{"type":"string","minLength":1,"description":"Nome do departamento. Cai no texto livre colaboradores.departamento, que e NOT NULL."},"chefe_id":{"type":["string","null"],"description":"supervisor_id do colaborador ou responsavel_id do departamento, nunca ele mesmo; nulo quando nao ha chefe."},"atualizado_em":{"type":"string","format":"date-time","description":"colaboradores.updated_at (coluna NOT NULL). No evento de remocao (DELETE) vem now()."},"campos_alterados":{"type":"array","items":{"type":"string","minLength":1},"description":"Chaves do recorte publico cujo valor mudou, em ordem alfabetica. So existe quando o evento veio de um UPDATE."},"cargo_anterior":{"type":["string","null"],"minLength":1},"cargo_id_anterior":{"type":["string","null"],"minLength":1},"departamento_anterior":{"type":["string","null"],"minLength":1},"departamento_id_anterior":{"type":["string","null"],"minLength":1},"telefone":{"type":["string","null"],"minLength":10,"description":"Telefone CORPORATIVO, so digitos, nunca o pessoal (dono, 15/12/2026: o DP e a fonte). Ausente ate o DP passar a mandar."}},"additionalProperties":true}}},
  "colaborador.criado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/colaborador.criado/v1","title":"DP V3 cadastrou um colaborador (evento #39)","description":"Dono: Departamento_Pessoal_V3 (tabela colaboradores, gatilho AFTER INSERT). Sai uma vez por colaborador novo, com chave de negocio dp:colaborador:<id>:criado, logo o mesmo INSERT reenviado nao duplica. Conferido contra o produtor em producao: Departamento_Pessoal_V3/supabase/migrations/20261207130100_colaborador_eventos_e_leitura.sql — recorte publico em :70-94 (colaborador_contrato) e publicacao em :162 (eventos_publicar). Nulabilidade lida no DDL do mesmo repositorio (20250102000000_dp_production.sql e os ALTER TABLE posteriores). O recorte NAO leva CPF, salario, endereco, telefone pessoal, conta nem PIX. NULABILIDADE: `required` neste kit significa NAO-NULO (edge/_shared/promo-tarefas/contrato.ts:82-85), por isso so entram aqui os campos que o DDL garante nao-nulos; os outros vem na mesma chave com valor nulo.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_colaborador_id"],"additionalProperties":false,"properties":{"dp_colaborador_id":{"type":"string","minLength":1,"description":"colaboradores.id. Sempre presente."},"dp_empresa_id":{"type":"string","minLength":1,"description":"colaboradores.empresa_id. Ausente quando a coluna e nula (o produtor usa jsonb_strip_nulls)."},"dp_cargo_id":{"type":"string","minLength":1,"description":"cargos.id. Ausente quando o cargo nao foi casado pela tabela."},"dp_departamento_id":{"type":"string","minLength":1,"description":"departamentos.id. Ausente quando o departamento nao foi casado pela tabela."}}},"dados":{"type":"object","required":["atualizado_em","cargo","colaborador_id","departamento"],"additionalProperties":true,"properties":{"colaborador_id":{"type":"string","format":"uuid","description":"colaboradores.id no DP V3 (PK, nunca nulo)."},"empresa_id":{"type":["string","null"],"description":"colaboradores.empresa_id; coluna nullable (ADD COLUMN sem NOT NULL), por isso pode vir nulo."},"matricula":{"type":["string","null"],"description":"colaboradores.matricula; coluna nullable."},"nome":{"type":["string","null"],"description":"colaboradores.nome_completo; coluna nullable (ADD COLUMN sem NOT NULL)."},"nome_social":{"type":["string","null"],"description":"colaboradores.nome_social; coluna nullable."},"email_corporativo":{"type":["string","null"],"description":"email_corporativo, ou o email pessoal quando termina em @promobrindes.com.br; nulo quando nao ha nenhum dos dois."},"status":{"type":["string","null"],"enum":["ativo","ferias","afastado","desligado","admissao","pendente"],"description":"colaboradores.status. 'pendente' = cadastro que o RH ainda vai completar; a pessoa ja trabalha e vem com ativo = true (DP 20261225130000)."},"ativo":{"type":["boolean","null"],"description":"status em (ativo, ferias, afastado). No evento de remocao (DELETE) vem false, fixo."},"tipo_contrato":{"type":["string","null"],"description":"colaboradores.tipo_contrato; coluna nullable."},"data_admissao":{"type":["string","null"],"minLength":10,"description":"AAAA-MM-DD; nulo enquanto o cadastro esta incompleto (a coluna deixou de ser NOT NULL no DP em 20261225130000)."},"data_desligamento":{"type":["string","null"],"minLength":10,"description":"AAAA-MM-DD; nulo enquanto nao ha desligamento."},"cargo_id":{"type":["string","null"],"description":"cargos.id quando o cargo foi casado pela tabela; nulo quando so existe o texto livre."},"cargo":{"type":"string","minLength":1,"description":"Nome do cargo. Cai no texto livre colaboradores.cargo, que e NOT NULL, por isso nunca nulo."},"cargo_cbo":{"type":["string","null"],"description":"CBO do cargo; nulo quando nao cadastrado."},"cargo_nivel":{"type":["string","null"],"description":"nivel_hierarquico do cargo casado; nulo quando o cargo nao foi casado pela tabela."},"departamento_id":{"type":["string","null"],"description":"departamentos.id quando casado pelo nome; nulo quando so existe o texto livre."},"departamento":{"type":"string","minLength":1,"description":"Nome do departamento. Cai no texto livre colaboradores.departamento, que e NOT NULL."},"chefe_id":{"type":["string","null"],"description":"supervisor_id do colaborador ou responsavel_id do departamento, nunca ele mesmo; nulo quando nao ha chefe."},"atualizado_em":{"type":"string","format":"date-time","description":"colaboradores.updated_at (coluna NOT NULL). No evento de remocao (DELETE) vem now()."},"telefone":{"type":["string","null"],"minLength":10,"description":"Telefone CORPORATIVO, so digitos, nunca o pessoal (dono, 15/12/2026: o DP e a fonte). Ausente ate o DP passar a mandar."}}}}},
  "colaborador.desligado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/colaborador.desligado/v1","title":"DP V3 desligou (ou removeu) um colaborador (evento #39)","description":"Dono: Departamento_Pessoal_V3. Sai em dois casos: status virou 'desligado' (chave dp:colaborador:<id>:desligado:<data>) ou a linha foi apagada (chave dp:colaborador:<id>:removido, com ativo=false e motivo='removido'). Gancho de negocio: quem consome revoga acesso e fecha tarefa aberta do colaborador. Conferido contra o produtor em producao: Departamento_Pessoal_V3/supabase/migrations/20261207130100_colaborador_eventos_e_leitura.sql — recorte publico em :70-94 (colaborador_contrato) e publicacao em :162 (eventos_publicar). Nulabilidade lida no DDL do mesmo repositorio (20250102000000_dp_production.sql e os ALTER TABLE posteriores). O recorte NAO leva CPF, salario, endereco, telefone pessoal, conta nem PIX. NULABILIDADE: `required` neste kit significa NAO-NULO (edge/_shared/promo-tarefas/contrato.ts:82-85), por isso so entram aqui os campos que o DDL garante nao-nulos; os outros vem na mesma chave com valor nulo.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_colaborador_id"],"additionalProperties":false,"properties":{"dp_colaborador_id":{"type":"string","minLength":1,"description":"colaboradores.id. Sempre presente."},"dp_empresa_id":{"type":"string","minLength":1,"description":"colaboradores.empresa_id. Ausente quando a coluna e nula (o produtor usa jsonb_strip_nulls)."},"dp_cargo_id":{"type":"string","minLength":1,"description":"cargos.id. Ausente quando o cargo nao foi casado pela tabela."},"dp_departamento_id":{"type":"string","minLength":1,"description":"departamentos.id. Ausente quando o departamento nao foi casado pela tabela."}}},"dados":{"type":"object","required":["atualizado_em","cargo","colaborador_id","departamento"],"additionalProperties":true,"properties":{"colaborador_id":{"type":"string","format":"uuid","description":"colaboradores.id no DP V3 (PK, nunca nulo)."},"empresa_id":{"type":["string","null"],"description":"colaboradores.empresa_id; coluna nullable (ADD COLUMN sem NOT NULL), por isso pode vir nulo."},"matricula":{"type":["string","null"],"description":"colaboradores.matricula; coluna nullable."},"nome":{"type":["string","null"],"description":"colaboradores.nome_completo; coluna nullable (ADD COLUMN sem NOT NULL)."},"nome_social":{"type":["string","null"],"description":"colaboradores.nome_social; coluna nullable."},"email_corporativo":{"type":["string","null"],"description":"email_corporativo, ou o email pessoal quando termina em @promobrindes.com.br; nulo quando nao ha nenhum dos dois."},"status":{"type":["string","null"],"enum":["ativo","ferias","afastado","desligado","admissao","pendente"],"description":"colaboradores.status. 'pendente' = cadastro que o RH ainda vai completar; a pessoa ja trabalha e vem com ativo = true (DP 20261225130000)."},"ativo":{"type":["boolean","null"],"description":"status em (ativo, ferias, afastado). No evento de remocao (DELETE) vem false, fixo."},"tipo_contrato":{"type":["string","null"],"description":"colaboradores.tipo_contrato; coluna nullable."},"data_admissao":{"type":["string","null"],"minLength":10,"description":"AAAA-MM-DD; nulo enquanto o cadastro esta incompleto (a coluna deixou de ser NOT NULL no DP em 20261225130000)."},"data_desligamento":{"type":["string","null"],"minLength":10,"description":"AAAA-MM-DD; nulo enquanto nao ha desligamento."},"cargo_id":{"type":["string","null"],"description":"cargos.id quando o cargo foi casado pela tabela; nulo quando so existe o texto livre."},"cargo":{"type":"string","minLength":1,"description":"Nome do cargo. Cai no texto livre colaboradores.cargo, que e NOT NULL, por isso nunca nulo."},"cargo_cbo":{"type":["string","null"],"description":"CBO do cargo; nulo quando nao cadastrado."},"cargo_nivel":{"type":["string","null"],"description":"nivel_hierarquico do cargo casado; nulo quando o cargo nao foi casado pela tabela."},"departamento_id":{"type":["string","null"],"description":"departamentos.id quando casado pelo nome; nulo quando so existe o texto livre."},"departamento":{"type":"string","minLength":1,"description":"Nome do departamento. Cai no texto livre colaboradores.departamento, que e NOT NULL."},"chefe_id":{"type":["string","null"],"description":"supervisor_id do colaborador ou responsavel_id do departamento, nunca ele mesmo; nulo quando nao ha chefe."},"atualizado_em":{"type":"string","format":"date-time","description":"colaboradores.updated_at (coluna NOT NULL). No evento de remocao (DELETE) vem now()."},"motivo":{"type":"string","enum":["removido"],"description":"So existe quando o evento veio de um DELETE na tabela. Ausente no desligamento por status."},"campos_alterados":{"type":"array","items":{"type":"string","minLength":1},"description":"Chaves do recorte publico cujo valor mudou, em ordem alfabetica. So existe quando o evento veio de um UPDATE."},"telefone":{"type":["string","null"],"minLength":10,"description":"Telefone CORPORATIVO, so digitos, nunca o pessoal (dono, 15/12/2026: o DP e a fonte). Ausente ate o DP passar a mandar."}}}}},
  "coleta.realizada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/coleta.realizada/v1","title":"Coleta no fornecedor realizada; abre o recebimento no Estoki","description":"Evento 20 da matriz de integracoes. Dono: Loggi_Flow_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["loggi_coleta_id","supply_pedido_compra_id"],"properties":{"loggi_coleta_id":{"type":"string","minLength":1},"supply_pedido_compra_id":{"type":"string","minLength":1},"singu_fornecedor_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["coletado_em","itens"],"properties":{"coletado_em":{"type":"string","format":"date-time"},"volumes":{"type":"integer"},"itens":{"type":"array","minItems":1,"items":{"type":"object","required":["champions_item_id","quantidade","peso_kg"],"properties":{"champions_item_id":{"type":"string","minLength":1},"quantidade":{"type":"number","description":"quantidade do item nesta remessa/coleta"},"peso_kg":{"type":"number","description":"peso real em kg, fonte do rateio de frete por peso (RN de rateio)"}},"additionalProperties":true}},"compra_numero":{"type":"string","minLength":1,"description":"numero da compra (OC) como as pessoas falam, para o titulo da tarefa"}},"additionalProperties":true}}},
  "comissao.apurada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/comissao.apurada/v1","title":"Comissao de um pedido calculada, firmada ou estornada","description":"Evento 32 da matriz. Regras do dono (14 e 15/12/2026): nasce provisoria na formalizacao, firma 15 dias depois do pedido, e estornada no cancelamento ou devolucao total; paga pela folha. O DP so lanca situacao = firme. Um aviso por pessoa: closer e SDR nunca somados no mesmo. O percentual vem do DP. Valor de remuneracao: nao ecoar em log nem em tela de outra pessoa.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_comissao_id","champions_pedido_id","dp_colaborador_id"],"properties":{"champions_comissao_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1,"description":"quem recebe"}},"additionalProperties":false},"dados":{"type":"object","required":["papel","situacao","percentual","base_calculo","valor","apurada_em"],"properties":{"papel":{"type":"string","enum":["closer","sdr"]},"situacao":{"type":"string","enum":["provisoria","firme","estornada"]},"percentual":{"type":"number","minimum":0},"base_calculo":{"type":"number","minimum":0},"valor":{"type":"number","minimum":0,"description":"sempre positivo; estornada = valor a retirar"},"apurada_em":{"type":"string","format":"date-time"},"firme_em":{"type":"string","format":"date"},"primeira_compra":{"type":"boolean"},"pedido_numero":{"type":"string","minLength":1},"motivo_codigo":{"type":"string","minLength":1}},"additionalProperties":false}}},
  "comissao.percentual.definido@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/comissao.percentual.definido/v1","title":"Percentual de comissao que vale para um colaborador, com vigencia","description":"Fora da matriz (acrescimo de 26/12/2026). Dono: Departamento_Pessoal_V3, que resolve a ordem pessoa > cargo > padrao e manda o resultado pronto. Publicar quando uma regra nasce, encerra ou e cancelada, quando o padrao muda, na troca de cargo e na admissao; e uma vez por colaborador ativo na carga inicial. Vale o de definido_em mais novo, para vendas a partir de vigencia_inicio. Comissao ja aprovada ou paga nao muda. Remuneracao: nao ecoar em log nem em tela de outra pessoa.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_colaborador_id"],"properties":{"dp_colaborador_id":{"type":"string","minLength":1,"description":"colaboradores.id (DP V3) de quem recebe"},"dp_empresa_id":{"type":"string","minLength":1},"dp_comissao_regra_id":{"type":"string","minLength":1,"description":"a regra que venceu; ausente quando vale o padrao"}},"additionalProperties":false},"dados":{"type":"object","required":["percentual","vigencia_inicio","origem","definido_em"],"properties":{"percentual":{"type":"number","minimum":0,"description":"4 = 4%"},"vigencia_inicio":{"type":"string","format":"date"},"vigencia_fim":{"type":"string","format":"date","description":"ultimo dia, inclusive; ausente = sem fim"},"origem":{"type":"string","enum":["pessoa","cargo","padrao_empresa","padrao_sistema"]},"definido_em":{"type":"string","format":"date-time"}},"additionalProperties":false}}},
  "compra.coleta_autorizada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/compra.coleta_autorizada/v1","title":"Compra liberada para coleta no fornecedor","description":"Evento 18 da matriz de integracoes. Dono: Promo_Supply_V2. O comprador marcou a compra como liberada para coleta no fornecedor: o Loggi planeja a coleta e o Finance libera a parcela cujo gatilho e coleta liberada. So ids, datas, numeros e codigos: nenhum texto livre, dado pessoal ou preco.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id"],"properties":{"supply_pedido_compra_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"singu_fornecedor_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["autorizada_em"],"properties":{"autorizada_em":{"type":"string","format":"date-time"},"volumes":{"type":"integer","minimum":1},"peso_kg":{"type":"number","minimum":0},"tipo_coleta":{"type":"string","enum":["interna","externa"]},"disponivel_a_partir_de":{"type":"string","minLength":10,"format":"date","description":"primeiro dia em que o material pode ser coletado no fornecedor, em AAAA-MM-DD"},"compra_numero":{"type":"string","minLength":1,"description":"numero da compra (OC) como as pessoas falam, para o titulo da tarefa"}},"additionalProperties":false}}},
  "compra.emitida@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/compra.emitida/v1","title":"Ordem de compra emitida ao fornecedor, com previsao de chegada","description":"Evento 15 da matriz de integracoes. Dono: Promo_Supply_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id","champions_pedido_id","singu_fornecedor_id"],"properties":{"supply_pedido_compra_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"singu_fornecedor_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"finance_centro_custo_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["numero","valor_total","previsao_chegada"],"properties":{"numero":{"type":"string","minLength":1},"valor_total":{"type":"number"},"previsao_chegada":{"type":"string","format":"date-time"},"moeda":{"type":"string","minLength":1},"itens":{"type":"array","minItems":1,"items":{"type":"object","required":["champions_item_id","quantidade"],"properties":{"champions_item_id":{"type":"string","minLength":1},"quantidade":{"type":"number"},"valor_unitario":{"type":"number"}},"additionalProperties":true}}},"additionalProperties":true}}},
  "compra.emitida@2": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/compra.emitida/v2","title":"Ordem de compra emitida ao fornecedor, com previsao de chegada","description":"Evento 15 da matriz de integracoes. Dono: Promo_Supply_V2. v2 (13/12/2026, regra N2 do dono): uma ordem de compra pode juntar itens de varios pedidos do Champions. Por isso ids.champions_pedido_id deixa de ser obrigatorio (vai so quando a OC tem uma origem) e cada item passa a levar champions_pedido_id e champions_item_id obrigatorios; dados.itens passa a ser obrigatorio. sku e opcional: o Estoki so cria lote previsto do item que trouxer sku.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id","singu_fornecedor_id"],"properties":{"supply_pedido_compra_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"singu_fornecedor_id":{"type":"string","minLength":1},"finance_centro_custo_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["numero","valor_total","previsao_chegada","itens"],"properties":{"numero":{"type":"string","minLength":1},"valor_total":{"type":"number"},"previsao_chegada":{"type":"string","format":"date-time"},"moeda":{"type":"string","minLength":1},"itens":{"type":"array","minItems":1,"items":{"type":"object","required":["champions_pedido_id","champions_item_id","quantidade"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"sku":{"type":"string","minLength":1},"quantidade":{"type":"number"},"valor_unitario":{"type":"number"},"supply_pedido_item_id":{"type":"string","minLength":1}},"additionalProperties":true}}},"additionalProperties":true}}},
  "conta_pagar.criada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/conta_pagar.criada/v1","title":"O Finance abriu a conta a pagar da parcela (gancho da tarefa \"Pagar fornecedor\")","description":"Evento 46 da matriz (gatilho -> tarefa, DD-88). Dono: Promo_Finance_V2. Sai uma vez por parcela quando `pagamento.solicitado` do Supply vira conta a pagar. Conferido contra o produtor em producao: Promo_Finance_V2/supabase/migrations/20261214100100_recebe_pagamento_solicitado.sql:570-580 (publish) e :551-580 (tabela pagamento_solicitado_parcelas, que da a nulabilidade de cada campo).","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id"],"properties":{"supply_pedido_compra_id":{"type":"string","format":"uuid","description":"OC do Supply que pediu o pagamento; e por ele que o Supply reencontra a conta."}},"additionalProperties":false},"dados":{"type":"object","required":["conta_pagar_id","parcela","total_parcelas","gatilho","liberada","valor","credito_abatido","empresa_id","fornecedor_id","pendencias"],"properties":{"conta_pagar_id":{"type":"string","format":"uuid","description":"Linha de public.contas_pagar no Finance."},"parcela":{"type":"integer","minimum":1},"total_parcelas":{"type":"integer","minimum":1},"gatilho":{"type":"string","enum":["entrada","triagem_aprovada","recebimento_conferido","coleta_liberada"],"description":"O que destrava o pagamento desta parcela. Mesmo dominio do CHECK da coluna gatilho."},"liberada":{"type":"boolean","description":"true quando ja pode pagar (entrada, ou o evento do gatilho ja tinha chegado)."},"valor":{"type":"number","minimum":0,"description":"O que sobra a pagar depois do credito do fornecedor; 0 quando o credito quitou a parcela."},"credito_abatido":{"type":"number","minimum":0},"empresa_id":{"type":"string","format":"uuid","description":"Empresa pagadora no Finance, resolvida pelo CNPJ do evento."},"fornecedor_id":{"type":"string","format":"uuid","description":"Fornecedor no Finance; o produtor cadastra na hora quando o CNPJ ainda nao existe."},"pendencias":{"type":"array","items":{"type":"string","minLength":1},"description":"O que falta para pagar com seguranca (ex.: chave_pix_validada_ausente, banco_pagador_ausente). Lista vazia quando nao falta nada."},"prioridade":{"type":"string","enum":["urgente","diaria"],"description":"Ausente quando o pedido do Supply nao trouxe."},"solicitante_supply_id":{"type":"string","format":"uuid","description":"Usuario do Supply que pediu. Quem pede nao aprova. Ausente quando o pedido nao trouxe."}},"additionalProperties":true}}},
  "conta_pagar.liberada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/conta_pagar.liberada/v1","title":"O gatilho da parcela chegou e a conta a pagar foi liberada","description":"Evento 46 da matriz (gatilho -> tarefa, DD-88). Dono: Promo_Finance_V2. Sai uma vez por parcela que sai de 'aguardando_gatilho' para 'liberada'. Conferido contra o produtor em producao: Promo_Finance_V2/supabase/migrations/20261214100100_recebe_pagamento_solicitado.sql:258-265 (publish) e :551-580 (tabela pagamento_solicitado_parcelas, que da a nulabilidade de cada campo).","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id"],"properties":{"supply_pedido_compra_id":{"type":"string","format":"uuid","description":"OC do Supply que pediu o pagamento."}},"additionalProperties":false},"dados":{"type":"object","required":["conta_pagar_id","parcela","gatilho","empresa_id","fornecedor_id"],"properties":{"conta_pagar_id":{"type":"string","format":"uuid","description":"Linha de public.contas_pagar que perdeu a tag aguardando_<gatilho>."},"parcela":{"type":"integer","minimum":1},"gatilho":{"type":"string","enum":["entrada","triagem_aprovada","recebimento_conferido","coleta_liberada"],"description":"O gatilho que chegou. Mesmo dominio do CHECK da coluna gatilho."},"empresa_id":{"type":"string","format":"uuid"},"fornecedor_id":{"type":"string","format":"uuid"}},"additionalProperties":true}}},
  "contato.atualizado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/contato.atualizado/v1","title":"Singu mudou a identidade ou os canais de um contato (evento #3)","description":"Dono: Singu_V2 (tabela contacts, gatilho AFTER UPDATE). Sai so quando muda um campo da lista de identidade; leva o contato inteiro como ficou e campos_alterados. EXCLUSAO chega aqui: campos_alterados contem deleted_at e removido_em vem preenchido (nao existe contato.removido). Chave contato:<id>:atualizado:<version>:<epoch de updated_at>. DADO PESSOAL: leva nome e canais do contato (e-mail, telefone, WhatsApp, LinkedIn, Instagram); o consumidor guarda so o que usa e nunca em log. Nao leva CPF, nascimento, notas pessoais nem perfil comportamental. Conferido contra o produtor: Singu_V2/supabase/migrations/20261209190000_barramento_produtor_cadastro.sql — recorte em :127-151 e publicacao em :299-309. O produtor passa o recorte por jsonb_strip_nulls: campo nulo na tabela NAO vem no evento (chave ausente), por isso so e `required` o que o banco garante nao-nulo. `dados` fica aberto para o Singu acrescentar campo sem subir versao.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["singu_contato_id"],"additionalProperties":false,"properties":{"singu_contato_id":{"type":"string","minLength":1,"description":"contacts.id no Singu."},"singu_empresa_id":{"type":"string","minLength":1,"description":"contacts.company_id; ausente quando o contato nao tem empresa."}}},"dados":{"type":"object","required":["responsavel_id","versao_registro","campos_alterados"],"additionalProperties":true,"properties":{"nome_completo":{"type":"string","description":"contacts.full_name."},"primeiro_nome":{"type":"string","description":"contacts.first_name."},"ultimo_nome":{"type":"string","description":"contacts.last_name."},"apelido":{"type":"string","description":"contacts.apelido."},"nome_tratamento":{"type":"string","description":"contacts.nome_tratamento."},"cargo":{"type":"string","description":"contacts.role_title ou, na falta, contacts.cargo."},"departamento":{"type":"string","description":"contacts.departamento."},"email":{"type":"string","description":"contacts.email."},"telefone":{"type":"string","description":"contacts.phone."},"whatsapp":{"type":"string","description":"contacts.whatsapp."},"linkedin":{"type":"string","description":"contacts.linkedin."},"instagram":{"type":"string","description":"contacts.instagram."},"responsavel_id":{"type":"string","format":"uuid","description":"contacts.user_id: usuario do Singu (profiles.id) dono do contato; coluna NOT NULL, sempre presente. NAO e o colaboradores.id do DP."},"criado_em":{"type":"string","format":"date-time","description":"contacts.created_at."},"atualizado_em":{"type":"string","format":"date-time","description":"contacts.updated_at."},"removido_em":{"type":"string","format":"date-time","description":"contacts.deleted_at; presente so quando o contato foi apagado (soft delete)."},"versao_registro":{"type":"integer","minimum":0,"description":"contacts.version (NOT NULL, monotonica; sobe de 2 em 2): versao mais velha que chega depois nao desfaz a nova."},"campos_alterados":{"type":"array","minItems":1,"items":{"type":"string","minLength":1},"description":"Colunas da tabela do Singu (nome da COLUNA, nao da chave do payload) que mudaram, em ordem alfabetica. Na data deste contrato a lista de identidade e: company_id, full_name, first_name, last_name, apelido, cargo, role_title, departamento, email, phone, whatsapp, deleted_at."}}}}},
  "contato.criado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/contato.criado/v1","title":"Singu cadastrou um contato (evento #3)","description":"Dono: Singu_V2 (tabela contacts, gatilho AFTER INSERT z_eventos_cadastro_contacts). Sai uma vez por contato novo, com chave contato:<id>:criado. NAO sai para sincronismo do Bitrix (bitrix_contact_id preenchido), carga em massa (app.bulk_import_mode) nem linha que ja nasce apagada. DADO PESSOAL: leva nome e canais do contato (e-mail, telefone, WhatsApp, LinkedIn, Instagram); o consumidor guarda so o que usa e nunca em log. Nao leva CPF, nascimento, notas pessoais nem perfil comportamental. Conferido contra o produtor: Singu_V2/supabase/migrations/20261209190000_barramento_produtor_cadastro.sql — recorte em :127-151 (fn_evento_contato_dados) e publicacao em :278-287. O produtor passa o recorte por jsonb_strip_nulls: campo nulo na tabela NAO vem no evento (chave ausente), por isso so e `required` o que o banco garante nao-nulo. `dados` fica aberto para o Singu acrescentar campo sem subir versao.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["singu_contato_id"],"additionalProperties":false,"properties":{"singu_contato_id":{"type":"string","minLength":1,"description":"contacts.id no Singu."},"singu_empresa_id":{"type":"string","minLength":1,"description":"contacts.company_id; ausente quando o contato nao tem empresa."}}},"dados":{"type":"object","required":["responsavel_id","versao_registro"],"additionalProperties":true,"properties":{"nome_completo":{"type":"string","description":"contacts.full_name."},"primeiro_nome":{"type":"string","description":"contacts.first_name."},"ultimo_nome":{"type":"string","description":"contacts.last_name."},"apelido":{"type":"string","description":"contacts.apelido."},"nome_tratamento":{"type":"string","description":"contacts.nome_tratamento."},"cargo":{"type":"string","description":"contacts.role_title ou, na falta, contacts.cargo."},"departamento":{"type":"string","description":"contacts.departamento."},"email":{"type":"string","description":"contacts.email."},"telefone":{"type":"string","description":"contacts.phone."},"whatsapp":{"type":"string","description":"contacts.whatsapp."},"linkedin":{"type":"string","description":"contacts.linkedin."},"instagram":{"type":"string","description":"contacts.instagram."},"responsavel_id":{"type":"string","format":"uuid","description":"contacts.user_id: usuario do Singu (profiles.id) dono do contato; coluna NOT NULL, sempre presente. NAO e o colaboradores.id do DP."},"criado_em":{"type":"string","format":"date-time","description":"contacts.created_at."},"atualizado_em":{"type":"string","format":"date-time","description":"contacts.updated_at."},"removido_em":{"type":"string","format":"date-time","description":"contacts.deleted_at; presente so quando o contato foi apagado (soft delete)."},"versao_registro":{"type":"integer","minimum":0,"description":"contacts.version (NOT NULL, monotonica; sobe de 2 em 2): versao mais velha que chega depois nao desfaz a nova."}}}}},
  "conversa.aberta@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/conversa.aberta/v1","title":"O Zapp abriu uma conversa de WhatsApp pedida por outro sistema","description":"Fora da matriz (evento_matriz 0). Dono: Zapp_Web_V2. Espelho de ligacao.registrada para o canal WhatsApp: nasce quando a conversa que chegou pelo deep link (?view=inbox&telefone=&origem=&ref=) vira contato atendido no Zapp, e devolve ao sistema de origem que o contato foi procurado, para o historico ficar onde o usuario trabalha.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["zapp_contato_id"],"properties":{"zapp_contato_id":{"type":"string","format":"uuid","description":"linha de public.contacts no Zapp: e ela que agrupa a conversa (public.messages.contact_id)"},"origem_registro_id":{"type":"string","minLength":1,"description":"o `ref` do deep link: id do registro no sistema de origem (contato, O.S., pedido)"},"zapp_mensagem_id":{"type":"string","format":"uuid","description":"primeira mensagem enviada nessa abertura, quando houve"},"singu_contato_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["telefone","origem_sistema"],"properties":{"telefone":{"type":"string","minLength":8,"description":"numero da conversa, so digitos"},"origem_sistema":{"type":"string","enum":["singu","champions","supply","finance","dp","loggi","lalamove","estoki","hello","gifts"],"description":"mesma lista do whitelist do receptor do Zapp; `hello` no lugar de `zapp` porque aqui o Zapp e o dono, nao a origem"},"canal":{"type":"string","enum":["whatsapp"],"description":"public.messages.channel_type; hoje so whatsapp, o enum cresce com os canais novos"},"com_texto_pronto":{"type":"boolean","description":"true quando o deep link trouxe `texto` e a conversa abriu com a mensagem ja escrita"},"mensagem_enviada":{"type":"boolean","description":"true quando o operador chegou a enviar a primeira mensagem; false e so abertura de tela"},"nome":{"type":"string","minLength":1,"description":"nome que o deep link trouxe, usado quando o contato ainda nao existia no Zapp"},"agente":{"type":"string","minLength":1,"description":"quem abriu a conversa no Zapp"},"aberta_em":{"type":"string","format":"date-time"},"primeira_mensagem_em":{"type":"string","format":"date-time"}},"additionalProperties":true}}},
  "corrida.solicitada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/corrida.solicitada/v1","title":"A Logistica precisa de um motorista","description":"Evento 19 da matriz, ida. Coleta interna, entrega urbana ou devolucao. Ate R$ 150 a Logistica contrata sem aprovacao (dono, 15/12/2026): o teto vai em valor_maximo. Unico contrato com nome e telefone de contato, porque o aplicativo de corrida exige os dois por parada: guardar so na corrida, nunca em log.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["loggi_corrida_id"],"properties":{"loggi_corrida_id":{"type":"string","minLength":1,"description":"id do pedido de corrida no Loggi"},"champions_pedido_id":{"type":"string","minLength":1},"loggi_coleta_id":{"type":"string","minLength":1},"loggi_entrega_id":{"type":"string","minLength":1},"supply_pedido_compra_id":{"type":"string","minLength":1},"champions_devolucao_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["tipo","solicitada_em","paradas"],"properties":{"tipo":{"type":"string","enum":["coleta","entrega","devolucao","transferencia"]},"solicitada_em":{"type":"string","format":"date-time"},"paradas":{"type":"array","items":{"type":"object","required":["ordem","papel","local_nome","logradouro","numero","bairro","cidade","uf","cep"],"properties":{"ordem":{"type":"integer","minimum":1},"papel":{"type":"string","enum":["coleta","entrega"]},"local_nome":{"type":"string","minLength":1,"description":"nome da empresa ou unidade"},"contato_nome":{"type":"string","minLength":1,"description":"primeiro nome; o aplicativo de corrida exige alguem no local"},"contato_telefone":{"type":"string","minLength":10,"description":"do estabelecimento sempre que houver; so digitos"},"latitude":{"type":"number"},"longitude":{"type":"number"},"logradouro":{"type":"string","minLength":1},"numero":{"type":"string","minLength":1,"description":"'S/N' quando nao ha"},"complemento":{"type":"string","minLength":1},"bairro":{"type":"string","minLength":1},"cidade":{"type":"string","minLength":1},"uf":{"type":"string","minLength":2,"description":"sigla do estado"},"cep":{"type":"string","minLength":8,"description":"so digitos"},"municipio_ibge":{"type":"string","minLength":1}},"additionalProperties":false},"minItems":2,"description":"na ordem do trajeto; a primeira e a coleta"},"veiculo":{"type":"string","enum":["moto","carro","utilitario","van","caminhao"]},"volumes":{"type":"integer","minimum":1},"peso_kg":{"type":"number","minimum":0},"retirar_a_partir_de":{"type":"string","format":"date-time"},"concluir_ate":{"type":"string","format":"date-time"},"valor_maximo":{"type":"number","minimum":0,"description":"acima disso o Lalamove devolve sem contratar"},"valor_declarado":{"type":"number","minimum":0}},"additionalProperties":false}}},
  "corrida.status@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/corrida.status/v1","title":"A corrida andou","description":"Evento 19 da matriz, volta. Formato do produtor que ja existe no Lalamove (supabase/functions/_shared/corridaEventos.ts), com o que faltava: ids do Loggi, custo e placa para a portaria. Cancelada, recusada ou expirada = corrida devolvida: o Loggi pede de novo com outro loggi_corrida_id. pedido_id em ids vira champions_pedido_id na entrada.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["lalamove_corrida_id"],"properties":{"loggi_corrida_id":{"type":"string","minLength":1,"description":"id do pedido de corrida no Loggi"},"lalamove_corrida_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"loggi_coleta_id":{"type":"string","minLength":1},"loggi_entrega_id":{"type":"string","minLength":1},"supply_pedido_compra_id":{"type":"string","minLength":1},"champions_devolucao_id":{"type":"string","minLength":1},"lalamove_order_id":{"type":"string","minLength":1,"description":"numero da corrida no aplicativo"}},"additionalProperties":false},"dados":{"type":"object","required":["corrida_id","status","atualizado_em"],"properties":{"corrida_id":{"type":"string","minLength":1},"status":{"type":"string","enum":["ASSIGNING_DRIVER","ON_GOING","PICKED_UP","COMPLETED","CANCELED","CANCELLED","REJECTED","EXPIRED"],"description":"status do aplicativo, sem traduzir"},"atualizado_em":{"type":"string","format":"date-time"},"status_anterior":{"type":["string","null"],"minLength":1},"lalamove_id":{"type":["string","null"],"minLength":1},"motorista_id":{"type":["string","null"],"minLength":1},"motivo":{"type":["string","null"],"minLength":1},"pedido_origem_id":{"type":["string","null"],"minLength":1},"custo":{"type":"number","minimum":0,"description":"valor cobrado; presente a partir de COMPLETED"},"motorista_primeiro_nome":{"type":"string","minLength":1},"veiculo_placa":{"type":"string","minLength":1,"description":"para a portaria liberar a entrada"}},"additionalProperties":true}}},
  "credito.decidido@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/credito.decidido/v1","title":"O Financeiro aprovou ou reprovou o credito do pedido","description":"Evento 11 da matriz. Reprovado abre \"Negociar pagamento antecipado\" (regra 10, 4 horas uteis); aprovado abre \"Formalizar pedido\" (regra 11, mesmo dia util). Sinal e modo fiscal sao definidos aqui, caso a caso (dono, 14 e 15/12/2026). O parecer escrito fica no Finance.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id","champions_credito_id","finance_analise_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"champions_credito_id":{"type":"string","minLength":1,"description":"o de credito.solicitado"},"finance_analise_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1,"description":"vendedor do pedido, devolvido como veio"}},"additionalProperties":false},"dados":{"type":"object","required":["decisao","decidido_em"],"properties":{"decisao":{"type":"string","enum":["aprovado","reprovado"]},"decidido_em":{"type":"string","format":"date-time"},"pedido_numero":{"type":"string","minLength":1},"limite_aprovado":{"type":"number","minimum":0},"parcelas_max":{"type":"integer","minimum":1},"sinal_percentual":{"type":"number","minimum":0,"description":"0 a 100; 100 = antecipado"},"modo_fiscal":{"type":"string","minLength":1},"valido_ate":{"type":"string","format":"date"},"motivo_codigo":{"type":"string","minLength":1}},"additionalProperties":false}}},
  "credito.solicitado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/credito.solicitado/v1","title":"O pedido precisa da analise de credito antes de formalizar","description":"Evento 10 da matriz. Regra do dono (15/12/2026): todo pedido passa pelo credito antes da formalizacao. Hoje sai por porta propria (credito-solicitacao); este e o formato para trazer ao kit. Cada nova analise do mesmo pedido tem champions_credito_id novo. Regra 9: \"Analisar credito\", 2 horas uteis.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id","champions_credito_id","singu_empresa_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"champions_credito_id":{"type":"string","minLength":1,"description":"id desta solicitacao"},"singu_empresa_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1,"description":"vendedor"}},"additionalProperties":false},"dados":{"type":"object","required":["pedido_numero","valor_total","solicitado_em"],"properties":{"pedido_numero":{"type":"string","minLength":1},"valor_total":{"type":"number","minimum":0},"solicitado_em":{"type":"string","format":"date-time"},"cnpj":{"type":"string","minLength":14},"razao_social":{"type":"string","minLength":1},"primeira_compra":{"type":"boolean"},"condicao_pretendida":{"type":"string","minLength":1,"description":"ex.: 50% no pedido e saldo em 28 dias"}},"additionalProperties":false}}},
  "despacho.data_confirmada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/despacho.data_confirmada/v1","title":"A logistica confirmou ou ajustou a data-limite de despacho do pedido","description":"Fora da matriz (acrescimo da politica de prazo de entrega, 15/12/2026). Dono: Loggi_Flow_V2. Resposta ao despacho_limite_sugerido de pedido.prazo_iniciado. Sem chave de negocio: o fato se repete a cada ajuste. So ids, datas e codigos: nenhum texto livre.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"loggi_entrega_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["despacho_limite","ajustada","confirmado_em"],"properties":{"despacho_limite":{"type":"string","minLength":10,"format":"date","description":"ultimo dia de despacho confirmado pela logistica, em AAAA-MM-DD"},"ajustada":{"type":"boolean","description":"true quando a data difere da sugerida pelo Champions"},"confirmado_em":{"type":"string","format":"date-time"},"motivo_codigo":{"type":"string","minLength":1,"description":"codigo do motivo do ajuste (nunca texto livre); esperado quando ajustada=true"}},"additionalProperties":false}}},
  "devolucao.recebida@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/devolucao.recebida/v1","title":"A mercadoria devolvida chegou e foi conferida","description":"Par de devolucao.solicitada. O Champions decide o desfecho com o que voltou de verdade; o Supply reclama com o fornecedor o que e defeito de fabricacao. Volta em partes: um aviso por recebimento, completa = true no ultimo.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_devolucao_id","champions_pedido_id","estoki_recebimento_id"],"properties":{"champions_devolucao_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"estoki_recebimento_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["recebida_em","completa","itens"],"properties":{"recebida_em":{"type":"string","format":"date-time"},"completa":{"type":"boolean"},"itens":{"type":"array","items":{"type":"object","required":["champions_item_id","quantidade_recebida","condicao"],"properties":{"champions_item_id":{"type":"string","minLength":1},"quantidade_recebida":{"type":"number","minimum":0},"quantidade_aproveitavel":{"type":"number","minimum":0},"condicao":{"type":"string","enum":["boa","defeito_fabricacao","erro_gravacao","avaria"]}},"additionalProperties":false},"minItems":1}},"additionalProperties":false}}},
  "devolucao.solicitada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/devolucao.solicitada/v1","title":"O cliente vai devolver ou trocar","description":"Etapa P43 da jornada. O vendedor abre; o Loggi busca (coletar = true), o Estoki confere, o Supply aciona o fornecedor quando a culpa e dele e o Finance espera antes de cobrar.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_devolucao_id","champions_pedido_id"],"properties":{"champions_devolucao_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"finance_nf_id":{"type":"string","minLength":1},"loggi_entrega_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["pedido_numero","solicitada_em","total","motivo_codigo","itens"],"properties":{"pedido_numero":{"type":"string","minLength":1},"solicitada_em":{"type":"string","format":"date-time"},"total":{"type":"boolean","description":"true = o pedido inteiro; estorna a comissao"},"motivo_codigo":{"type":"string","enum":["defeito_fabricacao","erro_gravacao","item_errado","quantidade_errada","avaria_transporte","atraso","desistencia","outro"]},"desfecho_pedido":{"type":"string","enum":["reposicao","conserto","credito","reembolso"]},"coletar":{"type":"boolean"},"coleta":{"type":"object","required":["logradouro","numero","bairro","cidade","uf","cep"],"properties":{"logradouro":{"type":"string","minLength":1},"numero":{"type":"string","minLength":1,"description":"'S/N' quando nao ha"},"complemento":{"type":"string","minLength":1},"bairro":{"type":"string","minLength":1},"cidade":{"type":"string","minLength":1},"uf":{"type":"string","minLength":2,"description":"sigla do estado"},"cep":{"type":"string","minLength":8,"description":"so digitos"},"municipio_ibge":{"type":"string","minLength":1}},"additionalProperties":false,"description":"ausente = o endereco da entrega"},"itens":{"type":"array","items":{"type":"object","required":["champions_item_id","quantidade"],"properties":{"champions_item_id":{"type":"string","minLength":1},"quantidade":{"type":"number","minimum":0}},"additionalProperties":false},"minItems":1}},"additionalProperties":false}}},
  "empresa.atualizada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/empresa.atualizada/v1","title":"Singu mudou a identidade de uma empresa (evento #3)","description":"Dono: Singu_V2 (tabela companies, gatilho AFTER UPDATE). Sai so quando muda um campo da lista de identidade (enriquecimento da Receita, lead_score e busca nao publicam); leva a empresa inteira como ficou e campos_alterados. EXCLUSAO chega aqui: campos_alterados contem deleted_at e removida_em vem preenchido (nao existe empresa.removida). Chave empresa:<id>:atualizada:<version>:<epoch de updated_at>. Conferido contra o produtor: Singu_V2/supabase/migrations/20261209190000_barramento_produtor_cadastro.sql — recorte em :86-119 e publicacao em :217-224. Nao leva inteligencia interna (DISC/VAK, lead_score, notas). O produtor passa o recorte por jsonb_strip_nulls: campo nulo na tabela NAO vem no evento (chave ausente), por isso so e `required` o que o banco garante nao-nulo. `dados` fica aberto para o Singu acrescentar campo sem subir versao.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["singu_empresa_id"],"additionalProperties":false,"properties":{"singu_empresa_id":{"type":"string","minLength":1,"description":"companies.id no Singu."}}},"dados":{"type":"object","required":["nome_crm","versao_registro","campos_alterados"],"additionalProperties":true,"properties":{"cnpj":{"type":"string","description":"companies.cnpj so com digitos (o produtor tira a pontuacao); ausente quando vazio."},"cnpj_base":{"type":"string","description":"companies.cnpj_base (raiz do CNPJ)."},"razao_social":{"type":"string","description":"companies.razao_social."},"nome_fantasia":{"type":"string","description":"companies.nome_fantasia."},"nome_crm":{"type":"string","description":"companies.nome_crm; coluna NOT NULL, sempre presente."},"status":{"type":"string","enum":["ativo","inativo","suspenso"],"description":"companies.status; mesmo dominio do enum company_status."},"ramo_atividade":{"type":"string","description":"companies.ramo_atividade."},"grupo_economico":{"type":"string","description":"companies.grupo_economico (nome)."},"grupo_economico_id":{"type":"string","format":"uuid","description":"companies.grupo_economico_id."},"is_matriz":{"type":"boolean","description":"companies.is_matriz."},"matriz_id":{"type":"string","format":"uuid","description":"companies.matriz_id: companies.id da matriz."},"e_cliente":{"type":"boolean","description":"companies.is_customer."},"e_fornecedor":{"type":"boolean","description":"companies.is_supplier."},"e_transportadora":{"type":"boolean","description":"companies.is_carrier."},"website":{"type":"string","description":"companies.website."},"inscricao_estadual":{"type":"string","description":"companies.inscricao_estadual."},"inscricao_municipal":{"type":"string","description":"companies.inscricao_municipal."},"natureza_juridica":{"type":"string","description":"companies.natureza_juridica (Receita Federal)."},"porte_rf":{"type":"string","description":"companies.porte_rf (Receita Federal)."},"situacao_rf":{"type":"string","description":"companies.situacao_rf (Receita Federal)."},"regime_tributario":{"type":"string","description":"companies.regime_tributario."},"responsavel_id":{"type":"string","format":"uuid","description":"companies.user_id: usuario do Singu (profiles.id) que responde pela empresa; ausente quando a empresa esta sem responsavel. NAO e o colaboradores.id do DP."},"criada_em":{"type":"string","format":"date-time","description":"companies.created_at."},"atualizada_em":{"type":"string","format":"date-time","description":"companies.updated_at."},"removida_em":{"type":"string","format":"date-time","description":"companies.deleted_at; presente so quando a empresa foi apagada (soft delete)."},"versao_registro":{"type":"integer","minimum":0,"description":"companies.version (NOT NULL, monotonica): versao mais velha que chega depois nao desfaz a nova."},"campos_alterados":{"type":"array","minItems":1,"items":{"type":"string","minLength":1},"description":"Colunas da tabela do Singu (nome da COLUNA, nao da chave do payload) que mudaram, em ordem alfabetica. Na data deste contrato a lista de identidade e: cnpj, cnpj_base, razao_social, nome_fantasia, nome_crm, status, ramo_atividade, grupo_economico_id, is_customer, is_supplier, is_carrier, is_matriz, matriz_id, deleted_at."}}}}},
  "empresa.criada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/empresa.criada/v1","title":"Singu cadastrou uma empresa (evento #3)","description":"Dono: Singu_V2 (tabela companies, gatilho AFTER INSERT z_eventos_cadastro_companies). Sai uma vez por empresa nova, com chave empresa:<id>:criada. NAO sai para carga em massa (importacao_bitrix preenchida ou app.bulk_import_mode ligado) nem para linha que ja nasce apagada. Conferido contra o produtor: Singu_V2/supabase/migrations/20261209190000_barramento_produtor_cadastro.sql — recorte em :86-119 (fn_evento_empresa_dados) e publicacao em :199-205. Nao leva inteligencia interna (DISC/VAK, lead_score, notas). O produtor passa o recorte por jsonb_strip_nulls: campo nulo na tabela NAO vem no evento (chave ausente), por isso so e `required` o que o banco garante nao-nulo. `dados` fica aberto para o Singu acrescentar campo sem subir versao.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["singu_empresa_id"],"additionalProperties":false,"properties":{"singu_empresa_id":{"type":"string","minLength":1,"description":"companies.id no Singu."}}},"dados":{"type":"object","required":["nome_crm","versao_registro"],"additionalProperties":true,"properties":{"cnpj":{"type":"string","description":"companies.cnpj so com digitos (o produtor tira a pontuacao); ausente quando vazio."},"cnpj_base":{"type":"string","description":"companies.cnpj_base (raiz do CNPJ)."},"razao_social":{"type":"string","description":"companies.razao_social."},"nome_fantasia":{"type":"string","description":"companies.nome_fantasia."},"nome_crm":{"type":"string","description":"companies.nome_crm; coluna NOT NULL, sempre presente."},"status":{"type":"string","enum":["ativo","inativo","suspenso"],"description":"companies.status; mesmo dominio do enum company_status."},"ramo_atividade":{"type":"string","description":"companies.ramo_atividade."},"grupo_economico":{"type":"string","description":"companies.grupo_economico (nome)."},"grupo_economico_id":{"type":"string","format":"uuid","description":"companies.grupo_economico_id."},"is_matriz":{"type":"boolean","description":"companies.is_matriz."},"matriz_id":{"type":"string","format":"uuid","description":"companies.matriz_id: companies.id da matriz."},"e_cliente":{"type":"boolean","description":"companies.is_customer."},"e_fornecedor":{"type":"boolean","description":"companies.is_supplier."},"e_transportadora":{"type":"boolean","description":"companies.is_carrier."},"website":{"type":"string","description":"companies.website."},"inscricao_estadual":{"type":"string","description":"companies.inscricao_estadual."},"inscricao_municipal":{"type":"string","description":"companies.inscricao_municipal."},"natureza_juridica":{"type":"string","description":"companies.natureza_juridica (Receita Federal)."},"porte_rf":{"type":"string","description":"companies.porte_rf (Receita Federal)."},"situacao_rf":{"type":"string","description":"companies.situacao_rf (Receita Federal)."},"regime_tributario":{"type":"string","description":"companies.regime_tributario."},"responsavel_id":{"type":"string","format":"uuid","description":"companies.user_id: usuario do Singu (profiles.id) que responde pela empresa; ausente quando a empresa esta sem responsavel. NAO e o colaboradores.id do DP."},"criada_em":{"type":"string","format":"date-time","description":"companies.created_at."},"atualizada_em":{"type":"string","format":"date-time","description":"companies.updated_at."},"removida_em":{"type":"string","format":"date-time","description":"companies.deleted_at; presente so quando a empresa foi apagada (soft delete)."},"versao_registro":{"type":"integer","minimum":0,"description":"companies.version (NOT NULL, monotonica): versao mais velha que chega depois nao desfaz a nova."}}}}},
  "excecao_comercial.decidida@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/excecao_comercial.decidida/v1","title":"A alcada aprovou ou recusou a excecao a politica de frete ou de prazo","description":"Fora da matriz (acrescimo das politicas de frete e de prazo, 15/12/2026). Dono: Promo_Champions_V2.1. Resposta a excecao_comercial.solicitada, pelo mesmo gifts_excecao_id. So ids, valores e codigos: nenhum texto livre, nenhum valor de politica.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["gifts_orcamento_id","gifts_excecao_id","dp_colaborador_id"],"properties":{"gifts_orcamento_id":{"type":"string","minLength":1},"gifts_excecao_id":{"type":"string","minLength":1,"description":"o pedido de excecao no Gifts, vindo de excecao_comercial.solicitada"},"dp_colaborador_id":{"type":"string","minLength":1,"description":"colaboradores.id (DP V3) de quem decidiu"}},"additionalProperties":false},"dados":{"type":"object","required":["tipo","decisao","decidido_em"],"properties":{"tipo":{"type":"string","enum":["frete","prazo","desconto","pedido_minimo"],"description":"desconto acima da alcada do vendedor e orcamento abaixo do pedido minimo entraram na 0.23.0"},"decisao":{"type":"string","enum":["aprovada","recusada"]},"decidido_em":{"type":"string","format":"date-time"},"valor_aprovado":{"type":"number","description":"frete: valor em reais que a Promo absorve; prazo: dias uteis aprovados"},"motivo_codigo":{"type":"string","minLength":1,"description":"codigo do motivo da decisao (nunca texto livre)"},"percentual_aprovado":{"type":"number","minimum":0,"description":"percentual, quando tipo = desconto"},"orcamento_numero":{"type":"string","minLength":1}},"additionalProperties":false}}},
  "excecao_comercial.solicitada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/excecao_comercial.solicitada/v1","title":"O vendedor pediu excecao a politica de frete ou de prazo num orcamento","description":"Fora da matriz (acrescimo das politicas de frete e de prazo, 15/12/2026). Dono: Promo_Gifts_V4. O Champions leva o pedido a alcada e responde em excecao_comercial.decidida. So ids, valores e codigos: nenhum texto livre, nenhum valor de politica.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["gifts_orcamento_id","gifts_excecao_id","dp_colaborador_id"],"properties":{"gifts_orcamento_id":{"type":"string","minLength":1},"gifts_excecao_id":{"type":"string","minLength":1,"description":"o pedido de excecao no Gifts; o mesmo id volta em excecao_comercial.decidida"},"dp_colaborador_id":{"type":"string","minLength":1,"description":"colaboradores.id (DP V3) de quem solicitou"}},"additionalProperties":false},"dados":{"type":"object","required":["tipo","solicitado_em"],"properties":{"tipo":{"type":"string","enum":["frete","prazo","desconto","pedido_minimo"],"description":"desconto acima da alcada do vendedor e orcamento abaixo do pedido minimo entraram na 0.23.0"},"solicitado_em":{"type":"string","format":"date-time"},"valor_solicitado":{"type":"number","description":"frete: valor em reais que a Promo absorveria; prazo: dias uteis pedidos"},"motivo_codigo":{"type":"string","minLength":1,"description":"codigo do motivo do pedido (nunca texto livre)"},"percentual_solicitado":{"type":"number","minimum":0,"description":"percentual, quando tipo = desconto"},"orcamento_numero":{"type":"string","minLength":1}},"additionalProperties":false}}},
  "ferias.alterada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/ferias.alterada/v1","title":"O colaborador teve o periodo ou a situacao das ferias alterado","description":"Dono: Departamento_Pessoal_V3 (gatilho em ferias, 20261220180000). Vale o periodo novo. Hoje o DP manda por aqui tambem a entrada em ferias (status em_gozo). dados traz tambem o recorte de colaborador.atualizado, com status SENDO o das ferias: nunca aplicar este status ao cadastro da pessoa. motivo e texto livre do RH: nao mostrar nem guardar fora do DP.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_ferias_id","dp_colaborador_id"],"properties":{"dp_ferias_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1},"dp_empresa_id":{"type":"string","minLength":1},"dp_periodo_aquisitivo_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["ferias_id","colaborador_id","data_inicio","data_fim","ocorrido_em"],"properties":{"ferias_id":{"type":"string","format":"uuid"},"colaborador_id":{"type":"string","format":"uuid"},"data_inicio":{"type":"string","format":"date"},"data_fim":{"type":"string","format":"date"},"dias_gozo":{"type":"integer","minimum":0},"status":{"type":"string","enum":["solicitada","em_analise","pendente_aprovacao","aprovada","rejeitada","cancelada","agendada","em_gozo","em_andamento","concluida","vencida"],"description":"situacao das FERIAS, nao da pessoa"},"cancelado":{"type":"boolean"},"ocorrido_em":{"type":"string","format":"date-time","description":"ordena dois avisos das mesmas ferias"}},"additionalProperties":true}}},
  "ferias.aprovada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/ferias.aprovada/v1","title":"O colaborador teve as ferias aprovadas","description":"Dono: Departamento_Pessoal_V3 (gatilho em ferias, 20261220180000). A partir daqui o kit guarda o periodo: dentro dele a pessoa nao recebe tarefa nova. dados traz tambem o recorte de colaborador.atualizado, com status SENDO o das ferias: nunca aplicar este status ao cadastro da pessoa. motivo e texto livre do RH: nao mostrar nem guardar fora do DP.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_ferias_id","dp_colaborador_id"],"properties":{"dp_ferias_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1},"dp_empresa_id":{"type":"string","minLength":1},"dp_periodo_aquisitivo_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["ferias_id","colaborador_id","data_inicio","data_fim","ocorrido_em"],"properties":{"ferias_id":{"type":"string","format":"uuid"},"colaborador_id":{"type":"string","format":"uuid"},"data_inicio":{"type":"string","format":"date"},"data_fim":{"type":"string","format":"date"},"dias_gozo":{"type":"integer","minimum":0},"status":{"type":"string","enum":["solicitada","em_analise","pendente_aprovacao","aprovada","rejeitada","cancelada","agendada","em_gozo","em_andamento","concluida","vencida"],"description":"situacao das FERIAS, nao da pessoa"},"cancelado":{"type":"boolean"},"ocorrido_em":{"type":"string","format":"date-time","description":"ordena dois avisos das mesmas ferias"}},"additionalProperties":true}}},
  "ferias.cancelada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/ferias.cancelada/v1","title":"O colaborador teve as ferias canceladas","description":"Dono: Departamento_Pessoal_V3 (gatilho em ferias, 20261220180000). O periodo deixa de valer. dados traz tambem o recorte de colaborador.atualizado, com status SENDO o das ferias: nunca aplicar este status ao cadastro da pessoa. motivo e texto livre do RH: nao mostrar nem guardar fora do DP.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_ferias_id","dp_colaborador_id"],"properties":{"dp_ferias_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1},"dp_empresa_id":{"type":"string","minLength":1},"dp_periodo_aquisitivo_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["ferias_id","colaborador_id","data_inicio","data_fim","ocorrido_em"],"properties":{"ferias_id":{"type":"string","format":"uuid"},"colaborador_id":{"type":"string","format":"uuid"},"data_inicio":{"type":"string","format":"date"},"data_fim":{"type":"string","format":"date"},"dias_gozo":{"type":"integer","minimum":0},"status":{"type":"string","enum":["solicitada","em_analise","pendente_aprovacao","aprovada","rejeitada","cancelada","agendada","em_gozo","em_andamento","concluida","vencida"],"description":"situacao das FERIAS, nao da pessoa"},"cancelado":{"type":"boolean"},"ocorrido_em":{"type":"string","format":"date-time","description":"ordena dois avisos das mesmas ferias"}},"additionalProperties":true}}},
  "ferias.concluida@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/ferias.concluida/v1","title":"O colaborador voltou das ferias","description":"Dono: Departamento_Pessoal_V3 (gatilho em ferias, 20261220180000). Volta a receber tarefa, mesmo antes da data final. dados traz tambem o recorte de colaborador.atualizado, com status SENDO o das ferias: nunca aplicar este status ao cadastro da pessoa. motivo e texto livre do RH: nao mostrar nem guardar fora do DP.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_ferias_id","dp_colaborador_id"],"properties":{"dp_ferias_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1},"dp_empresa_id":{"type":"string","minLength":1},"dp_periodo_aquisitivo_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["ferias_id","colaborador_id","data_inicio","data_fim","ocorrido_em"],"properties":{"ferias_id":{"type":"string","format":"uuid"},"colaborador_id":{"type":"string","format":"uuid"},"data_inicio":{"type":"string","format":"date"},"data_fim":{"type":"string","format":"date"},"dias_gozo":{"type":"integer","minimum":0},"status":{"type":"string","enum":["solicitada","em_analise","pendente_aprovacao","aprovada","rejeitada","cancelada","agendada","em_gozo","em_andamento","concluida","vencida"],"description":"situacao das FERIAS, nao da pessoa"},"cancelado":{"type":"boolean"},"ocorrido_em":{"type":"string","format":"date-time","description":"ordena dois avisos das mesmas ferias"}},"additionalProperties":true}}},
  "ferias.iniciada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/ferias.iniciada/v1","title":"O colaborador entrou em ferias","description":"Dono: Departamento_Pessoal_V3 (gatilho em ferias, 20261220180000). Nao recebe tarefa nova ate a volta. dados traz tambem o recorte de colaborador.atualizado, com status SENDO o das ferias: nunca aplicar este status ao cadastro da pessoa. motivo e texto livre do RH: nao mostrar nem guardar fora do DP.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_ferias_id","dp_colaborador_id"],"properties":{"dp_ferias_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1},"dp_empresa_id":{"type":"string","minLength":1},"dp_periodo_aquisitivo_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["ferias_id","colaborador_id","data_inicio","data_fim","ocorrido_em"],"properties":{"ferias_id":{"type":"string","format":"uuid"},"colaborador_id":{"type":"string","format":"uuid"},"data_inicio":{"type":"string","format":"date"},"data_fim":{"type":"string","format":"date"},"dias_gozo":{"type":"integer","minimum":0},"status":{"type":"string","enum":["solicitada","em_analise","pendente_aprovacao","aprovada","rejeitada","cancelada","agendada","em_gozo","em_andamento","concluida","vencida"],"description":"situacao das FERIAS, nao da pessoa"},"cancelado":{"type":"boolean"},"ocorrido_em":{"type":"string","format":"date-time","description":"ordena dois avisos das mesmas ferias"}},"additionalProperties":true}}},
  "ferias.solicitada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/ferias.solicitada/v1","title":"O colaborador pediu ferias","description":"Dono: Departamento_Pessoal_V3 (gatilho em ferias, 20261220180000). Ainda nao vale: o kit nao muda a disponibilidade. dados traz tambem o recorte de colaborador.atualizado, com status SENDO o das ferias: nunca aplicar este status ao cadastro da pessoa. motivo e texto livre do RH: nao mostrar nem guardar fora do DP.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["dp_ferias_id","dp_colaborador_id"],"properties":{"dp_ferias_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1},"dp_empresa_id":{"type":"string","minLength":1},"dp_periodo_aquisitivo_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["ferias_id","colaborador_id","data_inicio","data_fim","ocorrido_em"],"properties":{"ferias_id":{"type":"string","format":"uuid"},"colaborador_id":{"type":"string","format":"uuid"},"data_inicio":{"type":"string","format":"date"},"data_fim":{"type":"string","format":"date"},"dias_gozo":{"type":"integer","minimum":0},"status":{"type":"string","enum":["solicitada","em_analise","pendente_aprovacao","aprovada","rejeitada","cancelada","agendada","em_gozo","em_andamento","concluida","vencida"],"description":"situacao das FERIAS, nao da pessoa"},"cancelado":{"type":"boolean"},"ocorrido_em":{"type":"string","format":"date-time","description":"ordena dois avisos das mesmas ferias"}},"additionalProperties":true}}},
  "fornecedor.chave_pix.bloqueada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/fornecedor.chave_pix.bloqueada/v1","title":"Singu bloqueou a chave PIX do fornecedor (pagamento tem de parar)","description":"Dono: Singu_V2. Sai uma vez por chave, com chave de negocio chave_pix:<id>:bloqueada; bloqueio e final (a chave nao volta). Gancho de negocio: quem consome para pagamento pendente nessa chave. Uma chave pode ser bloqueada sem nunca ter sido validada, por isso titular_documento, liberada_em e os campos de gravacao podem vir nulos aqui — ao contrario do evento de validacao. Conferido contra o produtor em producao: Singu_V2/supabase/migrations/20261207015300_chave_pix_fornecedor.sql — payload em :206-236, ids em :237, chave de negocio em :238, e os dois tipos disparados em :276 e :278. A nulabilidade de cada campo vem dos CHECK da mesma migration (:69-107). LIMITE CONHECIDO: na data deste contrato o Singu NAO tem despachante do outbox, logo o evento e gravado e nao sai do Singu.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["singu_fornecedor_id","singu_chave_pix_id"],"additionalProperties":false,"properties":{"singu_fornecedor_id":{"type":"string","minLength":1,"description":"companies.id no Singu (coluna NOT NULL)."},"singu_chave_pix_id":{"type":"string","minLength":1,"description":"pix_accounts.id no Singu."}}},"dados":{"type":"object","required":["cnpj","pix_tipo","tipo_chave","chave_pix","status","cadastrada_em","bloqueada_em","motivo_bloqueio"],"additionalProperties":true,"properties":{"cnpj":{"type":"string","description":"CNPJ do fornecedor (companies.cnpj) so com digitos; string vazia quando a empresa nao tem CNPJ gravado."},"titular_documento":{"type":["string","null"],"description":"CNPJ do titular da chave, 14 digitos (CHECK na coluna). Garantido nao-nulo quando status='validada'."},"pix_tipo":{"type":"string","enum":["cnpj","cpf","email","telefone","aleatoria"],"description":"Tipo da chave como o Singu guarda; coluna NOT NULL com CHECK."},"tipo_chave":{"type":"string","enum":["CNPJ","CPF","EMAIL","PHONE","EVP"],"description":"O mesmo tipo no vocabulario do banco/Financeiro. Derivado de pix_tipo, que e NOT NULL, por isso nunca nulo."},"chave_pix":{"type":"string","minLength":1,"description":"A chave PIX em si (coluna NOT NULL). Dado sensivel: quem consome guarda com o mesmo cuidado do cadastro bancario."},"favorecido":{"type":["string","null"],"description":"pix_favorecido — nome de quem recebe; coluna nullable."},"status":{"type":"string","enum":["cadastrada","em_validacao","validada","bloqueada"],"description":"pix_accounts.status; coluna NOT NULL com CHECK."},"cadastrada_em":{"type":"string","format":"date-time","description":"created_at (NOT NULL)."},"cadastrada_por":{"type":["string","null"],"description":"created_by; nulo quando o cadastro nao veio de um usuario autenticado."},"liberada_em":{"type":["string","null"],"description":"Cadastro + 24 h: antes disso a chave nao pode ser validada. Garantido nao-nulo quando status='validada'."},"video_validacao_ref":{"type":["string","null"],"description":"gravacao_url, ou o caminho no bucket privado quando nao ha URL. Garantido nao-nulo quando status='validada' (CHECK da coluna)."},"gravacao_url":{"type":["string","null"],"description":"Link da videochamada gravada; comeca com https:// (CHECK)."},"gravacao_arquivo":{"type":["string","null"],"description":"Caminho no bucket privado fornecedor-gravacoes-pix."},"gravacao_plataforma":{"type":["string","null"],"enum":["google_meet","whatsapp_video","outro"],"description":"Onde a validacao foi gravada. Garantido nao-nulo quando status e 'em_validacao' ou 'validada' (CHECK)."},"gravacao_realizada_em":{"type":["string","null"],"description":"Quando a videochamada aconteceu. Garantido nao-nulo quando status='validada'."},"gravacao_registrada_por":{"type":["string","null"],"description":"Quem de Compras registrou a gravacao. Garantido nao-nulo quando status='validada'."},"validada_por":{"type":["string","null"],"description":"Quem do Financeiro validou. Nunca e a mesma pessoa que cadastrou nem a que registrou a gravacao (CHECK)."},"validada_em":{"type":["string","null"],"description":"Quando o Financeiro validou."},"bloqueada_por":{"type":["string","null"],"description":"Quem bloqueou; o CHECK de bloqueio nao exige esta coluna, por isso pode vir nula."},"bloqueada_em":{"type":["string","null"],"description":"Quando a chave foi bloqueada."},"motivo_bloqueio":{"type":["string","null"],"description":"Por que foi bloqueada; pelo menos 5 caracteres quando status='bloqueada' (CHECK)."}}}}},
  "fornecedor.chave_pix.validada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/fornecedor.chave_pix.validada/v1","title":"Singu validou a chave PIX do fornecedor (libera o pagamento no Financeiro)","description":"Dono: Singu_V2 (tabela pix_accounts, gatilho AFTER no status). Sai uma vez por chave, com chave de negocio chave_pix:<id>:validada. Gancho de negocio: enquanto este evento nao chega, conta_pagar.criada do Finance sai com a pendencia chave_pix_validada_ausente. Pelos CHECK da tabela, quando este evento sai a chave tem titular, 24 h cumpridas, gravacao da validacao e validador diferente de quem cadastrou e de quem gravou. Conferido contra o produtor em producao: Singu_V2/supabase/migrations/20261207015300_chave_pix_fornecedor.sql — payload em :206-236, ids em :237, chave de negocio em :238, e os dois tipos disparados em :276 e :278. A nulabilidade de cada campo vem dos CHECK da mesma migration (:69-107). LIMITE CONHECIDO: na data deste contrato o Singu NAO tem despachante do outbox, logo o evento e gravado e nao sai do Singu.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["singu_fornecedor_id","singu_chave_pix_id"],"additionalProperties":false,"properties":{"singu_fornecedor_id":{"type":"string","minLength":1,"description":"companies.id no Singu (coluna NOT NULL)."},"singu_chave_pix_id":{"type":"string","minLength":1,"description":"pix_accounts.id no Singu."}}},"dados":{"type":"object","required":["cnpj","titular_documento","pix_tipo","tipo_chave","chave_pix","status","cadastrada_em","liberada_em","video_validacao_ref","gravacao_plataforma","gravacao_realizada_em","gravacao_registrada_por","validada_por","validada_em"],"additionalProperties":true,"properties":{"cnpj":{"type":"string","description":"CNPJ do fornecedor (companies.cnpj) so com digitos; string vazia quando a empresa nao tem CNPJ gravado."},"titular_documento":{"type":["string","null"],"description":"CNPJ do titular da chave, 14 digitos (CHECK na coluna). Garantido nao-nulo quando status='validada'."},"pix_tipo":{"type":"string","enum":["cnpj","cpf","email","telefone","aleatoria"],"description":"Tipo da chave como o Singu guarda; coluna NOT NULL com CHECK."},"tipo_chave":{"type":"string","enum":["CNPJ","CPF","EMAIL","PHONE","EVP"],"description":"O mesmo tipo no vocabulario do banco/Financeiro. Derivado de pix_tipo, que e NOT NULL, por isso nunca nulo."},"chave_pix":{"type":"string","minLength":1,"description":"A chave PIX em si (coluna NOT NULL). Dado sensivel: quem consome guarda com o mesmo cuidado do cadastro bancario."},"favorecido":{"type":["string","null"],"description":"pix_favorecido — nome de quem recebe; coluna nullable."},"status":{"type":"string","enum":["cadastrada","em_validacao","validada","bloqueada"],"description":"pix_accounts.status; coluna NOT NULL com CHECK."},"cadastrada_em":{"type":"string","format":"date-time","description":"created_at (NOT NULL)."},"cadastrada_por":{"type":["string","null"],"description":"created_by; nulo quando o cadastro nao veio de um usuario autenticado."},"liberada_em":{"type":["string","null"],"description":"Cadastro + 24 h: antes disso a chave nao pode ser validada. Garantido nao-nulo quando status='validada'."},"video_validacao_ref":{"type":["string","null"],"description":"gravacao_url, ou o caminho no bucket privado quando nao ha URL. Garantido nao-nulo quando status='validada' (CHECK da coluna)."},"gravacao_url":{"type":["string","null"],"description":"Link da videochamada gravada; comeca com https:// (CHECK)."},"gravacao_arquivo":{"type":["string","null"],"description":"Caminho no bucket privado fornecedor-gravacoes-pix."},"gravacao_plataforma":{"type":["string","null"],"enum":["google_meet","whatsapp_video","outro"],"description":"Onde a validacao foi gravada. Garantido nao-nulo quando status e 'em_validacao' ou 'validada' (CHECK)."},"gravacao_realizada_em":{"type":["string","null"],"description":"Quando a videochamada aconteceu. Garantido nao-nulo quando status='validada'."},"gravacao_registrada_por":{"type":["string","null"],"description":"Quem de Compras registrou a gravacao. Garantido nao-nulo quando status='validada'."},"validada_por":{"type":["string","null"],"description":"Quem do Financeiro validou. Nunca e a mesma pessoa que cadastrou nem a que registrou a gravacao (CHECK)."},"validada_em":{"type":["string","null"],"description":"Quando o Financeiro validou."},"bloqueada_por":{"type":["string","null"],"description":"Quem bloqueou; o CHECK de bloqueio nao exige esta coluna, por isso pode vir nula."},"bloqueada_em":{"type":["string","null"],"description":"Quando a chave foi bloqueada."},"motivo_bloqueio":{"type":["string","null"],"description":"Por que foi bloqueada; pelo menos 5 caracteres quando status='bloqueada' (CHECK)."}}}}},
  "frete_final.apurado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/frete_final.apurado/v1","title":"Frete final do pedido apurado com o peso real: estimado no orcamento x real","description":"Fora da matriz (acrescimo da politica de frete ao cliente, 14/12/2026). Dono: Loggi_Flow_V2. O Loggi recota com o peso real do romaneio e avisa o Champions e o Financeiro (Promo_Finance_V2, decisao do dono em 15/12/2026: o Financeiro recebe o frete que a empresa assumiu em cada pedido); a diferenca fica registrada por pedido.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"loggi_entrega_id":{"type":"string","minLength":1},"singu_endereco_id":{"type":"string","minLength":1,"description":"destino da apuracao quando o pedido tem mais de um destino"},"gifts_orcamento_id":{"type":"string","minLength":1,"description":"orcamento de onde veio o frete estimado"},"singu_transportadora_id":{"type":"string","minLength":1,"description":"transportadora do frete real, no cadastro do Singu; corrida urbana sem transportadora cadastrada fica sem o campo"}},"additionalProperties":false},"dados":{"type":"object","required":["frete_estimado","frete_real","diferenca","apurado_em"],"properties":{"frete_estimado":{"type":"number","minimum":0,"description":"custo de frete estimado no orcamento, em reais"},"frete_real":{"type":"number","minimum":0,"description":"custo de frete recotado com peso e volumes reais do romaneio, em reais"},"diferenca":{"type":"number","description":"frete_real - frete_estimado; negativa quando o real saiu menor"},"apurado_em":{"type":"string","format":"date-time"},"frete_cobrado":{"type":"number","minimum":0,"description":"parte do frete cobrada do cliente no orcamento, em reais (espelha orcamento.enviado.dados.frete.cobrado)"},"frete_assumido_previsto":{"type":"number","minimum":0,"description":"parte do frete que a Promo ja tinha assumido no orcamento, em reais (espelha orcamento.enviado.dados.frete.assumido)"},"frete_assumido_final":{"type":"number","minimum":0,"description":"parte do frete que a Promo assume de fato, em reais: frete_real - frete_cobrado, com piso zero"}},"additionalProperties":true}}},
  "gravacao.concluida@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/gravacao.concluida/v1","title":"Gravacao do item concluida no Fast","description":"Evento 24 da matriz de integracoes. Dono: Fast_Gravacoes_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["fast_ordem_id","champions_pedido_id","champions_item_id"],"properties":{"fast_ordem_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"design_os_id":{"type":"string","minLength":1},"gifts_tecnica_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["concluido_em","quantidade"],"properties":{"concluido_em":{"type":"string","format":"date-time"},"quantidade":{"type":"number"},"refugo":{"type":"number"},"pedido_numero":{"type":"string","minLength":1,"description":"numero do pedido como as pessoas falam, para o titulo da tarefa"},"item_nome":{"type":"string","minLength":1,"description":"nome do item, para o titulo da tarefa"}},"additionalProperties":true}}},
  "interacao.registrada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/interacao.registrada/v1","title":"Uma conversa com o cliente ou fornecedor aconteceu: entra no historico do Singu","description":"Eventos 35 e 37 da matriz. Regra do dono (06/12/2026): toda mensagem, ligacao, e-mail e SMS vira interacao no Singu, para sempre. Ligacao telefonica do Hello segue em ligacao.registrada, que o Singu ja grava: nao publique as duas. O texto da conversa fica no sistema de origem; aqui vai o resumo e o id para abrir. telefone e email so quando singu_contato_id nao e conhecido.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["interacao_origem_id"],"properties":{"interacao_origem_id":{"type":"string","minLength":1,"description":"id da mensagem, da ligacao ou do e-mail no sistema de origem"},"conversa_origem_id":{"type":"string","minLength":1},"singu_contato_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1,"description":"quem da Promo conversou"},"gifts_orcamento_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"supply_pedido_compra_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["origem_sistema","canal","direcao","ocorrida_em"],"properties":{"origem_sistema":{"type":"string","enum":["zapp","fuxico","hello"]},"canal":{"type":"string","enum":["whatsapp","whatsapp_ligacao","email","sms"]},"direcao":{"type":"string","enum":["recebida","enviada"]},"ocorrida_em":{"type":"string","format":"date-time"},"automatica":{"type":"boolean","description":"true = robo ou cadencia"},"assunto":{"type":"string","minLength":1,"description":"assunto do e-mail"},"resumo":{"type":"string","minLength":1,"description":"uma ou duas frases para o historico; sem telefone, documento nem dado de saude"},"duracao_segundos":{"type":"integer","minimum":0},"com_anexo":{"type":"boolean"},"telefone":{"type":"string","minLength":10,"description":"so sem singu_contato_id"},"email":{"type":"string","minLength":5,"description":"so sem singu_contato_id"}},"additionalProperties":false}}},
  "kit.rota.teste@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/kit.rota.teste/v1","title":"Teste de rota do barramento (não é fato de negócio)","description":"Dono: promo-tarefas (kit; publicado por qualquer sistema da malha). Sai de eventos_rota_testar() para provar que a rota até um destino entrega: percorre outbox, despachante assinado, POST e recebedor como um fato real. O recebedor grava na caixa de entrada já como processado e não aciona nenhum tratador. Sem dado de negócio nem dado pessoal. Chave rota:{destino}:{rota_teste_id}: cada teste é um aviso novo.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["rota_teste_id"],"additionalProperties":false,"properties":{"rota_teste_id":{"type":"string","description":"Identificador do teste (o mesmo evento_id do aviso).","format":"uuid"}}},"dados":{"type":"object","required":["destino"],"additionalProperties":false,"properties":{"destino":{"type":"string","description":"evento_destinos.nome, no sistema que envia, do destino testado.","minLength":1}}}}},
  "layout.entregue@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/layout.entregue/v1","title":"O layout ficou pronto","description":"Regra 6. aguardando_revisao: a coordenacao de criacao revisa em 2 horas uteis. revisado: o vendedor confere e envia ao cliente em 4 horas uteis. Ajuste pedido volta como ciclo novo.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["layout_id"],"properties":{"layout_id":{"type":"string","minLength":1,"description":"id do pedido de layout em quem pediu"},"gifts_orcamento_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"gifts_produto_id":{"type":"string","minLength":1},"design_layout_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1,"description":"vendedor"}},"additionalProperties":false},"dados":{"type":"object","required":["situacao","entregue_em","ciclo"],"properties":{"situacao":{"type":"string","enum":["aguardando_revisao","revisado"]},"entregue_em":{"type":"string","format":"date-time"},"ciclo":{"type":"integer","minimum":1},"produto_nome":{"type":"string","minLength":1},"orcamento_numero":{"type":"string","minLength":1},"mockup_url":{"type":"string","minLength":1}},"additionalProperties":false}}},
  "layout.solicitado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/layout.solicitado/v1","title":"O vendedor pediu um layout","description":"Evento 5 da matriz. Um aviso por produto. Regra 5: \"Criar layout\", 8 horas uteis, coordenacao de criacao distribui.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["layout_id"],"properties":{"layout_id":{"type":"string","minLength":1,"description":"id do pedido de layout em quem pediu"},"gifts_orcamento_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"gifts_produto_id":{"type":"string","minLength":1},"design_layout_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1,"description":"vendedor"}},"additionalProperties":false},"dados":{"type":"object","required":["solicitado_em","produto_nome"],"properties":{"solicitado_em":{"type":"string","format":"date-time"},"produto_nome":{"type":"string","minLength":1},"orcamento_numero":{"type":"string","minLength":1},"quantidade":{"type":"number","minimum":0},"prioridade":{"type":"string","enum":["normal","prioridade","urgente"]},"personalizacoes":{"type":"array","items":{"type":"object","required":["tecnica","local"],"properties":{"gifts_tecnica_id":{"type":"string","minLength":1},"gifts_area_id":{"type":"string","minLength":1,"description":"local da gravacao no produto"},"tecnica":{"type":"string","minLength":1},"local":{"type":"string","minLength":1},"cores":{"type":"integer","minimum":1,"description":"numero de cores"},"quantidade":{"type":"number","minimum":0,"description":"pecas com esta gravacao"}},"additionalProperties":false},"minItems":1},"instrucoes":{"type":"string","minLength":1,"description":"o que o cliente quer na arte; sem dado de pessoa"}},"additionalProperties":false}}},
  "lead.atribuido@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/lead.atribuido/v1","title":"O lead ganhou um vendedor","description":"Regra 4 do manual: abre \"Primeiro contato\" para o vendedor (1 hora util) e fecha \"Distribuir lead\" (regra 3). A carteira do Singu vence: sem dono la, vale o rodizio ou a escolha do coordenador.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["singu_lead_id","dp_colaborador_id"],"properties":{"singu_lead_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1,"description":"vendedor que recebeu"},"singu_contato_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["atribuicao_id","atribuido_em","criterio"],"properties":{"atribuicao_id":{"type":"string","minLength":1,"description":"id desta atribuicao; trocar de vendedor e outra atribuicao"},"atribuido_em":{"type":"string","format":"date-time"},"criterio":{"type":"string","enum":["carteira","rodizio","coordenador"]},"empresa_nome":{"type":"string","minLength":1}},"additionalProperties":false}}},
  "lead.captado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/lead.captado/v1","title":"Alguem novo procurou a Promo (ou foi captado) e o Singu ainda nao sabe quem e","description":"Evento 1 da matriz, primeira metade: a porta de entrada avisa o Singu, que confere se a pessoa ja existe e publica lead.criado. Substitui o uso indevido de contato.criado fora do Singu (DD-03: o cadastro e do Singu). Dado pessoal so o necessario para reconhecer a pessoa: mande telefone, e-mail OU cnpj (pelo menos um; sem nenhum o Singu recusa com motivo). Conversa, transcricao e documento de pessoa fisica nunca vao aqui.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["lead_captado_id"],"properties":{"lead_captado_id":{"type":"string","minLength":1,"description":"id do registro na porta de entrada (conversa, ligacao, formulario)"},"singu_contato_id":{"type":"string","minLength":1,"description":"quando a porta ja sabe quem e"},"singu_empresa_id":{"type":"string","minLength":1},"zapp_conversa_id":{"type":"string","minLength":1},"hello_call_session_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["captado_em","origem_sistema","canal"],"properties":{"captado_em":{"type":"string","format":"date-time"},"origem_sistema":{"type":"string","enum":["zapp","hello","site","site_premium","fuxico","lux"]},"canal":{"type":"string","enum":["whatsapp","telefone","email","formulario","rede_social","indicacao"]},"nome":{"type":"string","minLength":1,"description":"nome de quem procurou"},"empresa":{"type":"string","minLength":1},"cnpj":{"type":"string","minLength":14},"telefone":{"type":"string","minLength":10,"description":"so digitos, com DDD"},"email":{"type":"string","minLength":5},"cidade":{"type":"string","minLength":1},"uf":{"type":"string","minLength":2},"campanha":{"type":"string","minLength":1,"description":"codigo da campanha ou pagina"},"aceita_contato":{"type":"boolean","description":"a pessoa autorizou receber mensagem; ausente = nao perguntado"}},"additionalProperties":false}}},
  "lead.criado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/lead.criado/v1","title":"O Singu reconheceu ou cadastrou o interessado: ha um lead para distribuir","description":"Evento 1 da matriz. So ids e codigos: nome e telefone ficam no Singu, o Champions le pelo singu_contato_id. Dispara a tarefa \"Distribuir lead\" (regra 3, 1 hora util).","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["singu_lead_id","singu_contato_id"],"properties":{"singu_lead_id":{"type":"string","minLength":1},"singu_contato_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"lead_captado_id":{"type":"string","minLength":1,"description":"o da porta de entrada, para casar com lead.captado"},"dp_colaborador_id":{"type":"string","minLength":1,"description":"vendedor, quando a carteira do Singu ja diz de quem e o cliente"}},"additionalProperties":false},"dados":{"type":"object","required":["criado_em","origem_sistema","canal"],"properties":{"criado_em":{"type":"string","format":"date-time"},"origem_sistema":{"type":"string","enum":["zapp","hello","site","site_premium","fuxico","lux"]},"canal":{"type":"string","enum":["whatsapp","telefone","email","formulario","rede_social","indicacao"]},"cliente_novo":{"type":"boolean","description":"false = empresa que ja comprou"},"empresa_nome":{"type":"string","minLength":1,"description":"nome da empresa, para o titulo da tarefa"},"campanha":{"type":"string","minLength":1}},"additionalProperties":false}}},
  "ligacao.registrada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/ligacao.registrada/v1","title":"O Hello encerrou uma ligacao","description":"Fora da matriz (evento_matriz 0). Dono: Hello_V3. Nasce no fim de toda ligacao: feita ou recebida, atendida ou perdida. O Singu guarda no historico do contato (DD-45); o sistema que pediu a ligacao por deep link (/calls?tel=&origem=&ref=) recebe o que aconteceu com o registro dele.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["hello_call_session_id"],"properties":{"hello_call_session_id":{"type":"string","format":"uuid","description":"linha de public.call_sessions no Hello"},"origem_registro_id":{"type":"string","minLength":1,"description":"o `ref` do deep link: id do registro no sistema de origem (contato, O.S., pedido)"},"singu_contato_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"hello_contact_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["telefone","origem_sistema","status"],"properties":{"telefone":{"type":"string","minLength":8,"description":"numero discado, so digitos"},"origem_sistema":{"type":"string","enum":["singu","champions","supply","finance","dp","loggi","lalamove","estoki","zapp","gifts","hello"],"description":"quem pediu a ligacao: a lista ORIGENS do receptor do Hello, ou `hello` quando a ligacao foi discada ou recebida direto no Hello"},"status":{"type":"string","enum":["completed","missed","abandoned"],"description":"desfecho gravado em call_sessions.status"},"direcao":{"type":"string","enum":["inbound","outbound"]},"duracao_segundos":{"type":"integer","minimum":0},"agente":{"type":"string","minLength":1,"description":"nome de quem atendeu no Hello"},"iniciada_em":{"type":"string","format":"date-time"},"encerrada_em":{"type":"string","format":"date-time"}},"additionalProperties":true}}},
  "manuseio.concluido@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/manuseio.concluido/v1","title":"Manuseio/embalagem concluido; remessa pronta para expedicao","description":"Evento 25 da matriz de integracoes. Dono: Fast_Gravacoes_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["fast_ordem_id","champions_pedido_id","champions_item_id"],"properties":{"fast_ordem_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"design_os_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["concluido_em","quantidade"],"properties":{"concluido_em":{"type":"string","format":"date-time"},"quantidade":{"type":"number"},"volumes":{"type":"integer"},"pedido_numero":{"type":"string","minLength":1,"description":"numero do pedido como as pessoas falam, para o titulo da tarefa"},"item_nome":{"type":"string","minLength":1,"description":"nome do item, para o titulo da tarefa"}},"additionalProperties":true}}},
  "mensagem.status@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/mensagem.status/v1","title":"O que aconteceu com uma mensagem enviada por e-mail, SMS ou WhatsApp","description":"Eventos 34 e 37 da matriz (email.aberto e email.clicado do manual sao situacao aberta e clicada). Um contrato para os tres canais: a cadencia e quem pediu o envio tratam todos igual. origem_registro_id devolve o id de quem pediu. descadastro = a pessoa respondeu PARE ou clicou em sair: o Singu grava e publica singu.consentimento.alterado. canal_alternativo = o envio falhou neste canal e saiu por outro. Sem texto, telefone nem e-mail.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["mensagem_id"],"properties":{"mensagem_id":{"type":"string","minLength":1,"description":"id da mensagem em quem enviou"},"origem_registro_id":{"type":"string","minLength":1,"description":"id do pedido de envio (toque da cadencia, comprovante, coleta)"},"singu_contato_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"gifts_orcamento_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"champions_cadencia_id":{"type":"string","minLength":1},"supply_pedido_compra_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["canal","situacao","ocorrida_em","origem_sistema"],"properties":{"canal":{"type":"string","enum":["whatsapp","sms","email"]},"situacao":{"type":"string","enum":["enviada","entregue","aberta","clicada","respondida","falhou","descadastro"]},"ocorrida_em":{"type":"string","format":"date-time"},"origem_sistema":{"type":"string","enum":["champions","gifts","supply","finance","loggi","lalamove","design","singu","dp","estoki","zapp","fuxico"],"description":"quem pediu o envio"},"motivo_codigo":{"type":"string","enum":["destino_invalido","caixa_cheia","bloqueado","sem_consentimento","canal_desligado","erro_do_provedor"],"description":"so com situacao falhou"},"canal_alternativo":{"type":"string","enum":["whatsapp","sms","email"]},"tentativa":{"type":"integer","minimum":1}},"additionalProperties":false}}},
  "nf.autorizada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/nf.autorizada/v1","title":"NF autorizada pela SEFAZ: libera expedicao e despacho","description":"Evento 26 da matriz de integracoes. Dono: Promo_Finance_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["finance_nf_id","champions_pedido_id","finance_empresa_id"],"properties":{"finance_nf_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"finance_empresa_id":{"type":"string","minLength":1},"finance_titulo_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["numero","chave","autorizada_em","valor_total"],"properties":{"numero":{"type":"string","minLength":1},"serie":{"type":"string","minLength":1},"chave":{"type":"string","minLength":1,"description":"chave de 44 digitos"},"autorizada_em":{"type":"string","format":"date-time"},"valor_total":{"type":"number"},"danfe_url":{"type":"string","minLength":1},"modo_fiscal":{"type":"string","minLength":1},"despacho_limite":{"type":"string","format":"date","description":"data-limite de despacho do pedido, quando o Finance ja a recebeu; vira o prazo das tarefas de despacho e transporte (regra 29)"},"pedido_numero":{"type":"string","minLength":1},"remessa_id":{"type":"string","minLength":1,"description":"a de pedido.completo; sem ela a tarefa de faturar daquela remessa nao fecha sozinha"}},"additionalProperties":true}}},
  "ocorrencia.aberta@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/ocorrencia.aberta/v1","title":"Divergencia no recebimento: retem o saldo do fornecedor (RN-34)","description":"Evento 22 da matriz de integracoes. Dono: Estoki_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id","champions_item_id"],"properties":{"supply_pedido_compra_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"singu_fornecedor_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["ocorrencia_id","quantidade_divergente","motivo"],"properties":{"ocorrencia_id":{"type":"string","minLength":1,"description":"id da ocorrencia no Estoki"},"quantidade_divergente":{"type":"number"},"motivo":{"type":"string","minLength":1},"aberta_em":{"type":"string","format":"date-time"},"compra_numero":{"type":"string","minLength":1,"description":"numero da compra (OC) como as pessoas falam, para o titulo da tarefa"}},"additionalProperties":true}}},
  "ocorrencia.resolvida@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/ocorrencia.resolvida/v1","title":"Ocorrencia de fornecedor encerrada pelo Compras","description":"Par de ocorrencia.aberta (evento 22). Dono: Promo_Supply_V2. O Compras encerrou a ocorrencia; o Finance tira a retencao do saldo do fornecedor so quando nao restar ocorrencia aberta na compra, e o Estoki fecha a dele. Com desfecho 'abatimento' ou 'conserto_cobrado', valor_abatimento vem preenchido e o saldo nao sai cheio: sem o valor, o consumidor mantem a retencao e abre tarefa. So ids, datas, numeros e codigos: nenhum texto livre nem dado pessoal.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id"],"properties":{"supply_pedido_compra_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"singu_fornecedor_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["ocorrencia_id","resolvida_em","desfecho"],"properties":{"ocorrencia_id":{"type":"string","minLength":1,"description":"o mesmo dados.ocorrencia_id de ocorrencia.aberta (id da ocorrencia no Estoki)"},"resolvida_em":{"type":"string","format":"date-time"},"desfecho":{"type":"string","enum":["reposicao","abatimento","conserto_cobrado","devolucao","aceito_sem_ajuste"]},"valor_abatimento":{"type":"number","minimum":0}},"additionalProperties":false}}},
  "orcamento.criado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/orcamento.criado/v1","title":"Orcamento montado no Gifts chega ao Champions com itens","description":"Evento 4 da matriz de integracoes. Dono: Promo_Gifts_V4.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["gifts_orcamento_id","singu_empresa_id"],"properties":{"gifts_orcamento_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"singu_contato_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["numero","validade","itens"],"properties":{"numero":{"type":"string","minLength":1,"description":"ORC-..."},"validade":{"type":"string","format":"date-time","description":"fim da validade do orcamento"},"valor_total":{"type":"number"},"itens":{"type":"array","minItems":1,"items":{"type":"object","required":["gifts_produto_id","quantidade"],"properties":{"gifts_produto_id":{"type":"string","minLength":1},"gifts_variante_id":{"type":"string","minLength":1},"gifts_tecnica_id":{"type":"string","minLength":1},"gifts_area_id":{"type":"string","minLength":1},"quantidade":{"type":"number"},"valor_unitario":{"type":"number"}},"additionalProperties":true}}},"additionalProperties":true}}},
  "orcamento.enviado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/orcamento.enviado/v1","title":"Orcamento enviado ao cliente pelo Gifts (WhatsApp, e-mail ou os dois) e espelhado no Champions","description":"Evento 7 da matriz. Dono: Promo_Gifts_V4 (decisao do dono em 14/12/2026: o envio e feito no Gifts; o Champions espelha para follow-up, cadencia e conversao em venda; o Singu registra no historico).","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["gifts_orcamento_id","singu_empresa_id"],"properties":{"gifts_orcamento_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"singu_contato_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1},"champions_cadencia_id":{"type":"string","minLength":1,"description":"cadencia de follow-up escolhida pelo vendedor entre as pre-configuradas no Champions (decisao do dono, 14/12/2026); ausente = Champions aplica a padrao e abre tarefa para o vendedor escolher"}},"additionalProperties":false},"dados":{"type":"object","required":["numero","canais","enviado_em"],"properties":{"numero":{"type":"string","minLength":1,"description":"ORC-..."},"canais":{"type":"array","minItems":1,"items":{"type":"string","enum":["whatsapp","email"]},"description":"regra do dono (14/12/2026): orcamento sai por WhatsApp, e-mail ou os dois"},"enviado_em":{"type":"string","format":"date-time"},"validade":{"type":"string","format":"date-time"},"valor_total":{"type":"number"},"frete":{"type":"object","description":"frete do orcamento conforme a politica de frete ao cliente (15/12/2026), em reais; opcional","properties":{"estimado":{"type":"number","minimum":0,"description":"custo de frete estimado no orcamento"},"cobrado":{"type":"number","minimum":0,"description":"parte do frete cobrada do cliente"},"assumido":{"type":"number","minimum":0,"description":"parte do frete que a Promo absorve"},"champions_frete_avaliacao_id":{"type":"string","minLength":1,"description":"registro da politica de frete aplicada, no Champions"}},"additionalProperties":false},"prazo":{"type":"object","description":"prazo de entrega prometido no orcamento conforme a politica de prazo (15/12/2026), em dias uteis; opcional","properties":{"dias_uteis_min":{"type":"integer","minimum":0},"dias_uteis_max":{"type":"integer","minimum":0},"champions_prazo_avaliacao_id":{"type":"string","minLength":1,"description":"registro da politica de prazo aplicada, no Champions"}},"additionalProperties":false}},"additionalProperties":true}}},
  "os.aberta@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/os.aberta/v1","title":"Item do pedido abre a O.S. de arte no Design","description":"Evento 12 da matriz de integracoes. Dono: Promo_Champions_V2.1.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id","champions_item_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"design_os_id":{"type":"string","minLength":1},"gifts_produto_id":{"type":"string","minLength":1},"gifts_area_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["prazo"],"properties":{"prazo":{"type":"string","format":"date-time","description":"prazo da arte"},"observacoes":{"type":"string","minLength":1},"tecnica":{"type":"string","minLength":1},"pedido_numero":{"type":"string","minLength":1,"description":"numero do pedido como as pessoas falam, para o titulo da tarefa"},"item_nome":{"type":"string","minLength":1,"description":"nome do item, para o titulo da tarefa"}},"additionalProperties":true}}},
  "os.fechada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/os.fechada/v1","title":"Arte aprovada fecha a O.S. e libera a producao","description":"Evento 13 da matriz de integracoes. Dono: Promo_Design_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["design_os_id","champions_pedido_id","champions_item_id"],"properties":{"design_os_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"gifts_area_id":{"type":"string","minLength":1},"fast_ordem_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["arte_url","mockup_url","cores"],"properties":{"arte_url":{"type":"string","minLength":1,"description":"arquivo no armazenamento do dono; nunca o arquivo dentro do evento"},"mockup_url":{"type":"string","minLength":1},"cores":{"type":"array","minItems":1,"items":{"type":"string","minLength":1}},"pedido_numero":{"type":"string","minLength":1},"aprovado_em":{"type":"string","format":"date-time"},"execucao":{"type":"string","enum":["interna","externa"],"description":"interna = gravada no Fast; externa = fabricado ou gravadora, enviada pelo Supply. Ausente em produtor anterior a 0.23.0"}},"additionalProperties":true}}},
  "pagamento.efetuado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pagamento.efetuado/v1","title":"Parcela do fornecedor paga: o Supply para de cobrar e a compra anda","description":"Evento 16 da matriz de integracoes. Dono: Promo_Finance_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id"],"properties":{"supply_pedido_compra_id":{"type":"string","minLength":1},"singu_fornecedor_id":{"type":"string","minLength":1},"finance_titulo_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["parcela_numero","pagamento_id","valor","comprovante"],"properties":{"parcela_numero":{"type":"integer"},"pagamento_id":{"type":"string","minLength":1,"description":"id do pagamento no Finance"},"valor":{"type":"number"},"comprovante":{"type":"string","minLength":1,"description":"link do comprovante no armazenamento do Finance"},"pago_em":{"type":"string","format":"date-time"},"chave_pix_id":{"type":"string","minLength":1,"description":"qual chave validada do Singu foi usada (DD-43)"},"compra_numero":{"type":"string","minLength":1,"description":"numero da compra (OC) como as pessoas falam, para o titulo da tarefa"}},"additionalProperties":true}}},
  "pagamento.estornado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pagamento.estornado/v1","title":"Um pagamento a fornecedor voltou","description":"Par de pagamento.efetuado: o comprovante daquele pagamento_id deixou de valer e o Supply nao pode mais mostra-lo como pago. Pagar de novo e outro pagamento.efetuado, com pagamento_id novo.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id"],"properties":{"supply_pedido_compra_id":{"type":"string","minLength":1},"singu_fornecedor_id":{"type":"string","minLength":1},"finance_titulo_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["pagamento_id","parcela_numero","valor","estornado_em"],"properties":{"pagamento_id":{"type":"string","minLength":1,"description":"o mesmo de pagamento.efetuado"},"parcela_numero":{"type":"integer","minimum":1},"valor":{"type":"number","minimum":0},"estornado_em":{"type":"string","format":"date-time"},"motivo_codigo":{"type":"string","minLength":1}},"additionalProperties":false}}},
  "pagamento.solicitado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pagamento.solicitado/v1","title":"Compras pede o pagamento do fornecedor ao Finance (o Supply pede, o Finance paga)","description":"Evento 16 da matriz de integracoes. Dono: Promo_Supply_V2. Conferido contra o produtor em producao: Promo_Supply_V2/supabase/migrations/20261207010000_supply_pede_pagamento_ao_finance.sql:323-363.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id"],"properties":{"supply_pedido_compra_id":{"type":"string","format":"uuid"},"singu_fornecedor_id":{"type":"string","minLength":1},"finance_empresa_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["compra","favorecido","empresa_pagadora","prioridade","solicitante_id","parcelas"],"properties":{"compra":{"type":"object","required":["id","numero","valor_total","moeda"],"properties":{"id":{"type":"string","format":"uuid"},"numero":{"type":"string","minLength":1},"valor_total":{"type":"number"},"moeda":{"type":"string","minLength":1}},"additionalProperties":true},"favorecido":{"type":"object","required":["tipo","fornecedor_id"],"properties":{"tipo":{"type":"string","enum":["fornecedor"]},"fornecedor_id":{"type":"string","format":"uuid"},"cnpj":{"type":"string","minLength":1},"razao_social":{"type":"string","minLength":1}},"additionalProperties":true,"description":"Por referencia ao cadastro: chave PIX e conta saem do cadastro validado do Singu, nunca deste evento (A10/DD-43)."},"empresa_pagadora":{"type":"object","required":["tenant_id"],"properties":{"tenant_id":{"type":"string","format":"uuid"},"cnpj":{"type":"string","minLength":1},"razao_social":{"type":"string","minLength":1},"empresa_codigo":{"type":"string","minLength":1}},"additionalProperties":true},"prioridade":{"type":"string","enum":["urgente","diaria"]},"solicitante_id":{"type":"string","format":"uuid","description":"Quem pede nao aprova: o Finance recusa a aprovacao deste usuario."},"parcelas":{"type":"array","minItems":1,"items":{"type":"object","required":["parcela","idempotency_key","pagamento_id","numero","percentual","valor","gatilho","vencimento"],"properties":{"parcela":{"type":"integer","minimum":1},"idempotency_key":{"type":"string","minLength":1,"description":"<pedido_id>:<parcela>; e a trava contra pagar a mesma parcela 2x"},"pagamento_id":{"type":"string","format":"uuid","description":"id da linha de pagamentos no Supply"},"numero":{"type":"string","minLength":1},"percentual":{"type":"number"},"valor":{"type":"number"},"gatilho":{"type":"string","enum":["entrada","triagem_aprovada","recebimento_conferido","coleta_liberada"]},"vencimento":{"type":"string","minLength":1,"description":"data (AAAA-MM-DD); o produtor preenche quando o pedido nao traz"}},"additionalProperties":true}},"banco_pagador":{"type":"string","minLength":1},"centro_custo":{"type":"object","additionalProperties":true},"forma_pagamento":{"type":"string","minLength":1}},"additionalProperties":true}}},
  "pedido.alterado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pedido.alterado/v1","title":"Pedido alterado depois de comecar: quem ja gastou precisa saber o que fazer com o sinal","description":"Evento 33 da matriz de integracoes. Dono: Promo_Champions_V2.1.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id","champions_item_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"design_os_id":{"type":"string","minLength":1},"supply_pedido_compra_id":{"type":"string","minLength":1},"fast_ordem_id":{"type":"string","minLength":1},"loggi_coleta_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["fase_em_que_cancelou","motivo","custo_incorrido","destino_do_sinal"],"properties":{"fase_em_que_cancelou":{"type":"string","minLength":1,"description":"arte, compra, gravacao, expedicao, transporte"},"motivo":{"type":"string","minLength":1},"custo_incorrido":{"type":"number","description":"quanto ja foi gasto; 0 quando nada foi gasto, nunca ausente"},"destino_do_sinal":{"type":"string","enum":["devolver","retido","credito_cliente","abater_em_outro_pedido"]},"alterado_para":{"type":"object","additionalProperties":true,"properties":{"quantidade":{"type":"number"},"prazo":{"type":"string","format":"date-time"}}}},"additionalProperties":true}}},
  "pedido.cancelado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pedido.cancelado/v1","title":"Pedido cancelado depois de comecar: quem ja gastou precisa saber o que fazer com o sinal","description":"Evento 33 da matriz de integracoes. Dono: Promo_Champions_V2.1.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id","champions_item_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"design_os_id":{"type":"string","minLength":1},"supply_pedido_compra_id":{"type":"string","minLength":1},"fast_ordem_id":{"type":"string","minLength":1},"loggi_coleta_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["fase_em_que_cancelou","motivo","custo_incorrido","destino_do_sinal"],"properties":{"fase_em_que_cancelou":{"type":"string","minLength":1,"description":"arte, compra, gravacao, expedicao, transporte"},"motivo":{"type":"string","minLength":1},"custo_incorrido":{"type":"number","description":"quanto ja foi gasto; 0 quando nada foi gasto, nunca ausente"},"destino_do_sinal":{"type":"string","enum":["devolver","retido","credito_cliente","abater_em_outro_pedido"]},"alterado_para":{"type":"object","additionalProperties":true,"properties":{"quantidade":{"type":"number"},"prazo":{"type":"string","format":"date-time"}}}},"additionalProperties":true}}},
  "pedido.completo@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pedido.completo/v1","title":"Tudo separado e conferido: pronto para faturar e expedir","description":"Regra 28: abre \"Faturar e emitir NF\" no Finance (mesmo dia util), que fecha com nf.autorizada. Sem nota a expedicao nao sai. Envio parcial autorizado: um aviso por remessa.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"estoki_expedicao_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["remessa_id","completo_em","entrega_total","itens"],"properties":{"remessa_id":{"type":"string","minLength":1,"description":"'1' no envio unico"},"completo_em":{"type":"string","format":"date-time"},"entrega_total":{"type":"boolean","description":"false = envio parcial autorizado"},"pedido_numero":{"type":"string","minLength":1},"volumes":{"type":"integer","minimum":0},"peso_total_kg":{"type":"number","minimum":0},"itens":{"type":"array","items":{"type":"object","required":["champions_item_id","quantidade"],"properties":{"champions_item_id":{"type":"string","minLength":1},"quantidade":{"type":"number","minimum":0}},"additionalProperties":false},"minItems":1}},"additionalProperties":false}}},
  "pedido.criado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pedido.criado/v1","title":"Pedido formalizado no Champions por item, com valor e prazo","description":"Evento 9 da matriz de integracoes. Dono: Promo_Champions_V2.1.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id","champions_item_id","singu_empresa_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"gifts_orcamento_id":{"type":"string","minLength":1},"singu_contato_id":{"type":"string","minLength":1},"singu_endereco_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["numero","valor_total","prazo_dias","item"],"properties":{"numero":{"type":"string","minLength":1},"valor_total":{"type":"number","description":"valor do pedido; sem ele o Supply trava na triagem (V2-OP-11)"},"valor_liquido":{"type":"number"},"prazo_dias":{"type":"integer","description":"prazo acordado em dias"},"cnpj":{"type":"string","minLength":1},"empresa":{"type":"string","minLength":1},"solicitante_email":{"type":"string","minLength":1},"item":{"type":"object","required":["gifts_produto_id","quantidade"],"additionalProperties":true,"properties":{"gifts_produto_id":{"type":"string","minLength":1},"gifts_variante_id":{"type":"string","minLength":1},"gifts_tecnica_id":{"type":"string","minLength":1},"quantidade":{"type":"number"},"valor_unitario":{"type":"number"},"gifts_item_id":{"type":"string","minLength":1,"description":"id do item vendido no Gifts (linha do orcamento); com gifts_variante_id (cor/variante) diz o que foi vendido sem texto livre"},"personalizacoes":{"type":"array","description":"pares tecnica x area de gravacao x quantidade do item, um objeto por gravacao (em vez de texto livre 'A + B'); cada objeto traz os tres campos (nao estao em `required` porque a trava de compatibilidade nao aceita obrigatorio novo na v1); ausente = item sem personalizacao ou produtor antigo, que segue mandando gifts_tecnica_id","items":{"type":"object","additionalProperties":true,"properties":{"gifts_tecnica_id":{"type":"string","minLength":1},"gifts_area_id":{"type":"string","minLength":1,"description":"area de gravacao do produto no Gifts (o local), por id — sem texto livre"},"quantidade":{"type":"number","description":"pecas que recebem esta tecnica neste local"}}}}}}},"additionalProperties":true}}},
  "pedido.dados_incompletos@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pedido.dados_incompletos/v1","title":"Falta dado para formalizar o pedido","description":"Regra 12: abre \"Completar dados de faturamento e entrega\" (4 horas uteis). Diz por que pedido.formalizado@2 ainda nao saiu, em vez de o pedido parar calado. Fecha com pedido.formalizado.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1,"description":"vendedor"},"gifts_orcamento_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["pedido_numero","verificado_em","faltas"],"properties":{"pedido_numero":{"type":"string","minLength":1},"verificado_em":{"type":"string","format":"date-time"},"faltas":{"type":"array","items":{"type":"string","enum":["cnpj","inscricao_estadual","endereco_entrega","endereco_cobranca","contato","vendedor","prazo","item_sem_produto","modo_fiscal","prova_do_aceite"]},"minItems":1}},"additionalProperties":false}}},
  "pedido.decisao_solicitada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pedido.decisao_solicitada/v1","title":"O pedido esta esperando uma decisao: os setores seguram","description":"Alteracao, cancelamento ou envio parcial de pedido ja formalizado espera decisao. suspende = true: cada setor segura compra, gravacao e expedicao daquele pedido ate chegar pedido.decisao_tomada com o mesmo champions_decisao_id. Alteracao exige quatro aprovacoes internas e o novo aceite do cliente (dono, 15/12/2026), 4 horas uteis cada. Cancelamento depois da compra espera a direcao.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id","champions_decisao_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"champions_decisao_id":{"type":"string","minLength":1,"description":"id do pedido de decisao; o mesmo nos dois avisos"},"champions_item_id":{"type":"string","minLength":1,"description":"quando vale para um item so"},"supply_pedido_compra_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1,"description":"quem pediu"}},"additionalProperties":false},"dados":{"type":"object","required":["pedido_numero","assunto","solicitada_em","suspende"],"properties":{"pedido_numero":{"type":"string","minLength":1},"assunto":{"type":"string","enum":["alteracao","cancelamento","envio_parcial"]},"solicitada_em":{"type":"string","format":"date-time"},"suspende":{"type":"boolean"},"decidir_ate":{"type":"string","format":"date-time"},"motivo_codigo":{"type":"string","minLength":1},"aprovadores":{"type":"array","items":{"type":"string","enum":["comercial","compras","financeiro","arte_final","cliente","direcao"]},"minItems":1},"valor_anterior":{"type":"number","minimum":0},"valor_novo":{"type":"number","minimum":0}},"additionalProperties":false}}},
  "pedido.decisao_tomada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pedido.decisao_tomada/v1","title":"A decisao sobre o pedido saiu: os setores retomam ou param","description":"Par de pedido.decisao_solicitada. recusada ou desistida: retomar como estava. aprovada: o que muda chega em seguida por pedido.alterado ou pedido.cancelado; ate la, continuar segurando. Pode chegar antes da solicitada: guarde as duas por champions_decisao_id. Envio parcial aprovado traz em itens o que a Logistica pode despachar; sem a lista, nao despachar.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id","champions_decisao_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"champions_decisao_id":{"type":"string","minLength":1,"description":"id do pedido de decisao; o mesmo nos dois avisos"},"champions_item_id":{"type":"string","minLength":1,"description":"quando vale para um item so"},"supply_pedido_compra_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1,"description":"quem pediu"}},"additionalProperties":false},"dados":{"type":"object","required":["pedido_numero","assunto","decisao","tomada_em"],"properties":{"pedido_numero":{"type":"string","minLength":1},"assunto":{"type":"string","enum":["alteracao","cancelamento","envio_parcial"]},"decisao":{"type":"string","enum":["aprovada","recusada","desistida"]},"tomada_em":{"type":"string","format":"date-time"},"motivo_codigo":{"type":"string","minLength":1},"decisoes":{"type":"array","items":{"type":"object","required":["area","aprovou","decidida_em"],"properties":{"area":{"type":"string","enum":["comercial","compras","financeiro","arte_final","cliente","direcao"]},"aprovou":{"type":"boolean"},"decidida_em":{"type":"string","format":"date-time"}},"additionalProperties":false},"minItems":1},"itens":{"type":"array","description":"o que pode sair agora, item a item. Vai sempre que assunto = envio_parcial e decisao = aprovada; nos outros casos nao vai (0.23.1)","minItems":1,"items":{"type":"object","required":["champions_item_id","quantidade"],"properties":{"champions_item_id":{"type":"string","minLength":1},"quantidade":{"type":"number","minimum":0,"description":"quanto deste item pode sair agora"}},"additionalProperties":false}}},"additionalProperties":false}}},
  "pedido.despachado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pedido.despachado/v1","title":"Remessa despachada ao cliente","description":"Evento 29 da matriz de integracoes. Dono: Loggi_Flow_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id","loggi_entrega_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"loggi_entrega_id":{"type":"string","minLength":1},"loggi_coleta_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"singu_endereco_id":{"type":"string","minLength":1},"finance_nf_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["remessa_id","despachado_em","entrega_total","itens"],"properties":{"remessa_id":{"type":"string","minLength":1,"description":"um pedido sai em varias remessas"},"despachado_em":{"type":"string","format":"date-time"},"entrega_total":{"type":"boolean","description":"true quando esta remessa completa o pedido (RN-10)"},"transportadora":{"type":"string","minLength":1},"rastreio":{"type":"string","minLength":1},"itens":{"type":"array","minItems":1,"items":{"type":"object","required":["champions_item_id","quantidade"],"properties":{"champions_item_id":{"type":"string","minLength":1},"quantidade":{"type":"number","description":"quantidade do item nesta remessa"}},"additionalProperties":true}},"pedido_numero":{"type":"string","minLength":1,"description":"numero do pedido como as pessoas falam, para o titulo da tarefa"}},"additionalProperties":true}}},
  "pedido.entregue@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pedido.entregue/v1","title":"Remessa entregue com comprovante; o vencimento conta da entrega completa (RN-10)","description":"Evento 30 da matriz de integracoes. Dono: Loggi_Flow_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id","loggi_entrega_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"loggi_entrega_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"finance_titulo_id":{"type":"string","minLength":1},"finance_nf_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["remessa_id","entregue_em","entrega_total","itens"],"properties":{"remessa_id":{"type":"string","minLength":1},"entregue_em":{"type":"string","format":"date-time"},"entrega_total":{"type":"boolean","description":"true quando esta remessa completa o pedido; so entao o prazo de cobranca comeca"},"comprovante_url":{"type":"string","minLength":1},"recebido_por":{"type":"string","minLength":1},"itens":{"type":"array","minItems":1,"items":{"type":"object","required":["champions_item_id","quantidade"],"properties":{"champions_item_id":{"type":"string","minLength":1},"quantidade":{"type":"number","description":"quantidade do item nesta remessa"}},"additionalProperties":true}},"pedido_numero":{"type":"string","minLength":1,"description":"numero do pedido como as pessoas falam, para o titulo da tarefa"}},"additionalProperties":true}}},
  "pedido.formalizado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pedido.formalizado/v1","title":"Venda fechada: o cliente deu o de acordo por e-mail","description":"Evento 9 da matriz. Dono: Promo_Champions_V2.1. Regra do dono (14/12/2026) e DD-20: venda fechada e sempre por e-mail.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id","singu_empresa_id","singu_contato_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"singu_contato_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1},"dp_sdr_colaborador_id":{"type":"string","minLength":1,"description":"colaboradores.id (DP V3) do SDR que originou a venda; ausente quando nao houve SDR. O Fator X credita tokens de IA tambem a ele (dp_colaborador_id segue sendo o vendedor)"}},"additionalProperties":false},"dados":{"type":"object","required":["numero","formalizado_em","meio"],"properties":{"numero":{"type":"string","minLength":1},"formalizado_em":{"type":"string","format":"date-time"},"meio":{"type":"string","enum":["email_link","email_resposta","email_anexado"],"description":"regra do dono (14/12/2026) e DD-20: venda fechada e sempre por e-mail; WhatsApp nao formaliza"},"email_corporativo":{"type":"boolean","description":"false exige liberacao do coordenador comercial (DD-20)"},"valor_total":{"type":"number"}},"additionalProperties":true}}},
  "pedido.formalizado@2": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pedido.formalizado/v2","title":"Venda fechada, completa: itens, entrega, prazo e vendedor","description":"Evento 9 da matriz, versao 2 (0.23.0). Regra do dono (14/12/2026, DD-20): venda fechada e sempre por e-mail. Leva tudo de que Financeiro, Compras, Arte, Logistica e Estoque precisam para abrir o registro sem consultar outro sistema nem redigitar. Todos os campos da v1 continuam com o mesmo nome e tipo: consumidor da v1 le a v2 sem mudanca. Substitui tambem pedido.criado (um aviso por item). A chave de negocio e a mesma da v1: o pedido sai uma vez so, na versao mais completa que o Champions conseguir. Sem dado de pessoa: contato pelo singu_contato_id, vendedor pelo dp_colaborador_id. dados e fechado: nome de contato, telefone ou e-mail reprovam.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id","singu_empresa_id","singu_contato_id","dp_colaborador_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"singu_contato_id":{"type":"string","minLength":1,"description":"quem deu o aceite"},"dp_colaborador_id":{"type":"string","minLength":1,"description":"vendedor (closer), colaboradores.id do DP V3"},"dp_sdr_colaborador_id":{"type":"string","minLength":1,"description":"SDR que originou a venda; ausente quando nao houve"},"gifts_orcamento_id":{"type":"string","minLength":1},"champions_prazo_avaliacao_id":{"type":"string","minLength":1},"champions_frete_avaliacao_id":{"type":"string","minLength":1},"finance_analise_id":{"type":"string","minLength":1,"description":"analise de credito aprovada"},"champions_pedido_origem_id":{"type":"string","minLength":1,"description":"reposicao ou amostra: o pedido que originou"}},"additionalProperties":false},"dados":{"type":"object","required":["numero","formalizado_em","meio","tipo","valor_total","cliente","prazo","entregas","itens"],"properties":{"numero":{"type":"string","minLength":1},"formalizado_em":{"type":"string","format":"date-time"},"meio":{"type":"string","enum":["email_link","email_resposta","email_anexado"],"description":"WhatsApp nao formaliza"},"email_corporativo":{"type":"boolean","description":"false exige liberacao do coordenador comercial (DD-20)"},"tipo":{"type":"string","enum":["padrao","evento","urgente","amostra","reposicao"]},"valor_total":{"type":"number","minimum":0,"description":"produtos + gravacao + frete cobrado - desconto; 0 vale em amostra"},"valor_produtos":{"type":"number","minimum":0},"valor_frete":{"type":"number","minimum":0,"description":"frete cobrado do cliente"},"valor_desconto":{"type":"number","minimum":0},"gifts_orcamento_id":{"type":"string","minLength":1,"description":"igual ao de ids; mantido porque a v1 em uso manda aqui"},"cliente":{"type":"object","required":["razao_social","cnpj"],"properties":{"razao_social":{"type":"string","minLength":1},"cnpj":{"type":"string","minLength":14,"description":"de faturamento"},"inscricao_estadual":{"type":"string","minLength":1,"description":"'ISENTO' quando for o caso"},"nome_fantasia":{"type":"string","minLength":1},"cobranca":{"type":"object","required":["logradouro","numero","bairro","cidade","uf","cep"],"properties":{"logradouro":{"type":"string","minLength":1},"numero":{"type":"string","minLength":1,"description":"'S/N' quando nao ha"},"complemento":{"type":"string","minLength":1},"bairro":{"type":"string","minLength":1},"cidade":{"type":"string","minLength":1},"uf":{"type":"string","minLength":2,"description":"sigla do estado"},"cep":{"type":"string","minLength":8,"description":"so digitos"},"municipio_ibge":{"type":"string","minLength":1}},"additionalProperties":false,"description":"ausente = o mesmo da entrega"}},"additionalProperties":false,"description":"empresa que compra e recebe a nota"},"pagamento":{"type":"object","required":["condicao"],"properties":{"condicao":{"type":"string","minLength":1,"description":"como esta no aceite; ex.: 50% no pedido e saldo em 28 dias"},"forma":{"type":"string","enum":["boleto","pix","transferencia","cartao"]},"sinal_percentual":{"type":"number","minimum":0,"description":"0 a 100, definido pelo Financeiro"},"parcelas":{"type":"array","items":{"type":"object","required":["numero","valor"],"properties":{"numero":{"type":"integer","minimum":1},"valor":{"type":"number","minimum":0},"vencimento":{"type":"string","format":"date"},"dias_apos_formalizacao":{"type":"integer","minimum":0}},"additionalProperties":false},"minItems":1}},"additionalProperties":false},"modo_fiscal":{"type":"string","minLength":1,"description":"definido pelo Financeiro com o vendedor na analise do pedido"},"prazo":{"type":"object","required":["entrega_prometida_ate","prioridade"],"properties":{"entrega_prometida_ate":{"type":"string","format":"date","description":"a contagem real comeca em pedido.prazo_iniciado, que confirma ou corrige esta data"},"dias_uteis_prometidos":{"type":"integer","minimum":1},"despacho_limite_sugerido":{"type":"string","format":"date"},"data_evento":{"type":"string","format":"date","description":"evento do cliente; obrigatoria no tipo evento (quem cobra e o Champions; o validador nao cruza campos)"},"prioridade":{"type":"string","enum":["normal","prioridade","urgente"]}},"additionalProperties":false},"entregas":{"type":"array","items":{"type":"object","required":["entrega_ref","logradouro","numero","bairro","cidade","uf","cep"],"properties":{"entrega_ref":{"type":"string","minLength":1,"description":"1, 2, 3... dentro do pedido"},"singu_endereco_id":{"type":"string","minLength":1},"razao_social":{"type":"string","minLength":1,"description":"destinatario, quando nao e a propria empresa compradora"},"cnpj":{"type":"string","minLength":14,"description":"do destinatario"},"itens":{"type":"array","items":{"type":"object","required":["champions_item_id","quantidade"],"properties":{"champions_item_id":{"type":"string","minLength":1},"quantidade":{"type":"number","minimum":0}},"additionalProperties":false},"minItems":1,"description":"so quando o pedido tem mais de um endereco; ausente = tudo aqui"},"logradouro":{"type":"string","minLength":1},"numero":{"type":"string","minLength":1,"description":"'S/N' quando nao ha"},"complemento":{"type":"string","minLength":1},"bairro":{"type":"string","minLength":1},"cidade":{"type":"string","minLength":1},"uf":{"type":"string","minLength":2,"description":"sigla do estado"},"cep":{"type":"string","minLength":8,"description":"so digitos"},"municipio_ibge":{"type":"string","minLength":1}},"additionalProperties":false},"minItems":1},"itens":{"type":"array","items":{"type":"object","required":["champions_item_id","gifts_produto_id","nome","fornecimento","quantidade","valor_unitario"],"properties":{"champions_item_id":{"type":"string","minLength":1,"description":"id do item; volta em toda devolucao de compra, gravacao e entrega"},"gifts_produto_id":{"type":"string","minLength":1,"description":"produto no Gifts, dono do cadastro"},"gifts_variante_id":{"type":"string","minLength":1},"gifts_item_id":{"type":"string","minLength":1,"description":"linha do orcamento no Gifts"},"nome":{"type":"string","minLength":1,"description":"nome do produto como foi vendido"},"sku":{"type":"string","minLength":1},"cor":{"type":"string","minLength":1},"tamanho":{"type":"string","minLength":1},"ncm":{"type":"string","minLength":8},"fornecimento":{"type":"string","enum":["liso","fabricado"],"description":"liso compra ja; fabricado espera a O.S. fechada"},"gravacao_externa":{"type":"boolean","description":"true = gravada pelo fornecedor"},"quantidade":{"type":"number","minimum":0,"description":"vendida; a sobra de perda (2 ou 3%) e conta do Supply"},"valor_unitario":{"type":"number","minimum":0,"description":"0 vale: brinde e amostra"},"valor_total":{"type":"number","minimum":0},"personalizacoes":{"type":"array","items":{"type":"object","required":["tecnica","local"],"properties":{"gifts_tecnica_id":{"type":"string","minLength":1},"gifts_area_id":{"type":"string","minLength":1,"description":"local da gravacao no produto"},"tecnica":{"type":"string","minLength":1},"local":{"type":"string","minLength":1},"cores":{"type":"integer","minimum":1,"description":"numero de cores"},"quantidade":{"type":"number","minimum":0,"description":"pecas com esta gravacao"}},"additionalProperties":false},"minItems":1,"description":"uma linha por gravacao; ausente = item sem gravacao"},"design_layout_id":{"type":"string","minLength":1,"description":"layout aprovado"},"cliente_aprova_primeira_peca":{"type":"boolean"},"singu_fornecedor_id":{"type":"string","minLength":1,"description":"fornecedor previsto no orcamento"}},"additionalProperties":false},"minItems":1}},"additionalProperties":false}}},
  "pedido.prazo_iniciado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pedido.prazo_iniciado/v1","title":"A contagem do prazo prometido ao cliente comecou","description":"Fora da matriz (acrescimo da politica de prazo de entrega, 15/12/2026). Dono: Promo_Champions_V2.1. Pedido formalizado e condicoes cumpridas: o Champions avisa Loggi, Supply e Gifts da data prometida e do despacho-limite sugerido. So ids, datas e codigos: nenhum texto livre.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"gifts_orcamento_id":{"type":"string","minLength":1,"description":"orcamento de onde veio o prazo prometido"},"champions_prazo_avaliacao_id":{"type":"string","minLength":1,"description":"registro da politica de prazo aplicada, no Champions"}},"additionalProperties":false},"dados":{"type":"object","required":["contagem_iniciada_em","entrega_prometida_ate","despacho_limite_sugerido","prioridade"],"properties":{"contagem_iniciada_em":{"type":"string","format":"date-time"},"entrega_prometida_ate":{"type":"string","minLength":10,"format":"date","description":"ultimo dia da entrega prometida ao cliente, em AAAA-MM-DD"},"despacho_limite_sugerido":{"type":"string","minLength":10,"format":"date","description":"ultimo dia de despacho sugerido pelo Champions; a logistica confirma ou ajusta em despacho.data_confirmada, em AAAA-MM-DD"},"prioridade":{"type":"string","enum":["normal","prioridade","urgente"]},"dias_uteis_prometidos":{"type":"integer","minimum":0}},"additionalProperties":false}}},
  "pedido_portal.criado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/pedido_portal.criado/v1","title":"Uma cooperativa fechou o pedido no portal","description":"Evento 38 da matriz. O Champions abre o pedido com os itens do portal, sem digitar. Pessoa que comprou: so pelo singu_contato_id. Depois deste aviso o caminho e o de qualquer pedido (credito, formalizacao).","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["portal_pedido_id"],"properties":{"portal_pedido_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1,"description":"cooperativa no Singu"},"singu_contato_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["portal","numero","criado_em","valor_total","cooperativa","itens"],"properties":{"portal":{"type":"string","enum":["sicoob"]},"numero":{"type":"string","minLength":1},"criado_em":{"type":"string","format":"date-time"},"aprovado_em":{"type":"string","format":"date-time","description":"aprovacao interna da cooperativa"},"valor_total":{"type":"number","minimum":0},"valor_frete":{"type":"number","minimum":0},"valor_desconto":{"type":"number","minimum":0},"cooperativa":{"type":"object","required":["razao_social","cnpj"],"properties":{"razao_social":{"type":"string","minLength":1},"cnpj":{"type":"string","minLength":14},"unidade":{"type":"string","minLength":1,"description":"ponto de atendimento"}},"additionalProperties":false},"prazo_desejado":{"type":"string","format":"date"},"exige_arte":{"type":"boolean"},"entrega":{"type":"object","required":["logradouro","numero","bairro","cidade","uf","cep"],"properties":{"logradouro":{"type":"string","minLength":1},"numero":{"type":"string","minLength":1,"description":"'S/N' quando nao ha"},"complemento":{"type":"string","minLength":1},"bairro":{"type":"string","minLength":1},"cidade":{"type":"string","minLength":1},"uf":{"type":"string","minLength":2,"description":"sigla do estado"},"cep":{"type":"string","minLength":8,"description":"so digitos"},"municipio_ibge":{"type":"string","minLength":1}},"additionalProperties":false,"description":"ausente = o endereco da cooperativa no Singu"},"itens":{"type":"array","items":{"type":"object","required":["portal_item_id","sku","nome","quantidade","valor_unitario"],"properties":{"portal_item_id":{"type":"string","minLength":1},"sku":{"type":"string","minLength":1},"nome":{"type":"string","minLength":1},"gifts_produto_id":{"type":"string","minLength":1},"gifts_variante_id":{"type":"string","minLength":1},"cor":{"type":"string","minLength":1},"tamanho":{"type":"string","minLength":1},"quantidade":{"type":"number","minimum":0},"valor_unitario":{"type":"number","minimum":0},"valor_personalizacao":{"type":"number","minimum":0}},"additionalProperties":false},"minItems":1}},"additionalProperties":false}}},
  "primeira_peca.decidida@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/primeira_peca.decidida/v1","title":"Alguem aprovou ou reprovou a primeira peca","description":"Evento 23 da matriz. Um aviso por aprovador; o dono da peca (Fast ou Supply) so libera o lote com todos os exigidos e publica aprovador = lote com o resultado final.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["primeira_peca_id","champions_pedido_id","champions_item_id"],"properties":{"primeira_peca_id":{"type":"string","minLength":1,"description":"peca reprovada gera outra, com id novo"},"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"design_os_id":{"type":"string","minLength":1},"fast_ordem_id":{"type":"string","minLength":1},"supply_pedido_compra_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1,"description":"na registrada, o vendedor do pedido; na decidida, quem decidiu"}},"additionalProperties":false},"dados":{"type":"object","required":["aprovador","decisao","decidida_em"],"properties":{"aprovador":{"type":"string","enum":["vendedor","design","cliente","lote"]},"decisao":{"type":"string","enum":["aprovada","reprovada"]},"decidida_em":{"type":"string","format":"date-time"},"motivo_codigo":{"type":"string","minLength":1},"motivo":{"type":"string","minLength":1,"description":"o que corrigir na peca"}},"additionalProperties":false}}},
  "primeira_peca.registrada@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/primeira_peca.registrada/v1","title":"A primeira peca esta pronta para aprovar","description":"Evento 23 da matriz (DD-39): toda O.S. tem primeira peca. Cobre gravacao.primeira_peca_pronta e compra.primeira_peca_pronta do manual. Regra 19: vendedor e coordenacao de criacao decidem em 4 horas uteis; o cliente tambem quando exige_cliente.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["primeira_peca_id","champions_pedido_id","champions_item_id"],"properties":{"primeira_peca_id":{"type":"string","minLength":1,"description":"peca reprovada gera outra, com id novo"},"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"design_os_id":{"type":"string","minLength":1},"fast_ordem_id":{"type":"string","minLength":1},"supply_pedido_compra_id":{"type":"string","minLength":1},"dp_colaborador_id":{"type":"string","minLength":1,"description":"na registrada, o vendedor do pedido; na decidida, quem decidiu"}},"additionalProperties":false},"dados":{"type":"object","required":["origem","registrada_em","fotos"],"properties":{"origem":{"type":"string","enum":["gravacao","fornecedor"]},"registrada_em":{"type":"string","format":"date-time"},"fotos":{"type":"array","items":{"type":"string","minLength":1,"description":"endereco interno da foto"},"minItems":1},"exige_cliente":{"type":"boolean"},"pedido_numero":{"type":"string","minLength":1},"item_nome":{"type":"string","minLength":1}},"additionalProperties":false}}},
  "produto.variante.indisponivel@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/produto.variante.indisponivel/v1","title":"Fornecedor deixou de vender a variante: estoque zero no Gifts, nunca apagada (2.6)","description":"Evento 33 da matriz de integracoes. Dono: Promo_Gifts_V4.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["gifts_produto_id","gifts_variante_id","singu_fornecedor_id"],"properties":{"gifts_produto_id":{"type":"string","minLength":1},"gifts_variante_id":{"type":"string","minLength":1},"singu_fornecedor_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["sku","variante","fornecedor","visto_em_carga"],"properties":{"sku":{"type":"string","minLength":1},"variante":{"type":"string","minLength":1},"fornecedor":{"type":"string","minLength":1},"visto_em_carga":{"type":"string","format":"date-time","description":"quando a carga do fornecedor deixou de trazer a variante"}},"additionalProperties":true}}},
  "recebimento.conferido@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/recebimento.conferido/v1","title":"Recebimento da compra conferido no estoque","description":"Evento 21 da matriz de integracoes. Dono: Estoki_V2. O recebimento da compra foi conferido no estoque; para produto liso, sem triagem, e o gatilho do saldo do fornecedor no Finance. So ids, datas, numeros e codigos: nenhum texto livre, dado pessoal ou preco.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id","estoki_recebimento_id"],"properties":{"supply_pedido_compra_id":{"type":"string","minLength":1},"estoki_recebimento_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["conferido_em","com_divergencia"],"properties":{"conferido_em":{"type":"string","format":"date-time"},"com_divergencia":{"type":"boolean"},"volumes_recebidos":{"type":"integer","minimum":0},"quantidade_recebida":{"type":"number","minimum":0},"compra_numero":{"type":"string","minLength":1,"description":"numero da compra (OC) como as pessoas falam, para o titulo da tarefa"}},"additionalProperties":false}}},
  "responsavel.alterado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/responsavel.alterado/v1","title":"Singu trocou o responsavel por uma empresa (evento #3)","description":"Dono: Singu_V2 (tabela companies, gatilho AFTER UPDATE, quando companies.user_id muda: ganha, troca ou perde responsavel). Chave empresa:<id>:responsavel:<version>:<epoch de updated_at>; alterado_em decide a ordem. Os ids de responsavel sao usuarios do Singu (profiles.id), NAO colaboradores.id do DP: quem precisa do colaborador casa pelo cadastro de acesso. Diferente de singu.carteira.transferida, que e o contrato do espelho tarefa_carteira e o Singu ainda nao publica. DADO PESSOAL: leva o nome dos dois responsaveis (profiles.full_name). Conferido contra o produtor: Singu_V2/supabase/migrations/20261209190000_barramento_produtor_cadastro.sql — :227-244. O produtor passa o recorte por jsonb_strip_nulls: campo nulo na tabela NAO vem no evento (chave ausente), por isso so e `required` o que o banco garante nao-nulo. `dados` fica aberto para o Singu acrescentar campo sem subir versao.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["singu_empresa_id"],"additionalProperties":false,"properties":{"singu_empresa_id":{"type":"string","minLength":1,"description":"companies.id no Singu."}}},"dados":{"type":"object","required":["nome_crm","alterado_em"],"additionalProperties":true,"properties":{"cnpj":{"type":"string","description":"companies.cnpj so com digitos (o produtor tira a pontuacao); ausente quando vazio."},"razao_social":{"type":"string","description":"companies.razao_social."},"nome_crm":{"type":"string","description":"companies.nome_crm; coluna NOT NULL, sempre presente."},"responsavel_anterior_id":{"type":"string","format":"uuid","description":"companies.user_id de antes; ausente quando a empresa nao tinha responsavel."},"responsavel_anterior_nome":{"type":"string","description":"profiles.full_name do responsavel anterior; ausente quando nao havia ou o perfil nao tem nome."},"responsavel_id":{"type":"string","format":"uuid","description":"companies.user_id novo; ausente quando a empresa ficou sem responsavel."},"responsavel_nome":{"type":"string","description":"profiles.full_name do responsavel novo; ausente quando nao ha ou o perfil nao tem nome."},"alterado_em":{"type":"string","format":"date-time","description":"companies.updated_at da troca (now() quando nulo). Sempre presente."}}}}},
  "romaneio.pronto@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/romaneio.pronto/v1","title":"Romaneio pronto com peso real: abre a coleta de entrega","description":"Evento 28 da matriz de integracoes. Dono: Estoki_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["champions_pedido_id"],"properties":{"champions_pedido_id":{"type":"string","minLength":1},"finance_nf_id":{"type":"string","minLength":1},"singu_endereco_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["romaneio_id","volumes","itens"],"properties":{"romaneio_id":{"type":"string","minLength":1},"volumes":{"type":"integer"},"peso_total_kg":{"type":"number"},"itens":{"type":"array","minItems":1,"items":{"type":"object","required":["champions_item_id","quantidade","peso_kg"],"properties":{"champions_item_id":{"type":"string","minLength":1},"quantidade":{"type":"number","description":"quantidade do item nesta remessa/coleta"},"peso_kg":{"type":"number","description":"peso real em kg, fonte do rateio de frete por peso (RN de rateio)"}},"additionalProperties":true}}},"additionalProperties":true}}},
  "singu.carteira.transferida@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/singu.carteira.transferida/v1","title":"Singu mudou o vendedor dono da carteira de uma empresa (plano 200, A-10)","description":"Dono: Singu_V2 (carteira por vendedor, decisao 06/12). Sai quando a empresa ganha, troca ou perde o vendedor dono da carteira. Quem consome guarda o espelho local (promo-tarefas: tarefa_carteira) e manda as tarefas do cliente (follow-up, cobranca, pos-venda) para esse vendedor; nenhuma regra nem robo do consumidor troca o vendedor (trava-K2). Ordem: transferida_em decide; transferencia mais velha que chega depois nao desfaz a nova. LIMITE CONHECIDO: na data deste contrato o Singu ainda NAO publica este evento (contrato do consumidor, para o Singu implementar); ate la o espelho fica vazio e as tarefas de carteira vao para a fila do time.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["singu_empresa_id"],"additionalProperties":false,"properties":{"singu_empresa_id":{"type":"string","minLength":1,"description":"companies.id no Singu (chave do dono da empresa)."},"dp_colaborador_id":{"type":"string","minLength":1,"description":"colaboradores.id (DP V3) do vendedor novo. Ausente quando a empresa ficou sem dono."}}},"dados":{"type":"object","required":["transferencia_id","transferida_em"],"additionalProperties":true,"properties":{"transferencia_id":{"type":"string","minLength":1,"description":"Id da transferencia no Singu (cada transferencia e um fato novo)."},"vendedor_colaborador_id":{"type":["string","null"],"format":"uuid","description":"colaboradores.id (DP V3) do vendedor dono; nulo = empresa sem dono (volta para a fila)."},"vendedor_anterior_colaborador_id":{"type":["string","null"],"format":"uuid","description":"Vendedor que deixou a carteira; nulo quando a empresa nao tinha dono."},"transferida_em":{"type":"string","format":"date-time","description":"Quando a transferencia passou a valer no Singu. Decide a ordem."},"motivo":{"type":["string","null"],"description":"Por que mudou (rodizio, desligamento, pedido do vendedor, decisao do coordenador)."}}}}},
  "singu.consentimento.alterado@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/singu.consentimento.alterado/v1","title":"O contato autorizou ou recusou receber mensagem por um canal","description":"Evento 41 da matriz. O Singu e o dono da autorizacao; quem envia para de enviar assim que recebe. Recusa vale para marketing; mensagem do pedido em andamento (transacional) so para com finalidade \"todas\".","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["singu_contato_id"],"properties":{"singu_contato_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["canal","situacao","finalidade","alterado_em"],"properties":{"canal":{"type":"string","enum":["whatsapp","sms","email","telefone","todos"]},"situacao":{"type":"string","enum":["autorizado","recusado"]},"finalidade":{"type":"string","enum":["marketing","todas"]},"alterado_em":{"type":"string","format":"date-time"},"origem":{"type":"string","enum":["cliente","colaborador","descadastro"]},"versao_registro":{"type":"integer","minimum":1}},"additionalProperties":false}}},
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
  "titulo.pago@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/titulo.pago/v1","title":"O cliente pagou um titulo","description":"Evento 31 da matriz. natureza = sinal libera a producao no Champions. Fecha \"Cobrar boleto\" (regra 31). Pagamento em partes: um aviso por pagamento, quitado = true no ultimo.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["finance_titulo_id"],"properties":{"finance_titulo_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"singu_empresa_id":{"type":"string","minLength":1},"finance_nf_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["numero","pagamento_id","natureza","valor","pago_em","quitado"],"properties":{"numero":{"type":"string","minLength":1},"pagamento_id":{"type":"string","minLength":1},"natureza":{"type":"string","enum":["sinal","saldo","parcela","a_vista"]},"valor":{"type":"number","minimum":0},"pago_em":{"type":"string","format":"date-time"},"quitado":{"type":"boolean"},"parcela_numero":{"type":"integer","minimum":1},"total_parcelas":{"type":"integer","minimum":1}},"additionalProperties":false}}},
  "triagem.ok@1": {"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"promo-tarefas/contratos/eventos/triagem.ok/v1","title":"Triagem aprova o material: libera gravacao e a parcela do fornecedor (RN-21)","description":"Evento 22 da matriz de integracoes. Dono: Estoki_V2.","type":"object","required":["ids","dados"],"additionalProperties":false,"properties":{"ids":{"type":"object","required":["supply_pedido_compra_id","champions_pedido_id","champions_item_id"],"properties":{"supply_pedido_compra_id":{"type":"string","minLength":1},"champions_pedido_id":{"type":"string","minLength":1},"champions_item_id":{"type":"string","minLength":1},"singu_fornecedor_id":{"type":"string","minLength":1}},"additionalProperties":false},"dados":{"type":"object","required":["aprovado_em","quantidade_aprovada"],"properties":{"aprovado_em":{"type":"string","format":"date-time"},"quantidade_aprovada":{"type":"number"},"quantidade_recebida":{"type":"number"},"lote":{"type":"string","minLength":1},"pedido_numero":{"type":"string","minLength":1,"description":"numero do pedido como as pessoas falam, para o titulo da tarefa"},"compra_numero":{"type":"string","minLength":1,"description":"numero da compra (OC) como as pessoas falam, para o titulo da tarefa"},"item_nome":{"type":"string","minLength":1,"description":"nome do item, para o titulo da tarefa"}},"additionalProperties":true}}},
};
