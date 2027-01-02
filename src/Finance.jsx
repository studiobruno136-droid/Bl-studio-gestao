import React, { useCallback, useEffect, useMemo, useState } from 'react';
import CurrencyInput from './CurrencyInput';
import {
  Wallet, TrendingUp, TrendingDown, ArrowLeftRight, Plus, RefreshCw,
  CalendarDays, CircleDollarSign, CreditCard, Banknote, Building2,
  ArrowUpRight, ArrowDownLeft, X, Tag, Landmark, AlertCircle, Package
} from 'lucide-react';
import { supabase } from './supabase';

const ACCOUNT_DEFAULTS = [
  { name: 'Caixa físico', account_type: 'cash' },
  { name: 'Conta PIX', account_type: 'pix' },
  { name: 'Banco', account_type: 'bank' },
  { name: 'Cartões a receber — débito', account_type: 'debit_card' },
  { name: 'Cartões a receber — crédito', account_type: 'credit_card' },
  { name: 'Outras movimentações', account_type: 'other' }
];

const CATEGORY_DEFAULTS = [
  { name: 'Vendas e serviços', entry_type: 'income' },
  { name: 'Recebimentos diversos', entry_type: 'income' },
  { name: 'Materiais e insumos', entry_type: 'expense' },
  { name: 'Frete e entregas', entry_type: 'expense' },
  { name: 'Marketing', entry_type: 'expense' },
  { name: 'Despesas operacionais', entry_type: 'expense' },
  { name: 'Equipamentos', entry_type: 'expense' },
  { name: 'Outras despesas', entry_type: 'expense' }
];

const PAYMENT_ACCOUNT = {
  cash: 'cash',
  pix: 'pix',
  transfer: 'bank',
  debit_card: 'debit_card',
  credit_card: 'credit_card',
  payment_link: 'credit_card',
  other: 'other'
};

const PAYMENT_LABELS = {
  cash: 'Dinheiro',
  pix: 'PIX',
  transfer: 'Transferência',
  debit_card: 'Cartão de débito',
  credit_card: 'Cartão de crédito',
  payment_link: 'Link de pagamento',
  other: 'Outro'
};

const money = value => Number(value || 0).toLocaleString('pt-BR', {
  style: 'currency', currency: 'BRL'
});

const dateLabel = value => {
  if (!value) return '—';
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('pt-BR');
};

const timeLabel = value => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
};

const today = () => new Date().toISOString().slice(0, 10);

