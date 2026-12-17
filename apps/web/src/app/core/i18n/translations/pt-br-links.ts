/**
 * Brazilian Portuguese for transactions linked to an investment: the dialog that picks the investment a transaction moved,
 * keyed by the English text.
 */
export const PT_BR_LINKS: Readonly<Record<string, string>> = {
  // Transaction form
  'It is an investment': 'É um investimento',
  'Not an investment': 'Não é um investimento',
  'Change investment': 'Trocar investimento',
  '{units} units': '{units} unidades',
  // Categories
  'Mark as investment': 'Marcar como investimento',
  'Stop asking for an investment on {name}': 'Parar de perguntar o investimento em {name}',
  'Ask which investment {name} moved': 'Perguntar qual investimento {name} movimentou',
  'Recording money under an investment category asks which investment it moved.':
    'Registrar dinheiro em uma categoria de investimento pergunta qual investimento ele movimentou.',
  // Investment link dialog
  'Money put into an investment': 'Dinheiro aplicado em um investimento',
  'Money taken from an investment': 'Dinheiro resgatado de um investimento',
  'It is recorded on the Investments page as if you added it there. Amount: {amount}':
    'Fica registrado na página de Investimentos como se você o tivesse adicionado lá. Valor: {amount}',
  'E.g. PETR4': 'Ex.: PETR4',
  'Followed by': 'Acompanhado por',
  'Purchases and sales': 'Compras e vendas',
  'Recorded as a deposit of {amount}.': 'Registrado como um aporte de {amount}.',
  'Recorded as a withdrawal of {amount}.': 'Registrado como um resgate de {amount}.',
  'Purchase of {amount}': 'Compra de {amount}',
  'Sale of {amount}': 'Venda de {amount}',
  'Link investment': 'Vincular investimento',
  // Investments page
  'From a transaction': 'De uma transação',
  'Edit or delete it through its transaction.': 'Edite ou exclua pela transação de origem.',
};
