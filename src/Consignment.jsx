import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle, CheckCircle2, ChevronDown, CreditCard, DollarSign, Printer,
  Package, Plus, RefreshCw, RotateCcw, Search, Send, Store, Trash2,
  Truck, Wallet, X, MessageCircle
} from 'lucide-react';
import { supabase } from './supabase';
import ConsignmentSettlement from './ConsignmentSettlement';

const PAYMENT_METHODS = [
  { value: 'cash', label: 'Dinheiro' },
  { value: 'pix', label: 'PIX' },
  { value: 'debit_card', label: 'Cartão de débito' },
  { value: 'credit_card', label: 'Cartão de crédito' },
  { value: 'transfer', label: 'Transferência' },
  { value: 'other', label: 'Outro' }
];

const money = value => Number(value || 0).toLocaleString('pt-BR', {
  style: 'currency', currency: 'BRL'
});

const quantity = value => Number(value || 0).toLocaleString('pt-BR', {
  maximumFractionDigits: 3
});

function localDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dateLabel(value) {
  if (!value) return '—';
  const [year, month, day] = String(value).slice(0, 10).split('-');
  return year && month && day ? `${day}/${month}/${year}` : '—';
}

function parseAmount(value) {
  if (typeof value === 'number') return value;
  return Number(String(value ?? '').trim().replace(',', '.')) || 0;
}

function variantLabel(variant) {
  const productName = variant.products?.name || 'Produto sem nome';
  const details = [variant.sku, variant.finish, variant.size, variant.style]
    .filter(Boolean).join(' · ');
  return details ? `${productName} — ${details}` : productName;
}

const baseInput = {
  width: '100%', boxSizing: 'border-box', background: '#110d19',
  border: '1px solid #49365f', borderRadius: 10, color: '#f4eaff',
  padding: '11px 12px', outline: 'none', minWidth: 0
};

const buttonBase = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
  borderRadius: 10, padding: '10px 14px', fontWeight: 700, cursor: 'pointer',
  border: '1px solid #49365f', background: '#241a32', color: '#f4eaff'
};

const panelStyle = {
  background: '#1a1424', border: '1px solid #352747', borderRadius: 16,
  padding: 18, minWidth: 0
};

function Field({ label, children }) {
  return (
    <label style={{ display: 'grid', gap: 7, color: '#cdbbe2', fontSize: 13, fontWeight: 650 }}>
      <span>{label}</span>
      {children}
    </label>
  );
}

function Status({ status }) {
  const map = {
    draft: ['Rascunho', '#d6b86a'],
    open: ['Em aberto', '#8ed6ad'],
    closed: ['Encerrada', '#b9a5d3'],
    cancelled: ['Cancelada', '#e59b9b']
  };
  const [label, color] = map[status] || [status || '—', '#b9a5d3'];
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', borderRadius: 99,
      padding: '4px 9px', fontSize: 11, fontWeight: 800, color,
      background: `${color}18`, border: `1px solid ${color}55` }}>
      {label}
    </span>
  );
}

