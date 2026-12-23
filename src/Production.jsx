import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';
import {
  Plus, RefreshCw, Factory, Package, CalendarDays, Search,
  ChevronDown, CheckCircle2, Clock3, AlertCircle, Trash2, X, Save
} from 'lucide-react';

const STATUS = [
  { value: 'waiting', label: 'Aguardando' },
  { value: 'in_production', label: 'Em produção' },
  { value: 'ready', label: 'Pronta' },
  { value: 'delivered', label: 'Entregue' },
  { value: 'cancelled', label: 'Cancelada' },
];

const DESTINATIONS = [
  'Estoque próprio',
  'Pedido de cliente',
  'Reposição para atacado',
];

const today = () => new Date().toISOString().slice(0, 10);
const money = value => Number(value || 0).toLocaleString('pt-BR', {
  style: 'currency', currency: 'BRL'
});
const quantity = value => Number(value || 0).toLocaleString('pt-BR', {
  maximumFractionDigits: 2
});


const styles = {
  page: { display: 'flex', flexDirection: 'column', gap: 18, color: '#eee6f8' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  title: { margin: 0, fontSize: 24, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 10, color: '#f3eaff' },
  muted: { color: '#a99bb9', fontSize: 13 },
  button: { border: 0, borderRadius: 9, padding: '10px 14px', background: '#8958c7', color: '#fff', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 },
  secondary: { border: '1px solid #49365f', borderRadius: 9, padding: '9px 12px', background: '#241a30', color: '#e8d5ff', fontWeight: 650, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 7 },
  panel: { background: '#1a1424', border: '1px solid #352747', borderRadius: 13, padding: 16, boxShadow: '0 2px 8px #0003' },
  stats: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(145px,1fr))', gap: 10 },
  stat: { background: '#1a1424', border: '1px solid #352747', borderRadius: 12, padding: 14 },
  statValue: { fontSize: 23, fontWeight: 800, marginTop: 5, color: '#e8d5ff' },
  label: { display: 'block', fontSize: 12, color: '#c7b5da', fontWeight: 700, marginBottom: 6 },
  input: { width: '100%', boxSizing: 'border-box', border: '1px solid #49365f', borderRadius: 8, padding: '10px 11px', background: '#110d19', color: '#eee6f8', fontSize: 14 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12 },
  tableWrap: { overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse', minWidth: 720 },
  th: { textAlign: 'left', fontSize: 11, color: '#bd94ff', padding: '10px 9px', borderBottom: '1px solid #352747', whiteSpace: 'nowrap' },
  td: { padding: '11px 9px', borderBottom: '1px solid #30243e', fontSize: 13, verticalAlign: 'middle', color: '#e8e0f0' },
  pill: { display: 'inline-flex', padding: '5px 8px', borderRadius: 20, fontSize: 11, fontWeight: 750, background: '#302440', color: '#e8d5ff', whiteSpace: 'nowrap' },
  modalShade: { position: 'fixed', inset: 0, background: '#090610cc', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 },
  modal: { width: 'min(760px,100%)', maxHeight: '90vh', overflowY: 'auto', background: '#1a1424', border: '1px solid #49365f', borderRadius: 15, padding: 20, boxShadow: '0 15px 50px #0008' },
};



function statusStyle(status) {
  if (status === 'ready') {
    return { background: '#183b2b', color: '#8ee0ae' };
  }

  if (status === 'delivered') {
    return { background: '#1c3440', color: '#9bdcf2' };
  }

  if (status === 'in_production') {
    return { background: '#49351d', color: '#ffd18a' };
  }

  if (status === 'cancelled') {
    return { background: '#48252d', color: '#ffabb5' };
  }

  return { background: '#302440', color: '#d9baff' };
}


export default function Production({ notify = () => {} }) {
  const [orders, setOrders] = useState([]);
  const [items, setItems] = useState([]);
  const [products, setProducts] = useState([]);
  const [variants, setVariants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [itemDrafts, setItemDrafts] = useState({});
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showCreate, setShowCreate] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [newOrder, setNewOrder] = useState({
    destination: 'Estoque próprio',
    confirmation_date: today(),
    due_date: '',
    notes: '',
  });
  const [newItem, setNewItem] = useState({ variant_id: '', quantity_requested: '1', notes: '' });

  const load = async () => {
    setLoading(true);
    try {
      const [o, i, p, v] = await Promise.all([
        supabase.from('production_orders').select('*').order('created_at', { ascending: false }),
        supabase.from('production_items').select('*'),
        supabase.from('products').select('id,name,code,production_type').order('name'),
        supabase.from('product_variants').select('*').order('created_at'),
      ]);
      const error = o.error || i.error || p.error || v.error;
      if (error) throw error;
      setOrders(o.data || []);
      setItems(i.data || []);
      setProducts(p.data || []);
      setVariants(v.data || []);
    } catch (error) {
      console.error(error);
      notify(`Erro ao carregar produção: ${error.message || 'verifique as tabelas e permissões.'}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const productMap = useMemo(() => Object.fromEntries(products.map(p => [p.id, p])), [products]);
  const variantMap = useMemo(() => Object.fromEntries(variants.map(v => [v.id, v])), [variants]);
  const itemsByOrder = useMemo(() => {
    const map = {};
    items.forEach(item => {
      if (!map[item.production_order_id]) map[item.production_order_id] = [];
      map[item.production_order_id].push(item);
    });
    return map;
  }, [items]);

  const visibleOrders = useMemo(() => orders.filter(order => {
    const orderItems = itemsByOrder[order.id] || [];
    const label = ` ${order.order_number} ${order.destination || ''} ${order.notes || ''} ` +
      orderItems.map(item => {
        const variant = variantMap[item.variant_id];
        const product = variant && productMap[variant.product_id];
        return `${product?.name || ''} ${variant?.finish || ''} ${variant?.sku || ''}`;
      }).join(' ');
    return (statusFilter === 'all' || order.status === statusFilter) &&
      label.toLowerCase().includes(search.toLowerCase());
  }), [orders, itemsByOrder, variantMap, productMap, statusFilter, search]);

  const totals = useMemo(() => ({
    open: orders.filter(o => ['waiting', 'in_production'].includes(o.status)).length,
    ready: orders.filter(o => o.status === 'ready').length,
    items: items.reduce((sum, item) => sum + Number(item.quantity_requested || 0), 0),
  }), [orders, items]);

  const createOrder = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!auth?.user) throw new Error('Sua sessão expirou. Entre novamente.');
      const payload = {
        user_id: auth.user.id,
        status: 'waiting',
        confirmation_date: newOrder.confirmation_date || today(),
        destination: newOrder.destination,
        ...(newOrder.due_date ? { due_date: newOrder.due_date } : {}),
        ...(newOrder.notes.trim() ? { notes: newOrder.notes.trim() } : {}),
      };
      const { data, error } = await supabase.from('production_orders')
        .insert(payload).select().single();
      if (error) throw error;
      setShowCreate(false);
      setNewOrder({ destination: 'Estoque próprio', confirmation_date: today(), due_date: '', notes: '' });
      await load();
      setSelectedOrder(data);
      notify(`Ordem #${data.order_number} criada com sucesso!`);
    } catch (error) {
      console.error(error);
      notify(`Não foi possível criar a ordem: ${error.message}`);
    } finally {
      setSaving(false);
    }
  };

  const addItem = async (event) => {
    event.preventDefault();
    if (!selectedOrder) return;
    const variant = variantMap[newItem.variant_id];
    if (!variant) return notify('Selecione um produto/acabamento.');
    const requested = Number(newItem.quantity_requested);
    if (!Number.isFinite(requested) || requested <= 0) return notify('Informe uma quantidade maior que zero.');
    setSaving(true);
    try {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      const { error } = await supabase.from('production_items').insert({
        user_id: auth.user.id,
        production_order_id: selectedOrder.id,
        variant_id: variant.id,
        quantity_requested: requested,
        quantity_produced: 0,
        unit_cost_snapshot: Number(variant.unit_cost || 0),
        ...(newItem.notes.trim() ? { notes: newItem.notes.trim() } : {}),
      });
      if (error) throw error;
      setNewItem({ variant_id: '', quantity_requested: '1', notes: '' });
      await load();
      notify('Item adicionado à ordem!');
    } catch (error) {
      console.error(error);
      notify(`Não foi possível adicionar o item: ${error.message}`);
    } finally {
      setSaving(false);
    }
  };

  const updateItem = async (item) => {
    const draft = itemDrafts[item.id] || {};
    const requested = Number(draft.quantity_requested ?? item.quantity_requested);
    const produced = Number(draft.quantity_produced ?? item.quantity_produced);
    const order = orders.find(row => row.id === item.production_order_id);
    if (['delivered', 'cancelled'].includes(order?.status)) {
      return notify('Esta ordem está encerrada. Reabra-a antes de alterar quantidades.');
    }
    if (!Number.isFinite(requested) || requested <= 0 || !Number.isFinite(produced) || produced < 0) {
      return notify('Informe quantidades válidas. A quantidade solicitada deve ser maior que zero.');
    }
    if (produced > requested) return notify('A quantidade produzida não pode ser maior que a solicitada.');
    const changes = {};
    if (requested !== Number(item.quantity_requested)) changes.quantity_requested = requested;
    if (produced !== Number(item.quantity_produced)) changes.quantity_produced = produced;
    if (Object.keys(changes).length === 0) return notify('Nenhuma alteração para salvar.');
    setSaving(true);
    try {
      // Confere a ficha antes de acionar os gatilhos de consumo do banco.
      // Sem BOM, o Postgres rejeita o aumento da quantidade produzida.
      if (
        changes.quantity_produced !== undefined &&
        produced > Number(item.quantity_produced || 0)
      ) {
        const { data: bomItems, error: bomError } = await supabase
          .from('product_bom_items')
          .select('id')
          .eq('variant_id', item.variant_id);
        if (bomError) throw bomError;
        if (!bomItems?.length) {
          throw new Error(
            'Ficha técnica de materiais não cadastrada para este produto. Cadastre e confira os materiais antes de registrar a produção. Nenhuma quantidade foi alterada.'
          );
        }
      }

      const { data: updatedItems, error } = await supabase.from('production_items')
        .update(changes)
        .eq('id', item.id)
        .select('id, quantity_requested, quantity_produced');
      if (error) throw error;
      if (!updatedItems?.length) {
        throw new Error(
          'O banco não confirmou a atualização deste item. Nenhuma linha foi alterada. Verifique sua sessão e as permissões de acesso; os dados permaneceram como estavam.'
        );
      }
      setItemDrafts(previous => {
        const next = { ...previous };
        delete next[item.id];
        return next;
      });
      await load();
      notify(changes.quantity_produced !== undefined
        ? 'Produção salva. O banco integrou materiais, estoque e histórico automaticamente.'
        : 'Quantidade solicitada salva!');
    } catch (error) {
      console.error(error);
      notify(`Não foi possível salvar: ${error.message}`);
    } finally {
      setSaving(false);
    }
  };

  const updateDueDate = async (order, value) => {
    setSaving(true);
    try {
      const { data: updatedOrders, error } = await supabase.from('production_orders')
        .update({ due_date: value })
        .eq('id', order.id)
        .select('id, due_date');
      if (error) throw error;
      if (!updatedOrders?.length) {
        throw new Error(
          'O banco não confirmou a atualização do prazo. Nenhuma linha foi alterada. Verifique sua sessão e as permissões de acesso; o prazo permaneceu como estava.'
        );
      }
      setSelectedOrder(previous => previous?.id === order.id ? { ...previous, due_date: value } : previous);
      await load();
      notify('Prazo atualizado!');
    } catch (error) {
      console.error(error);
      notify(`Não foi possível atualizar o prazo: ${error.message}`);
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (order, status) => {
    setSaving(true);
    try {
      const { data: updatedOrders, error } = await supabase.from('production_orders')
        .update({ status })
        .eq('id', order.id)
        .select('id, status');
      if (error) throw error;
      if (!updatedOrders?.length) {
        throw new Error(
          'O banco não confirmou a alteração do status. Nenhuma linha foi alterada. Verifique sua sessão e as permissões de acesso; o status permaneceu como estava.'
        );
      }
      setSelectedOrder(previous => previous?.id === order.id ? { ...previous, status } : previous);
      await load();
      notify('Status da ordem atualizado!');
    } catch (error) {
      console.error(error);
      notify(`Não foi possível atualizar o status: ${error.message}`);
    } finally {
      setSaving(false);
    }
  };

  const removeItem = async (item) => {
    if (Number(item.quantity_produced || 0) > 0) {
      return notify('Este item já possui produção registrada e não pode ser excluído.');
    }
    if (!window.confirm('Remover este item da ordem?')) return;
    setSaving(true);
    try {
      const { error } = await supabase.from('production_items').delete().eq('id', item.id);
      if (error) throw error;
      await load();
      notify('Item removido.');
    } catch (error) {
      console.error(error);
      notify(`Não foi possível remover: ${error.message}`);
    } finally {
      setSaving(false);
    }
  };

  const availableVariants = variants.filter(v => {
    const product = productMap[v.product_id];
    return product && product.production_type !== 'revenda';
  });

  return (
    <div style={styles.page}>
      <div style={styles.header}>
        <div>
          <h1 style={styles.title}><Factory size={25} /> Produção</h1>
          <div style={styles.muted}>Ordens, quantidades produzidas, prazos e consumo automático de materiais.</div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button style={styles.secondary} onClick={load} disabled={loading}><RefreshCw size={15} /> Atualizar</button>
          <button style={styles.button} onClick={() => setShowCreate(true)}><Plus size={17} /> Nova ordem</button>
        </div>
      </div>

      <div style={styles.stats}>
        <div style={styles.stat}><div style={styles.muted}>Ordens em andamento</div><div style={styles.statValue}>{totals.open}</div></div>
        <div style={styles.stat}><div style={styles.muted}>Ordens prontas</div><div style={styles.statValue}>{totals.ready}</div></div>
        <div style={styles.stat}><div style={styles.muted}>Unidades solicitadas</div><div style={styles.statValue}>{quantity(totals.items)}</div></div>
      </div>

      <div style={styles.panel}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
          <div style={{ flex: '1 1 230px', position: 'relative' }}>
            <Search size={16} style={{ position: 'absolute', left: 10, top: 11, color: '#898596' }} />
            <input style={{ ...styles.input, paddingLeft: 34 }} value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar ordem, produto ou destino..." />
          </div>
          <select style={{ ...styles.input, width: 'auto', minWidth: 170 }} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
            <option value="all">Todos os status</option>
            {STATUS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>

        {loading ? <div style={{ padding: 25, textAlign: 'center', color: '#777' }}>Carregando ordens...</div> :
          visibleOrders.length === 0 ? (
            <div style={{ padding: 30, textAlign: 'center' }}>
              <Factory size={34} color="#aaa3b7" />
              <div style={{ fontWeight: 750, marginTop: 8 }}>Nenhuma ordem encontrada</div>
              <div style={styles.muted}>Crie uma nova ordem para começar a organizar sua produção.</div>
            </div>
          ) : (
            <div className="table-wrap mobile-card-table production-mobile-table" style={styles.tableWrap}>
              <table style={styles.table}>
                <thead><tr>
                  <th style={styles.th}>ORDEM</th><th style={styles.th}>DESTINO</th>
                  <th style={styles.th}>ITENS</th><th style={styles.th}>CONFIRMADA</th>
                  <th style={styles.th}>PRAZO</th><th style={styles.th}>STATUS</th><th style={styles.th}></th>
                </tr></thead>
                <tbody>
                  {visibleOrders.map(order => {
                    const orderItems = itemsByOrder[order.id] || [];
                    return <tr key={order.id}>
                      <td style={styles.td}><strong>#{order.order_number}</strong></td>
                      <td style={styles.td}>{order.destination || 'Estoque próprio'}</td>
                      <td style={styles.td}>{orderItems.length} {orderItems.length === 1 ? 'item' : 'itens'}</td>
                      <td style={styles.td}>{order.confirmation_date ? new Date(`${order.confirmation_date}T12:00:00`).toLocaleDateString('pt-BR') : '—'}</td>
                      <td style={styles.td}>{order.due_date ? new Date(`${order.due_date}T12:00:00`).toLocaleDateString('pt-BR') : '—'}</td>
                      <td style={styles.td}><span style={{ ...styles.pill, ...statusStyle(order.status) }}>{STATUS.find(s => s.value === order.status)?.label || order.status}</span></td>
                      <td style={styles.td}><button style={styles.secondary} onClick={() => setSelectedOrder(order)}>Abrir <ChevronDown size={14} /></button></td>
                    </tr>;
                  })}
                </tbody>
              </table>
            </div>
          )}
      </div>

      {selectedOrder && (
        <div style={styles.modalShade} onMouseDown={e => { if (e.target === e.currentTarget) setSelectedOrder(null); }}>
          <div style={styles.modal}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 16 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 21 }}>Ordem #{selectedOrder.order_number}</h2>
                <div style={styles.muted}>{selectedOrder.destination || 'Estoque próprio'} · Confirmada em {selectedOrder.confirmation_date ? new Date(`${selectedOrder.confirmation_date}T12:00:00`).toLocaleDateString('pt-BR') : '—'}</div>
              </div>
              <button style={styles.secondary} onClick={() => setSelectedOrder(null)}><X size={16} /></button>
            </div>

            <div style={styles.grid}>
              <div>
                <label style={styles.label}>Status da ordem</label>
                <select style={styles.input} value={orders.find(o => o.id === selectedOrder.id)?.status || selectedOrder.status} onChange={e => updateStatus(selectedOrder, e.target.value)} disabled={saving}>
                  {STATUS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </div>
              <div>
                <label style={styles.label}>Prazo de entrega</label>
                <input style={styles.input} type="date" value={selectedOrder.due_date || ''} onChange={e => updateDueDate(selectedOrder, e.target.value || null)} disabled={saving} />
              </div>
            </div>

            <div style={{ marginTop: 20, marginBottom: 10, fontWeight: 800 }}>Itens da ordem</div>
            {(itemsByOrder[selectedOrder.id] || []).length === 0 ? (
              <div style={{ ...styles.muted, padding: 12, background: '#17111f', borderRadius: 8 }}>Ainda não há produtos nesta ordem.</div>
            ) : (
              <div className="table-wrap mobile-card-table production-items-mobile-table" style={styles.tableWrap}>
                <table style={{ ...styles.table, minWidth: 620 }}>
                  <thead><tr><th style={styles.th}>PRODUTO</th><th style={styles.th}>SOLICITADO</th><th style={styles.th}>PRODUZIDO</th><th style={styles.th}>FALTA</th><th style={styles.th}></th></tr></thead>
                  <tbody>
                    {(itemsByOrder[selectedOrder.id] || []).map(item => {
                      const variant = variantMap[item.variant_id] || {};
                      const product = productMap[variant.product_id] || {};
                      return <tr key={item.id}>
                        <td style={styles.td}>
                          <strong>{product.name || 'Produto'}</strong>
                          <div style={styles.muted}>{[variant.finish, variant.size, variant.sku].filter(Boolean).join(' · ') || 'Acabamento padrão'}</div>
                        </td>
                        <td style={styles.td}>
                          <input aria-label="Quantidade solicitada" type="number" min="0.01" step="0.01"
                            value={itemDrafts[item.id]?.quantity_requested ?? item.quantity_requested}
                            onChange={e => setItemDrafts(previous => ({ ...previous, [item.id]: { ...previous[item.id], quantity_requested: e.target.value } }))}
                            disabled={saving || ['delivered', 'cancelled'].includes(selectedOrder.status)}
                            style={{ ...styles.input, width: 85, padding: 7 }} />
                        </td>
                        <td style={styles.td}>
                          <input aria-label="Quantidade produzida" type="number" min="0" step="0.01"
                            max={itemDrafts[item.id]?.quantity_requested ?? item.quantity_requested}
                            value={itemDrafts[item.id]?.quantity_produced ?? item.quantity_produced}
                            onChange={e => setItemDrafts(previous => ({ ...previous, [item.id]: { ...previous[item.id], quantity_produced: e.target.value } }))}
                            disabled={saving || ['delivered', 'cancelled'].includes(selectedOrder.status)}
                            style={{ ...styles.input, width: 85, padding: 7 }} />
                        </td>
                        <td style={styles.td}><strong>{quantity(Math.max(0, Number(item.quantity_requested) - Number(item.quantity_produced)))}</strong></td>
                        <td style={styles.td}>
                          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                            <button type="button" title="Salvar quantidades" style={{ ...styles.secondary, padding: 7 }}
                              onClick={() => updateItem(item)} disabled={saving || ['delivered', 'cancelled'].includes(selectedOrder.status)}>
                              <Save size={14} /> Salvar
                            </button>
                            <button type="button" title="Remover item" style={{ ...styles.secondary, padding: 7 }}
                              onClick={() => removeItem(item)} disabled={saving || Number(item.quantity_produced || 0) > 0}>
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>;
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <form onSubmit={addItem} style={{ ...styles.panel, marginTop: 18, background: '#17111f' }}>
              <div style={{ fontWeight: 800, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 7 }}><Plus size={16} /> Adicionar produto</div>
              <div style={styles.grid}>
                <div style={{ gridColumn: 'span 2' }}>
                  <label style={styles.label}>Produto / acabamento</label>
                  <select required style={styles.input} value={newItem.variant_id} onChange={e => setNewItem({ ...newItem, variant_id: e.target.value })}>
                    <option value="">Selecione...</option>
                    {availableVariants.map(v => {
                      const p = productMap[v.product_id];
                      return <option key={v.id} value={v.id}>{p?.name || 'Produto'}{v.finish ? ` — ${v.finish}` : ''}{v.size ? ` (${v.size})` : ''}</option>;
                    })}
                  </select>
                </div>
                <div>
                  <label style={styles.label}>Quantidade solicitada</label>
                  <input required type="number" min="0.01" step="0.01" style={styles.input} value={newItem.quantity_requested} onChange={e => setNewItem({ ...newItem, quantity_requested: e.target.value })} />
                </div>
              </div>
              <div style={{ marginTop: 10 }}>
                <label style={styles.label}>Observação do item (opcional)</label>
                <input style={styles.input} value={newItem.notes} onChange={e => setNewItem({ ...newItem, notes: e.target.value })} placeholder="Ex.: prioridade, detalhes..." />
              </div>
              <button type="submit" style={{ ...styles.button, marginTop: 12 }} disabled={saving}><Plus size={15} /> Adicionar item</button>
            </form>

            <div style={{ marginTop: 14, padding: 11, borderRadius: 9, background: '#302440', color: '#e8d5ff', fontSize: 12, display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <AlertCircle size={16} />
              <span>Ao registrar a quantidade produzida, as automações do banco atualizam o estoque de produtos e registram o consumo de matérias-primas conforme a ficha técnica. Informe somente o que foi realmente produzido.</span>
            </div>
          </div>
        </div>
      )}

      {showCreate && (
        <div style={styles.modalShade} onMouseDown={e => { if (e.target === e.currentTarget) setShowCreate(false); }}>
          <form style={styles.modal} onSubmit={createOrder}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <h2 style={{ margin: 0, fontSize: 21 }}>Nova ordem de produção</h2>
              <button type="button" style={styles.secondary} onClick={() => setShowCreate(false)}><X size={16} /></button>
            </div>
            <div style={styles.grid}>
              <div>
                <label style={styles.label}>Destino da produção</label>
                <select style={styles.input} value={newOrder.destination} onChange={e => setNewOrder({ ...newOrder, destination: e.target.value })}>
                  {DESTINATIONS.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label style={styles.label}>Data de confirmação</label>
                <input required type="date" style={styles.input} value={newOrder.confirmation_date} onChange={e => setNewOrder({ ...newOrder, confirmation_date: e.target.value })} />
              </div>
              <div>
                <label style={styles.label}>Prazo (opcional)</label>
                <input type="date" style={styles.input} value={newOrder.due_date} onChange={e => setNewOrder({ ...newOrder, due_date: e.target.value })} />
              </div>
            </div>
            <div style={{ marginTop: 12 }}>
              <label style={styles.label}>Observações (opcional)</label>
              <textarea rows={3} style={{ ...styles.input, resize: 'vertical' }} value={newOrder.notes} onChange={e => setNewOrder({ ...newOrder, notes: e.target.value })} placeholder="Informações gerais desta ordem..." />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
              <button type="button" style={styles.secondary} onClick={() => setShowCreate(false)}>Cancelar</button>
              <button type="submit" style={styles.button} disabled={saving}><Save size={16} /> {saving ? 'Salvando...' : 'Criar ordem'}</button>
            </div>
            <div style={{ ...styles.muted, marginTop: 12 }}>O número da ordem será gerado automaticamente pelo banco de dados.</div>
          </form>
        </div>
      )}
    </div>
  );
}
