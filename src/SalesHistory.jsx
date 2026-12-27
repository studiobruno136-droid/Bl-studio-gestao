import React, { useEffect, useMemo, useState } from 'react';
import { Search, RefreshCw, Eye, X, MessageCircle, Pencil, Check, AlertCircle, Printer } from 'lucide-react';
import { supabase } from './supabase';
import { shareReceiptPng } from './receiptImage';

const PAYMENT_METHODS = [
  { value: 'cash', label: 'Dinheiro' },
  { value: 'pix', label: 'PIX' },
  { value: 'debit_card', label: 'Cartão de débito' },
  { value: 'credit_card', label: 'Cartão de crédito' },
  { value: 'transfer', label: 'Transferência' },
  { value: 'other', label: 'Outro' },
  { value: 'payment_link', label: 'Link de pagamento' }
];

const money = value => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dateTime = value => value ? new Date(value).toLocaleString('pt-BR') : 'Não informado';
const modeLabel = value => ({ standard: 'Padrão', wholesale: 'Atacado', event: 'Evento' }[value] || value || 'Não informado');
const statusLabel = value => ({ draft: 'Rascunho', completed: 'Concluída', cancelled: 'Cancelada' }[value] || value || 'Não informado');
const fulfillmentLabel = value => ({ pending: 'Aguardando separação', separating: 'Separando', ready: 'Pronto', delivered: 'Entregue' }[value || 'pending'] || value || 'Aguardando separação');