export default function Consignment({ notify = () => {} }) {
  const [partners, setPartners] = useState([]);
  const [variants, setVariants] = useState([]);
  const [shipments, setShipments] = useState([]);
  const [items, setItems] = useState([]);
  const [sales, setSales] = useState([]);
  const [returns, setReturns] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [partnerId, setPartnerId] = useState('');
  const [selectedShipmentId, setSelectedShipmentId] = useState('');
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('remessas');
  const [overviewSearch, setOverviewSearch] = useState('');
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnItem, setReturnItem] = useState(null);
  const [returnQuantity, setReturnQuantity] = useState('1');
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [shipmentDate, setShipmentDate] = useState(localDate());
  const [shipmentNotes, setShipmentNotes] = useState('');
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [newQuantity, setNewQuantity] = useState('1');
  const [newPrice, setNewPrice] = useState('');
  const [draftItems, setDraftItems] = useState([]);
  const [adjustments, setAdjustments] = useState({});
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('pix');
  const [paymentDate, setPaymentDate] = useState(localDate());
  const [paymentNotes, setPaymentNotes] = useState('');

  const loadData = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const [partnerResult, variantResult, shipmentResult] = await Promise.all([
        supabase.from('customers')
          .select('id, name, customer_type, whatsapp, phone, city, state, notes')
          .eq('customer_type', 'business')
          .order('name', { ascending: true }),
        supabase.from('product_variants')
          .select('id, sku, barcode, size, finish, style, stock_quantity, wholesale_price, unit_cost, itp_unit_cost, products!inner(id, name, code, stock_control_enabled)')
          .order('sku', { ascending: true }),
        supabase.from('consignment_shipments')
          .select('id, customer_id, shipment_number, status, shipment_date, notes, stock_posted_at, created_at')
          .order('shipment_date', { ascending: false })
      ]);

      if (partnerResult.error) throw partnerResult.error;
      if (variantResult.error) throw variantResult.error;
      if (shipmentResult.error) throw shipmentResult.error;

      const partnerRows = partnerResult.data || [];
      const shipmentRows = shipmentResult.data || [];
      const shipmentIds = shipmentRows.map(row => row.id);

      let itemRows = [];
      let saleRows = [];
      let returnRows = [];
      if (shipmentIds.length) {
        const itemResult = await supabase.from('consignment_items')
          .select('id, shipment_id, variant_id, quantity_sent, agreed_unit_price, unit_cost_snapshot, created_at')
          .in('shipment_id', shipmentIds);
        if (itemResult.error) throw itemResult.error;
        itemRows = itemResult.data || [];

        const itemIds = itemRows.map(row => row.id);
        if (itemIds.length) {
          const [saleResult, returnResult] = await Promise.all([
            supabase.from('consignment_sales')
              .select('id, consignment_item_id, quantity_sold, unit_price_snapshot, sale_date, notes, created_at')
              .in('consignment_item_id', itemIds),
            supabase.from('consignment_returns')
              .select('id, consignment_item_id, quantity_returned, return_date, notes, created_at')
              .in('consignment_item_id', itemIds)
          ]);
          if (saleResult.error) throw saleResult.error;
          if (returnResult.error) throw returnResult.error;
          saleRows = saleResult.data || [];
          returnRows = returnResult.data || [];
        }
      }

      const paymentResult = await supabase.from('consignment_payments')
        .select('id, customer_id, amount, payment_method, payment_date, notes, created_at')
        .order('payment_date', { ascending: false });
      if (paymentResult.error) throw paymentResult.error;

      setPartners(partnerRows);
      setVariants((variantResult.data || []).filter(variant => variant.products?.stock_control_enabled !== false));
      setShipments(shipmentRows);
      setItems(itemRows);
      setSales(saleRows);
      setReturns(returnRows);
      setPayments(paymentResult.data || []);

      setPartnerId(current => current && partnerRows.some(row => row.id === current)
        ? current : (partnerRows[0]?.id || ''));
      setSelectedShipmentId(current => current && shipmentRows.some(row => row.id === current)
        ? current : '');
    } catch (loadError) {
      console.error('Erro ao carregar consignações:', loadError);
      setError(loadError.message || 'Não foi possível carregar os dados da consignação.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const partnersById = useMemo(() => new Map(partners.map(row => [row.id, row])), [partners]);
  const variantsById = useMemo(() => new Map(variants.map(row => [row.id, row])), [variants]);

  const partnerShipments = useMemo(() => shipments
    .filter(row => row.customer_id === partnerId)
    .map(shipment => ({
      ...shipment,
      customer: partnersById.get(shipment.customer_id),
      consignment_items: items.filter(item => item.shipment_id === shipment.id).map(item => {
        const itemSales = sales.filter(row => row.consignment_item_id === item.id);
        const itemReturns = returns.filter(row => row.consignment_item_id === item.id);
        const sent = Number(item.quantity_sent || 0);
        const sold = itemSales.reduce((sum, row) => sum + Number(row.quantity_sold || 0), 0);
        const returned = itemReturns.reduce((sum, row) => sum + Number(row.quantity_returned || 0), 0);
        return {
          ...item,
          variant: variantsById.get(item.variant_id),
          sales_history: itemSales,
          returns_history: itemReturns,
          quantity_sold_total: sold,
          quantity_returned_total: returned,
          quantity_available: Math.max(0, sent - sold - returned)
        };
      })
    })), [shipments, partnerId, partnersById, items, sales, returns, variantsById]);

  const selectedPartner = partnersById.get(partnerId) || null;
  const selectedShipment = partnerShipments.find(row => row.id === selectedShipmentId) || null;
  const partnerItemIds = useMemo(() => new Set(items
    .filter(item => shipments.some(shipment => shipment.id === item.shipment_id && shipment.customer_id === partnerId))
    .map(item => item.id)), [items, shipments, partnerId]);

  const partnerSales = useMemo(() => sales.filter(row => partnerItemIds.has(row.consignment_item_id)), [sales, partnerItemIds]);
  const partnerPayments = useMemo(() => payments.filter(row => row.customer_id === partnerId), [payments, partnerId]);
  const totalSales = partnerSales.reduce((sum, row) => sum + Number(row.quantity_sold || 0) * Number(row.unit_price_snapshot || 0), 0);
  const partnerConsignmentTotals = useMemo(() => {
    const confirmedShipments = partnerShipments.filter(row => row.stock_posted_at);
    let sentValue = 0, returnedValue = 0, sentCost = 0, returnedCost = 0;
    for (const shipment of confirmedShipments) {
      for (const item of shipment.consignment_items) {
        const qtySent = Number(item.quantity_sent || 0);
        const qtyReturned = Number(item.quantity_returned_total || 0);
        const price = Number(item.agreed_unit_price || 0);
        const cost = Number(item.unit_cost_snapshot ?? item.variant?.unit_cost ?? 0);
        sentValue += qtySent * price;
        returnedValue += qtyReturned * price;
        sentCost += qtySent * cost;
        returnedCost += qtyReturned * cost;
      }
    }
    return { sentValue, returnedValue, sentCost, returnedCost, totalCharged: sentValue - returnedValue, costWithPartner: sentCost - returnedCost };
  }, [partnerShipments]);
  const totalCharged = partnerConsignmentTotals.totalCharged;
  const totalCostWithPartner = partnerConsignmentTotals.costWithPartner;
  const totalReceived = partnerPayments.reduce((sum, row) => sum + Number(row.amount || 0), 0);
  // Pagamentos acima do devido permanecem como crédito do lojista e são consumidos por cobranças futuras.
  const outstanding = Math.max(0, totalCharged - totalReceived);
  const balanceOnAccount = Math.max(0, totalReceived - totalCharged);

  const monthlyFinancials = useMemo(() => {
    const months = new Map();
    const ensure = key => {
      if (!months.has(key)) months.set(key, { month: key, sentValue: 0, returnedValue: 0, received: 0, sentCost: 0, returnedCost: 0 });
      return months.get(key);
    };
    for (const shipment of partnerShipments.filter(row => row.stock_posted_at)) {
      const month = String(shipment.shipment_date || '').slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(month)) continue;
      const row = ensure(month);
      for (const item of shipment.consignment_items) {
        row.sentValue += Number(item.quantity_sent || 0) * Number(item.agreed_unit_price || 0);
        row.sentCost += Number(item.quantity_sent || 0) * Number(item.unit_cost_snapshot ?? item.variant?.unit_cost ?? 0);
      }
    }
    const itemShipment = new Map(partnerShipments.flatMap(shipment => shipment.consignment_items.map(item => [item.id, shipment])));
    for (const ret of returns) {
      const shipment = itemShipment.get(ret.consignment_item_id);
      if (!shipment?.stock_posted_at) continue;
      const item = shipment.consignment_items.find(row => row.id === ret.consignment_item_id);
      const month = String(ret.return_date || '').slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(month)) continue;
      const row = ensure(month);
      row.returnedValue += Number(ret.quantity_returned || 0) * Number(item?.agreed_unit_price || 0);
      row.returnedCost += Number(ret.quantity_returned || 0) * Number(item?.unit_cost_snapshot ?? item?.variant?.unit_cost ?? 0);
    }
    for (const payment of partnerPayments) {
      const month = String(payment.payment_date || '').slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(month)) continue;
      ensure(month).received += Number(payment.amount || 0);
    }
    let cumulative = 0;
    return [...months.values()].sort((a,b) => a.month.localeCompare(b.month)).map(row => {
      const generated = row.sentValue - row.returnedValue;
      cumulative += generated - row.received;
      return { ...row, generated, costNet: row.sentCost - row.returnedCost, monthBalance: generated - row.received, cumulative };
    }).reverse();
  }, [partnerShipments, returns, partnerPayments]);
  const totalAtPartner = partnerShipments.reduce((sum, shipment) => {
    if (shipment.status !== 'open' || !shipment.stock_posted_at) return sum;
    return sum + shipment.consignment_items.reduce((itemSum, item) => itemSum + item.quantity_available, 0);
  }, 0);

  // Visão geral: itens de remessas confirmadas e abertas que ainda não foram devolvidos (vendas informadas são opcionais).
  const allConsignmentItems = useMemo(() => shipments
    .filter(shipment => shipment.status === 'open' && shipment.stock_posted_at)
    .flatMap(shipment => items
      .filter(item => item.shipment_id === shipment.id)
      .map(item => {
        const itemSales = sales.filter(row => row.consignment_item_id === item.id);
        const itemReturns = returns.filter(row => row.consignment_item_id === item.id);
        const sent = Number(item.quantity_sent || 0);
        const sold = itemSales.reduce((sum, row) => sum + Number(row.quantity_sold || 0), 0);
        const returned = itemReturns.reduce((sum, row) => sum + Number(row.quantity_returned || 0), 0);
        const available = Math.max(0, sent - sold - returned);
        const variant = variantsById.get(item.variant_id);
        const partner = partnersById.get(shipment.customer_id);
        return {
          id: item.id,
          shipmentId: shipment.id,
          shipmentNumber: shipment.shipment_number,
          shipmentDate: shipment.shipment_date,
          partnerId: shipment.customer_id,
          partnerName: partner?.name || 'Loja não localizada',
          productName: variant?.products?.name || 'Produto sem nome',
          productCode: variant?.products?.code || '',
          sku: variant?.sku || '',
          finish: variant?.finish || '',
          size: variant?.size || '',
          style: variant?.style || '',
          sent,
          sold,
          returned,
          available
        };
      })
      .filter(item => item.available > 0))
    .sort((a, b) => a.productName.localeCompare(b.productName, 'pt-BR') || a.partnerName.localeCompare(b.partnerName, 'pt-BR')),
    [shipments, items, sales, returns, variantsById, partnersById]);

  const filteredOverviewItems = allConsignmentItems.filter(item => {
    const query = overviewSearch.trim().toLowerCase();
    if (!query) return true;
    return [item.productName, item.productCode, item.sku, item.finish, item.size, item.style,
      item.partnerName, item.shipmentNumber]
      .some(value => String(value || '').toLowerCase().includes(query));
  });
  const overviewTotalAtStores = allConsignmentItems.reduce((sum, item) => sum + item.available, 0);
  const overviewProductCount = new Set(allConsignmentItems.map(item => item.productName + '|' + item.sku)).size;
  const overviewPartnerCount = new Set(allConsignmentItems.map(item => item.partnerId)).size;
  const overviewShipmentCount = new Set(allConsignmentItems.map(item => item.shipmentId)).size;

  const filteredShipments = partnerShipments.filter(row => {
    const query = search.trim().toLowerCase();
    if (!query) return true;
    return [row.shipment_number, row.notes, row.status, row.shipment_date]
      .some(value => String(value || '').toLowerCase().includes(query));
  });

  const selectedVariant = variantsById.get(selectedVariantId);

  useEffect(() => {
    if (!selectedVariant) {
      setNewPrice('');
      return;
    }
    setNewPrice(String(Number(selectedVariant.wholesale_price || 0).toFixed(2)));
  }, [selectedVariantId]);

  function resetCreateForm() {
    setDraftItems([]);
    setShipmentDate(localDate());
    setShipmentNotes('');
    setSelectedVariantId('');
    setNewQuantity('1');
    setNewPrice('');
  }

  function addDraftItem() {
    const qty = Number(newQuantity);
    const price = parseAmount(newPrice);
    if (!selectedVariant) {
      setError('Selecione um produto para adicionar à remessa.');
      return;
    }
    if (!Number.isInteger(qty) || qty <= 0) {
      setError('Informe uma quantidade inteira maior que zero.');
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setError('Informe um preço válido, igual ou maior que zero.');
      return;
    }

    setDraftItems(current => {
      const existing = current.find(row => row.variant_id === selectedVariant.id);
      if (existing) return current.map(row => row.variant_id === selectedVariant.id
        ? { ...row, quantity: row.quantity + qty, agreed_unit_price: price }
        : row);
      return [...current, {
        variant_id: selectedVariant.id,
        quantity: qty,
        agreed_unit_price: price,
        variant: selectedVariant
      }];
    });
    setError('');
    setSelectedVariantId('');
    setNewQuantity('1');
    setNewPrice('');
  }

  async function createShipment(event) {
    event.preventDefault();
    if (!partnerId) return setError('Selecione o lojista que receberá a remessa.');
    if (!draftItems.length) return setError('Adicione pelo menos um produto à remessa.');
    if (!shipmentDate) return setError('Informe a data da remessa.');

    setSaving(true);
    setError('');
    setMessage('');
    let shipmentId = null;
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData?.user?.id) throw new Error('Sua sessão expirou. Entre novamente no sistema.');

      const { data: shipment, error: shipmentError } = await supabase
        .from('consignment_shipments')
        .insert({
          user_id: authData.user.id,
          customer_id: partnerId,
          status: 'draft',
          shipment_date: shipmentDate,
          notes: shipmentNotes.trim() || null
        })
        .select('id, shipment_number')
        .single();
      if (shipmentError) throw shipmentError;
      shipmentId = shipment.id;

      const rows = draftItems.map(row => ({
        user_id: authData.user.id,
        shipment_id: shipment.id,
        variant_id: row.variant_id,
        quantity_sent: row.quantity,
        agreed_unit_price: row.agreed_unit_price,
        unit_cost_snapshot: Number(row.variant?.itp_unit_cost || row.variant?.unit_cost || 0)
      }));
      const { error: itemError } = await supabase.from('consignment_items').insert(rows);
      if (itemError) throw itemError;

      const { error: confirmError } = await supabase.rpc('confirm_consignment_shipment', {
        p_shipment_id: shipment.id
      });
      if (confirmError) throw confirmError;

      setMessage(`Remessa #${shipment.shipment_number} confirmada. O estoque foi movimentado pelo Supabase.`);
      setShowCreate(false);
      resetCreateForm();
      setSelectedShipmentId(shipment.id);
      await loadData(true);
      notify(`Remessa #${shipment.shipment_number} confirmada com sucesso.`);
    } catch (saveError) {
      console.error('Erro ao criar remessa:', saveError);
      const errorMessage = shipmentId
        ? `Não foi possível concluir a remessa. O rascunho #${shipmentId} pode ter sido criado; atualize a lista antes de tentar novamente. Detalhe: ${saveError.message}`
        : (saveError.message || 'Não foi possível criar a remessa.');
      await loadData(true);
      setError(errorMessage);
    } finally {
      setSaving(false);
    }
  }

  async function confirmDraftShipment() {
    if (!selectedShipment || selectedShipment.status !== 'draft') return;
    if (!selectedShipment.consignment_items.length) {
      setError('Este rascunho ainda não possui itens. Crie uma nova remessa com os produtos desejados.');
      return;
    }
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const { error: confirmError } = await supabase.rpc('confirm_consignment_shipment', {
        p_shipment_id: selectedShipment.id
      });
      if (confirmError) throw confirmError;
      setMessage(`Remessa #${selectedShipment.shipment_number} confirmada. O estoque foi movimentado pelo Supabase.`);
      await loadData(true);
    } catch (confirmError) {
      console.error('Erro ao confirmar rascunho de consignação:', confirmError);
      setError(confirmError.message || 'Não foi possível confirmar a remessa.');
    } finally {
      setSaving(false);
    }
  }

  async function registerAdjustment(action) {
    if (!selectedShipment || selectedShipment.status !== 'open' || !selectedShipment.stock_posted_at) {
      setError('Somente remessas confirmadas e abertas podem receber vendas ou devoluções.');
      return;
    }
    const selectedRows = selectedShipment.consignment_items.map(item => ({
      item,
      qty: Number(adjustments[item.id] || 0)
    })).filter(row => row.qty > 0);
    if (!selectedRows.length) return setError('Informe pelo menos uma quantidade.');

    for (const row of selectedRows) {
      if (!Number.isInteger(row.qty) || row.qty > row.item.quantity_available) {
        return setError(`Quantidade inválida para ${variantLabel(row.item.variant)}. Disponível com a loja: ${quantity(row.item.quantity_available)}.`);
      }
    }

    setSaving(true);
    setError('');
    setMessage('');
    try {
      const today = localDate();
      if (action === 'sold') {
        const { data: authData, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!authData?.user?.id) throw new Error('Sua sessão expirou. Entre novamente no sistema.');
        const rows = selectedRows.map(row => ({
          user_id: authData.user.id,
          consignment_item_id: row.item.id,
          quantity_sold: row.qty,
          sale_date: today,
          notes: 'Venda informada pela loja parceira'
        }));
        const { error: insertError } = await supabase.from('consignment_sales').insert(rows);
        if (insertError) throw insertError;
      } else {
        const { error: settlementError } = await supabase.rpc('register_consignment_settlement', {
          p_customer_id: partnerId,
          p_items: [],
          p_returns: selectedRows.map(row => ({ consignment_item_id: row.item.id, quantity: row.qty })),
          p_payment_amount: 0,
          p_payment_method: null,
          p_payment_date: today,
          p_payment_notes: null,
          p_shipment_date: today,
          p_notes: 'Devolução avulsa registrada pelo controle da remessa'
        });
        if (settlementError) throw settlementError;
      }

      setAdjustments({});
      setMessage(action === 'sold'
        ? 'Venda informada registrada apenas no controle de quantidades. O acerto financeiro é lançado separadamente.'
        : 'Devolução registrada em um acerto atômico. O estoque e o saldo foram atualizados juntos.');
      await loadData(true);
    } catch (saveError) {
      console.error('Erro ao registrar movimentação da consignação:', saveError);
      setError(saveError.message || 'Não foi possível registrar a movimentação.');
    } finally {
      setSaving(false);
    }
  }

  async function registerOverviewReturn(item, requestedQuantity) {
    if (saving) return;
    const qty = Number(requestedQuantity);

    if (!item?.id || !Number.isInteger(qty) || qty <= 0 || qty > Number(item.available || 0)) {
      setError('A quantidade de reentrada é inválida ou supera o saldo que está na loja.');
      return;
    }

    setSaving(true);
    setError('');
    setMessage('');
    try {
      const { error: settlementError } = await supabase.rpc('register_consignment_settlement', {
        p_customer_id: item.partnerId,
        p_items: [],
        p_returns: [{ consignment_item_id: item.id, quantity: qty }],
        p_payment_amount: 0,
        p_payment_method: null,
        p_payment_date: localDate(),
        p_payment_notes: null,
        p_shipment_date: localDate(),
        p_notes: `Reentrada registrada pela visão geral (${quantity(qty)} unidade(s))`
      });
      if (settlementError) throw settlementError;

      setMessage(`Reentrada de ${quantity(qty)} unidade(s) de ${item.productName} — ${item.partnerName} registrada. O estoque foi atualizado automaticamente.`);
      setShowReturnModal(false);
      setReturnItem(null);
      setReturnQuantity('1');
      await loadData(true);
      notify(`Reentrada de ${quantity(qty)} unidade(s) registrada com sucesso.`);
    } catch (returnError) {
      console.error('Erro ao registrar reentrada pela visão geral:', returnError);
      setError(returnError.message || 'Não foi possível registrar a reentrada.');
    } finally {
      setSaving(false);
    }
  }

  async function registerPayment(event) {
    event.preventDefault();
    const amount = parseAmount(paymentAmount);
    if (!partnerId) return setError('Selecione um lojista.');
    if (!Number.isFinite(amount) || amount <= 0) return setError('Informe um valor de pagamento maior que zero.');
    // Permite pagamento maior que a dívida: o excedente fica registrado como saldo em haver.
    if (!paymentDate) return setError('Informe a data do pagamento.');

    setSaving(true);
    setError('');
    setMessage('');
    try {
      const { error: settlementError } = await supabase.rpc('register_consignment_settlement', {
        p_customer_id: partnerId,
        p_items: [],
        p_returns: [],
        p_payment_amount: amount,
        p_payment_method: paymentMethod,
        p_payment_date: paymentDate,
        p_payment_notes: paymentNotes.trim() || null,
        p_shipment_date: paymentDate,
        p_notes: 'Pagamento avulso registrado pelo formulário financeiro'
      });
      if (settlementError) throw settlementError;

      setPaymentAmount('');
      setPaymentDate(localDate());
      setPaymentNotes('');
      setMessage(`Pagamento de ${money(amount)} registrado para ${selectedPartner?.name || 'o lojista'}.`);
      await loadData(true);
      notify('Pagamento de consignação registrado.');
    } catch (saveError) {
      console.error('Erro ao registrar pagamento:', saveError);
      setError(saveError.message || 'Não foi possível registrar o pagamento.');
    } finally {
      setSaving(false);
    }
  }

  function openShipmentWhatsApp() {
    const rawPhone = String(selectedPartner?.whatsapp || selectedPartner?.phone || '').replace(/\D/g, '');
    const phone = rawPhone ? (rawPhone.startsWith('55') ? rawPhone : `55${rawPhone}`) : '';
    if (!phone || !selectedShipment) return;
    const lines = [
      `Olá, ${selectedPartner.name}! 💜 A B&L Studio confirma sua remessa em consignação.`,
      '',
      `Remessa nº ${selectedShipment.shipment_number}`,
      `Data: ${dateLabel(selectedShipment.shipment_date)}`,
      'Resumo dos produtos:',
      ...(selectedShipment.consignment_items || []).map(item =>
        `• ${item.variant?.products?.name || 'Produto'} — ${variantLabel(item.variant)} | Enviados: ${quantity(item.quantity_sent)} | Vendas informadas: ${quantity(item.quantity_sold_total)} | Devolvidos: ${quantity(item.quantity_returned_total)} | Não devolvidos: ${quantity(item.quantity_available)} | Unitário: ${money(item.agreed_unit_price)}`
      ),
      `Valor enviado na remessa: ${money((selectedShipment.consignment_items || []).reduce((sum, item) => sum + Number(item.quantity_sent || 0) * Number(item.agreed_unit_price || 0), 0))}`,
      `Valor devido pelos quadros enviados (menos devoluções): ${money(totalCharged)}`,
      `Vendas informadas (opcional): ${money(totalSales)}`, 
      `Total recebido: ${money(totalReceived)}`,
      `Saldo pendente: ${money(outstanding)}`,
      '',
      'Guarde esta mensagem como comprovante e resumo da movimentação consignada.',
      'B&L Studio — De fã para fãs. 💜'
    ];
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener,noreferrer');
  }


  function buildPartnerReport() {
    if (!selectedPartner) return null;
    const activeItems = partnerShipments
      .filter(shipment => shipment.status === 'open' && shipment.stock_posted_at)
      .flatMap(shipment => shipment.consignment_items)
      .filter(item => item.quantity_available > 0);
    const finishLabel = value => {
      const normalized = String(value || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase();
      if (normalized.includes('dour')) return 'Dourado';
      if (normalized.includes('holog')) return 'Holográfico';
      if (normalized.includes('normal') || !normalized) return 'Normal';
      return value;
    };
    const grouped = new Map();
    for (const item of activeItems) {
      const finish = finishLabel(item.variant?.finish || item.variant?.style) || 'Não especificado';
      grouped.set(finish, (grouped.get(finish) || 0) + Number(item.quantity_available || 0));
    }
    return {
      partner: selectedPartner,
      generatedAt: new Date().toLocaleString('pt-BR'),
      inventoryRows: [...grouped.entries()].sort((a,b) => a[0].localeCompare(b[0], 'pt-BR')),
      details: activeItems.map(item => ({
        name: item.variant?.products?.name || 'Produto sem nome',
        sku: item.variant?.sku || '',
        finish: finishLabel(item.variant?.finish || item.variant?.style),
        size: item.variant?.size || '',
        quantity: Number(item.quantity_available || 0)
      })).sort((a,b) => String(a.finish).localeCompare(String(b.finish), 'pt-BR') || a.name.localeCompare(b.name, 'pt-BR')),
      totalAtPartner, totalSales, totalCharged, totalReceived, outstanding, balanceOnAccount,
      totalReturned: partnerConsignmentTotals.returnedValue
    };
  }

  function sharePartnerReportWhatsApp() {
    const report = buildPartnerReport();
    if (!report) return;
    const rawPhone = String(report.partner.whatsapp || report.partner.phone || '').replace(/\\D/g, '');
    const phone = rawPhone ? (rawPhone.startsWith('55') ? rawPhone : `55${rawPhone}`) : '';
    if (!phone) {
      setError('Este lojista não possui WhatsApp ou telefone cadastrado. Atualize o cadastro do cliente.');
      return;
    }

    const lines = [
      `💜 *B&L STUDIO — DEMONSTRATIVO DE CONSIGNAÇÃO*`,
      '',
      `Olá, ${report.partner.name}! Tudo bem?`,
      'Segue o resumo atualizado da sua consignação.',
      '',
      `📅 *Data da atualização:* ${report.generatedAt}`,
      '',
      '━━━━━━━━━━━━━━━━━━',
      '📦 *QUADROS ATUALMENTE NA LOJA*',
      '━━━━━━━━━━━━━━━━━━',
      ...(report.inventoryRows.length
        ? report.inventoryRows.map(([finish, qty]) => `• ${finish}: *${quantity(qty)}* unidade(s)`)
        : ['• Nenhum quadro pendente de retorno.']),
      '',
      `📌 *TOTAL NA LOJA: ${quantity(report.totalAtPartner)} unidade(s)*`,
      '',
      '━━━━━━━━━━━━━━━━━━',
      '💰 *RESUMO FINANCEIRO*',
      '━━━━━━━━━━━━━━━━━━',
      `• Valor dos envios, descontadas as devoluções: ${money(report.totalCharged)}`,
      `• Vendas informadas: ${money(report.totalSales)}`,
      `• Total recebido: ${money(report.totalReceived)}`,
      '',
      `🔴 *VALOR EM ABERTO: ${money(report.outstanding)}*`,
      ...(report.balanceOnAccount > 0 ? [`🟢 Saldo em haver: ${money(report.balanceOnAccount)}`] : []),
      '',
      '━━━━━━━━━━━━━━━━━━',
      'ℹ️ *INFORMAÇÕES IMPORTANTES*',
      'O valor em aberto considera os envios confirmados, as devoluções e os pagamentos registrados no sistema.',
      'As vendas informadas aparecem separadamente como controle operacional.',
      '',
      'Se tiver alguma dúvida sobre os valores ou quantidades, é só falar com a gente!',
      '',
      '*B&L Studio*',
      'De fã para fãs. 💜'
    ];
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\\n'))}`, '_blank', 'noopener,noreferrer');
  }

  function printPartnerReport() {
    const report = buildPartnerReport();
    if (!report) return;
    const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
    const inventory = report.inventoryRows.length
      ? report.inventoryRows.map(([finish, qty]) => `<tr><td>${esc(finish)}</td><td>${esc(quantity(qty))}</td></tr>`).join('')
      : '<tr><td colspan="2">Nenhum quadro pendente de retorno.</td></tr>';
    const details = report.details.length
      ? report.details.map(item => `<tr><td>${esc(item.name)}</td><td>${esc([item.sku,item.finish,item.size].filter(Boolean).join(' · '))}</td><td>${esc(quantity(item.quantity))}</td></tr>`).join('')
      : '<tr><td colspan="3">Nenhum quadro atualmente na loja.</td></tr>';
    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Consignação - ${esc(report.partner.name)}</title><style>
      *{box-sizing:border-box}body{font:14px Arial,sans-serif;color:#241a32;margin:0;padding:30px;background:#fff}.sheet{max-width:850px;margin:auto}
      header{background:#171020;color:#fff;padding:22px 26px;border-radius:12px}h1{margin:0;color:#d5b8ff}header p{margin:6px 0 0}
      h2{font-size:16px;margin:25px 0 10px;color:#56358a;border-bottom:1px solid #ddd;padding-bottom:8px}
      .meta{margin:18px 0;line-height:1.8}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:14px 0}
      .metric{border:1px solid #ddd;border-radius:9px;padding:13px}.metric small{display:block;color:#666;margin-bottom:6px}.metric strong{font-size:18px}
      .due{background:#f4edff;border-color:#b995e9}.due strong{color:#6337a0}
      table{width:100%;border-collapse:collapse;margin:10px 0 20px}th,td{text-align:left;padding:10px;border-bottom:1px solid #e5e0eb}th{background:#f4f0f8}
      footer{margin-top:28px;padding-top:14px;border-top:1px solid #ddd;color:#666;font-size:12px}
      @media print{body{padding:0}header,.due{-webkit-print-color-adjust:exact;print-color-adjust:exact}}@media(max-width:600px){body{padding:14px}.grid{grid-template-columns:1fr}}
    </style></head><body><main class="sheet">
      <header><h1>B&L STUDIO</h1><p>De fã para fãs · Demonstrativo de consignação</p></header>
      <div class="meta"><strong>Lojista:</strong> ${esc(report.partner.name)}<br><strong>Atualizado em:</strong> ${esc(report.generatedAt)}</div>
      <h2>Quadros atualmente na loja</h2><table><thead><tr><th>Acabamento</th><th>Quantidade</th></tr></thead><tbody>${inventory}</tbody></table>
      <p><strong>Total de quadros na loja: ${esc(quantity(report.totalAtPartner))}</strong></p>
      <h2>Detalhamento</h2><table><thead><tr><th>Produto</th><th>Variação</th><th>Na loja</th></tr></thead><tbody>${details}</tbody></table>
      <h2>Resumo financeiro</h2><div class="grid">
        <div class="metric"><small>Envios menos devoluções</small><strong>${esc(money(report.totalCharged))}</strong></div>
        <div class="metric"><small>Vendas informadas (opcional)</small><strong>${esc(money(report.totalSales))}</strong></div>
        <div class="metric"><small>Total recebido</small><strong>${esc(money(report.totalReceived))}</strong></div>
        <div class="metric due"><small>Valor em aberto</small><strong>${esc(money(report.outstanding))}</strong></div>
        <div class="metric"><small>Saldo em haver</small><strong>${esc(money(report.balanceOnAccount))}</strong></div>
        <div class="metric"><small>Devoluções abatidas</small><strong>${esc(money(report.totalReturned))}</strong></div>
      </div>
      <footer>Este demonstrativo reflete os lançamentos registrados no B&L Studio até a data e hora indicadas. Vendas informadas são um controle operacional opcional; o valor em aberto considera envios confirmados, devoluções e pagamentos registrados.<br><br>B&L Studio — De fã para fãs. 💜</footer>
    </main><script>window.onload=()=>window.print();</script></body></html>`;
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      setError('O navegador bloqueou a janela do relatório. Permita pop-ups para este site e tente novamente.');
      return;
    }
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
  }

  const metricCard = (label, value, icon, detail) => {
    const Icon = icon;
    return (
      <div key={label} style={{ ...panelStyle, display: 'flex', alignItems: 'center', gap: 13 }}>
        <div style={{ width: 42, height: 42, borderRadius: 12, display: 'grid', placeItems: 'center',
          background: '#bd94ff1c', color: '#bd94ff', flexShrink: 0 }}><Icon size={20} /></div>
        <div style={{ minWidth: 0 }}>
          <div style={{ color: '#b5a5c8', fontSize: 12 }}>{label}</div>
          <div style={{ color: '#f4eaff', fontSize: 20, fontWeight: 800, overflowWrap: 'anywhere' }}>{value}</div>
          {detail && <div style={{ color: '#8f7da4', fontSize: 11 }}>{detail}</div>}
        </div>
      </div>
    );
  };

  return (
    <div style={{ color: '#f4eaff', display: 'grid', gap: 18 }}>
      <header style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
        <div>
          <div style={{ color: '#bd94ff', fontSize: 11, fontWeight: 800, letterSpacing: '.13em' }}>B&L STUDIO · COMERCIAL</div>
          <h1 style={{ margin: '7px 0 5px', fontSize: 30 }}>Consignação</h1>
          <p style={{ margin: 0, color: '#b5a5c8' }}>O valor dos quadros entra na dívida quando a remessa é confirmada. Devoluções reduzem o saldo e pagamentos são abatidos automaticamente.</p>
        </div>
        <button type="button" onClick={() => loadData(true)} disabled={refreshing || loading} style={buttonBase}>
          <RefreshCw size={16} /> {refreshing ? 'Atualizando...' : 'Atualizar'}
        </button>
      </header>

      {error && <div role="alert" style={{ padding: 12, borderRadius: 10, border: '1px solid #a85d68', background: '#54283255', color: '#ffc6ce', display: 'flex', gap: 9 }}><AlertCircle size={18} /> <span>{error}</span><button type="button" onClick={() => setError('')} style={{ marginLeft: 'auto', background: 'transparent', border: 0, color: 'inherit', cursor: 'pointer' }}><X size={16} /></button></div>}
      {message && <div role="status" style={{ padding: 12, borderRadius: 10, border: '1px solid #4b8b69', background: '#244d3655', color: '#b9f1cd', display: 'flex', gap: 9 }}><CheckCircle2 size={18} /> <span>{message}</span><button type="button" onClick={() => setMessage('')} style={{ marginLeft: 'auto', background: 'transparent', border: 0, color: 'inherit', cursor: 'pointer' }}><X size={16} /></button></div>}

      <section style={{ ...panelStyle, display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: 12, alignItems: 'end' }}>
        <Field label="Loja parceira / atacadista">
          <select value={partnerId} onChange={event => { setPartnerId(event.target.value); setSelectedShipmentId(''); setAdjustments({}); setError(''); }} style={baseInput}>
            <option value="">Selecione um lojista</option>
            {partners.map(partner => <option key={partner.id} value={partner.id}>{partner.name}{partner.city ? ` · ${partner.city}` : ''}</option>)}
          </select>
        </Field>
        <button type="button" disabled={!partnerId || saving} onClick={() => { resetCreateForm(); setShowCreate(true); setError(''); }} style={{ ...buttonBase, background: '#8958c7', borderColor: '#8958c7', color: '#fff' }}>
          <Plus size={17} /> Nova remessa
        </button>
      </section>

      <nav style={{ display: 'flex', gap: 8, flexWrap: 'wrap', borderBottom: '1px solid #352747', paddingBottom: 10 }} aria-label="Seções da consignação">
        <button type="button" onClick={() => setActiveTab('remessas')} style={{ ...buttonBase, background: activeTab === 'remessas' ? '#8958c7' : '#1a1424', borderColor: activeTab === 'remessas' ? '#8958c7' : '#49365f', color: '#fff' }}>
          <Truck size={16} /> Remessas por lojista
        </button>
        <button type="button" onClick={() => setActiveTab('geral')} style={{ ...buttonBase, background: activeTab === 'geral' ? '#8958c7' : '#1a1424', borderColor: activeTab === 'geral' ? '#8958c7' : '#49365f', color: '#fff' }}>
          <Package size={16} /> Quadros em consignação
        </button>
      </nav>

      {loading ? (
        <div style={{ ...panelStyle, color: '#b5a5c8', textAlign: 'center', padding: 34 }}>Carregando dados da consignação...</div>
      ) : activeTab === 'geral' ? (
        <section style={{ ...panelStyle, display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 20 }}>Quadros atualmente em consignação</h2>
              <p style={{ margin: '4px 0 0', color: '#b5a5c8', fontSize: 13 }}>Visão geral de todos os lojistas. Mostra o que foi enviado e ainda não foi devolvido ao estoque.</p>
            </div>
            <div style={{ position: 'relative', minWidth: 220, flex: '0 1 320px' }}>
              <Search size={16} style={{ position: 'absolute', left: 10, top: 12, color: '#8f7da4' }} />
              <input value={overviewSearch} onChange={event => setOverviewSearch(event.target.value)} placeholder="Buscar quadro, código ou loja..." style={{ ...baseInput, paddingLeft: 34 }} />
            </div>
          </div>

          <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 10 }}>
            {metricCard('Unidades não devolvidas', quantity(overviewTotalAtStores), Package, 'Enviadas menos vendas informadas e devoluções')}
            {metricCard('Modelos / variações', quantity(overviewProductCount), Store, 'Itens diferentes com saldo nas lojas')}
            {metricCard('Lojas com quadros', quantity(overviewPartnerCount), Store, 'Parceiros com unidades não devolvidas')}
            {metricCard('Remessas ativas', quantity(overviewShipmentCount), Truck, 'Remessas com unidades não devolvidas')}
          </section>

          {!filteredOverviewItems.length ? (
            <div style={{ border: '1px dashed #49365f', borderRadius: 12, padding: 24, textAlign: 'center', color: '#b5a5c8' }}>
              <Package size={26} style={{ marginBottom: 8 }} />
              <div>{allConsignmentItems.length ? 'Nenhum quadro corresponde à sua busca.' : 'Não há quadros atualmente em consignação.'}</div>
            </div>
          ) : (
            <div className="mobile-card-table consignment-mobile-table" style={{ overflowX: 'auto', border: '1px solid #352747', borderRadius: 12 }}>
              <table style={{ width: '100%', minWidth: 850, borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: '#110d19', color: '#cdbbe2', textAlign: 'left' }}>
                    {['Quadro / variação', 'Loja parceira', 'Remessa', 'Enviado', 'Venda informada', 'Devolvido', 'Enviado não devolvido', 'Reentrada no estoque'].map(label => (
                      <th key={label} style={{ padding: '12px 10px', borderBottom: '1px solid #352747', whiteSpace: 'nowrap' }}>{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredOverviewItems.map(item => (
                    <tr key={item.id} style={{ borderBottom: '1px solid #352747' }}>
                      <td style={{ padding: '11px 10px' }}>
                        <strong>{item.productName}</strong>
                        <div style={{ color: '#a996bd', marginTop: 3 }}>{[item.productCode, item.sku, item.finish, item.size, item.style].filter(Boolean).join(' · ') || 'Sem detalhes da variação'}</div>
                      </td>
                      <td style={{ padding: '11px 10px', whiteSpace: 'nowrap' }}>{item.partnerName}</td>
                      <td style={{ padding: '11px 10px', whiteSpace: 'nowrap' }}>#{item.shipmentNumber}<div style={{ color: '#8f7da4', marginTop: 3 }}>{dateLabel(item.shipmentDate)}</div></td>
                      <td style={{ padding: '11px 10px' }}>{quantity(item.sent)}</td>
                      <td style={{ padding: '11px 10px' }}>{quantity(item.sold)}</td>
                      <td style={{ padding: '11px 10px' }}>{quantity(item.returned)}</td>
                      <td style={{ padding: '11px 10px', color: '#bd94ff', fontWeight: 800 }}>{quantity(item.available)}</td>
                      <td style={{ padding: '9px 10px' }}>
                        <button
                          type="button"
                          disabled={saving || item.available < 1}
                          onClick={() => {
                            setReturnItem(item);
                            setReturnQuantity('1');
                            setShowReturnModal(true);
                            setError('');
                            setMessage('');
                          }}
                          title="Registrar reentrada no estoque"
                          style={{
                            ...buttonBase,
                            padding: '8px 12px',
                            fontSize: 12,
                            background: '#244d36',
                            borderColor: '#4b8b69',
                            color: '#b9f1cd'
                          }}
                        >
                          <RotateCcw size={14} /> Reentrada
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p style={{ margin: 0, color: '#8f7da4', fontSize: 11 }}>As quantidades mostram os envios menos vendas que você eventualmente informar e devoluções. Não precisa registrar vendas para lançar acertos financeiros. Use Reentrada quando receber quadros de volta.</p>
        </section>
      ) : !partners.length ? (
        <div style={panelStyle}><Store size={25} color="#bd94ff" /><h3>Nenhum lojista cadastrado</h3><p style={{ color: '#b5a5c8' }}>Cadastre um cliente do tipo empresarial no módulo Clientes para iniciar uma consignação.</p></div>
      ) : !partnerId ? (
        <div style={panelStyle}>Selecione um lojista para consultar as remessas e o financeiro.</div>
      ) : (
        <>
          <section style={{ ...panelStyle, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <div><strong style={{ display: 'block' }}>Demonstrativo geral de consignação</strong><span style={{ color: '#b5a5c8', fontSize: 12 }}>Resumo acumulado do estoque nas lojas, entregas, devoluções, pagamentos e saldo.</span></div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" disabled={!partnerId || loading} onClick={printPartnerReport} style={buttonBase}><Printer size={16} /> Gerar demonstrativo geral</button>
              <button type="button" disabled={!partnerId || loading} onClick={sharePartnerReportWhatsApp} style={{ ...buttonBase, background: '#245b43', borderColor: '#357b5c', color: '#fff' }}><MessageCircle size={16} /> Enviar pelo WhatsApp</button>
            </div>
          </section>

          <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
            {metricCard(outstanding >= 0 ? 'Saldo pendente' : 'Crédito do lojista', money(Math.abs(outstanding)), CreditCard, 'Envios confirmados menos devoluções e pagamentos')}
            {metricCard('Total recebido', money(totalReceived), Wallet, 'Pagamentos acumulados do lojista')}
            {metricCard('Valor devido pelos quadros', money(totalCharged), DollarSign, 'Preço combinado dos envios menos devoluções')}
            {metricCard('Custo líquido com a loja', money(totalCostWithPartner), Package, 'Custo ITP cadastrado dos envios menos devoluções; custos não cadastrados contam como zero')}
            {metricCard('Quadros não devolvidos', quantity(totalAtPartner), Package, 'Remessas abertas menos vendas informadas e devoluções')}
          </section>

          <ConsignmentSettlement
            partnerId={partnerId}
            partner={selectedPartner}
            variants={variants}
            partnerShipments={partnerShipments}
            previousBalance={totalCharged - totalReceived}
            loadData={loadData}
            notify={notify}
          />
          <section style={{ ...panelStyle, display: 'grid', gap: 14 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 19 }}>Registro avulso de pagamentos</h2>
              <p style={{ margin: '4px 0 0', color: '#b5a5c8', fontSize: 13 }}>
                Use este formulário para registrar somente um pagamento. Para combinar novos envios, devoluções e pagamento, utilize o acerto integrado acima.
              </p>
            </div>
            <form onSubmit={registerPayment} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 11, alignItems: 'end' }}>
              <Field label="Valor recebido (R$)">
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={paymentAmount}
                  onChange={event => setPaymentAmount(event.target.value)}
                  placeholder="Ex.: 50,00"
                  style={baseInput}
                  required
                />
              </Field>
              <Field label="Data do pagamento">
                <input type="date" value={paymentDate} onChange={event => setPaymentDate(event.target.value)} style={baseInput} required />
              </Field>
              <Field label="Forma de pagamento">
                <select value={paymentMethod} onChange={event => setPaymentMethod(event.target.value)} style={baseInput}>
                  {PAYMENT_METHODS.map(method => <option key={method.value} value={method.value}>{method.label}</option>)}
                </select>
              </Field>
              <Field label="Observação (opcional)">
                <input value={paymentNotes} onChange={event => setPaymentNotes(event.target.value)} placeholder="Ex.: acerto parcial" style={baseInput} />
              </Field>
              <button
                type="submit"
                disabled={saving || !Number.isFinite(parseAmount(paymentAmount)) || parseAmount(paymentAmount) <= 0}
                style={{ ...buttonBase, minHeight: 42, background: '#245b43', borderColor: '#357b5c', color: '#fff' }}
              >
                <Wallet size={16} /> {saving ? 'Registrando...' : 'Registrar pagamento'}
              </button>
            </form>
            {outstanding <= 0 && <div style={{ color: '#8ed6ad', fontSize: 12 }}>Não há saldo pendente. Se registrar um pagamento, o valor ficará como saldo em haver para os próximos acertos.</div>}
            <div style={{ borderTop: '1px solid #352747', paddingTop: 12, display: 'grid', gap: 9 }}>
              <h3 style={{ margin: 0, fontSize: 15 }}>Histórico de pagamentos</h3>
              {!partnerPayments.length ? (
                <div style={{ color: '#8f7da4', fontSize: 13 }}>Nenhum pagamento registrado para este lojista.</div>
              ) : (
                <div style={{ display: 'grid', gap: 7 }}>
                  {partnerPayments.map(payment => (
                    <div key={payment.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: 11, borderRadius: 10, background: '#110d19', border: '1px solid #352747' }}>
                      <div style={{ minWidth: 0 }}>
                        <strong style={{ color: '#8ed6ad' }}>{money(payment.amount)}</strong>
                        <div style={{ color: '#b5a5c8', fontSize: 12, marginTop: 3 }}>
                          {dateLabel(payment.payment_date)} · {PAYMENT_METHODS.find(method => method.value === payment.payment_method)?.label || 'Outro'}
                        </div>
                        {payment.notes && <div style={{ color: '#8f7da4', fontSize: 12, marginTop: 3 }}>{payment.notes}</div>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section style={{ ...panelStyle, display: 'grid', gap: 13 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <div><h2 style={{ margin: 0, fontSize: 19 }}>Remessas de {selectedPartner?.name}</h2><p style={{ margin: '4px 0 0', color: '#b5a5c8', fontSize: 13 }}>Acompanhe cada envio e o saldo dos produtos.</p></div>
              <div style={{ position: 'relative', minWidth: 190, flex: '0 1 260px' }}><Search size={16} style={{ position: 'absolute', left: 10, top: 12, color: '#8f7da4' }} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Buscar remessa..." style={{ ...baseInput, paddingLeft: 34 }} /></div>
            </div>

            {!filteredShipments.length ? (
              <div style={{ border: '1px dashed #49365f', borderRadius: 12, padding: 24, textAlign: 'center', color: '#b5a5c8' }}><Truck size={26} style={{ marginBottom: 8 }} /><div>Nenhuma remessa encontrada para este lojista.</div></div>
            ) : (
              <div style={{ display: 'grid', gap: 9 }}>
                {filteredShipments.map(shipment => {
                  const selected = selectedShipmentId === shipment.id;
                  const remainingQty = shipment.consignment_items.reduce((sum, item) => sum + item.quantity_available, 0);
                  return (
                    <div key={shipment.id} style={{ display: 'grid', gap: 9 }}>
                      <button type="button" onClick={() => { setSelectedShipmentId(selected ? '' : shipment.id); setAdjustments({}); setError(''); }}
                        style={{ textAlign: 'left', display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto auto', gap: 12, alignItems: 'center', padding: 13, borderRadius: 12, border: `1px solid ${selected ? '#8958c7' : '#352747'}`, background: selected ? '#2a1d3a' : '#110d19', color: '#f4eaff', cursor: 'pointer' }}>
                        <span style={{ minWidth: 0 }}><strong>Remessa #{shipment.shipment_number}</strong><span style={{ display: 'block', color: '#a996bd', fontSize: 12, marginTop: 3 }}>{dateLabel(shipment.shipment_date)} · {shipment.consignment_items.length} item(ns)</span></span>
                        <span style={{ textAlign: 'right', fontSize: 12, color: '#cdbbe2' }}>{quantity(remainingQty)} não devolvidos</span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}><Status status={shipment.status} /><ChevronDown size={16} style={{ transform: selected ? 'rotate(180deg)' : 'none' }} /></span>
                      </button>
                      {selected && selectedShipment && selectedShipment.id === shipment.id && (
            <section style={{ ...panelStyle, display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div><div style={{ color: '#bd94ff', fontSize: 11, fontWeight: 800, letterSpacing: '.1em' }}>DETALHES DA REMESSA</div><h2 style={{ margin: '5px 0' }}>Remessa #{selectedShipment.shipment_number}</h2><div style={{ color: '#b5a5c8', fontSize: 13 }}>Data: {dateLabel(selectedShipment.shipment_date)} · <Status status={selectedShipment.status} /></div>{selectedShipment.notes && <p style={{ color: '#a996bd', margin: '8px 0 0', fontSize: 13 }}>{selectedShipment.notes}</p>}</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {(selectedPartner?.whatsapp || selectedPartner?.phone) && (
                    <button type="button" onClick={openShipmentWhatsApp} style={{ ...buttonBase, background: '#245b43', borderColor: '#357b5c', color: '#fff' }}><MessageCircle size={15} /> Comprovante WhatsApp</button>
                  )}
                  <button type="button" onClick={() => setSelectedShipmentId('')} style={buttonBase}><X size={15} /> Fechar detalhes</button>
                </div>
              </div>

              {selectedShipment.status === 'draft' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: 12, borderRadius: 10, background: '#d6b86a12', border: '1px solid #d6b86a55' }}>
                  <span style={{ color: '#e6d39b', fontSize: 12, flex: 1 }}>Esta remessa está em rascunho. Confirme para registrar a saída do estoque.</span>
                  <button type="button" disabled={saving || !selectedShipment.consignment_items.length} onClick={confirmDraftShipment} style={{ ...buttonBase, background: '#8958c7', borderColor: '#8958c7', color: '#fff' }}><Send size={15} /> {saving ? 'Confirmando...' : 'Confirmar remessa'}</button>
                </div>
              )}
              {!selectedShipment.consignment_items.length ? <p style={{ color: '#b5a5c8' }}>Esta remessa não possui itens cadastrados.</p> : (
                <div style={{ display: 'grid', gap: 10 }}>
                  {selectedShipment.consignment_items.map(item => (
                    <div key={item.id} style={{ border: '1px solid #352747', borderRadius: 12, padding: 13, display: 'grid', gridTemplateColumns: 'minmax(0,1fr) repeat(4,minmax(65px,auto))', gap: 10, alignItems: 'center' }}>
                      <div style={{ minWidth: 0 }}><strong>{item.variant ? item.variant.products?.name : 'Produto'}</strong><div style={{ color: '#a996bd', fontSize: 12 }}>{item.variant ? [item.variant.sku, item.variant.finish, item.variant.size, item.variant.style].filter(Boolean).join(' · ') : 'Variação não localizada'}</div><div style={{ color: '#b5a5c8', fontSize: 12, marginTop: 3 }}>{money(item.agreed_unit_price)} / unidade</div></div>
                      <div><div style={{ color: '#8f7da4', fontSize: 10 }}>Enviado</div><strong>{quantity(item.quantity_sent)}</strong></div>
                      <div><div style={{ color: '#8f7da4', fontSize: 10 }}>Venda informada</div><strong>{quantity(item.quantity_sold_total)}</strong></div>
                      <div><div style={{ color: '#8f7da4', fontSize: 10 }}>Devolvido</div><strong>{quantity(item.quantity_returned_total)}</strong></div>
                      <div><div style={{ color: '#8f7da4', fontSize: 10 }}>Não devolvido</div><strong style={{ color: '#bd94ff' }}>{quantity(item.quantity_available)}</strong></div>
                    </div>
                  ))}
                </div>
              )}

              {selectedShipment.status === 'open' && selectedShipment.stock_posted_at && selectedShipment.consignment_items.some(item => item.quantity_available > 0) && (
                <div style={{ borderTop: '1px solid #352747', paddingTop: 14, display: 'grid', gap: 12 }}>
                  <div><h3 style={{ margin: 0, fontSize: 16 }}>Controle físico da remessa</h3><p style={{ margin: '4px 0 0', color: '#b5a5c8', fontSize: 12 }}>Não precisa informar vendas. Registre vendas somente se souber; use devoluções para devolver os quadros ao estoque.</p></div>
                  <div style={{ display: 'grid', gap: 9 }}>
                    {selectedShipment.consignment_items.filter(item => item.quantity_available > 0).map(item => (
                      <div key={item.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 110px', gap: 10, alignItems: 'center' }}>
                        <div style={{ minWidth: 0 }}><strong style={{ fontSize: 13 }}>{item.variant?.products?.name || item.variant?.sku || 'Produto'}</strong><div style={{ color: '#a996bd', fontSize: 11 }}>Não devolvido: {quantity(item.quantity_available)}</div></div>
                        <input type="number" min="0" max={item.quantity_available} step="1" value={adjustments[item.id] || ''} onChange={event => setAdjustments(current => ({ ...current, [item.id]: event.target.value }))} placeholder="Qtd." style={baseInput} />
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap' }}>
                    <button type="button" disabled={saving} onClick={() => registerAdjustment('sold')} style={{ ...buttonBase, background: '#8958c7', borderColor: '#8958c7', color: '#fff' }}><CheckCircle2 size={16} /> Registrar vendidos</button>
                    <button type="button" disabled={saving} onClick={() => registerAdjustment('returned')} style={buttonBase}><RotateCcw size={16} /> Registrar devolvidos</button>
                  </div>
                </div>
              )}
            </section>
          
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section style={{ ...panelStyle, display: 'grid', gap: 12 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 19 }}>Resumo financeiro por mês</h2>
              <p style={{ margin: '4px 0 0', color: '#b5a5c8', fontSize: 12 }}>O valor enviado gera dívida na confirmação da remessa. Devoluções descontam o preço combinado e pagamentos são abatidos no mês em que foram recebidos. Se o pagamento superar o devido, a diferença fica como saldo em haver e será descontada de cobranças futuras. O custo usa o valor ITP cadastrado (ou custo unitário, se não houver ITP).</p>
            </div>
            {!monthlyFinancials.length ? (
              <div style={{ color: '#8f7da4', padding: 12 }}>Ainda não há movimentações financeiras para este lojista.</div>
            ) : (
              <div className="mobile-card-table consignment-monthly-mobile-table" style={{ overflowX: 'auto', border: '1px solid #352747', borderRadius: 12 }}>
                <table style={{ width: '100%', minWidth: 720, borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead><tr style={{ background: '#110d19', color: '#cdbbe2', textAlign: 'left' }}>
                    {['Mês', 'Valor enviado', 'Devoluções', 'Recebido', 'Custo líquido', 'Saldo acumulado'].map(label => <th key={label} style={{ padding: '11px 10px', borderBottom: '1px solid #352747', whiteSpace: 'nowrap' }}>{label}</th>)}
                  </tr></thead>
                  <tbody>
                    {monthlyFinancials.map(row => (
                      <tr key={row.month} style={{ borderBottom: '1px solid #352747' }}>
                        <td style={{ padding: '11px 10px', textTransform: 'capitalize', whiteSpace: 'nowrap' }}>{new Date(row.month + '-01T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</td>
                        <td style={{ padding: '11px 10px' }}>{money(row.sentValue)}</td>
                        <td style={{ padding: '11px 10px' }}>{money(row.returnedValue)}</td>
                        <td style={{ padding: '11px 10px', color: '#8ed6ad' }}>{money(row.received)}</td>
                        <td style={{ padding: '11px 10px' }}>{money(row.costNet)}</td>
                        <td style={{ padding: '11px 10px', color: row.cumulative > 0 ? '#ffc6ce' : '#8ed6ad', fontWeight: 800 }}>{money(row.cumulative)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 9 }}>
              <div style={{ background: '#110d19', borderRadius: 10, padding: 12 }}><div style={{ color: '#a996bd', fontSize: 11 }}>Total enviado</div><strong>{money(partnerConsignmentTotals.sentValue)}</strong></div>
              <div style={{ background: '#110d19', borderRadius: 10, padding: 12 }}><div style={{ color: '#a996bd', fontSize: 11 }}>Total devolvido</div><strong>{money(partnerConsignmentTotals.returnedValue)}</strong></div>
              <div style={{ background: '#110d19', borderRadius: 10, padding: 12 }}><div style={{ color: '#a996bd', fontSize: 11 }}>Total recebido</div><strong style={{ color: '#8ed6ad' }}>{money(totalReceived)}</strong></div>
              <div style={{ background: '#110d19', borderRadius: 10, padding: 12 }}><div style={{ color: '#a996bd', fontSize: 11 }}>Saldo pendente atual</div><strong style={{ color: outstanding > 0 ? '#ffc6ce' : '#8ed6ad' }}>{money(outstanding)}</strong></div>
              <div style={{ background: '#110d19', borderRadius: 10, padding: 12 }}><div style={{ color: '#a996bd', fontSize: 11 }}>Saldo em haver</div><strong style={{ color: balanceOnAccount > 0 ? '#8ed6ad' : '#cdbbe2' }}>{money(balanceOnAccount)}</strong><div style={{ color: '#8f7da4', fontSize: 10, marginTop: 4 }}>Crédito disponível para próximos acertos</div></div>
            </div>
          </section>
        </>
      )}

      {showReturnModal && returnItem && (
        <div
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget && !saving) {
              setShowReturnModal(false);
              setReturnItem(null);
            }
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1100,
            background: '#05030acc',
            display: 'grid',
            placeItems: 'center',
            padding: 16
          }}
        >
          <form
            onSubmit={event => {
              event.preventDefault();
              registerOverviewReturn(returnItem, returnQuantity);
            }}
            style={{
              width: 'min(420px, 100%)',
              background: '#1a1424',
              border: '1px solid #49365f',
              borderRadius: 18,
              padding: 22,
              display: 'grid',
              gap: 16,
              boxShadow: '0 24px 80px #0009'
            }}
          >
            <div>
              <h2 style={{ margin: 0 }}>Reentrada no estoque</h2>
              <p style={{ color: '#b5a5c8', fontSize: 13, marginBottom: 0 }}>
                {returnItem.productName}
              </p>
              <p style={{ color: '#a996bd', fontSize: 12 }}>
                Loja: {returnItem.partnerName}
              </p>
            </div>

            <div style={{
              padding: 12,
              borderRadius: 10,
              background: '#110d19',
              color: '#cdbbe2',
              fontSize: 13
            }}>
              Quantidade disponível na loja: <strong>{quantity(returnItem.available)}</strong>
            </div>

            <Field label="Quantas unidades deseja devolver ao estoque?">
              <input
                type="number"
                min="1"
                max={returnItem.available}
                step="1"
                value={returnQuantity}
                onChange={event => setReturnQuantity(event.target.value)}
                style={baseInput}
                autoFocus
                required
              />
            </Field>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 9 }}>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setShowReturnModal(false);
                  setReturnItem(null);
                }}
                style={buttonBase}
              >
                Cancelar
              </button>

              <button
                type="submit"
                disabled={
                  saving ||
                  !Number.isInteger(Number(returnQuantity)) ||
                  Number(returnQuantity) <= 0 ||
                  Number(returnQuantity) > returnItem.available
                }
                style={{
                  ...buttonBase,
                  background: '#8958c7',
                  borderColor: '#8958c7',
                  color: '#fff'
                }}
              >
                {saving ? 'Registrando...' : 'OK'}
              </button>
            </div>
          </form>
        </div>
      )}

      {showCreate && (
        <div role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !saving) setShowCreate(false); }} style={{ position: 'fixed', inset: 0, zIndex: 1000, background: '#05030acc', display: 'grid', placeItems: 'center', padding: 16 }}>
          <form onSubmit={createShipment} style={{ width: 'min(760px, 100%)', maxHeight: '90vh', overflow: 'auto', background: '#1a1424', border: '1px solid #49365f', borderRadius: 18, padding: 20, display: 'grid', gap: 14, boxShadow: '0 24px 80px #0009' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}><div><div style={{ color: '#bd94ff', fontSize: 11, fontWeight: 800, letterSpacing: '.1em' }}>NOVA REMESSA</div><h2 style={{ margin: '5px 0 0' }}>Enviar produtos em consignação</h2><p style={{ margin: '4px 0 0', color: '#b5a5c8', fontSize: 12 }}>A confirmação registra a saída do estoque e abre a remessa.</p></div><button type="button" disabled={saving} onClick={() => setShowCreate(false)} style={{ ...buttonBase, padding: 8 }}><X size={17} /></button></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <Field label="Loja"><select value={partnerId} onChange={event => setPartnerId(event.target.value)} style={baseInput} required>{partners.map(partner => <option key={partner.id} value={partner.id}>{partner.name}</option>)}</select></Field>
              <Field label="Data da remessa"><input type="date" value={shipmentDate} onChange={event => setShipmentDate(event.target.value)} style={baseInput} required /></Field>
            </div>
            <Field label="Observação"><input value={shipmentNotes} onChange={event => setShipmentNotes(event.target.value)} placeholder="Ex.: entrega de reposição" style={baseInput} /></Field>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,2fr) 100px 130px auto', gap: 9, alignItems: 'end' }}>
              <Field label="Produto / variação"><select value={selectedVariantId} onChange={event => setSelectedVariantId(event.target.value)} style={baseInput}><option value="">Selecione...</option>{variants.map(variant => <option key={variant.id} value={variant.id}>{variantLabel(variant)} · Estoque: {quantity(variant.stock_quantity)}</option>)}</select></Field>
              <Field label="Quantidade"><input type="number" min="1" step="1" value={newQuantity} onChange={event => setNewQuantity(event.target.value)} style={baseInput} /></Field>
              <Field label="Preço acordado"><input type="number" min="0" step="0.01" value={newPrice} onChange={event => setNewPrice(event.target.value)} style={baseInput} /></Field>
              <button type="button" onClick={addDraftItem} style={{ ...buttonBase, height: 42, background: '#352747' }}><Plus size={16} /> Adicionar</button>
            </div>
            <div style={{ border: '1px solid #352747', borderRadius: 12, overflow: 'hidden' }}>
              <div style={{ padding: 11, background: '#110d19', fontWeight: 750, fontSize: 13 }}>Itens da remessa ({draftItems.length})</div>
              {!draftItems.length ? <div style={{ padding: 18, color: '#8f7da4', textAlign: 'center', fontSize: 13 }}>Adicione os produtos que serão enviados.</div> : draftItems.map(row => (
                <div key={row.variant_id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 65px 100px 34px', gap: 8, alignItems: 'center', padding: 10, borderTop: '1px solid #352747' }}>
                  <div style={{ minWidth: 0, fontSize: 12 }}><strong>{row.variant.products?.name || 'Produto'}</strong><div style={{ color: '#a996bd' }}>{[row.variant.sku, row.variant.finish, row.variant.size, row.variant.style].filter(Boolean).join(' · ')}</div></div>
                  <div style={{ fontSize: 12 }}>x {quantity(row.quantity)}</div>
                  <div style={{ fontSize: 12 }}>{money(row.agreed_unit_price)}</div>
                  <button type="button" onClick={() => setDraftItems(current => current.filter(item => item.variant_id !== row.variant_id))} style={{ background: 'transparent', color: '#e59b9b', border: 0, cursor: 'pointer' }}><Trash2 size={16} /></button>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ color: '#b5a5c8', fontSize: 12 }}>Total previsto: <strong style={{ color: '#f4eaff' }}>{money(draftItems.reduce((sum, row) => sum + row.quantity * row.agreed_unit_price, 0))}</strong></div>
              <div style={{ display: 'flex', gap: 9 }}><button type="button" disabled={saving} onClick={() => setShowCreate(false)} style={buttonBase}>Cancelar</button><button type="submit" disabled={saving || !draftItems.length} style={{ ...buttonBase, background: '#8958c7', borderColor: '#8958c7', color: '#fff' }}><Send size={16} /> {saving ? 'Confirmando...' : 'Confirmar remessa'}</button></div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
