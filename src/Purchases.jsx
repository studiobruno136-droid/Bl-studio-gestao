
import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus, Search, RefreshCw, ShoppingCart, Package, Boxes,
  Truck, Wallet, Check, X, Receipt, CalendarDays,
  AlertTriangle, Ban, Clock3
} from 'lucide-react';
import { supabase } from './supabase';

const money = value => Number(value || 0).toLocaleString('pt-BR', {
  style: 'currency',
  currency: 'BRL'
});

const quantity = value => Number(value || 0).toLocaleString('pt-BR', {
  maximumFractionDigits: 3
});

const today = () => new Date().toISOString().slice(0, 10);

const statusLabels = {
  draft: 'Rascunho',
  pending: 'Aguardando recebimento',
  partially_received: 'Recebimento parcial',
  completed: 'Concluída',
  cancelled: 'Cancelada'
};

const paymentLabels = {
  cash: 'Dinheiro',
  pix: 'Pix',
  debit_card: 'Cartão de débito',
  credit_card: 'Cartão de crédito',
  transfer: 'Transferência',
  other: 'Outro'
};

export default function Purchases({ notify }) {
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [variants, setVariants] = useState([]);
  const [products, setProducts] = useState([]);
  const [items, setItems] = useState([]);
  const [payments, setPayments] = useState([]);
  const [receipts, setReceipts] = useState([]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedPurchase, setSelectedPurchase] = useState(null);

  const [showNew, setShowNew] = useState(false);
  const [showReceipt, setShowReceipt] = useState(null);
  const [showPayment, setShowPayment] = useState(false);

  const [form, setForm] = useState({
    supplier_id: '',
    purchase_date: today(),
    due_date: '',
    freight: '0',
    discount: '0',
    notes: ''
  });

  const [newItems, setNewItems] = useState([
    { item_type: 'raw_material', raw_material_id: '', variant_id: '', quantity: '1', unit_cost: '0' }
  ]);

  const [receiptForm, setReceiptForm] = useState({
    quantity_received: '',
    received_at: today(),
    notes: ''
  });

  const [paymentForm, setPaymentForm] = useState({
    payment_method: 'pix',
    amount: '',
    payment_date: today(),
    notes: ''
  });

  const load = async () => {
    setLoading(true);

    const [
      purchaseResult,
      supplierResult,
      materialResult,
      variantResult,
      productResult,
      itemResult,
      paymentResult,
      receiptResult
    ] = await Promise.all([
      supabase.from('purchases').select('*').order('purchase_date', { ascending: false }),
      supabase.from('suppliers').select('id, name').order('name'),
      supabase.from('raw_materials').select('id, name, unit, stock_quantity, is_active').eq('is_active', true).order('name'),
      supabase.from('product_variants').select('id, product_id, sku, size, finish, style, stock_quantity, unit_cost').order('sku'),
      supabase.from('products').select('id, name, code'),
      supabase.from('purchase_items').select('*'),
      supabase.from('purchase_payments').select('*').order('payment_date', { ascending: false }),
      supabase.from('purchase_receipts').select('*').order('received_at', { ascending: false })
    ]);

    const firstError = [
      purchaseResult, supplierResult, materialResult,
      variantResult, productResult, itemResult,
      paymentResult, receiptResult
    ].find(result => result.error);

    if (firstError) {
      notify('Erro ao carregar compras: ' + firstError.error.message);
    }

    setPurchases(purchaseResult.data || []);
    setSuppliers(supplierResult.data || []);
    setMaterials(materialResult.data || []);
    setVariants(variantResult.data || []);
    setProducts(productResult.data || []);
    setItems(itemResult.data || []);
    setPayments(paymentResult.data || []);
    setReceipts(receiptResult.data || []);

    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const productName = variant => {
    const product = products.find(p => p.id === variant.product_id);
    return product?.name || 'Produto sem nome';
  };

  const getItemName = item => {
    if (item.item_type === 'raw_material') {
      return materials.find(m => m.id === item.raw_material_id)?.name
        || item.product_name_snapshot
        || 'Matéria-prima';
    }

    const variant = variants.find(v => v.id === item.variant_id);
    return variant
      ? `${productName(variant)} · ${variant.sku}`
      : item.product_name_snapshot || 'Produto';
  };

  const getPurchaseItems = purchaseId =>
    items.filter(item => item.purchase_id === purchaseId);

  const getPurchasePayments = purchaseId =>
    payments.filter(payment => payment.purchase_id === purchaseId);

  const getPurchaseReceipts = purchaseId =>
    receipts.filter(receipt => receipt.purchase_id === purchaseId);

  const totalPaid = purchaseId =>
    getPurchasePayments(purchaseId).reduce((sum, payment) => sum + Number(payment.amount), 0);

  const filtered = useMemo(() => {
    return purchases.filter(purchase => {
      const supplier = suppliers.find(s => s.id === purchase.supplier_id);
      const term = search.toLowerCase();

      return (
        String(purchase.purchase_number).includes(term) ||
        (supplier?.name || '').toLowerCase().includes(term) ||
        (statusLabels[purchase.status] || '').toLowerCase().includes(term)
      );
    });
  }, [purchases, suppliers, search]);

  const totals = useMemo(() => {
    return {
      open: purchases.filter(p => ['pending', 'partially_received'].includes(p.status)).length,
      completed: purchases.filter(p => p.status === 'completed').length,
      outstanding: purchases.reduce((sum, p) => {
        if (p.status === 'cancelled') return sum;
        return sum + Math.max(0, Number(p.total_amount || 0) - totalPaid(p.id));
      }, 0)
    };
  }, [purchases, payments]);

  const setNewItem = (index, key, value) => {
    setNewItems(old => old.map((item, i) =>
      i === index ? { ...item, [key]: value } : item
    ));
  };

  const addNewItem = () => {
    setNewItems(old => [...old, {
      item_type: 'raw_material',
      raw_material_id: '',
      variant_id: '',
      quantity: '1',
      unit_cost: '0'
    }]);
  };

  const removeNewItem = index => {
    setNewItems(old => old.filter((_, i) => i !== index));
  };

  // Em matérias-primas, o campo do formulário representa o valor total pago pela embalagem.
  // Em produtos para revenda, continua representando o custo unitário.
  const lineTotal = item => item.item_type === 'raw_material'
    ? Number(item.unit_cost || 0)
    : Number(item.quantity || 0) * Number(item.unit_cost || 0);

  const subtotal = newItems.reduce((sum, item) => sum + lineTotal(item), 0);
  const total = Math.max(
    0,
    subtotal + Number(form.freight || 0) - Number(form.discount || 0)
  );

  const savePurchase = async e => {
    e.preventDefault();

    if (!newItems.length) {
      notify('Adicione pelo menos um item à compra.');
      return;
    }

    for (const item of newItems) {
      if (
        !item.quantity || Number(item.quantity) <= 0 ||
        Number(item.unit_cost) < 0 ||
        (item.item_type === 'raw_material' && !item.raw_material_id) ||
        (item.item_type === 'product' && !item.variant_id)
      ) {
        notify('Confira os itens: selecione os produtos e informe quantidades e custos válidos.');
        return;
      }
    }

    setBusy(true);

    const { data: userData } = await supabase.auth.getUser();

    if (!userData?.user) {
      setBusy(false);
      notify('Sua sessão expirou. Entre novamente.');
      return;
    }

    const purchasePayload = {
      user_id: userData.user.id,
      supplier_id: form.supplier_id || null,
      status: 'pending',
      subtotal,
      freight: Number(form.freight || 0),
      discount: Number(form.discount || 0),
      total_amount: total,
      purchase_date: new Date(`${form.purchase_date}T12:00:00`).toISOString(),
      due_date: form.due_date || null,
      notes: form.notes.trim() || null
    };

    const { data: purchase, error: purchaseError } = await supabase
      .from('purchases')
      .insert(purchasePayload)
      .select()
      .single();

    if (purchaseError) {
      setBusy(false);
      notify('Não foi possível criar a compra: ' + purchaseError.message);
      return;
    }

    // Monta os itens da compra sem enviar line_total,
    // pois essa coluna é calculada automaticamente pelo Supabase.
    const itemPayload = newItems.map(item => {
      const material = materials.find(m => m.id === item.raw_material_id);
      const variant = variants.find(v => v.id === item.variant_id);

      return {
        user_id: userData.user.id,
        purchase_id: purchase.id,
        item_type: item.item_type,
        raw_material_id: item.item_type === 'raw_material' ? item.raw_material_id : null,
        variant_id: item.item_type === 'product' ? item.variant_id : null,
        product_name_snapshot: item.item_type === 'raw_material'
          ? material?.name || null
          : variant ? `${productName(variant)} · ${variant.sku}` : null,
        quantity: Number(item.quantity),
        // purchase_items.unit_cost sempre guarda o custo por unidade de estoque.
        // Para matéria-prima, converte o valor total da embalagem pela quantidade recebida.
        unit_cost: item.item_type === 'raw_material'
          ? Number(item.unit_cost) / Number(item.quantity)
          : Number(item.unit_cost)
      };
    });

    const { error: itemError } = await supabase
      .from('purchase_items')
      .insert(itemPayload);

    setBusy(false);

    if (itemError) {
      notify('A compra foi criada, mas houve erro ao salvar os itens: ' + itemError.message);
      load();
      return;
    }

    setShowNew(false);
    setForm({
      supplier_id: '',
      purchase_date: today(),
      due_date: '',
      freight: '0',
      discount: '0',
      notes: ''
    });
    setNewItems([{
      item_type: 'raw_material',
      raw_material_id: '',
      variant_id: '',
      quantity: '1',
      unit_cost: '0'
    }]);

    notify(`Compra #${purchase.purchase_number} cadastrada!`);
    load();
  };

  const openReceipt = item => {
    const remaining = Number(item.quantity) - Number(item.received_quantity);
    setReceiptForm({
      quantity_received: String(remaining),
      received_at: today(),
      notes: ''
    });
    setShowReceipt(item);
  };

  const saveReceipt = async e => {
    e.preventDefault();

    const amount = Number(receiptForm.quantity_received);
    const remaining = Number(showReceipt.quantity) - Number(showReceipt.received_quantity);

    if (!Number.isFinite(amount) || amount <= 0 || amount > remaining) {
      notify(`Informe uma quantidade entre 0 e ${quantity(remaining)}.`);
      return;
    }

    setBusy(true);
    try {
      const { data: userData, error: authError } = await supabase.auth.getUser();
      if (authError || !userData?.user?.id) {
        notify('Sua sessão expirou. Entre novamente para registrar o recebimento.');
        return;
      }

      const { error } = await supabase.from('purchase_receipts').insert({
        user_id: userData.user.id,
        purchase_id: selectedPurchase.id,
        purchase_item_id: showReceipt.id,
        quantity_received: amount,
        received_at: new Date(`${receiptForm.received_at}T12:00:00`).toISOString(),
        notes: receiptForm.notes.trim() || null
      });

      if (error) {
        notify('Não foi possível registrar o recebimento: ' + error.message);
        return;
      }

      setShowReceipt(null);
      notify('Recebimento registrado! O estoque será atualizado pelo banco.');
      await load();
    } catch (saveError) {
      notify('Erro inesperado ao registrar o recebimento: ' + (saveError?.message || 'tente novamente.'));
    } finally {
      setBusy(false);
    }
  };

  const openPayment = () => {
    const balance = Math.max(0, Number(selectedPurchase.total_amount) - totalPaid(selectedPurchase.id));
    setPaymentForm({
      payment_method: 'pix',
      amount: balance.toFixed(2),
      payment_date: today(),
      notes: ''
    });
    setShowPayment(true);
  };

  const savePayment = async e => {
    e.preventDefault();

    const amount = Number(paymentForm.amount);
    const balance = Number(selectedPurchase.total_amount) - totalPaid(selectedPurchase.id);

    if (!Number.isFinite(amount) || amount <= 0 || amount > balance + 0.001) {
      notify(`Informe um pagamento maior que zero e até ${money(balance)}.`);
      return;
    }

    setBusy(true);
    try {
      const { data: userData, error: authError } = await supabase.auth.getUser();
      if (authError || !userData?.user?.id) {
        notify('Sua sessão expirou. Entre novamente para registrar o pagamento.');
        return;
      }

      const { error } = await supabase.from('purchase_payments').insert({
        user_id: userData.user.id,
        purchase_id: selectedPurchase.id,
        payment_method: paymentForm.payment_method,
        amount,
        payment_date: new Date(`${paymentForm.payment_date}T12:00:00`).toISOString(),
        notes: paymentForm.notes.trim() || null
      });

      if (error) {
        notify('Não foi possível registrar o pagamento: ' + error.message);
        return;
      }

      setShowPayment(false);
      notify('Pagamento registrado!');
      await load();
    } catch (saveError) {
      notify('Erro inesperado ao registrar o pagamento: ' + (saveError?.message || 'tente novamente.'));
    } finally {
      setBusy(false);
    }
  };

  const cancelPurchase = async purchase => {
    if (purchase.status === 'cancelled') return;

    const received = getPurchaseItems(purchase.id).reduce(
      (sum, item) => sum + Number(item.received_quantity || 0), 0
    );

    const message = received > 0
      ? `Esta compra já possui ${quantity(received)} unidade(s) recebida(s).\n\nO estoque recebido será preservado. Somente o restante ficará cancelado. Deseja continuar?`
      : 'Deseja cancelar esta compra?';

    if (!window.confirm(message)) return;

    setBusy(true);

    const { error } = await supabase.from('purchases')
      .update({ status: 'cancelled' })
      .eq('id', purchase.id);

    setBusy(false);

    if (error) {
      notify('Não foi possível cancelar: ' + error.message);
      return;
    }

    notify('Compra cancelada. Os recebimentos anteriores foram preservados.');
    setSelectedPurchase(null);
    load();
  };

  const supplierName = id =>
    suppliers.find(s => s.id === id)?.name || 'Fornecedor não informado';

  const paymentBalance = purchase =>
    Math.max(0, Number(purchase.total_amount || 0) - totalPaid(purchase.id));

  const receivedStatus = item =>
    Number(item.received_quantity) >= Number(item.quantity)
      ? 'Recebido'
      : Number(item.received_quantity) > 0
        ? 'Parcial'
        : 'Pendente';

  return <>
    <div className="welcome-row">
      <div>
        <div className="eyebrow">CONTROLE DE AQUISIÇÕES</div>
        <h1>Compras</h1>
        <p>Registre compras, acompanhe recebimentos e controle pagamentos.</p>
      </div>
      <button className="primary-button" onClick={() => setShowNew(true)}>
        <Plus size={17}/> Nova compra
      </button>
    </div>

    <div className="mini-stats">
      <div><span>Compras aguardando recebimento</span><b>{totals.open}</b></div>
      <div><span>Compras concluídas</span><b>{totals.completed}</b></div>
      <div><span>Saldo financeiro pendente</span><b>{money(totals.outstanding)}</b></div>
    </div>

    <div className="panel table-panel">
      <div className="table-toolbar">
        <div>
          <h3>Histórico de compras</h3>
          <p>Consulte os pedidos, recebimentos e valores.</p>
        </div>
        <div className="search-box">
          <Search size={16}/>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar compra..."/>
          <button onClick={load} title="Atualizar"><RefreshCw size={15}/></button>
        </div>
      </div>

      {loading ? <div className="empty-state">Carregando compras...</div> :
        filtered.length === 0 ? <div className="empty-state">
          <div className="empty-icon"><ShoppingCart size={26}/></div>
          <b>{search ? 'Nenhuma compra encontrada' : 'Nenhuma compra cadastrada'}</b>
          <p>{search ? 'Tente outro termo.' : 'Registre sua primeira compra para começar.'}</p>
          {!search && <button className="primary-button" onClick={() => setShowNew(true)}><Plus size={16}/> Nova compra</button>}
        </div> :
        <div className="table-wrap mobile-card-table purchases-mobile-table">
          <table>
            <thead>
              <tr>
                <th>COMPRA</th>
                <th>FORNECEDOR</th>
                <th>DATA</th>
                <th>STATUS</th>
                <th className="numeric">TOTAL</th>
                <th className="numeric">A PAGAR</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(purchase => {
                const balance = paymentBalance(purchase);
                return <tr key={purchase.id}>
                  <td><b>#{purchase.purchase_number}</b><small>{getPurchaseItems(purchase.id).length} item(ns)</small></td>
                  <td>{supplierName(purchase.supplier_id)}</td>
                  <td>{new Date(purchase.purchase_date).toLocaleDateString('pt-BR')}</td>
                  <td><span className={`status-pill ${purchase.status === 'completed' ? 'ok' : purchase.status === 'cancelled' ? 'low' : 'ok'}`}>{statusLabels[purchase.status] || purchase.status}</span></td>
                  <td className="numeric">{money(purchase.total_amount)}</td>
                  <td className="numeric">{purchase.status === 'cancelled' ? '—' : money(balance)}</td>
                  <td><button className="small-action" onClick={() => setSelectedPurchase(purchase)}>Detalhes</button></td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
      }
    </div>

    {showNew && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setShowNew(false); }}>
      <div className="modal" style={{width:'min(850px,100%)'}}>
        <div className="modal-header"><h3>Nova compra</h3><button onClick={() => setShowNew(false)}><X size={19}/></button></div>
        <form className="modal-form" onSubmit={savePurchase}>
          <div className="field-grid">
            <label>Fornecedor
              <select value={form.supplier_id} onChange={e => setForm(o => ({...o, supplier_id:e.target.value}))}>
                <option value="">Fornecedor não informado</option>
                {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label>Data da compra
              <input type="date" required value={form.purchase_date} onChange={e => setForm(o => ({...o, purchase_date:e.target.value}))}/>
            </label>
            <label>Vencimento
              <input type="date" value={form.due_date} onChange={e => setForm(o => ({...o, due_date:e.target.value}))}/>
            </label>
            <label>Frete (R$)
              <input type="number" min="0" step="0.01" value={form.freight} onChange={e => setForm(o => ({...o, freight:e.target.value}))}/>
            </label>
            <label>Desconto (R$)
              <input type="number" min="0" step="0.01" value={form.discount} onChange={e => setForm(o => ({...o, discount:e.target.value}))}/>
            </label>
          </div>

          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',margin:'22px 0 12px',gap:10}}>
            <strong>Itens da compra</strong>
            <button type="button" className="secondary-button" onClick={addNewItem}><Plus size={14}/> Adicionar item</button>
          </div>

          {newItems.map((item, index) => <div key={index} style={{background:'#120e1a',border:'1px solid #3b2d50',borderRadius:10,padding:13,marginBottom:10}}>
            <div className="field-grid">
              <label>Tipo de item
                <select value={item.item_type} onChange={e => setNewItem(index, 'item_type', e.target.value)}>
                  <option value="raw_material">Matéria-prima</option>
                  <option value="product">Produto para revenda</option>
                </select>
              </label>

              {item.item_type === 'raw_material' ?
                <label>Matéria-prima
                  <select required value={item.raw_material_id} onChange={e => setNewItem(index, 'raw_material_id', e.target.value)}>
                    <option value="">Selecione o material</option>
                    {materials.map(m => <option key={m.id} value={m.id}>{m.name} · Estoque: {quantity(m.stock_quantity)}</option>)}
                  </select>
                </label> :
                <label>Produto / variação
                  <select required value={item.variant_id} onChange={e => setNewItem(index, 'variant_id', e.target.value)}>
                    <option value="">Selecione o produto</option>
                    {variants.map(v => <option key={v.id} value={v.id}>{productName(v)} · {v.sku}{v.finish ? ` · ${v.finish}` : ''}</option>)}
                  </select>
                </label>
              }

              <label>Quantidade
                <input type="number" min="0.001" step="0.001" required value={item.quantity} onChange={e => setNewItem(index, 'quantity', e.target.value)}/>
              </label>
              <label>{item.item_type === 'raw_material' ? 'Valor total da embalagem (R$)' : 'Custo unitário (R$)'}
                <input type="number" min="0" step={item.item_type === 'raw_material' ? '0.01' : '0.000001'} required value={item.unit_cost} onChange={e => setNewItem(index, 'unit_cost', e.target.value)}/>
                {item.item_type === 'raw_material' && Number(item.quantity) > 0 && (
                  <small style={{display:'block',marginTop:5,color:'#c7b5da'}}>
                    Custo calculado: {Number(Number(item.unit_cost || 0) / Number(item.quantity)).toLocaleString('pt-BR',{style:'currency',currency:'BRL',minimumFractionDigits:2,maximumFractionDigits:6})} por {materials.find(m => m.id === item.raw_material_id)?.unit || 'unidade'}
                  </small>
                )}
              </label>
            </div>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginTop:10}}>
              <span style={{fontSize:11,color:'#b5a9c2'}}>Total do item: <b style={{color:'#fff'}}>{money(lineTotal(item))}</b></span>
              {newItems.length > 1 && <button type="button" className="small-action" onClick={() => removeNewItem(index)}><X size={13}/> Remover</button>}
            </div>
          </div>)}

          <label>Observações
            <textarea rows="2" value={form.notes} onChange={e => setForm(o => ({...o, notes:e.target.value}))} placeholder="Informações adicionais sobre a compra..."/>
          </label>

          <div className="form-hint">
            <div style={{display:'flex',justifyContent:'space-between'}}><span>Subtotal</span><b>{money(subtotal)}</b></div>
            <div style={{display:'flex',justifyContent:'space-between',marginTop:5}}><span>Frete e desconto</span><b>{money(Number(form.freight || 0) - Number(form.discount || 0))}</b></div>
            <div style={{display:'flex',justifyContent:'space-between',marginTop:9,fontSize:13,color:'#fff'}}><b>Total da compra</b><b>{money(total)}</b></div>
            <p style={{marginBottom:0}}>Para matérias-primas, informe a quantidade na unidade cadastrada (unidade, folha, ml, cm etc.) e o valor total pago pela embalagem. O sistema divide automaticamente e atualiza o custo médio por unidade quando o recebimento é registrado. O estoque só aumenta no recebimento.</p>
          </div>

          <div className="modal-actions">
            <button type="button" className="secondary-button" onClick={() => setShowNew(false)}>Cancelar</button>
            <button className="primary-button" disabled={busy}>{busy ? 'Salvando...' : 'Cadastrar compra'}</button>
          </div>
        </form>
      </div>
    </div>}

    {selectedPurchase && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setSelectedPurchase(null); }}>
      <div className="modal" style={{width:'min(850px,100%)'}}>
        <div className="modal-header">
          <h3>Compra #{selectedPurchase.purchase_number}</h3>
          <button onClick={() => setSelectedPurchase(null)}><X size={19}/></button>
        </div>
        <div className="modal-form">
          <div className="mini-stats">
            <div><span>Fornecedor</span><b style={{fontSize:14}}>{supplierName(selectedPurchase.supplier_id)}</b></div>
            <div><span>Status</span><b style={{fontSize:14}}>{statusLabels[selectedPurchase.status]}</b></div>
            <div><span>Total</span><b style={{fontSize:14}}>{money(selectedPurchase.total_amount)}</b></div>
          </div>

          <div className="panel table-panel" style={{marginBottom:16}}>
            <div className="table-toolbar"><div><h3>Itens e recebimentos</h3><p>Registre cada recebimento conforme os materiais chegarem.</p></div></div>
            <div className="table-wrap mobile-card-table purchase-items-mobile-table">
              <table>
                <thead><tr><th>ITEM</th><th>QUANTIDADE</th><th>RECEBIDO</th><th>PENDENTE</th><th>STATUS</th><th></th></tr></thead>
                <tbody>
                  {getPurchaseItems(selectedPurchase.id).map(item => {
                    const remaining = Number(item.quantity) - Number(item.received_quantity);
                    return <tr key={item.id}>
                      <td><b>{getItemName(item)}</b><small>{item.item_type === 'raw_material' ? 'Matéria-prima' : 'Produto para revenda'}</small></td>
                      <td>{quantity(item.quantity)}</td>
                      <td>{quantity(item.received_quantity)}</td>
                      <td>{quantity(remaining)}</td>
                      <td>{receivedStatus(item)}</td>
                      <td>{remaining > 0 && selectedPurchase.status !== 'cancelled' &&
                        <button className="small-action" onClick={() => openReceipt(item)}><Package size={14}/> Receber</button>}
                      </td>
                    </tr>;
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel table-panel" style={{marginBottom:16}}>
            <div className="table-toolbar">
              <div><h3>Pagamentos</h3><p>Registre pagamentos feitos ao fornecedor.</p></div>
              {selectedPurchase.status !== 'cancelled' && paymentBalance(selectedPurchase) > 0 &&
                <button className="small-action" onClick={openPayment}><Plus size={14}/> Registrar pagamento</button>}
            </div>
            {getPurchasePayments(selectedPurchase.id).length === 0 ?
              <div className="empty-state">Nenhum pagamento registrado.</div> :
              <div className="table-wrap mobile-card-table purchase-payments-mobile-table"><table>
                <thead><tr><th>DATA</th><th>FORMA</th><th>VALOR</th><th>OBSERVAÇÃO</th></tr></thead>
                <tbody>{getPurchasePayments(selectedPurchase.id).map(payment => <tr key={payment.id}>
                  <td>{new Date(payment.payment_date).toLocaleDateString('pt-BR')}</td>
                  <td>{paymentLabels[payment.payment_method] || payment.payment_method}</td>
                  <td>{money(payment.amount)}</td>
                  <td>{payment.notes || '—'}</td>
                </tr>)}</tbody>
              </table></div>}
            <div className="current-stock">
              <span>Pago: <b>{money(totalPaid(selectedPurchase.id))}</b></span>
              <span>Saldo: <b>{money(paymentBalance(selectedPurchase))}</b></span>
            </div>
          </div>

          <div className="panel table-panel" style={{marginBottom:16}}>
            <div className="table-toolbar"><div><h3>Histórico de recebimentos</h3><p>Registro das entradas confirmadas.</p></div></div>
            {getPurchaseReceipts(selectedPurchase.id).length === 0 ?
              <div className="empty-state">Nenhum recebimento registrado.</div> :
              <div className="table-wrap mobile-card-table purchase-receipts-mobile-table"><table>
                <thead><tr><th>DATA</th><th>ITEM</th><th>QUANTIDADE</th><th>OBSERVAÇÃO</th></tr></thead>
                <tbody>{getPurchaseReceipts(selectedPurchase.id).map(receipt => {
                  const item = getPurchaseItems(selectedPurchase.id).find(i => i.id === receipt.purchase_item_id);
                  return <tr key={receipt.id}>
                    <td>{new Date(receipt.received_at).toLocaleDateString('pt-BR')}</td>
                    <td>{item ? getItemName(item) : 'Item'}</td>
                    <td>{quantity(receipt.quantity_received)}</td>
                    <td>{receipt.notes || '—'}</td>
                  </tr>;
                })}</tbody>
              </table></div>}
          </div>

          {selectedPurchase.notes && <div className="form-hint">Observações: {selectedPurchase.notes}</div>}

          <div className="modal-actions" style={{justifyContent:'space-between'}}>
            {selectedPurchase.status !== 'cancelled' ?
              <button className="small-action" onClick={() => cancelPurchase(selectedPurchase)} disabled={busy}><Ban size={14}/> Cancelar compra</button> :
              <span className="status-pill low">Compra cancelada</span>}
            <button className="secondary-button" onClick={() => setSelectedPurchase(null)}>Fechar</button>
          </div>
        </div>
      </div>
    </div>}

    {showReceipt && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setShowReceipt(null); }}>
      <div className="modal">
        <div className="modal-header"><h3>Registrar recebimento</h3><button onClick={() => setShowReceipt(null)}><X size={19}/></button></div>
        <form className="modal-form" onSubmit={saveReceipt}>
          <div className="form-hint">
            <b>{getItemName(showReceipt)}</b>
            <p>Solicitado: {quantity(showReceipt.quantity)} · Já recebido: {quantity(showReceipt.received_quantity)} · Pendente: {quantity(Number(showReceipt.quantity) - Number(showReceipt.received_quantity))}</p>
          </div>
          <label>Quantidade recebida
            <input type="number" min="0.001" max={Number(showReceipt.quantity) - Number(showReceipt.received_quantity)} step="0.001" required value={receiptForm.quantity_received} onChange={e => setReceiptForm(o => ({...o, quantity_received:e.target.value}))}/>
          </label>
          <label>Data do recebimento
            <input type="date" required value={receiptForm.received_at} onChange={e => setReceiptForm(o => ({...o, received_at:e.target.value}))}/>
          </label>
          <label>Observações
            <textarea rows="2" value={receiptForm.notes} onChange={e => setReceiptForm(o => ({...o, notes:e.target.value}))} placeholder="Ex.: Chegaram 2 pacotes..."/>
          </label>
          <div className="form-hint">Ao confirmar, o Supabase registrará a entrada no estoque e atualizará a quantidade recebida deste item.</div>
          <div className="modal-actions">
            <button type="button" className="secondary-button" onClick={() => setShowReceipt(null)}>Cancelar</button>
            <button className="primary-button" disabled={busy}>{busy ? 'Registrando...' : 'Confirmar recebimento'}</button>
          </div>
        </form>
      </div>
    </div>}

    {showPayment && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setShowPayment(false); }}>
      <div className="modal">
        <div className="modal-header"><h3>Registrar pagamento</h3><button onClick={() => setShowPayment(false)}><X size={19}/></button></div>
        <form className="modal-form" onSubmit={savePayment}>
          <div className="current-stock"><span>Saldo pendente</span><b>{money(paymentBalance(selectedPurchase))}</b></div>
          <label>Forma de pagamento
            <select value={paymentForm.payment_method} onChange={e => setPaymentForm(o => ({...o, payment_method:e.target.value}))}>
              {Object.entries(paymentLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>Valor pago (R$)
            <input type="number" min="0.01" max={paymentBalance(selectedPurchase)} step="0.01" required value={paymentForm.amount} onChange={e => setPaymentForm(o => ({...o, amount:e.target.value}))}/>
          </label>
          <label>Data do pagamento
            <input type="date" required value={paymentForm.payment_date} onChange={e => setPaymentForm(o => ({...o, payment_date:e.target.value}))}/>
          </label>
          <label>Observações
            <textarea rows="2" value={paymentForm.notes} onChange={e => setPaymentForm(o => ({...o, notes:e.target.value}))}/>
          </label>
          <div className="modal-actions">
            <button type="button" className="secondary-button" onClick={() => setShowPayment(false)}>Cancelar</button>
            <button className="primary-button" disabled={busy}>{busy ? 'Salvando...' : 'Salvar pagamento'}</button>
          </div>
        </form>
      </div>
    </div>}
  </>;
}