export default function SalesHistory() {
  const [open, setOpen] = useState(false);
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [editingPayment, setEditingPayment] = useState(null);
  const [nextMethod, setNextMethod] = useState('cash');
  const [savingPayment, setSavingPayment] = useState(false);
  const [notice, setNotice] = useState('');
  const [activity, setActivity] = useState([]);
  const [savingStatus, setSavingStatus] = useState(false);

  async function loadSales() {
    setLoading(true);
    setError('');
    const { data, error: queryError } = await supabase
      .from('sales')
      .select(`
        id, sale_number, sale_mode, status, fulfillment_status, created_at, subtotal, discount, total_amount, notes, customer_id,
        customers(id, name, whatsapp, phone),
        sale_items(id, product_name_snapshot, variant_description_snapshot, quantity, unit_price),
        sale_payments(id, payment_method, amount, notes, payment_date, fee_rate, fee_amount, net_amount, payment_channel, card_brand)
      `)
      .order('created_at', { ascending: false })
      .limit(150);
    if (queryError) {
      setError('Não foi possível carregar o histórico: ' + queryError.message);
      setSales([]);
    } else {
      setSales(data || []);
    }
    setLoading(false);
  }

  useEffect(() => {
    if (open) loadSales();
  }, [open]);

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR');
    if (!term) return sales;
    return sales.filter(sale =>
      [sale.sale_number, sale.customers?.name, sale.status, modeLabel(sale.sale_mode)]
        .some(value => String(value || '').toLocaleLowerCase('pt-BR').includes(term))
    );
  }, [sales, search]);

  async function loadActivity(saleId) {
    const { data, error: activityError } = await supabase
      .from('sales_activity_log')
      .select('id, action, previous_value, new_value, created_at')
      .eq('sale_id', saleId)
      .order('created_at', { ascending: false });
    if (activityError) {
      setActivity([]);
      return;
    }
    setActivity(data || []);
  }

  async function cancelDraftSale() {
    if (!selected?.id || selected.status !== 'draft') return;
    if (!window.confirm('Cancelar este rascunho de venda?')) return;
    setSavingStatus(true);
    setError('');
    try {
      const { error: cancelError } = await supabase.rpc('cancel_draft_sale_with_activity', {
        p_sale_id: selected.id
      });
      if (cancelError) throw cancelError;
      const updated = { ...selected, status: 'cancelled' };
      setSelected(updated);
      setSales(current => current.map(sale => sale.id === selected.id ? updated : sale));
      await loadActivity(selected.id);
      setNotice('Rascunho cancelado.');
    } catch (cancelError) {
      setError(cancelError.message || 'Não foi possível cancelar o rascunho.');
    } finally {
      setSavingStatus(false);
    }
  }

  async function updateFulfillmentStatus(nextStatus) {
    if (!selected?.id || selected.status !== 'completed' || savingStatus) return;
    setSavingStatus(true);
    setError('');
    try {
      const { error: updateError } = await supabase.rpc('update_sale_fulfillment_with_activity', {
        p_sale_id: selected.id,
        p_next_status: nextStatus
      });
      if (updateError) throw updateError;
      const updated = { ...selected, fulfillment_status: nextStatus };
      setSelected(updated);
      setSales(current => current.map(sale => sale.id === selected.id ? updated : sale));
      await loadActivity(selected.id);
      setNotice('Situação do pedido atualizada.');
    } catch (statusError) {
      setError(statusError.message || 'Não foi possível atualizar a situação do pedido.');
    } finally {
      setSavingStatus(false);
    }
  }

  function openWhatsApp(sale) {
    const customer = sale.customers;
    const rawPhone = String(customer?.whatsapp || customer?.phone || '').replace(/\D/g, '');
    const phone = rawPhone ? (rawPhone.startsWith('55') ? rawPhone : `55${rawPhone}`) : '';
    if (!phone) return;
    const lines = [
      'Olá! 💜 Obrigado por comprar na B&L Studio!',
      '',
      `Comprovante da venda nº ${sale.sale_number || sale.id}.`,
      `Data: ${dateTime(sale.created_at)}`,
      'Produtos:',
      ...(sale.sale_items || []).map(item => `• ${item.product_name_snapshot || 'Produto'} — ${item.variant_description_snapshot || 'Variação'} — ${item.quantity} un. × ${money(item.unit_price)}`),
      `Total: ${money(sale.total_amount)}`,
      'Pagamentos:',
      ...(sale.sale_payments?.length ? sale.sale_payments.map(payment => {
        const method = PAYMENT_METHODS.find(item => item.value === payment.payment_method)?.label || payment.payment_method;
        return `• ${method}: ${money(payment.amount)}${payment.notes ? ` — ${payment.notes}` : ''}`;
      }) : ['Não informado']),
      '',
      'B&L Studio — De fã para fãs. 💜'
    ];
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener,noreferrer');
  }


  function printSaleReceipt(sale) {
    if (!sale?.id) return;
    const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
    const currency = value => money(value);
    const paymentRows = (sale.sale_payments || []).map(payment => {
      const method = PAYMENT_METHODS.find(item => item.value === payment.payment_method)?.label || payment.payment_method || 'Não informado';
      return '<tr><td>' + esc(method) + '</td><td>' + esc(payment.notes || '—') + '</td><td class="right">' + esc(currency(payment.amount)) + '</td></tr>';
    }).join('');
    const itemRows = (sale.sale_items || []).map(item =>
      '<tr><td>' + esc(item.product_name_snapshot || 'Produto') + '<small>' + esc(item.variant_description_snapshot || 'Variação não informada') + '</small></td><td class="right">' + esc(item.quantity) + '</td><td class="right">' + esc(currency(item.unit_price)) + '</td><td class="right">' + esc(currency(Number(item.quantity || 0) * Number(item.unit_price || 0))) + '</td></tr>'
    ).join('');
    const isWholesale = sale.sale_mode === 'wholesale';
    const receiptType = isWholesale ? 'COMPROVANTE DE VENDA ATACADISTA' : sale.sale_mode === 'event' ? 'COMPROVANTE DE VENDA — EVENTO' : 'COMPROVANTE DE VENDA';
    const receiptTotal = Number(sale.total_amount || 0);
    const receiptPaid = (sale.sale_payments || []).reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
    const receiptRemaining = Math.max(0, receiptTotal - receiptPaid);
    const paymentStatus = sale.status === 'cancelled'
      ? 'VENDA CANCELADA — NÃO UTILIZAR COMO COBRANÇA'
      : receiptPaid >= receiptTotal && receiptTotal > 0
        ? 'PAGAMENTO INTEGRAL REGISTRADO'
        : receiptPaid > 0
          ? 'PAGAMENTO PARCIAL REGISTRADO'
          : 'PAGAMENTO NÃO REGISTRADO';
    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${receiptType} - B&L Studio</title><style>
      *{box-sizing:border-box}body{margin:0;padding:24px;background:#f4f1f8;color:#241a32;font:14px Arial,sans-serif}.receipt{max-width:780px;margin:auto;background:#fff;border:1px solid #e2d9ed;border-radius:16px;overflow:hidden}.head{background:#171020;color:#fff;padding:25px 28px}.brand{font-size:25px;font-weight:900;letter-spacing:2px;color:#d5b8ff}.tag{margin-top:5px;color:#d8cbe8}.type{margin-top:20px;font-size:12px;font-weight:800;letter-spacing:1px;color:#d5b8ff}.body{padding:25px 28px}.meta{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:22px}.meta div,.status{padding:12px;border:1px solid #e7e0ee;border-radius:9px}.meta small,.status small{display:block;color:#776889;margin-bottom:5px}.status{margin-bottom:20px;background:#f6f0ff;font-weight:800;color:#5b3588}.status.cancelled{background:#fff0f0;color:#9c3434}h2{font-size:14px;color:#68469a;margin:22px 0 9px;border-bottom:1px solid #e8e1ef;padding-bottom:8px}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:10px 8px;border-bottom:1px solid #eee8f3;vertical-align:top}th{background:#f7f4fa;color:#6c5b7d;font-size:11px;text-transform:uppercase}.right{text-align:right;white-space:nowrap}td small{display:block;color:#887b95;margin-top:4px}.totals{margin:18px 0 0 auto;max-width:300px}.totals div{display:flex;justify-content:space-between;padding:6px 0}.grand{border-top:2px solid #9b70d1;margin-top:8px;padding-top:12px!important;font-size:19px;font-weight:900;color:#5b3588}.foot{border-top:1px solid #e7e0ee;margin-top:25px;padding-top:15px;color:#776889;font-size:11px;line-height:1.6;text-align:center}@media(max-width:560px){body{padding:8px}.head,.body{padding:18px}.meta{grid-template-columns:1fr}th,td{padding:8px 5px;font-size:11px}}@media print{body{padding:0;background:#fff}.receipt{border:0;border-radius:0}.head,.status{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
    </style></head><body><main class="receipt"><header class="head"><div class="brand">B&L STUDIO</div><div class="tag">De fã para fãs 💜</div><div class="type">${receiptType}</div></header><section class="body">
      <div class="meta"><div><small>Número da venda</small><strong>#${esc(sale.sale_number || sale.id)}</strong></div><div><small>Data e hora</small><strong>${esc(dateTime(sale.created_at))}</strong></div><div><small>Cliente / revendedor</small><strong>${esc(sale.customers?.name || 'Venda sem cliente vinculado')}</strong></div><div><small>Modalidade</small><strong>${isWholesale ? 'Atacado / Revendedor' : sale.sale_mode === 'event' ? 'Varejo / Evento' : 'Varejo'}</strong></div></div>
      <div class="status ${sale.status === 'cancelled' ? 'cancelled' : ''}">${esc(paymentStatus)}</div>
      <h2>Produtos</h2><table><thead><tr><th>Produto / variação</th><th class="right">Qtd.</th><th class="right">Unitário</th><th class="right">Total</th></tr></thead><tbody>${itemRows || '<tr><td colspan="4">Nenhum produto registrado.</td></tr>'}</tbody></table>
      <div class="totals"><div><span>Subtotal</span><strong>${esc(currency(sale.subtotal))}</strong></div><div><span>Desconto</span><strong>${esc(currency(sale.discount))}</strong></div><div class="grand"><span>Total</span><strong>${esc(currency(sale.total_amount))}</strong></div></div>
      <h2>Formas de pagamento registradas</h2><table><thead><tr><th>Forma</th><th>Observação</th><th class="right">Valor</th></tr></thead><tbody>${paymentRows || '<tr><td colspan="3">Nenhum pagamento registrado.</td></tr>'}</tbody></table>
      ${sale.notes ? '<h2>Observações</h2><p>' + esc(sale.notes) + '</p>' : ''}
      <footer class="foot">Comprovante gerado manualmente em ${esc(new Date().toLocaleString('pt-BR'))}. A geração deste documento não altera o estoque nem os lançamentos financeiros.<br><strong>B&L Studio — De fã para fãs.</strong></footer>
    </section></main><script>window.onload=()=>window.print();</script></body></html>`;
    const printWindow = window.open('', '_blank');
    if (!printWindow) { setError('O navegador bloqueou a janela do comprovante. Permita pop-ups para este site e tente novamente.'); return; }
    printWindow.document.open(); printWindow.document.write(html); printWindow.document.close();
  }

  async function shareSaleReceiptImage(sale) {
    try {
      const paid=(sale.sale_payments||[]).reduce((sum,p)=>sum+Number(p.amount||0),0);
      const payments=(sale.sale_payments||[]).map(p=>({left:PAYMENT_METHODS.find(m=>m.value===p.payment_method)?.label||p.payment_method,right:money(p.amount),detail:p.notes||''}));
      const items=(sale.sale_items||[]).map(item=>({left:item.product_name_snapshot||'Produto',right:money(Number(item.quantity||0)*Number(item.unit_price||0)),detail:`${item.variant_description_snapshot||'Variação'} · ${item.quantity} × ${money(item.unit_price)}`}));
      const result=await shareReceiptPng({title:sale.sale_mode==='wholesale'?'Comprovante de venda atacadista':'Comprovante de venda',subtitle:`Venda #${sale.sale_number||sale.id}`,filename:`bl-studio-venda-${sale.sale_number||sale.id}`,meta:[{label:'Venda',value:'#'+(sale.sale_number||sale.id)},{label:'Data',value:dateTime(sale.created_at)},{label:'Cliente',value:sale.customers?.name||'Não vinculado'},{label:'Modalidade',value:modeLabel(sale.sale_mode)}],status:sale.status==='cancelled'?'VENDA CANCELADA':paid>=Number(sale.total_amount||0)?'PAGAMENTO INTEGRAL REGISTRADO':paid>0?'PAGAMENTO PARCIAL REGISTRADO':'PAGAMENTO NÃO REGISTRADO',sections:[{title:'Produtos',rows:items},{title:'Pagamentos',rows:payments}],totals:[{label:'Subtotal',value:money(sale.subtotal)},{label:'Desconto',value:money(sale.discount)},{label:'Total da venda',value:money(sale.total_amount)},{label:'Total pago',value:money(paid)},{label:'Saldo restante',value:money(Math.max(0,Number(sale.total_amount||0)-paid))}]});
      if(result==='downloaded') setNotice('Imagem PNG gerada e baixada. Você pode anexá-la no WhatsApp.');
    } catch(err) { if(err?.name!=='AbortError') setError(err.message||'Não foi possível gerar/compartilhar a imagem.'); }
  }

  async function savePaymentMethod(payment) {
    if (!selected || !payment?.id || !nextMethod) return;
    const previousLabel = PAYMENT_METHODS.find(method => method.value === payment.payment_method)?.label || payment.payment_method;
    const nextLabel = PAYMENT_METHODS.find(method => method.value === nextMethod)?.label || nextMethod;
    if (payment.payment_method === nextMethod) {
      setEditingPayment(null);
      return;
    }

    setSavingPayment(true);
    setNotice('');
    setError('');
    try {
      let feeRate = 0;
      let paymentChannel = null;
      let cardBrand = null;
      if (['debit_card', 'credit_card'].includes(nextMethod)) {
        const { data: feeRows, error: feeError } = await supabase
          .from('payment_fee_settings')
          .select('payment_channel, card_brand, fee_rate')
          .eq('payment_method', nextMethod)
          .eq('is_active', true)
          .limit(2);
        if (feeError) throw feeError;
        if (!feeRows?.length) throw new Error('Cadastre uma taxa ativa para essa forma de pagamento no Financeiro antes de fazer a correção.');
        if (feeRows.length > 1) throw new Error('Há mais de uma taxa ativa para essa forma de pagamento. Ajuste as taxas no Financeiro antes de corrigir este lançamento para evitar aplicar uma taxa incorreta.');
        const fee = feeRows[0];
        feeRate = Number(fee.fee_rate || 0);
        paymentChannel = fee.payment_channel || null;
        cardBrand = fee.card_brand || null;
      }

      const amount = Number(payment.amount || 0);
      const feeAmount = Number((amount * feeRate / 100).toFixed(2));
      const previousNotes = payment.notes ? payment.notes + ' | ' : '';
      const auditNote = `Forma de pagamento corrigida em ${new Date().toLocaleString('pt-BR')}: ${previousLabel} → ${nextLabel}`;
      const nextNotes = nextMethod === 'cash'
        ? (payment.notes?.includes('Recebido:') ? previousNotes + auditNote : auditNote + ' | Valor recebido/troco não informado nesta correção.')
        : auditNote;
      const { error: updateError } = await supabase.rpc('update_sale_payment_method_with_activity', {
        p_sale_id: selected.id,
        p_payment_id: payment.id,
        p_payment_method: nextMethod,
        p_payment_channel: paymentChannel,
        p_card_brand: cardBrand,
        p_fee_rate: feeRate,
        p_fee_amount: feeAmount,
        p_net_amount: Number((amount - feeAmount).toFixed(2)),
        p_notes: nextNotes
      });
      if (updateError) throw updateError;

      setNotice('Forma de pagamento atualizada. A correção também foi registrada no histórico da venda.');
      setEditingPayment(null);
      await loadSales();
      const refreshed = await supabase.from('sales').select(`
        id, sale_number, sale_mode, status, fulfillment_status, created_at, subtotal, discount, total_amount, notes, customer_id,
        customers(id, name, whatsapp, phone),
        sale_items(id, product_name_snapshot, variant_description_snapshot, quantity, unit_price),
        sale_payments(id, payment_method, amount, notes, payment_date, fee_rate, fee_amount, net_amount, payment_channel, card_brand)
      `).eq('id', selected.id).single();
      if (!refreshed.error) setSelected(refreshed.data);
    } catch (saveError) {
      setError(saveError.message || 'Não foi possível corrigir a forma de pagamento.');
    } finally {
      setSavingPayment(false);
    }
  }

  return (
    <section className="sales-history-area">
      <div className="sales-pdv-section-heading">
        <div>
          <h3>Histórico de vendas</h3>
          <p>Consulte os comprovantes e os detalhes das vendas registradas.</p>
        </div>
        <button type="button" onClick={() => setOpen(value => !value)}>{open ? 'Ocultar histórico' : 'Abrir histórico'}</button>
      </div>

      {open && (
        <div className="sales-history-panel">
          <div className="sales-history-toolbar">
            <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Buscar por número ou cliente..." />
            <button type="button" onClick={loadSales} disabled={loading}><RefreshCw size={16} /> Atualizar</button>
          </div>
          {error && <p className="sales-error"><AlertCircle size={15} /> {error}</p>}
          {notice && <p className="sales-history-notice">{notice}</p>}
          {loading ? <p>Carregando vendas...</p> : filtered.length === 0 ? <p>Nenhuma venda encontrada.</p> : (
            <div className="sales-history-list">
              {filtered.map(sale => (
                <div className="sales-history-row" key={sale.id}>
                  <div>
                    <strong>Venda nº {sale.sale_number || '—'}</strong>
                    <small>{dateTime(sale.created_at)} · {sale.customers?.name || 'Venda sem cliente vinculado'}</small>
                    <small>{modeLabel(sale.sale_mode)} · {statusLabel(sale.status)} · {money(sale.total_amount)}</small>
                  </div>
                  <button type="button" onClick={() => { setSelected(sale); setNotice(''); setError(''); loadActivity(sale.id); }}><Eye size={16} /> Exibir</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {selected && (
        <div className="sales-history-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !savingPayment) { setSelected(null); setEditingPayment(null); } }}>
          <div className="sales-history-modal" role="dialog" aria-modal="true" aria-label={`Detalhes da venda ${selected.sale_number || ''}`}>
            <div className="sales-history-modal-head">
              <div><h3>Venda nº {selected.sale_number || '—'}</h3><small>{dateTime(selected.created_at)}</small></div>
              <button type="button" aria-label="Fechar" onClick={() => { setSelected(null); setEditingPayment(null); }}><X size={20} /></button>
            </div>
            <div className="sales-history-detail-grid">
              <div><small>Tipo</small><strong>{modeLabel(selected.sale_mode)}</strong></div>
              <div><small>Situação</small><strong>{statusLabel(selected.status)}</strong></div>
              <div><small>Cliente / lojista</small><strong>{selected.customers?.name || 'Não vinculado'}</strong></div>
              <div><small>Consignação</small><strong>{/consign/i.test(selected.notes || '') ? 'Relacionada à consignação' : 'Não'}</strong></div>
              <div><small>Andamento do pedido</small><strong>{fulfillmentLabel(selected.fulfillment_status)}</strong></div>
            </div>
            {selected.status === 'draft' && (
              <div className="sales-history-status-actions">
                <strong>Rascunho ainda não finalizado</strong>
                <button type="button" onClick={cancelDraftSale} disabled={savingStatus}>Cancelar rascunho</button>
              </div>
            )}
            {selected.status === 'completed' && (
              <div className="sales-history-status-actions">
                <strong>Andamento do pedido</strong>
                <div>
                  <button type="button" onClick={() => updateFulfillmentStatus('separating')} disabled={savingStatus || selected.fulfillment_status === 'separating'}>Separar</button>
                  <button type="button" onClick={() => updateFulfillmentStatus('ready')} disabled={savingStatus || selected.fulfillment_status === 'ready'}>Marcar pronto</button>
                  <button type="button" onClick={() => updateFulfillmentStatus('delivered')} disabled={savingStatus || selected.fulfillment_status === 'delivered'}>Marcar entregue</button>
                </div>
              </div>
            )}
            {selected.status === 'completed' && (
              <p className="sales-history-muted">O cancelamento de uma venda concluída ainda não está liberado: exige estorno controlado do estoque e do financeiro para evitar divergências.</p>
            )}
<div className="sales-history-status-actions"><strong>Comprovante da operação</strong><button type="button" onClick={() => printSaleReceipt(selected)}><Printer size={16} /> Gerar comprovante</button><button type="button" onClick={() => shareSaleReceiptImage(selected)}><MessageCircle size={16} /> Imagem / WhatsApp</button></div>
                        <h4>Produtos</h4>
            <div className="sales-history-items">
              {(selected.sale_items || []).map(item => (
                <div key={item.id}><div><strong>{item.product_name_snapshot}</strong><small>{item.variant_description_snapshot || 'Variação'}</small><small>{item.quantity} × {money(item.unit_price)}</small></div><strong>{money(Number(item.quantity || 0) * Number(item.unit_price || 0))}</strong></div>
              ))}
            </div>
            <div className="sales-history-total-lines">
              <div><span>Subtotal</span><strong>{money(selected.subtotal)}</strong></div>
              <div><span>Desconto</span><strong>{money(selected.discount)}</strong></div>
              <div><span>Total</span><strong>{money(selected.total_amount)}</strong></div>
            </div>
            <h4>Formas de pagamento</h4>
            <div className="sales-history-items">
              {(selected.sale_payments || []).map(payment => (
                <div key={payment.id}>
                  <div>
                    <strong>{PAYMENT_METHODS.find(method => method.value === payment.payment_method)?.label || payment.payment_method}</strong>
                    <small>Valor aplicado: {money(payment.amount)}</small>
                    {payment.notes && <small>{payment.notes}</small>}
                    {editingPayment === payment.id ? (
                      <div className="sales-history-edit-payment">
                        <select value={nextMethod} onChange={event => setNextMethod(event.target.value)}>
                          {PAYMENT_METHODS.map(method => <option key={method.value} value={method.value}>{method.label}</option>)}
                        </select>
                        <button type="button" onClick={() => savePaymentMethod(payment)} disabled={savingPayment}><Check size={15} /> Salvar</button>
                        <button type="button" onClick={() => setEditingPayment(null)}>Cancelar</button>
                      </div>
                    ) : (
                      <button type="button" className="sales-history-edit-button" onClick={() => { setEditingPayment(payment.id); setNextMethod(payment.payment_method); }}><Pencil size={14} /> Corrigir forma</button>
                    )}
                  </div>
                  <strong>{money(payment.amount)}</strong>
                </div>
              ))}
            </div>
            <h4>Histórico de alterações</h4>
            {activity.length ? (
              <div className="sales-history-items">
                {activity.map(entry => (
                  <div key={entry.id}>
                    <div>
                      <strong>{entry.action === 'payment_method_changed' ? 'Forma de pagamento corrigida' : 'Situação do pedido alterada'}</strong>
                      <small>{dateTime(entry.created_at)}</small>
                      <small>{JSON.stringify(entry.previous_value || {})} → {JSON.stringify(entry.new_value || {})}</small>
                    </div>
                  </div>
                ))}
              </div>
            ) : <p className="sales-history-muted">Nenhuma alteração registrada nesta venda.</p>}
            {selected.customers?.whatsapp || selected.customers?.phone ? (
              <button type="button" className="sales-history-whatsapp" onClick={() => openWhatsApp(selected)}><MessageCircle size={17} /> Preparar comprovante no WhatsApp</button>
            ) : <p className="sales-history-muted">Esta venda não tem cliente com telefone/WhatsApp vinculado.</p>}
            <p className="sales-history-muted">O envio abre o WhatsApp com a mensagem preenchida; é necessário tocar em Enviar. O envio automático exige integração oficial e credenciais.</p>
          </div>
        </div>
      )}
    </section>
  );
}
