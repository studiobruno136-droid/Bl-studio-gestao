import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, BarChart3, Boxes, CalendarDays, CreditCard, Factory,
  Package, RefreshCw, ShoppingBag, TrendingDown, TrendingUp, Wallet
} from 'lucide-react';
import { supabase } from './supabase';

const money = value => Number(value || 0).toLocaleString('pt-BR', {
  style: 'currency', currency: 'BRL'
});
const qty = value => Number(value || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const dateKey = value => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const todayKey = () => dateKey(new Date());
const startOfMonth = () => `${todayKey().slice(0, 7)}-01`;
const shiftDay = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return dateKey(d);
};
const within = (value, start, end) => {
  const key = dateKey(value);
  return !!key && key >= start && key <= end;
};
const panel = { background: '#1a1424', border: '1px solid #352747', borderRadius: 16 };
const muted = { color: '#b5a5c8' };
const labelStyle = { color: '#b5a5c8', fontSize: 12, fontWeight: 650 };
const buttonBase = {
  border: '1px solid #49365f', borderRadius: 10, padding: '9px 12px',
  background: '#110d19', color: '#f4eaff', cursor: 'pointer', fontWeight: 650
};

function Metric({ label, value, hint, icon: Icon, tone = 'purple' }) {
  const tones = {
    purple: '#bd94ff', green: '#7dd3a7', red: '#ff9292', blue: '#8dc8ff', gold: '#f4c879'
  };
  return <div style={{ ...panel, padding: 16, minWidth: 0 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
      <span style={{ ...labelStyle, lineHeight: 1.35 }}>{label}</span>
      {Icon && <span style={{ width: 34, height: 34, borderRadius: 10, display: 'grid', placeItems: 'center', background: `${tones[tone]}18`, color: tones[tone], flexShrink: 0 }}><Icon size={18} /></span>}
    </div>
    <div style={{ color: '#f4eaff', fontSize: 24, fontWeight: 800, marginTop: 12, overflowWrap: 'anywhere' }}>{value}</div>
    {hint && <div style={{ ...muted, fontSize: 11, marginTop: 5 }}>{hint}</div>}
  </div>;
}

function SimpleBars({ title, rows, valueKey = 'value', nameKey = 'label', format = qty, empty = 'Sem dados para o período.' }) {
  const max = Math.max(1, ...rows.map(row => Number(row[valueKey] || 0)));
  return <section style={{ ...panel, padding: 18, minWidth: 0 }}>
    <h3 style={{ margin: 0, color: '#f4eaff', fontSize: 15 }}>{title}</h3>
    {!rows.length ? <p style={{ ...muted, fontSize: 13 }}>{empty}</p> : <div style={{ display: 'grid', gap: 13, marginTop: 18 }}>
      {rows.map((row, index) => <div key={`${row[nameKey]}-${index}`}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 12, marginBottom: 6 }}>
          <span style={{ color: '#e9def7', overflow: 'hidden', textOverflow: 'ellipsis' }}>{row[nameKey]}</span>
          <b style={{ color: '#f4eaff', whiteSpace: 'nowrap' }}>{format(row[valueKey])}</b>
        </div>
        <div style={{ height: 8, borderRadius: 20, background: '#30243e', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${Math.max(2, Number(row[valueKey] || 0) / max * 100)}%`, borderRadius: 20, background: '#9b70d5' }} />
        </div>
      </div>)}
    </div>}
  </section>;
}

export default function Reports({ notify = () => {} }) {
  const [range, setRange] = useState('month');
  const [start, setStart] = useState(startOfMonth());
  const [end, setEnd] = useState(todayKey());
  const [section, setSection] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [data, setData] = useState({
    sales: [], saleItems: [], salePayments: [], productionOrders: [], productionItems: [],
    variants: [], products: [], stockMovements: [], financialEntries: [], purchases: [],
    purchasePayments: [], consignmentPayments: []
  });
  const [loadError, setLoadError] = useState('');

  const applyRange = value => {
    const endDate = todayKey();
    setRange(value);
    if (value === 'today') { setStart(endDate); setEnd(endDate); }
    if (value === '7days') { setStart(shiftDay(-6)); setEnd(endDate); }
    if (value === 'month') { setStart(startOfMonth()); setEnd(endDate); }
    if (value === 'lastmonth') {
      const d = new Date();
      const first = new Date(d.getFullYear(), d.getMonth() - 1, 1);
      const last = new Date(d.getFullYear(), d.getMonth(), 0);
      setStart(dateKey(first)); setEnd(dateKey(last));
    }
  };

  const load = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true); else setLoading(true);
    setLoadError('');
    const results = await Promise.all([
      supabase.from('sales').select('id,sale_number,status,created_at,total_amount,subtotal,discount,sale_mode,channel').order('created_at', { ascending: false }),
      supabase.from('sale_items').select('id,sale_id,product_name_snapshot,variant_description_snapshot,quantity,unit_price,line_total'),
      supabase.from('sale_payments').select('id,sale_id,payment_method,amount,payment_date,created_at,fee_amount,net_amount'),
      supabase.from('production_orders').select('id,order_number,status,created_at,confirmation_date,due_date,destination'),
      supabase.from('production_items').select('id,production_order_id,variant_id,quantity_requested,quantity_produced'),
      supabase.from('product_variants').select('id,product_id,stock_quantity,minimum_stock,sku,products!inner(stock_control_enabled)'),
      supabase.from('products').select('id,name,code'),
      supabase.from('stock_movements').select('id,variant_id,movement_type,quantity,created_at'),
      supabase.from('financial_entries').select('id,entry_type,description,amount,status,entry_date,payment_date'),
      supabase.from('purchases').select('id,status,total_amount,purchase_date').neq('status', 'cancelled'),
      supabase.from('purchase_payments').select('id,purchase_id,amount,payment_date,created_at'),
      supabase.from('consignment_payments').select('id,amount,payment_date,created_at')
    ]);
    const names = ['vendas', 'itens das vendas', 'pagamentos', 'ordens de produção', 'itens de produção', 'estoque', 'produtos', 'movimentações de estoque', 'lançamentos financeiros', 'compras', 'pagamentos de compras', 'recebimentos de consignação'];
    const failed = results.map((result, index) => result.error ? `${names[index]}: ${result.error.message}` : null).filter(Boolean);
    const keys = ['sales', 'saleItems', 'salePayments', 'productionOrders', 'productionItems', 'variants', 'products', 'stockMovements', 'financialEntries', 'purchases', 'purchasePayments', 'consignmentPayments'];
    const next = {};
    results.forEach((result, index) => { next[keys[index]] = result.data || []; });
    setData(next);
    if (failed.length) setLoadError(failed.join(' • '));
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const allCompletedSales = useMemo(() => data.sales.filter(sale => sale.status === 'completed'), [data.sales]);
  const completedIds = useMemo(() => new Set(allCompletedSales.map(sale => sale.id)), [allCompletedSales]);
  const completedSales = useMemo(() => allCompletedSales.filter(sale => within(sale.created_at, start, end)), [allCompletedSales, start, end]);
  const periodSaleItems = useMemo(() => data.saleItems.filter(item => completedSales.some(sale => sale.id === item.sale_id)), [data.saleItems, completedSales]);
  const periodSalePayments = useMemo(() => data.salePayments.filter(item => completedIds.has(item.sale_id) && within(item.payment_date || item.created_at, start, end)), [data.salePayments, completedIds, start, end]);
  const periodOrders = useMemo(() => data.productionOrders.filter(order => within(order.created_at, start, end)), [data.productionOrders, start, end]);
  const periodOrderIds = useMemo(() => new Set(periodOrders.map(order => order.id)), [periodOrders]);
  const periodProductionItems = useMemo(() => data.productionItems.filter(item => periodOrderIds.has(item.production_order_id)), [data.productionItems, periodOrderIds]);
  const periodMovements = useMemo(() => data.stockMovements.filter(item => within(item.created_at, start, end)), [data.stockMovements, start, end]);
  const periodPurchaseIds = useMemo(() => new Set(data.purchases.filter(p => p.status !== 'cancelled').map(p => p.id)), [data.purchases]);
  const periodPurchasePayments = useMemo(() => data.purchasePayments.filter(p => periodPurchaseIds.has(p.purchase_id) && within(p.payment_date || p.created_at, start, end)), [data.purchasePayments, periodPurchaseIds, start, end]);
  const periodConsignmentPayments = useMemo(() => data.consignmentPayments.filter(p => within(p.payment_date || p.created_at, start, end)), [data.consignmentPayments, start, end]);
  const periodEntries = useMemo(() => data.financialEntries.filter(entry => entry.status === 'paid' && entry.entry_type !== 'opening_balance' && within(entry.payment_date || entry.entry_date, start, end)), [data.financialEntries, start, end]);

  const metrics = useMemo(() => {
    const grossSales = completedSales.reduce((sum, sale) => sum + Number(sale.total_amount || 0), 0);
    const saleReceived = periodSalePayments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
    const feeTotal = periodSalePayments.reduce((sum, payment) => sum + Number(payment.fee_amount || 0), 0);
    const netPayments = periodSalePayments.reduce((sum, payment) => sum + Number(payment.net_amount ?? (Number(payment.amount || 0) - Number(payment.fee_amount || 0))), 0);
    const purchasePaid = periodPurchasePayments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
    const consignmentReceived = periodConsignmentPayments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
    const manualIncome = periodEntries.filter(entry => entry.entry_type === 'income').reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
    const manualExpense = periodEntries.filter(entry => entry.entry_type === 'expense').reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
    const income = saleReceived + consignmentReceived + manualIncome;
    const expenses = purchasePaid + manualExpense;
    const produced = periodProductionItems.reduce((sum, item) => sum + Number(item.quantity_produced || 0), 0);
    const requested = periodProductionItems.reduce((sum, item) => sum + Number(item.quantity_requested || 0), 0);
    const trackedVariants = data.variants.filter(item => item.products?.stock_control_enabled !== false);
    const currentUnits = trackedVariants.reduce((sum, item) => sum + Number(item.stock_quantity || 0), 0);
    const negative = trackedVariants.filter(item => Number(item.stock_quantity || 0) < 0).length;
    const zero = trackedVariants.filter(item => Number(item.stock_quantity || 0) === 0).length;
    const low = trackedVariants.filter(item => Number(item.stock_quantity || 0) > 0 && Number(item.stock_quantity || 0) <= Number(item.minimum_stock || 0)).length;
    return {
      grossSales, saleReceived, feeTotal, netPayments, purchasePaid, consignmentReceived,
      manualIncome, manualExpense, income, expenses, result: income - expenses - feeTotal,
      saleCount: completedSales.length,
      averageTicket: completedSales.length ? grossSales / completedSales.length : 0,
      produced, requested, openOrders: periodOrders.filter(o => ['waiting', 'in_production'].includes(o.status)).length,
      readyOrders: periodOrders.filter(o => o.status === 'ready').length,
      currentUnits, negative, zero, low,
      saleUnits: periodSaleItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0)
    };
  }, [completedSales, periodSalePayments, periodPurchasePayments, periodConsignmentPayments, periodEntries, periodProductionItems, data.variants, periodOrders, periodSaleItems]);

  const salesByDay = useMemo(() => {
    const map = new Map();
    completedSales.forEach(sale => {
      const key = dateKey(sale.created_at);
      map.set(key, (map.get(key) || 0) + Number(sale.total_amount || 0));
    });
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-10).map(([key, value]) => ({ label: key.slice(5).split('-').reverse().join('/'), value }));
  }, [completedSales]);

  const paymentMix = useMemo(() => {
    const labels = { pix: 'Pix', cash: 'Dinheiro', debit_card: 'Débito', credit_card: 'Crédito', transfer: 'Transferência', payment_link: 'Link de pagamento', other: 'Outros' };
    const map = new Map();
    periodSalePayments.forEach(payment => {
      const label = labels[payment.payment_method] || payment.payment_method || 'Outros';
      map.set(label, (map.get(label) || 0) + Number(payment.amount || 0));
    });
    return [...map.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  }, [periodSalePayments]);

  const topProducts = useMemo(() => {
    const map = new Map();
    periodSaleItems.forEach(item => {
      const label = item.product_name_snapshot || 'Produto';
      map.set(label, (map.get(label) || 0) + Number(item.quantity || 0));
    });
    return [...map.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 6);
  }, [periodSaleItems]);

  const movementMix = useMemo(() => {
    const labels = { sale: 'Vendas', entry: 'Entradas', production: 'Produção', return: 'Devoluções', consignment_out: 'Consignação enviada', consignment_return: 'Retorno de consignação', withdrawal: 'Retiradas', loss: 'Perdas', adjustment: 'Ajustes' };
    const map = new Map();
    periodMovements.forEach(item => {
      const label = labels[item.movement_type] || item.movement_type || 'Outros';
      map.set(label, (map.get(label) || 0) + Math.abs(Number(item.quantity || 0)));
    });
    return [...map.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [periodMovements]);

  const sections = [
    ['overview', 'Visão geral', BarChart3], ['sales', 'Vendas', ShoppingBag],
    ['production', 'Produção', Factory], ['stock', 'Estoque', Boxes], ['results', 'Resultados', Wallet]
  ];

  const title = sections.find(item => item[0] === section)?.[1] || 'Visão geral';

  return <div style={{ color: '#f4eaff', display: 'grid', gap: 18 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14, alignItems: 'flex-start', flexWrap: 'wrap' }}>
      <div>
        <div style={{ color: '#bd94ff', fontSize: 11, fontWeight: 800, letterSpacing: 1.5 }}>B&L STUDIO · INTELIGÊNCIA DO NEGÓCIO</div>
        <h1 style={{ margin: '7px 0 4px', fontSize: 28 }}>Relatórios</h1>
        <p style={{ ...muted, margin: 0, fontSize: 13 }}>Indicadores de vendas, produção, estoque e resultados.</p>
      </div>
      <button type="button" onClick={() => load(true)} disabled={loading || refreshing} style={{ ...buttonBase, display: 'inline-flex', alignItems: 'center', gap: 8 }}><RefreshCw size={15} />{refreshing ? 'Atualizando...' : 'Atualizar dados'}</button>
    </div>

    <section style={{ ...panel, padding: 14, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
      <span style={{ ...labelStyle, display: 'inline-flex', alignItems: 'center', gap: 7 }}><CalendarDays size={15} /> Período</span>
      {[
        ['today', 'Hoje'], ['7days', '7 dias'], ['month', 'Este mês'], ['lastmonth', 'Mês anterior'], ['custom', 'Personalizado']
      ].map(([value, label]) => <button key={value} type="button" onClick={() => value === 'custom' ? setRange('custom') : applyRange(value)} style={{ ...buttonBase, background: range === value ? '#bd94ff' : '#110d19', color: range === value ? '#160f20' : '#f4eaff', borderColor: range === value ? '#bd94ff' : '#49365f' }}>{label}</button>)}
      {range === 'custom' && <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <input aria-label="Data inicial" type="date" value={start} onChange={e => setStart(e.target.value)} style={{ ...buttonBase, colorScheme: 'dark' }} />
        <span style={muted}>até</span>
        <input aria-label="Data final" type="date" value={end} min={start} onChange={e => setEnd(e.target.value)} style={{ ...buttonBase, colorScheme: 'dark' }} />
      </div>}
    </section>

    <nav className="reports-mobile-tabs" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, overflow: 'visible', paddingBottom: 2 }}>
      {sections.map(([value, label, Icon]) => <button key={value} type="button" onClick={() => setSection(value)} style={{ ...buttonBase, display: 'inline-flex', alignItems: 'center', gap: 7, whiteSpace: 'nowrap', background: section === value ? '#bd94ff' : '#1a1424', color: section === value ? '#160f20' : '#e9def7', borderColor: section === value ? '#bd94ff' : '#352747' }}><Icon size={15} />{label}</button>)}
    </nav>

    {loadError && <div style={{ ...panel, borderColor: '#8b5b42', padding: 12, color: '#ffd2ad', fontSize: 12 }}>Algumas consultas falharam: {loadError}</div>}
    {loading ? <div style={{ ...panel, padding: 30, textAlign: 'center', ...muted }}>Carregando indicadores do Supabase...</div> : <>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>{title}</h2>
        <span style={{ ...muted, fontSize: 11 }}>{start.split('-').reverse().join('/')} — {end.split('-').reverse().join('/')}</span>
      </div>

      {(section === 'overview' || section === 'sales') && <>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 12 }}>
          <Metric label="Faturamento concluído" value={money(metrics.grossSales)} hint="Vendas com status concluído" icon={ShoppingBag} />
          <Metric label="Vendas concluídas" value={qty(metrics.saleCount)} hint={`${qty(metrics.saleUnits)} unidades vendidas`} icon={Activity} tone="blue" />
          <Metric label="Ticket médio" value={money(metrics.averageTicket)} hint="Faturamento ÷ vendas concluídas" icon={TrendingUp} tone="green" />
          <Metric label="Recebido em pagamentos" value={money(metrics.saleReceived)} hint="Pagamentos vinculados às vendas concluídas" icon={CreditCard} tone="gold" />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 12 }}>
          <SimpleBars title="Evolução do faturamento" rows={salesByDay} format={money} />
          <SimpleBars title="Formas de pagamento" rows={paymentMix} format={money} />
          <SimpleBars title="Produtos mais vendidos" rows={topProducts} />
        </div>
        {section === 'sales' && <div style={{ ...panel, padding: 16 }}>
          <h3 style={{ margin: '0 0 12px', fontSize: 15 }}>Resumo das vendas</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12 }}>
            <div><div style={labelStyle}>Descontos concedidos</div><b>{money(completedSales.reduce((sum, sale) => sum + Number(sale.discount || 0), 0))}</b></div>
            <div><div style={labelStyle}>Vendas padrão</div><b>{completedSales.filter(s => s.sale_mode === 'standard').length}</b></div>
            <div><div style={labelStyle}>Vendas atacado</div><b>{completedSales.filter(s => s.sale_mode === 'wholesale').length}</b></div>
            <div><div style={labelStyle}>Vendas em evento</div><b>{completedSales.filter(s => s.sale_mode === 'event').length}</b></div>
          </div>
        </div>}
      </>}

      {(section === 'overview' || section === 'production') && <>
        {section === 'overview' && <h3 style={{ margin: '2px 0 -6px', fontSize: 15 }}>Produção</h3>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 12 }}>
          <Metric label="Unidades solicitadas" value={qty(metrics.requested)} icon={Factory} tone="blue" />
          <Metric label="Unidades produzidas" value={qty(metrics.produced)} icon={Package} tone="green" />
          <Metric label="Ordens em andamento" value={qty(metrics.openOrders)} icon={Activity} tone="gold" />
          <Metric label="Ordens prontas" value={qty(metrics.readyOrders)} icon={TrendingUp} tone="green" />
        </div>
        {section === 'production' && <div style={{ ...panel, padding: 16 }}><h3 style={{ margin: '0 0 10px', fontSize: 15 }}>Acompanhamento da produção</h3><p style={{ ...muted, margin: 0, fontSize: 13 }}>Indicadores calculados a partir das ordens criadas no período selecionado. A quantidade produzida considera os registros atuais dos itens dessas ordens.</p></div>}
      </>}

      {(section === 'overview' || section === 'stock') && <>
        {section === 'overview' && <h3 style={{ margin: '2px 0 -6px', fontSize: 15 }}>Estoque atual</h3>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 12 }}>
          <Metric label="Unidades em estoque" value={qty(metrics.currentUnits)} hint="Saldo atual de todas as variações" icon={Boxes} tone="blue" />
          <Metric label="Variações com saldo negativo" value={qty(metrics.negative)} hint="Contagem de variações" icon={TrendingDown} tone="gold" />
          <Metric label="Variações zeradas" value={qty(metrics.zero)} icon={Package} tone="gold" />
          <Metric label="Estoque baixo" value={qty(metrics.low)} hint="Acima de zero e até o mínimo" icon={Activity} tone="red" />
        </div>
        {section === 'stock' && <SimpleBars title="Movimentações por tipo no período" rows={movementMix} />}
      </>}

      {(section === 'overview' || section === 'results') && <>
        {section === 'overview' && <h3 style={{ margin: '2px 0 -6px', fontSize: 15 }}>Resultados financeiros</h3>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 12 }}>
          <Metric label="Entradas recebidas" value={money(metrics.income)} hint="Pagamentos de vendas, consignação e receitas manuais" icon={TrendingUp} tone="green" />
          <Metric label="Saídas pagas" value={money(metrics.expenses)} hint="Pagamentos de compras e despesas manuais" icon={TrendingDown} tone="red" />
          <Metric label="Taxas de pagamento" value={money(metrics.feeTotal)} hint="Taxas registradas nos pagamentos das vendas" icon={CreditCard} tone="gold" />
          <Metric label="Resultado após taxas" value={money(metrics.result)} hint="Entradas − saídas − taxas" icon={Wallet} tone={metrics.result >= 0 ? 'green' : 'red'} />
        </div>
        {section === 'results' && <div style={{ ...panel, padding: 16 }}>
          <h3 style={{ margin: '0 0 12px', fontSize: 15 }}>Composição do resultado</h3>
          {[
            ['Recebimentos de vendas', metrics.saleReceived], ['Recebimentos de consignação', metrics.consignmentReceived],
            ['Receitas manuais', metrics.manualIncome], ['Pagamentos de compras', -metrics.purchasePaid],
            ['Despesas manuais', -metrics.manualExpense], ['Taxas de pagamento', -metrics.feeTotal]
          ].map(([label, value]) => <div key={label} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, borderBottom: '1px solid #352747', padding: '10px 0', fontSize: 13 }}><span style={muted}>{label}</span><b>{money(value)}</b></div>)}
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, paddingTop: 14, fontWeight: 800 }}><span>Resultado do período</span><span>{money(metrics.result)}</span></div>
          <p style={{ ...muted, fontSize: 11, marginBottom: 0 }}>Este é um resumo de fluxo financeiro recebido/pago, não uma apuração contábil de lucro por competência.</p>
        </div>}
      </>}
    </>}
  </div>;
}