function Finance({ notify = () => {} }) {
  const [userId, setUserId] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [entries, setEntries] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [sales, setSales] = useState([]);
  const [salePayments, setSalePayments] = useState([]);
  const [paymentFeeSettings, setPaymentFeeSettings] = useState([]);
  const [feeSettingsError, setFeeSettingsError] = useState('');
  const [purchases, setPurchases] = useState([]);
  const [purchasePayments, setPurchasePayments] = useState([]);
  const [consignmentSales, setConsignmentSales] = useState([]);
  const [consignmentPayments, setConsignmentPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('overview');
  const [modal, setModal] = useState('');
  const [entryForm, setEntryForm] = useState({
    entry_type: 'expense', description: '', amount: '', category_id: '',
    account_id: '', status: 'paid', entry_date: today(), due_date: '', notes: ''
  });
  const [transferForm, setTransferForm] = useState({
    from_account_id: '', to_account_id: '', amount: '', transfer_date: today(), notes: ''
  });
  const [categoryForm, setCategoryForm] = useState({ name: '', entry_type: 'expense' });

const [feeForm, setFeeForm] = useState({
  provider: 'InfinitePay',
  payment_channel: 'infinite_tap',
  card_brand: 'Visa/Mastercard',
  payment_method: 'debit_card',
  fee_rate: '1.37',
  is_active: true
});

const [editingFeeId, setEditingFeeId] = useState(null);
const [filter, setFilter] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData?.user) {
      notify('Não foi possível identificar o usuário conectado.');
      setLoading(false);
      return;
    }

    const currentUserId = authData.user.id;
    setUserId(currentUserId);

    let { data: accountRows, error: accountError } = await supabase
      .from('financial_accounts').select('*').order('created_at');

    if (accountError) {
      notify('Erro ao carregar contas: ' + accountError.message);
      setLoading(false);
      return;
    }

    if (!accountRows || accountRows.length === 0) {
      const { data: createdAccounts, error: createAccountsError } = await supabase
        .from('financial_accounts')
        .upsert(ACCOUNT_DEFAULTS.map(item => ({ ...item, user_id: currentUserId })), { onConflict: 'user_id,account_type' })
        .select('*');
      if (createAccountsError) {
        notify('Não foi possível criar as contas padrão: ' + createAccountsError.message);
        setLoading(false);
        return;
      }
      accountRows = createdAccounts || [];
    }

    let { data: categoryRows, error: categoryError } = await supabase
      .from('financial_categories').select('*').order('name');

    if (categoryError) {
      notify('Erro ao carregar categorias: ' + categoryError.message);
      setLoading(false);
      return;
    }

    const existingCategoryKeys = new Set((categoryRows || []).map(item => `${item.entry_type}:${item.name}`));
    const missingCategories = CATEGORY_DEFAULTS.filter(item => !existingCategoryKeys.has(`${item.entry_type}:${item.name}`));
    if (missingCategories.length) {
      const { data: addedCategories, error: addCategoriesError } = await supabase
        .from('financial_categories')
        .upsert(missingCategories.map(item => ({ ...item, user_id: currentUserId })), { onConflict: 'user_id,name,entry_type' })
        .select('*');
      if (!addCategoriesError) categoryRows = [...(categoryRows || []), ...(addedCategories || [])];
    }

    const results = await Promise.all([
      supabase.from('financial_entries').select('*').order('entry_date', { ascending: false }),
      supabase.from('financial_transfers').select('*').order('transfer_date', { ascending: false }),
      supabase.from('sales').select('id,status,created_at,total_amount').eq('status', 'completed'),
      supabase.from('sale_payments').select('id,sale_id,payment_method,amount,payment_date,created_at,card_brand,payment_channel,fee_rate,fee_amount,net_amount'),
      supabase.from('payment_fee_settings').select('id,provider,payment_channel,card_brand,payment_method,fee_rate,is_active').eq('user_id', currentUserId).order('payment_channel').order('card_brand').order('payment_method'),
      supabase.from('purchases').select('id,purchase_number,status,total_amount,due_date,purchase_date').neq('status', 'cancelled'),
      supabase.from('purchase_payments').select('id,purchase_id,payment_method,amount,payment_date,created_at'),
      supabase.from('consignment_sales').select('id,consignment_item_id,quantity_sold,unit_price_snapshot,sale_date,created_at'),
      supabase.from('consignment_payments').select('id,customer_id,amount,payment_method,payment_date,created_at')
    ]);

    const labels = [
      'lançamentos', 'transferências', 'vendas', 'pagamentos de vendas',
      'configurações de taxas', 'compras', 'pagamentos de compras', 'vendas consignadas', 'recebimentos de consignação'
    ];
    const feeSettingsResult = results[4];
    if (feeSettingsResult.error) {
      setFeeSettingsError(feeSettingsResult.error.message);
      setPaymentFeeSettings([]);
      notify('Não foi possível carregar as taxas de pagamento: ' + feeSettingsResult.error.message);
    } else {
      setFeeSettingsError('');
      setPaymentFeeSettings(feeSettingsResult.data || []);
    }

    const dataResults = [...results.slice(0, 4), ...results.slice(5)];
    const dataLabels = labels.filter((_, index) => index !== 4);
    const firstError = dataResults.find(result => result.error);
    if (firstError) {
      const index = dataResults.indexOf(firstError);
      notify(`Erro ao carregar ${dataLabels[index]}: ${firstError.error.message}`);
    }

    setAccounts(accountRows || []);
    setCategories(categoryRows || []);
    setEntries(results[0].data || []);
    setTransfers(results[1].data || []);
    setSales(results[2].data || []);
    setSalePayments(results[3].data || []);
    setPurchases(results[5].data || []);
    setPurchasePayments(results[6].data || []);
    setConsignmentSales(results[7].data || []);
    setConsignmentPayments(results[8].data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const accountByType = useMemo(() => {
    const map = {};
    accounts.forEach(account => { map[account.account_type] = account; });
    return map;
  }, [accounts]);

  const saleIds = useMemo(() => new Set(sales.map(sale => sale.id)), [sales]);
  const purchaseById = useMemo(() => new Map(purchases.map(item => [item.id, item])), [purchases]);

  const validSalePayments = useMemo(
    () => salePayments.filter(payment => saleIds.has(payment.sale_id)),
    [salePayments, saleIds]
  );
  const validPurchasePayments = useMemo(
    () => purchasePayments.filter(payment => purchaseById.has(payment.purchase_id)),
    [purchasePayments, purchaseById]
  );

  const totals = useMemo(() => {
    const salesReceived = validSalePayments.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const purchasesPaid = validPurchasePayments.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const paymentFees = validSalePayments.reduce((sum, item) => sum + Number(item.fee_amount || 0), 0);
    const consignmentSold = consignmentSales.reduce(
      (sum, item) => sum + Number(item.quantity_sold || 0) * Number(item.unit_price_snapshot || 0), 0
    );
    const consignmentReceived = consignmentPayments.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const purchaseOutstanding = purchases.reduce((sum, purchase) => {
      const paid = validPurchasePayments
        .filter(payment => payment.purchase_id === purchase.id)
        .reduce((value, payment) => value + Number(payment.amount || 0), 0);
      return sum + Math.max(0, Number(purchase.total_amount || 0) - paid);
    }, 0);
    const manualIncome = entries.filter(item => item.entry_type === 'income' && item.status === 'paid')
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const manualExpense = entries.filter(item => item.entry_type === 'expense' && item.status === 'paid')
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const manualReceivable = entries.filter(item => item.entry_type === 'income' && item.status === 'pending')
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const manualPayable = entries.filter(item => item.entry_type === 'expense' && item.status === 'pending')
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);
    return {
      salesReceived, purchasesPaid, paymentFees, consignmentSold, consignmentReceived,
      consignmentOutstanding: Math.max(0, consignmentSold - consignmentReceived),
      purchaseOutstanding, manualIncome, manualExpense, manualReceivable, manualPayable,
      income: salesReceived + consignmentReceived + manualIncome,
      expense: purchasesPaid + manualExpense + paymentFees,
      payable: purchaseOutstanding + manualPayable,
      receivable: Math.max(0, consignmentSold - consignmentReceived) + manualReceivable
    };
  }, [validSalePayments, validPurchasePayments, consignmentSales, consignmentPayments, purchases, entries]);

  const accountBalances = useMemo(() => {
    const balances = {};
    accounts.forEach(account => { balances[account.id] = 0; });
    const add = (type, amount) => {
      const account = accountByType[type];
      if (account) balances[account.id] = (balances[account.id] || 0) + amount;
    };

    entries.filter(item => item.status === 'paid' && item.account_id).forEach(item => {
      const amount = Number(item.amount || 0);
      balances[item.account_id] = (balances[item.account_id] || 0) +
        (item.entry_type === 'expense' ? -amount : amount);
    });
    validSalePayments.forEach(item => {
      const isCardPayment = ['debit_card', 'credit_card', 'payment_link'].includes(item.payment_method);
      const receivedAmount = isCardPayment && item.net_amount != null
        ? Number(item.net_amount)
        : Number(item.amount || 0);
      add(PAYMENT_ACCOUNT[item.payment_method] || 'other', receivedAmount);
    });
    validPurchasePayments.forEach(item => add(PAYMENT_ACCOUNT[item.payment_method] || 'other', -Number(item.amount || 0)));
    consignmentPayments.forEach(item => add(PAYMENT_ACCOUNT[item.payment_method] || 'other', Number(item.amount || 0)));
    transfers.forEach(item => {
      balances[item.from_account_id] = (balances[item.from_account_id] || 0) - Number(item.amount || 0);
      balances[item.to_account_id] = (balances[item.to_account_id] || 0) + Number(item.amount || 0);
    });
    return balances;
  }, [accounts, accountByType, entries, validSalePayments, validPurchasePayments, consignmentPayments, transfers]);

  const cashPosition = useMemo(() => {
    const total = Object.values(accountBalances).reduce((sum, value) => sum + Number(value || 0), 0);
    const reserved = purchases
      .filter(purchase => ['pending', 'partially_received'].includes(purchase.status))
      .reduce((sum, purchase) => {
        const paid = validPurchasePayments
          .filter(payment => payment.purchase_id === purchase.id)
          .reduce((value, payment) => value + Number(payment.amount || 0), 0);
        return sum + Math.max(0, Number(purchase.total_amount || 0) - paid);
      }, 0);
    return { total, reserved, available: total - reserved };
  }, [accountBalances, purchases, validPurchasePayments]);

  const transactions = useMemo(() => {
    const rows = [];
    validSalePayments.forEach(item => rows.push({
      id: `sale-${item.id}`, date: item.payment_date || item.created_at, createdAt: item.created_at,
      description: 'Venda concluída no PDV', type: 'income', amount: Number(item.amount || 0),
      method: PAYMENT_LABELS[item.payment_method] || 'Outro', source: 'Venda'
    }));
    validSalePayments.filter(item => Number(item.fee_amount || 0) > 0).forEach(item => rows.push({
      id: `sale-fee-${item.id}`, date: item.payment_date || item.created_at, createdAt: item.created_at,
      description: `Taxa InfinitePay${item.card_brand ? ` · ${item.card_brand}` : ''}`,
      type: 'expense', amount: Number(item.fee_amount || 0),
      method: item.payment_channel === 'payment_link' ? 'Link de pagamento' : 'InfiniteTap', source: 'Taxa de cartão'
    }));
    validPurchasePayments.forEach(item => rows.push({
      id: `purchase-${item.id}`, date: item.payment_date || item.created_at, createdAt: item.created_at,
      description: 'Pagamento de compra', type: 'expense', amount: Number(item.amount || 0),
      method: PAYMENT_LABELS[item.payment_method] || 'Outro', source: 'Compra'
    }));
    consignmentPayments.forEach(item => rows.push({
      id: `consignment-${item.id}`, date: item.payment_date || item.created_at, createdAt: item.created_at,
      description: 'Recebimento de consignação', type: 'income', amount: Number(item.amount || 0),
      method: PAYMENT_LABELS[item.payment_method] || 'Outro', source: 'Consignação'
    }));
    entries.filter(item => item.status === 'paid').forEach(item => rows.push({
      id: `entry-${item.id}`, date: item.payment_date || item.entry_date, createdAt: item.created_at,
      description: item.description, type: item.entry_type === 'expense' ? 'expense' : item.entry_type === 'opening_balance' ? 'opening_balance' : 'income',
      amount: Number(item.amount || 0), method: 'Manual', source: item.entry_type === 'opening_balance' ? 'Saldo inicial' : 'Manual'
    }));
    transfers.forEach(item => rows.push({
      id: `transfer-${item.id}`, date: item.transfer_date, createdAt: item.created_at,
      description: 'Transferência entre contas', type: 'transfer', amount: Number(item.amount || 0),
      method: 'Transferência interna', source: 'Transferência'
    }));

    // A linha do tempo segue o instante real em que cada movimentação foi registrada.
    // A data informada pelo usuário fica apenas como fallback para registros antigos sem created_at.
    return rows.sort((a, b) => {
      const createdDifference = new Date(b.createdAt || b.date || 0).getTime() -
        new Date(a.createdAt || a.date || 0).getTime();
      if (createdDifference !== 0) return createdDifference;
      const dateDifference = new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime();
      if (dateDifference !== 0) return dateDifference;
      return String(b.id).localeCompare(String(a.id));
    });
  }, [validSalePayments, validPurchasePayments, consignmentPayments, entries, transfers]);

  const filteredTransactions = useMemo(() => transactions.filter(item =>
    filter === 'all' || item.type === filter
  ), [transactions, filter]);

    const openFeeEditor = setting => {
    if (setting) {
      setEditingFeeId(setting.id);
      setFeeForm({
        provider: setting.provider || 'InfinitePay',
        payment_channel: setting.payment_channel || 'infinite_tap',
        card_brand: setting.card_brand || '',
        payment_method: setting.payment_method || 'debit_card',
        fee_rate: String(setting.fee_rate ?? ''),
        is_active: Boolean(setting.is_active)
      });
    } else {
      setEditingFeeId(null);
      setFeeForm({
        provider: 'InfinitePay',
        payment_channel: 'infinite_tap',
        card_brand: 'Visa/Mastercard',
        payment_method: 'debit_card',
        fee_rate: '1.37',
        is_active: true
      });
    }

    setModal('fee');
  };
const deleteFeeSetting = async (setting) => {
  if (!userId) {
    notify('Usuário não identificado.');
    return;
  }

  const confirmed = window.confirm(
    `Deseja realmente excluir a taxa "${setting.card_brand}"? Essa ação não poderá ser desfeita.`
  );

  if (!confirmed) return;

  setBusy(true);

  const { error } = await supabase
    .from('payment_fee_settings')
    .delete()
    .eq('id', setting.id)
    .eq('user_id', userId);

  setBusy(false);

  if (error) {
    notify('Não foi possível excluir a taxa: ' + error.message);
    return;
  }

  setPaymentFeeSettings(current =>
    current.filter(item => item.id !== setting.id)
  );

  notify('Taxa excluída com sucesso.');
};

const updateFeeSetting = async (setting, changes) => {
  if (!userId) return;

  setBusy(true);

  const { data, error } = await supabase
    .from('payment_fee_settings')
    .update({ ...changes, updated_at: new Date().toISOString() })
    .eq('id', setting.id)
    .eq('user_id', userId)
    .select('id,provider,payment_channel,card_brand,payment_method,fee_rate,is_active')
    .single();

  setBusy(false);

  if (error) {
    notify('Não foi possível atualizar a taxa: ' + error.message);
    return;
  }

  setPaymentFeeSettings(current =>
    current.map(item => item.id === setting.id ? data : item)
  );

  notify('Configuração de taxa atualizada.');
};
  const saveFeeSetting = async event => {
    event.preventDefault();

    const provider = feeForm.provider.trim();
    const cardBrand = feeForm.card_brand.trim();
    const rate = Number(String(feeForm.fee_rate).replace(',', '.'));

    if (!provider || !cardBrand) {
      notify('Preencha o provedor e o nome da bandeira.');
      return;
    }

    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      notify('Informe uma taxa válida entre 0 e 100%.');
      return;
    }

    if (
      feeForm.payment_channel === 'payment_link' &&
      feeForm.payment_method !== 'payment_link'
    ) {
      notify('O canal Link de pagamento precisa usar a modalidade Link.');
      return;
    }

    if (
      feeForm.payment_channel === 'infinite_tap' &&
      !['debit_card', 'credit_card'].includes(feeForm.payment_method)
    ) {
      notify('No InfiniteTap, selecione Débito ou Crédito.');
      return;
    }

    const duplicate = paymentFeeSettings.find(item =>
      item.id !== editingFeeId &&
      item.provider === provider &&
      item.payment_channel === feeForm.payment_channel &&
      item.card_brand.trim().toLowerCase() === cardBrand.toLowerCase() &&
      item.payment_method === feeForm.payment_method
    );

    if (duplicate) {
      notify('Já existe uma configuração com esse provedor, canal, bandeira e modalidade.');
      return;
    }

    const payload = {
      provider,
      payment_channel: feeForm.payment_channel,
      card_brand: cardBrand,
      payment_method: feeForm.payment_method,
      fee_rate: rate,
      is_active: Boolean(feeForm.is_active),
      updated_at: new Date().toISOString()
    };

    setBusy(true);

    let result;

    if (editingFeeId) {
      result = await supabase
        .from('payment_fee_settings')
        .update(payload)
        .eq('id', editingFeeId)
        .eq('user_id', userId)
        .select('id,provider,payment_channel,card_brand,payment_method,fee_rate,is_active')
        .single();
    } else {
      result = await supabase
        .from('payment_fee_settings')
        .insert({
          ...payload,
          user_id: userId
        })
        .select('id,provider,payment_channel,card_brand,payment_method,fee_rate,is_active')
        .single();
    }

    setBusy(false);

    if (result.error) {
      notify(
        'Não foi possível salvar a configuração: ' +
        result.error.message
      );
      return;
    }

    if (editingFeeId) {
      setPaymentFeeSettings(current =>
        current.map(item =>
          item.id === editingFeeId ? result.data : item
        )
      );
    } else {
      setPaymentFeeSettings(current => [...current, result.data]);
    }

    setModal('');
    setEditingFeeId(null);

    notify(
      editingFeeId
        ? 'Taxa atualizada. As vendas anteriores foram preservadas.'
        : 'Nova taxa cadastrada com sucesso.'
    );
  };

  const saveEntry = async event => {
    event.preventDefault();
    const amount = Number(entryForm.amount);
    if (!entryForm.description.trim() || !Number.isFinite(amount) || amount <= 0) {
      notify('Informe uma descrição e um valor válido.');
      return;
    }
    if (entryForm.status === 'paid' && !entryForm.account_id) {
      notify('Selecione a conta em que o valor entrou ou saiu.');
      return;
    }
    setBusy(true);
    const payload = {
      user_id: userId,
      entry_type: entryForm.entry_type,
      description: entryForm.description.trim(),
      amount,
      category_id: entryForm.category_id || null,
      account_id: entryForm.status === 'paid' ? entryForm.account_id : null,
      status: entryForm.status,
      entry_date: entryForm.entry_date || today(),
      due_date: entryForm.status === 'pending' ? (entryForm.due_date || null) : null,
      payment_date: entryForm.status === 'paid' ? (entryForm.entry_date || today()) : null,
      notes: entryForm.notes || null
    };
    const { error } = await supabase.from('financial_entries').insert(payload);
    setBusy(false);
    if (error) {
      notify('Não foi possível salvar o lançamento: ' + error.message);
      return;
    }
    setModal('');
    setEntryForm({ entry_type: 'expense', description: '', amount: '', category_id: '', account_id: '', status: 'paid', entry_date: today(), due_date: '', notes: '' });
    notify('Lançamento salvo com sucesso.');
    load();
  };

  const saveTransfer = async event => {
    event.preventDefault();
    const amount = Number(transferForm.amount);
    if (!transferForm.from_account_id || !transferForm.to_account_id || transferForm.from_account_id === transferForm.to_account_id || !Number.isFinite(amount) || amount <= 0) {
      notify('Confira as contas e informe um valor válido.');
      return;
    }
    setBusy(true);
    const { error } = await supabase.from('financial_transfers').insert({
      user_id: userId,
      from_account_id: transferForm.from_account_id,
      to_account_id: transferForm.to_account_id,
      amount,
      transfer_date: transferForm.transfer_date || today(),
      notes: transferForm.notes || null
    });
    setBusy(false);
    if (error) {
      notify('Não foi possível registrar a transferência: ' + error.message);
      return;
    }
    setModal('');
    setTransferForm({ from_account_id: '', to_account_id: '', amount: '', transfer_date: today(), notes: '' });
    notify('Transferência registrada. Ela não altera receitas nem despesas.');
    load();
  };

  const saveCategory = async event => {
    event.preventDefault();
    if (!categoryForm.name.trim()) return;
    setBusy(true);
    const { error } = await supabase.from('financial_categories').insert({
      user_id: userId, name: categoryForm.name.trim(), entry_type: categoryForm.entry_type
    });
    setBusy(false);
    if (error) {
      notify('Não foi possível cadastrar a categoria: ' + error.message);
      return;
    }
    setModal('');
    setCategoryForm({ name: '', entry_type: 'expense' });
    notify('Categoria cadastrada.');
    load();
  };

  const openEntry = (type = 'expense', status = 'paid') => {
    setEntryForm({
      entry_type: type, description: '', amount: '', category_id: '',
      account_id: accounts[0]?.id || '', status: type === 'opening_balance' ? 'paid' : status, entry_date: today(), due_date: '', notes: ''
    });
    setModal('entry');
  };

  const accountName = id => accounts.find(item => item.id === id)?.name || 'Conta';

  if (loading) return <div className="finance-loading">Carregando financeiro...</div>;

  return (
    <div className="finance-page">
      <style>{`
        .finance-page{color:#eee7f5}.finance-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;margin-bottom:22px;flex-wrap:wrap}.finance-head h1{font-size:28px;margin:5px 0}.finance-head p{color:#a99bb8;margin:0}.finance-actions{display:flex;gap:9px;flex-wrap:wrap}.finance-btn{border:1px solid #49345e;background:#21172d;color:#eee7f5;border-radius:10px;padding:10px 13px;display:inline-flex;align-items:center;gap:7px;cursor:pointer;font-weight:600}.finance-btn.primary{background:#7c3aed;border-color:#8b5cf6;color:white}.finance-btn:disabled{opacity:.6;cursor:wait}.finance-tabs{display:flex;gap:7px;flex-wrap:wrap;margin:0 0 18px}.finance-tab{background:#17111f;border:1px solid #352541;color:#b9abc8;border-radius:9px;padding:9px 13px;cursor:pointer}.finance-tab.active{background:#352047;border-color:#8653b5;color:#fff}.finance-cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px;margin-bottom:18px}.finance-card{background:linear-gradient(145deg,#21172d,#17111f);border:1px solid #382748;border-radius:15px;padding:17px;min-width:0}.finance-card span{display:block;color:#a99bb8;font-size:12px;margin-bottom:9px}.finance-card strong{font-size:22px;display:block;overflow-wrap:anywhere}.finance-card small{display:block;color:#897c96;margin-top:7px}.finance-card-icon{width:34px;height:34px;border-radius:10px;background:#3b2850;display:grid;place-items:center;color:#d8b4fe;margin-bottom:12px}.finance-grid{display:grid;grid-template-columns:1.15fr .85fr;gap:15px}.finance-panel{background:#1b1423;border:1px solid #352541;border-radius:14px;padding:17px;min-width:0}.finance-panel h3{margin:0 0 5px;font-size:16px}.finance-panel>p{margin:0 0 15px;color:#9f91ad;font-size:12px}.finance-table-wrap{overflow:auto}.finance-table{width:100%;border-collapse:collapse;min-width:550px}.finance-table th,.finance-table td{padding:11px 9px;border-bottom:1px solid #33253e;text-align:left;font-size:12px;white-space:nowrap}.finance-table th{color:#9f91ad;font-weight:600}.finance-table td{color:#e9e0f1}.finance-muted{color:#988aa5!important}.finance-positive{color:#6ee7a5!important}.finance-negative{color:#fca5a5!important}.finance-pill{display:inline-flex;border-radius:30px;padding:4px 8px;background:#2d2238;color:#d8c8e7;font-size:10px}.finance-account-list{display:grid;gap:9px}.finance-account{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:12px;border:1px solid #352541;background:#21182b;border-radius:11px}.finance-account b{display:block;font-size:13px}.finance-account small{display:block;color:#9f91ad;margin-top:4px}.finance-account strong{font-size:14px;white-space:nowrap}.finance-empty{padding:25px;text-align:center;color:#9f91ad}.finance-toolbar{display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:13px}.finance-toolbar h3{margin:0}.finance-select,.finance-input,.finance-textarea{width:100%;background:#130e19;border:1px solid #443251;color:#f3eafa;border-radius:9px;padding:10px;outline:none}.finance-label{display:grid;gap:6px;color:#b9abc8;font-size:12px}.finance-form-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.finance-span-2{grid-column:span 2}.finance-modal-bg{position:fixed;inset:0;background:#050308c9;z-index:1200;display:grid;place-items:center;padding:15px}.finance-modal{width:min(560px,100%);max-height:92vh;overflow:auto;background:#21172b;border:1px solid #54396a;border-radius:16px;box-shadow:0 20px 70px #0009}.finance-modal-head{display:flex;justify-content:space-between;align-items:center;padding:17px 19px;border-bottom:1px solid #3a2a47}.finance-modal-head h3{margin:0}.finance-modal-head button{background:transparent;border:0;color:#d8cbe2;cursor:pointer}.finance-modal-body{padding:18px}.finance-modal-actions{display:flex;justify-content:flex-end;gap:9px;margin-top:17px}.finance-note{font-size:11px;color:#a99bb8;line-height:1.5;margin-top:10px}.finance-summary-line{display:flex;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid #33253e;font-size:12px}.finance-summary-line:last-child{border:0}.finance-loading{padding:50px;text-align:center;color:#b9abc8}.finance-alert{display:flex;gap:9px;align-items:flex-start;background:#30251a;border:1px solid #6b4b25;border-radius:10px;padding:12px;color:#f5d8a8;font-size:12px;margin-bottom:15px}
        @media(max-width:950px){.finance-cards{grid-template-columns:repeat(2,minmax(0,1fr))}.finance-grid{grid-template-columns:1fr}}
        @media(max-width:600px){.finance-cards{grid-template-columns:1fr 1fr;gap:8px}.finance-card{padding:12px}.finance-card strong{font-size:17px}.finance-form-grid{grid-template-columns:1fr}.finance-span-2{grid-column:auto}.finance-head h1{font-size:24px}.finance-actions{width:100%}.finance-actions .finance-btn{flex:1;justify-content:center}}
        @media(max-width:600px){
          .finance-table-wrap.finance-mobile-cards{overflow:visible}
          .finance-mobile-cards .finance-table{display:block;min-width:0;width:100%}
          .finance-mobile-cards .finance-table thead{display:none}
          .finance-mobile-cards .finance-table tbody{display:grid;gap:10px}
          .finance-mobile-cards .finance-table tbody tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px;padding:12px;border:1px solid #3b2d50;border-radius:12px;background:#21182b}
          .finance-mobile-cards .finance-table td{display:flex;flex-direction:column;gap:4px;min-width:0;padding:3px 0;white-space:normal;overflow-wrap:anywhere;border:0}
          .finance-mobile-cards .finance-table td:before{font-size:9px;color:#a99bb8;font-weight:700;text-transform:uppercase}
          .finance-summary-table td:nth-child(1):before,.finance-transactions-table td:nth-child(1):before,.finance-reservations-table td:nth-child(2):before{content:"Data"}
          .finance-summary-table td:nth-child(2):before,.finance-transactions-table td:nth-child(2):before{content:"Descrição"}
          .finance-summary-table td:nth-child(3):before,.finance-transactions-table td:nth-child(3):before{content:"Origem"}
          .finance-summary-table td:nth-child(4):before{content:"Valor"}
          .finance-transactions-table td:nth-child(4):before{content:"Forma"}
          .finance-transactions-table td:nth-child(5):before{content:"Valor"}
          .finance-payables-table td:nth-child(1):before,.finance-receivables-table td:nth-child(1):before{content:"Descrição"}
          .finance-reservations-table td:nth-child(1):before{content:"Compra"}
          .finance-reservations-table td:nth-child(3):before{content:"Status"}
          .finance-reservations-table td:nth-child(4):before{content:"Valor reservado"}
          .finance-payables-table td:nth-child(2):before,.finance-receivables-table td:nth-child(2):before{content:"Vencimento"}
          .finance-payables-table td:nth-child(3):before{content:"Origem"}
          .finance-payables-table td:nth-child(4):before,.finance-receivables-table td:nth-child(3):before{content:"Valor"}
          .finance-fees-table td:nth-child(1):before{content:"Provedor"}
          .finance-fees-table td:nth-child(2):before{content:"Canal"}
          .finance-fees-table td:nth-child(3):before{content:"Bandeira"}
          .finance-fees-table td:nth-child(4):before{content:"Modalidade"}
          .finance-fees-table td:nth-child(5):before{content:"Taxa"}
          .finance-fees-table td:nth-child(6):before{content:"Status"}
          .finance-fees-table td:nth-child(7){grid-column:1/-1;flex-direction:row;flex-wrap:wrap;justify-content:flex-end}
          .finance-fees-table td:nth-child(7):before{content:"Ações"}
          .finance-categories-table td:nth-child(1):before{content:"Categoria"}
          .finance-categories-table td:nth-child(2):before{content:"Tipo"}
          .finance-summary-table,.finance-transactions-table,.finance-payables-table,.finance-receivables-table,.finance-fees-table,.finance-categories-table{overflow:visible}
          .finance-summary-table .finance-table,.finance-transactions-table .finance-table,.finance-payables-table .finance-table,.finance-receivables-table .finance-table,.finance-fees-table .finance-table,.finance-categories-table .finance-table{display:block;min-width:0;width:100%}
          .finance-summary-table .finance-table thead,.finance-transactions-table .finance-table thead,.finance-payables-table .finance-table thead,.finance-receivables-table .finance-table thead,.finance-fees-table .finance-table thead,.finance-categories-table .finance-table thead{display:none}
          .finance-summary-table .finance-table tbody,.finance-transactions-table .finance-table tbody,.finance-payables-table .finance-table tbody,.finance-receivables-table .finance-table tbody,.finance-fees-table .finance-table tbody,.finance-categories-table .finance-table tbody{display:grid;gap:10px}
          .finance-summary-table .finance-table tbody tr,.finance-transactions-table .finance-table tbody tr,.finance-payables-table .finance-table tbody tr,.finance-receivables-table .finance-table tbody tr,.finance-fees-table .finance-table tbody tr,.finance-categories-table .finance-table tbody tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px;padding:12px;border:1px solid #3b2d50;border-radius:12px;background:#21182b}
          .finance-summary-table .finance-table td,.finance-transactions-table .finance-table td,.finance-payables-table .finance-table td,.finance-receivables-table .finance-table td,.finance-fees-table .finance-table td,.finance-categories-table .finance-table td{display:flex;flex-direction:column;gap:4px;min-width:0;padding:3px 0;white-space:normal;overflow-wrap:anywhere;border:0}
        }
        @media(max-width:600px){.finance-reservations-table{overflow:visible}.finance-reservations-table .finance-table{display:block;min-width:0;width:100%}.finance-reservations-table .finance-table thead{display:none}.finance-reservations-table .finance-table tbody{display:grid;gap:10px}.finance-reservations-table .finance-table tbody tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px;padding:12px;border:1px solid #3b2d50;border-radius:12px;background:#21182b}.finance-reservations-table .finance-table td{display:flex;flex-direction:column;gap:4px;min-width:0;padding:3px 0;white-space:normal;overflow-wrap:anywhere;border:0}.finance-reservations-table .finance-table td:nth-child(1):before{content:'Compra';font-size:9px;color:#a99bb8;font-weight:700;text-transform:uppercase}.finance-reservations-table .finance-table td:nth-child(2):before{content:'Data';font-size:9px;color:#a99bb8;font-weight:700;text-transform:uppercase}.finance-reservations-table .finance-table td:nth-child(3):before{content:'Status';font-size:9px;color:#a99bb8;font-weight:700;text-transform:uppercase}.finance-reservations-table .finance-table td:nth-child(4):before{content:'Valor reservado';font-size:9px;color:#a99bb8;font-weight:700;text-transform:uppercase}}
        @media(max-width:380px){.finance-summary-table .finance-table tbody tr,.finance-transactions-table .finance-table tbody tr,.finance-payables-table .finance-table tbody tr,.finance-receivables-table .finance-table tbody tr,.finance-fees-table .finance-table tbody tr,.finance-categories-table .finance-table tbody tr{grid-template-columns:1fr}.finance-fees-table td:nth-child(7){grid-column:1}}
      `}</style>

      <div className="finance-head">
        <div>
          <div className="eyebrow">CONTROLE FINANCEIRO</div>
          <h1>Financeiro</h1>
          <p>Entradas, saídas, contas e movimentações da B&L Studio.</p>
        </div>
        <div className="finance-actions">
          <button className="finance-btn" onClick={() => openEntry('income')}><Plus size={16}/> Receita</button>
          <button className="finance-btn" onClick={() => openEntry('expense')}><Plus size={16}/> Despesa</button>
          <button className="finance-btn primary" onClick={() => { setTransferForm({ from_account_id: accounts[0]?.id || '', to_account_id: accounts[1]?.id || '', amount: '', transfer_date: today(), notes: '' }); setModal('transfer'); }}><ArrowLeftRight size={16}/> Transferir</button>
        </div>
      </div>

      <div className="finance-tabs">
        {[
          ['overview', 'Resumo'], ['transactions', 'Fluxo de caixa'],
          ['payables', 'Contas a pagar'], ['receivables', 'Contas a receber'],
          ['accounts', 'Contas'], ['categories', 'Categorias'],
          ['fees', 'Taxas de pagamento']
        ].map(([id, label]) => <button key={id} className={`finance-tab ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}>{label}</button>)}
      </div>

      {tab === 'overview' && <>
        <div className="finance-cards">
          <div className="finance-card"><div className="finance-card-icon"><Wallet size={18}/></div><span>Saldo total das contas</span><strong>{money(cashPosition.total)}</strong><small>Saldo efetivo das contas e movimentações</small></div>
          <div className="finance-card"><div className="finance-card-icon"><Package size={18}/></div><span>Valor reservado · compras em trânsito</span><strong>{money(cashPosition.reserved)}</strong><small>Compras aguardando recebimento</small></div>
          <div className="finance-card"><div className="finance-card-icon"><CircleDollarSign size={18}/></div><span>Disponível para rotação</span><strong>{money(cashPosition.available)}</strong><small>Saldo total menos reservas de compras</small></div>
          <div className="finance-card"><div className="finance-card-icon"><TrendingUp size={18}/></div><span>Entradas recebidas</span><strong className="finance-positive">{money(totals.income)}</strong><small>Vendas, consignação e receitas manuais</small></div>
          <div className="finance-card"><div className="finance-card-icon"><TrendingDown size={18}/></div><span>Saídas pagas</span><strong className="finance-negative">{money(totals.expense)}</strong><small>Compras, despesas manuais e taxas de cartão</small></div>
          <div className="finance-card"><div className="finance-card-icon"><CircleDollarSign size={18}/></div><span>Resultado operacional recebido</span><strong>{money(totals.income - totals.expense)}</strong><small>Entradas recebidas menos saídas pagas</small></div>
        </div>
        <div className="finance-grid">
          <section className="finance-panel">
            <h3>Movimentações recentes</h3><p>Pagamentos e recebimentos efetivamente registrados.</p>
            {transactions.length === 0 ? <div className="finance-empty">Ainda não há movimentações.</div> : <div className="finance-table-wrap finance-summary-table"><table className="finance-table"><thead><tr><th>Data</th><th>Descrição</th><th>Origem</th><th>Valor</th></tr></thead><tbody>{transactions.slice(0, 7).map(item => <tr key={item.id}><td><span>{dateLabel(item.date)}</span><small style={{ display: 'block', marginTop: 3, opacity: 0.72 }}>{timeLabel(item.createdAt)}</small></td><td>{item.description}</td><td><span className="finance-pill">{item.source}</span></td><td className={item.type === 'expense' ? 'finance-negative' : item.type === 'income' ? 'finance-positive' : ''}>{item.type === 'expense' ? '− ' : item.type === 'income' ? '+ ' : ''}{money(item.amount)}</td></tr>)}</tbody></table></div>}
          </section>
          <section className="finance-panel">
            <h3>Saldos por conta</h3><p>Valores calculados a partir dos registros financeiros.</p>
            <div className="finance-account-list">{accounts.map(account => <div className="finance-account" key={account.id}><div><b>{account.name}</b><small>{account.account_type === 'cash' ? 'Dinheiro' : account.account_type === 'pix' ? 'PIX' : account.account_type === 'bank' ? 'Transferências bancárias' : account.account_type === 'debit_card' ? 'A receber da adquirente' : account.account_type === 'credit_card' ? 'A receber da adquirente' : 'Outras movimentações'}</small></div><strong>{money(accountBalances[account.id] || 0)}</strong></div>)}</div>
          </section>
        </div>
        <section className="finance-panel" style={{ marginTop: 15 }}>
          <h3>Compras em rotação</h3>
          <p>Valores comprometidos em compras que ainda aguardam recebimento. A reserva é liberada quando todos os itens forem recebidos ou a compra for cancelada.</p>
          {purchases.filter(purchase => ['pending', 'partially_received'].includes(purchase.status)).length === 0 ? <div className="finance-empty">Nenhuma compra aguardando recebimento.</div> : <div className="finance-table-wrap finance-reservations-table"><table className="finance-table"><thead><tr><th>Compra</th><th>Data</th><th>Status</th><th>Valor reservado</th></tr></thead><tbody>{purchases.filter(purchase => ['pending', 'partially_received'].includes(purchase.status)).map(purchase => { const paid = validPurchasePayments.filter(item => item.purchase_id === purchase.id).reduce((sum, item) => sum + Number(item.amount || 0), 0); const reserved = Math.max(0, Number(purchase.total_amount || 0) - paid); return reserved > 0 ? <tr key={purchase.id}><td>Compra #{purchase.purchase_number || purchase.id.slice(0, 8)}</td><td>{dateLabel(purchase.purchase_date)}</td><td><span className="finance-pill">{purchase.status === 'partially_received' ? 'Recebimento parcial' : 'Aguardando recebimento'}</span></td><td className="finance-negative">{money(reserved)}</td></tr> : null; })}</tbody></table></div>}
        </section>
        <div className="finance-grid" style={{ marginTop: 15 }}>
          <section className="finance-panel"><h3>Contas a pagar</h3><p>Valores ainda não pagos.</p><div className="finance-summary-line"><span>Compras pendentes</span><b>{money(totals.purchaseOutstanding)}</b></div><div className="finance-summary-line"><span>Despesas manuais pendentes</span><b>{money(totals.manualPayable)}</b></div><div className="finance-summary-line"><strong>Total a pagar</strong><strong className="finance-negative">{money(totals.payable)}</strong></div></section>
          <section className="finance-panel"><h3>Contas a receber</h3><p>Valores que ainda devem entrar.</p><div className="finance-summary-line"><span>Consignação pendente</span><b>{money(totals.consignmentOutstanding)}</b></div><div className="finance-summary-line"><span>Receitas manuais pendentes</span><b>{money(totals.manualReceivable)}</b></div><div className="finance-summary-line"><strong>Total a receber</strong><strong className="finance-positive">{money(totals.receivable)}</strong></div></section>
        </div>
      </>}

      {tab === 'transactions' && <section className="finance-panel"><div className="finance-toolbar"><div><h3>Fluxo de caixa</h3><p className="finance-muted">Vendas, pagamentos, recebimentos, lançamentos e transferências.</p></div><select className="finance-select" style={{ width: 180 }} value={filter} onChange={e => setFilter(e.target.value)}><option value="all">Todas as movimentações</option><option value="income">Entradas</option><option value="expense">Saídas</option><option value="transfer">Transferências</option></select></div><div className="finance-table-wrap finance-transactions-table"><table className="finance-table"><thead><tr><th>Data</th><th>Descrição</th><th>Origem</th><th>Forma</th><th>Valor</th></tr></thead><tbody>{filteredTransactions.map(item => <tr key={item.id}><td><span>{dateLabel(item.date)}</span><small style={{ display: 'block', marginTop: 3, opacity: 0.72 }}>{timeLabel(item.createdAt)}</small></td><td>{item.description}</td><td>{item.source}</td><td>{item.method}</td><td className={item.type === 'expense' ? 'finance-negative' : item.type === 'income' ? 'finance-positive' : ''}>{item.type === 'expense' ? '− ' : item.type === 'income' ? '+ ' : ''}{money(item.amount)}</td></tr>)}</tbody></table>{filteredTransactions.length === 0 && <div className="finance-empty">Nenhuma movimentação encontrada.</div>}</div></section>}

      {tab === 'payables' && <section className="finance-panel"><div className="finance-toolbar"><div><h3>Contas a pagar</h3><p className="finance-muted">Compras não canceladas e despesas manuais pendentes.</p></div><button className="finance-btn primary" onClick={() => openEntry('expense', 'pending')}><Plus size={15}/> Nova conta a pagar</button></div><div className="finance-table-wrap finance-payables-table"><table className="finance-table"><thead><tr><th>Descrição</th><th>Vencimento</th><th>Origem</th><th>Saldo pendente</th></tr></thead><tbody>{purchases.map(purchase => { const paid = validPurchasePayments.filter(item => item.purchase_id === purchase.id).reduce((sum, item) => sum + Number(item.amount || 0), 0); const pending = Math.max(0, Number(purchase.total_amount || 0) - paid); return pending > 0 ? <tr key={purchase.id}><td>Compra {purchase.id.slice(0, 8)}</td><td>{dateLabel(purchase.due_date)}</td><td>Compras</td><td className="finance-negative">{money(pending)}</td></tr> : null; })}{entries.filter(item => item.entry_type === 'expense' && item.status === 'pending').map(item => <tr key={item.id}><td>{item.description}</td><td>{dateLabel(item.due_date)}</td><td>Manual</td><td className="finance-negative">{money(item.amount)}</td></tr>)}</tbody></table>{totals.payable === 0 && <div className="finance-empty">Nenhuma conta pendente.</div>}</div></section>}

      {tab === 'receivables' && <section className="finance-panel"><div className="finance-toolbar"><div><h3>Contas a receber</h3><p className="finance-muted">Saldo de consignação e receitas manuais ainda não recebidas.</p></div><button className="finance-btn primary" onClick={() => openEntry('income', 'pending')}><Plus size={15}/> Nova conta a receber</button></div><div className="finance-alert"><AlertCircle size={17}/> As vendas informadas pelas lojas parceiras são consideradas valores a receber. Só os registros em pagamentos de consignação entram como dinheiro recebido.</div><div className="finance-summary-line"><span>Vendas informadas em consignação</span><b>{money(totals.consignmentSold)}</b></div><div className="finance-summary-line"><span>Pagamentos recebidos das lojas</span><b className="finance-positive">{money(totals.consignmentReceived)}</b></div><div className="finance-summary-line"><strong>Saldo de consignação a receber</strong><strong>{money(totals.consignmentOutstanding)}</strong></div><div className="finance-table-wrap finance-receivables-table" style={{ marginTop: 15 }}><table className="finance-table"><thead><tr><th>Descrição</th><th>Vencimento</th><th>Valor</th></tr></thead><tbody>{entries.filter(item => item.entry_type === 'income' && item.status === 'pending').map(item => <tr key={item.id}><td>{item.description}</td><td>{dateLabel(item.due_date)}</td><td className="finance-positive">{money(item.amount)}</td></tr>)}</tbody></table></div></section>}

      {tab === 'accounts' && <section className="finance-panel"><div className="finance-toolbar"><div><h3>Contas financeiras</h3><p className="finance-muted">Contas separadas por origem do dinheiro.</p></div><div className="finance-actions"><button className="finance-btn" onClick={() => openEntry('opening_balance')}><Plus size={15}/> Informar saldo inicial</button><button className="finance-btn" onClick={() => { setTransferForm({ from_account_id: accounts[0]?.id || '', to_account_id: accounts[1]?.id || '', amount: '', transfer_date: today(), notes: '' }); setModal('transfer'); }}><ArrowLeftRight size={15}/> Transferir entre contas</button></div></div><div className="finance-account-list">{accounts.map(account => <div className="finance-account" key={account.id}><div><b>{account.name}</b><small>{account.account_type}</small></div><strong>{money(accountBalances[account.id] || 0)}</strong></div>)}</div><p className="finance-note">O saldo inicial é um registro de abertura, não uma receita. Os saldos de cartões representam o valor líquido a receber da operadora. As taxas são calculadas a partir dos pagamentos e aparecem como despesas automaticamente. Quando houver repasse, transfira o valor líquido da conta de cartão para Banco ou PIX.</p></section>}

      

{tab === 'fees' && <section className="finance-panel">
  <div className="finance-toolbar">
    <div>
      <h3>Taxas de pagamento · InfinitePay</h3>
      <p className="finance-muted">
        Gerencie provedores, bandeiras, modalidades, canais e percentuais.
      </p>
    </div>

    <div className="finance-actions">
      <button className="finance-btn" onClick={load} disabled={busy}>
        <RefreshCw size={15}/> Atualizar
      </button>
      <button
        className="finance-btn primary"
        onClick={() => openFeeEditor(null)}
        disabled={busy}
      >
        <Plus size={15}/> Nova taxa
      </button>
    </div>
  </div>

  {feeSettingsError && (
    <div className="finance-alert">
      <AlertCircle size={17}/>
      Não foi possível carregar as configurações: {feeSettingsError}
    </div>
  )}

  {!feeSettingsError && paymentFeeSettings.length === 0 && (
    <div className="finance-empty">Nenhuma taxa cadastrada.</div>
  )}

  {paymentFeeSettings.length > 0 && (
    <div className="finance-table-wrap finance-fees-table">
      <table className="finance-table">
        <thead>
          <tr>
            <th>Provedor</th>
            <th>Canal</th>
            <th>Bandeira</th>
            <th>Modalidade</th>
            <th>Taxa (%)</th>
            <th>Status</th>
            <th>Ações</th>
          </tr>
        </thead>
        <tbody>
          {paymentFeeSettings.map(setting => (
            <tr key={setting.id}>
              <td>{setting.provider}</td>
              <td>
                {setting.payment_channel === 'payment_link'
                  ? 'Link de pagamento'
                  : 'InfiniteTap'}
              </td>
              <td>{setting.card_brand}</td>
              <td>
                {setting.payment_method === 'debit_card'
                  ? 'Débito'
                  : setting.payment_method === 'credit_card'
                    ? 'Crédito'
                    : 'Link'}
              </td>
              <td>{Number(setting.fee_rate).toFixed(2)}%</td>
              <td>
                <span className="finance-pill">
                  {setting.is_active ? 'Ativa' : 'Inativa'}
                </span>
              </td>
              <td>
                <div className="finance-actions">
                  <button
                    className="finance-btn"
                    disabled={busy}
                    onClick={() => openFeeEditor(setting)}
                  >
                    Editar
                  </button>

                  <button
                    className="finance-btn"
                    disabled={busy}
                    onClick={() => updateFeeSetting(setting, {
                      is_active: !setting.is_active
                    })}
                  >
                    {setting.is_active ? 'Desativar' : 'Ativar'}
                  </button>

                  <button
                    type="button"
                    className="finance-btn"
                    disabled={busy}
                    style={{ color: '#f87171', borderColor: '#dc2626' }}
                    onClick={() => deleteFeeSetting(setting)}
                  >
                    Excluir
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )}

  <div className="finance-alert" style={{ marginTop: 15 }}>
    <AlertCircle size={17}/>
    As alterações afetam somente novas vendas. O histórico de taxas já aplicado
    aos pagamentos permanece preservado. O PDV continua selecionando
    automaticamente a maior taxa ativa da modalidade.
  </div>
</section>}


      {tab === 'categories' && <section className="finance-panel"><div className="finance-toolbar"><div><h3>Categorias</h3><p className="finance-muted">Organize receitas e despesas manuais.</p></div><button className="finance-btn primary" onClick={() => setModal('category')}><Plus size={15}/> Nova categoria</button></div><div className="finance-table-wrap finance-categories-table"><table className="finance-table"><thead><tr><th>Categoria</th><th>Tipo</th></tr></thead><tbody>{categories.map(item => <tr key={item.id}><td><Tag size={14} style={{ verticalAlign: 'middle', marginRight: 7 }}/>{item.name}</td><td><span className="finance-pill">{item.entry_type === 'income' ? 'Receita' : 'Despesa'}</span></td></tr>)}</tbody></table></div></section>}

      
{modal === 'fee' && (
  <div
    className="finance-modal-bg"
    onMouseDown={e => {
      if (e.target === e.currentTarget) setModal('');
    }}
  >
    <div className="finance-modal">
      <div className="finance-modal-head">
        <h3>{editingFeeId ? 'Editar taxa de pagamento' : 'Nova taxa de pagamento'}</h3>
        <button type="button" onClick={() => setModal('')}>
          <X size={19}/>
        </button>
      </div>

      <form className="finance-modal-body" onSubmit={saveFeeSetting}>
        <div className="finance-form-grid">
          <label className="finance-label finance-span-2">
            Provedor
            <input
              className="finance-input"
              required
              value={feeForm.provider}
              onChange={e => setFeeForm(old => ({
                ...old,
                provider: e.target.value
              }))}
              placeholder="Ex.: InfinitePay"
            />
          </label>

          <label className="finance-label">
            Canal de pagamento
            <select
              className="finance-select"
              value={feeForm.payment_channel}
              onChange={e => setFeeForm(old => ({
                ...old,
                payment_channel: e.target.value,
                payment_method: e.target.value === 'payment_link'
                  ? 'payment_link'
                  : old.payment_method === 'payment_link'
                    ? 'debit_card'
                    : old.payment_method,
                card_brand: e.target.value === 'payment_link'
                  ? 'Link de pagamento'
                  : old.payment_channel === 'payment_link'
                    ? 'Visa/Mastercard'
                    : old.card_brand
              }))}
            >
              <option value="infinite_tap">InfiniteTap (presencial)</option>
              <option value="payment_link">Link de pagamento</option>
            </select>
          </label>

          <label className="finance-label">
            Modalidade
            <select
              className="finance-select"
              value={feeForm.payment_method}
              disabled={feeForm.payment_channel === 'payment_link'}
              onChange={e => setFeeForm(old => ({
                ...old,
                payment_method: e.target.value
              }))}
            >
              <option value="debit_card">Débito</option>
              <option value="credit_card">Crédito</option>
            </select>
          </label>

          <label className="finance-label finance-span-2">
            Bandeira / identificação
            <input
              className="finance-input"
              required
              value={feeForm.card_brand}
              onChange={e => setFeeForm(old => ({
                ...old,
                card_brand: e.target.value
              }))}
              placeholder="Ex.: Visa/Mastercard, Elo ou AmEx"
            />
          </label>

          <label className="finance-label">
            Taxa (%)
            <input
              className="finance-input"
              type="number"
              min="0"
              max="100"
              step="0.01"
              required
              value={feeForm.fee_rate}
              onChange={e => setFeeForm(old => ({
                ...old,
                fee_rate: e.target.value
              }))}
              placeholder="Ex.: 2.58"
            />
          </label>

          <label className="finance-label">
            Status
            <select
              className="finance-select"
              value={feeForm.is_active ? 'active' : 'inactive'}
              onChange={e => setFeeForm(old => ({
                ...old,
                is_active: e.target.value === 'active'
              }))}
            >
              <option value="active">Ativa</option>
              <option value="inactive">Inativa</option>
            </select>
          </label>
        </div>

        <p className="finance-note">
          O PDV usa automaticamente a maior taxa ativa de cada modalidade
          no InfiniteTap. O Link de pagamento permanece separado.
          Vendas anteriores não são alteradas.
        </p>

        <div className="finance-modal-actions">
          <button
            type="button"
            className="finance-btn"
            onClick={() => setModal('')}
          >
            Cancelar
          </button>
          <button
            className="finance-btn primary"
            disabled={busy}
          >
            {busy ? 'Salvando...' : 'Salvar taxa'}
          </button>
        </div>
      </form>
    </div>
  </div>
)}

      
      {modal === 'entry' && <div className="finance-modal-bg" onMouseDown={e => { if (e.target === e.currentTarget) setModal(''); }}><div className="finance-modal"><div className="finance-modal-head"><h3>{entryForm.entry_type === 'opening_balance' ? 'Informar saldo inicial' : entryForm.entry_type === 'income' ? 'Novo lançamento de receita' : 'Novo lançamento de despesa'}</h3><button onClick={() => setModal('')}><X size={19}/></button></div><form className="finance-modal-body" onSubmit={saveEntry}><div className="finance-form-grid"><label className="finance-label finance-span-2">Descrição<input className="finance-input" required value={entryForm.description} onChange={e => setEntryForm(old => ({ ...old, description: e.target.value }))} placeholder="Ex.: Compra de embalagem"/></label><label className="finance-label">Valor (R$)<CurrencyInput className="finance-input" required value={entryForm.amount} onChange={value => setEntryForm(old => ({ ...old, amount: value }))}/></label>{entryForm.entry_type !== 'opening_balance' && <label className="finance-label">Situação<select className="finance-select" value={entryForm.status} onChange={e => setEntryForm(old => ({ ...old, status: e.target.value, account_id: e.target.value === 'paid' ? (old.account_id || accounts[0]?.id || '') : '' }))}><option value="paid">Já pago / recebido</option><option value="pending">Pendente</option></select></label>}{entryForm.entry_type !== 'opening_balance' && <label className="finance-label">Categoria<select className="finance-select" value={entryForm.category_id} onChange={e => setEntryForm(old => ({ ...old, category_id: e.target.value }))}><option value="">Sem categoria</option>{categories.filter(item => item.entry_type === entryForm.entry_type).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}{entryForm.status === 'paid' ? <label className="finance-label">Conta<select className="finance-select" required value={entryForm.account_id} onChange={e => setEntryForm(old => ({ ...old, account_id: e.target.value }))}>{accounts.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label> : <label className="finance-label">Vencimento<input className="finance-input" type="date" value={entryForm.due_date} onChange={e => setEntryForm(old => ({ ...old, due_date: e.target.value }))}/></label>}<label className="finance-label">{entryForm.entry_type === 'opening_balance' ? 'Data de referência do saldo' : entryForm.status === 'paid' ? 'Data do pagamento' : 'Data do lançamento'}<input className="finance-input" type="date" value={entryForm.entry_date} onChange={e => setEntryForm(old => ({ ...old, entry_date: e.target.value }))}/></label><label className="finance-label finance-span-2">Observações<textarea className="finance-textarea" rows="2" value={entryForm.notes} onChange={e => setEntryForm(old => ({ ...old, notes: e.target.value }))}/></label></div><div className="finance-modal-actions"><button type="button" className="finance-btn" onClick={() => setModal('')}>Cancelar</button><button className="finance-btn primary" disabled={busy}>{busy ? 'Salvando...' : 'Salvar lançamento'}</button></div></form></div></div>}

      {modal === 'transfer' && <div className="finance-modal-bg" onMouseDown={e => { if (e.target === e.currentTarget) setModal(''); }}><div className="finance-modal"><div className="finance-modal-head"><h3>Transferir entre contas</h3><button onClick={() => setModal('')}><X size={19}/></button></div><form className="finance-modal-body" onSubmit={saveTransfer}><div className="finance-form-grid"><label className="finance-label finance-span-2">Conta de origem<select className="finance-select" required value={transferForm.from_account_id} onChange={e => setTransferForm(old => ({ ...old, from_account_id: e.target.value }))}><option value="">Selecione</option>{accounts.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label className="finance-label finance-span-2">Conta de destino<select className="finance-select" required value={transferForm.to_account_id} onChange={e => setTransferForm(old => ({ ...old, to_account_id: e.target.value }))}><option value="">Selecione</option>{accounts.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label className="finance-label">Valor (R$)<CurrencyInput className="finance-input" required value={transferForm.amount} onChange={value => setTransferForm(old => ({ ...old, amount: value }))}/></label><label className="finance-label">Data<input className="finance-input" type="date" value={transferForm.transfer_date} onChange={e => setTransferForm(old => ({ ...old, transfer_date: e.target.value }))}/></label><label className="finance-label finance-span-2">Observações<input className="finance-input" value={transferForm.notes} onChange={e => setTransferForm(old => ({ ...old, notes: e.target.value }))}/></label></div><p className="finance-note">A transferência altera o saldo das duas contas, mas não é registrada como receita ou despesa.</p><div className="finance-modal-actions"><button type="button" className="finance-btn" onClick={() => setModal('')}>Cancelar</button><button className="finance-btn primary" disabled={busy}>{busy ? 'Transferindo...' : 'Confirmar transferência'}</button></div></form></div></div>}

      {modal === 'category' && <div className="finance-modal-bg" onMouseDown={e => { if (e.target === e.currentTarget) setModal(''); }}><div className="finance-modal"><div className="finance-modal-head"><h3>Nova categoria</h3><button onClick={() => setModal('')}><X size={19}/></button></div><form className="finance-modal-body" onSubmit={saveCategory}><div className="finance-form-grid"><label className="finance-label finance-span-2">Nome<input className="finance-input" required value={categoryForm.name} onChange={e => setCategoryForm(old => ({ ...old, name: e.target.value }))}/></label><label className="finance-label finance-span-2">Tipo<select className="finance-select" value={categoryForm.entry_type} onChange={e => setCategoryForm(old => ({ ...old, entry_type: e.target.value }))}><option value="income">Receita</option><option value="expense">Despesa</option></select></label></div><div className="finance-modal-actions"><button type="button" className="finance-btn" onClick={() => setModal('')}>Cancelar</button><button className="finance-btn primary" disabled={busy}>{busy ? 'Salvando...' : 'Salvar categoria'}</button></div></form></div></div>}
    </div>
  );
}

export default Finance;
