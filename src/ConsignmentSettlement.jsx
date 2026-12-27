import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Plus, Printer, Trash2, Wallet } from 'lucide-react';
import { supabase } from './supabase';
import { shareReceiptPng } from './receiptImage';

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
const quantity = value => Number(value || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
const localDate = () => {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
};
const parseAmount = value => Number(String(value ?? '').trim().replace(',', '.')) || 0;
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));

function variantName(variant) {
  return [
    variant?.products?.name || 'Produto sem nome',
    [variant?.sku, variant?.finish, variant?.size, variant?.style].filter(Boolean).join(' · ')
  ].filter(Boolean).join(' — ');
}

function printSettlementReceipt(settlement, partnerName) {
  if (!settlement?.id) return;
  const items = Array.isArray(settlement.items_snapshot) ? settlement.items_snapshot : [];
  const returns = Array.isArray(settlement.returns_snapshot) ? settlement.returns_snapshot : [];
  const itemRows = items.length ? items.map(item => `<tr><td>${escapeHtml(item.product_name)}<small>${escapeHtml([item.sku,item.finish,item.size].filter(Boolean).join(' · '))}</small></td><td class="right">${escapeHtml(quantity(item.quantity))}</td><td class="right">${escapeHtml(money(item.unit_price))}</td><td class="right">${escapeHtml(money(item.line_total))}</td></tr>`).join('') : '<tr><td colspan="4">Nenhum quadro enviado neste acerto.</td></tr>';
  const returnRows = returns.length ? returns.map(item => `<tr><td>${escapeHtml(item.product_name)}<small>Origem nº ${escapeHtml(item.shipment_number)} · ${escapeHtml([item.sku,item.finish,item.size].filter(Boolean).join(' · '))}</small></td><td class="right">${escapeHtml(quantity(item.quantity))}</td><td class="right">${escapeHtml(money(item.unit_price))}</td><td class="right">${escapeHtml(money(item.line_total))}</td></tr>`).join('') : '<tr><td colspan="4">Nenhuma devolução neste acerto.</td></tr>';
  const method = PAYMENT_METHODS.find(row => row.value === settlement.payment_method)?.label || settlement.payment_method || 'Não houve pagamento';
  const signedBalance = value => Number(value || 0) < 0 ? `Crédito de ${money(Math.abs(Number(value || 0)))}` : money(value);
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Comprovante de acerto consignado - B&L Studio</title><style>
    *{box-sizing:border-box}body{margin:0;padding:24px;background:#f4f1f8;color:#241a32;font:14px Arial,sans-serif}.sheet{max-width:820px;margin:auto;background:#fff;border:1px solid #e2d9ed;border-radius:14px;overflow:hidden}.head{background:#171020;color:#fff;padding:24px 28px}.brand{font-size:25px;font-weight:900;letter-spacing:2px;color:#d5b8ff}.tag{margin-top:5px;color:#d8cbe8}.kind{margin-top:18px;font-size:12px;font-weight:800;letter-spacing:1px;color:#d5b8ff}.body{padding:24px 28px}.meta{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:18px}.meta div,.metric{padding:11px;border:1px solid #e7e0ee;border-radius:9px}.meta small,.metric small{display:block;color:#776889;margin-bottom:5px}.balance{background:#f6f0ff;border-color:#c7a9eb}.balance strong{color:#6337a0}.section{margin-top:22px}h2{font-size:14px;color:#68469a;border-bottom:1px solid #e8e1ef;padding-bottom:8px}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:9px 7px;border-bottom:1px solid #eee8f3;vertical-align:top}th{background:#f7f4fa;color:#6c5b7d;font-size:11px;text-transform:uppercase}.right{text-align:right;white-space:nowrap}td small{display:block;color:#887b95;margin-top:4px}.totals{margin:18px 0 0 auto;max-width:340px}.totals div{display:flex;justify-content:space-between;padding:6px 0}.final{border-top:2px solid #9b70d1;margin-top:8px;padding-top:12px!important;font-size:18px;font-weight:900;color:#5b3588}.foot{border-top:1px solid #e7e0ee;margin-top:24px;padding-top:14px;color:#776889;font-size:11px;line-height:1.6;text-align:center}@media(max-width:560px){body{padding:8px}.head,.body{padding:16px}.meta{grid-template-columns:1fr}th,td{padding:7px 4px;font-size:11px}}@media print{body{padding:0;background:#fff}.sheet{border:0;border-radius:0}.head,.balance{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
  </style></head><body><main class="sheet"><header class="head"><div class="brand">B&L STUDIO</div><div class="tag">De fã para fãs 💜</div><div class="kind">COMPROVANTE DE ACERTO DE CONSIGNAÇÃO</div></header><section class="body">
    <div class="meta"><div><small>Número do acerto</small><strong>#${escapeHtml(settlement.settlement_number || settlement.id)}</strong></div><div><small>Data e hora</small><strong>${escapeHtml(settlement.created_at ? new Date(settlement.created_at).toLocaleString('pt-BR') : new Date().toLocaleString('pt-BR'))}</strong></div><div><small>Loja parceira</small><strong>${escapeHtml(partnerName || 'Não informado')}</strong></div><div><small>Forma de pagamento</small><strong>${escapeHtml(method)}</strong></div></div>
    <div class="metric balance"><small>Saldo anterior</small><strong>${escapeHtml(signedBalance(settlement.previous_balance))}</strong></div>
    <div class="section"><h2>Novos quadros enviados</h2><table><thead><tr><th>Produto / variação</th><th class="right">Qtd.</th><th class="right">Unitário</th><th class="right">Total</th></tr></thead><tbody>${itemRows}</tbody></table></div>
    <div class="section"><h2>Quadros devolvidos</h2><table><thead><tr><th>Produto / origem</th><th class="right">Qtd.</th><th class="right">Unitário</th><th class="right">Crédito</th></tr></thead><tbody>${returnRows}</tbody></table></div>
    <div class="totals"><div><span>Saldo anterior</span><strong>${escapeHtml(signedBalance(settlement.previous_balance))}</strong></div><div><span>Novos envios</span><strong>+ ${escapeHtml(money(settlement.sent_total))}</strong></div><div><span>Devoluções</span><strong>− ${escapeHtml(money(settlement.returned_total))}</strong></div><div><span>Pagamento recebido</span><strong>− ${escapeHtml(money(settlement.payment_total))}</strong></div><div class="final"><span>Saldo final</span><strong>${escapeHtml(signedBalance(settlement.final_balance))}</strong></div></div>
    ${settlement.payment_notes ? `<div class="section"><h2>Observação do pagamento</h2><p>${escapeHtml(settlement.payment_notes)}</p></div>` : ''}
    ${settlement.notes ? `<div class="section"><h2>Observações</h2><p>${escapeHtml(settlement.notes)}</p></div>` : ''}
    <footer class="foot">Comprovante gerado manualmente. O registro do acerto foi realizado em uma única operação no sistema.<br><strong>B&L Studio — De fã para fãs.</strong></footer>
  </section></main><script>window.onload=()=>window.print();</script></body></html>`;
  const popup = window.open('', '_blank');
  if (!popup) return false;
  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  return true;
}


async function shareSettlementReceiptImage(settlement, partnerName) {
  const items=Array.isArray(settlement.items_snapshot)?settlement.items_snapshot:[];
  const returns=Array.isArray(settlement.returns_snapshot)?settlement.returns_snapshot:[];
  const signed=value=>Number(value||0)<0?`Crédito de ${money(Math.abs(Number(value||0)))}`:money(value);
  const itemRows=items.map(item=>({left:item.product_name||'Produto',right:money(item.line_total),detail:`${[item.sku,item.finish,item.size].filter(Boolean).join(' · ')} · ${quantity(item.quantity)} × ${money(item.unit_price)}`}));
  const returnRows=returns.map(item=>({left:item.product_name||'Produto devolvido',right:money(item.line_total),detail:`Origem #${item.shipment_number} · ${quantity(item.quantity)} × ${money(item.unit_price)}`}));
  const method=PAYMENT_METHODS.find(row=>row.value===settlement.payment_method)?.label||settlement.payment_method||'Não houve pagamento';
  return shareReceiptPng({title:'Comprovante de acerto consignado',subtitle:`Acerto #${settlement.settlement_number||settlement.id}`,filename:`bl-studio-acerto-${settlement.settlement_number||settlement.id}`,meta:[{label:'Número do acerto',value:'#'+(settlement.settlement_number||settlement.id)},{label:'Data',value:settlement.created_at?new Date(settlement.created_at).toLocaleString('pt-BR'):'—'},{label:'Loja parceira',value:partnerName||'Não informado'},{label:'Pagamento',value:method}],sections:[{title:'Novos quadros enviados',rows:itemRows.length?itemRows:[{left:'Nenhum quadro enviado',right:'—'}]},{title:'Quadros devolvidos',rows:returnRows.length?returnRows:[{left:'Nenhuma devolução',right:'—'}]}],totals:[{label:'Saldo anterior',value:signed(settlement.previous_balance)},{label:'Novos envios',value:'+ '+money(settlement.sent_total)},{label:'Devoluções',value:'− '+money(settlement.returned_total)},{label:'Pagamento recebido',value:'− '+money(settlement.payment_total)},{label:'Saldo final',value:signed(settlement.final_balance)}]});
}

export default function ConsignmentSettlement({
  partnerId, partner, variants, partnerShipments, previousBalance = 0, loadData = async () => {}, notify = () => {}
}) {
  const [variantId, setVariantId] = useState('');
  const [itemQuantity, setItemQuantity] = useState('1');
  const [itemPrice, setItemPrice] = useState('');
  const [draftItems, setDraftItems] = useState([]);
  const [returnQuantities, setReturnQuantities] = useState({});
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('pix');
  const [paymentDate, setPaymentDate] = useState(localDate());
  const [paymentNotes, setPaymentNotes] = useState('');
  const [shipmentDate, setShipmentDate] = useState(localDate());
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [history, setHistory] = useState([]);

  const selectedVariant = variants.find(row => row.id === variantId);
  const returnOptions = useMemo(() => (partnerShipments || [])
    .filter(shipment => shipment.status === 'open' && shipment.stock_posted_at)
    .flatMap(shipment => (shipment.consignment_items || [])
      .filter(item => Number(item.quantity_available || 0) > 0)
      .map(item => ({ ...item, shipment_number: shipment.shipment_number }))), [partnerShipments]);

  const sentTotal = draftItems.reduce((sum, item) => sum + item.quantity * item.agreed_unit_price, 0);
  const returnedTotal = returnOptions.reduce((sum, item) => sum + Number(returnQuantities[item.id] || 0) * Number(item.agreed_unit_price || 0), 0);
  const paidTotal = parseAmount(paymentAmount);
  const finalBalance = Number(previousBalance || 0) + sentTotal - returnedTotal - paidTotal;
  const balanceText = value => Number(value || 0) < 0
    ? `Crédito de ${money(Math.abs(Number(value || 0)))}`
    : money(value);

  async function loadHistory() {
    if (!partnerId) { setHistory([]); return; }
    const { data, error: queryError } = await supabase.from('consignment_settlements')
      .select('id, settlement_number, previous_balance, sent_total, returned_total, payment_total, final_balance, items_snapshot, returns_snapshot, payment_method, payment_date, payment_notes, notes, created_at')
      .eq('customer_id', partnerId)
      .order('created_at', { ascending: false })
      .limit(20);
    if (!queryError) setHistory(data || []);
  }

  useEffect(() => {
    setDraftItems([]);
    setReturnQuantities({});
    setPaymentAmount('');
    setMessage('');
    setError('');
  }, [partnerId]);

  useEffect(() => {
    loadHistory();
  }, [partnerId, previousBalance, partnerShipments]);

  useEffect(() => {
    setItemPrice(selectedVariant ? String(Number(selectedVariant.wholesale_price || 0).toFixed(2)) : '');
  }, [variantId]);

  function addItem() {
    const qty = Number(itemQuantity);
    const price = parseAmount(itemPrice);
    if (!selectedVariant) return setError('Selecione a variação que será enviada.');
    if (!Number.isInteger(qty) || qty <= 0) return setError('A quantidade enviada precisa ser um número inteiro maior que zero.');
    if (!Number.isFinite(price) || price < 0) return setError('Informe um preço unitário válido.');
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
    setVariantId('');
    setItemQuantity('1');
    setItemPrice('');
    setError('');
  }

  async function submitSettlement(event) {
    event.preventDefault();
    const returns = returnOptions
      .map(item => ({ consignment_item_id: item.id, quantity: Number(returnQuantities[item.id] || 0) }))
      .filter(row => row.quantity > 0);
    if (!partnerId) return setError('Selecione uma loja parceira.');
    if (!draftItems.length && !returns.length && paidTotal <= 0) {
      return setError('Adicione quadros enviados, devoluções ou um pagamento para registrar o acerto.');
    }
    if (returns.some(row => !Number.isInteger(row.quantity) || row.quantity <= 0)) {
      return setError('As quantidades devolvidas precisam ser números inteiros maiores que zero.');
    }
    if (paidTotal < 0 || !Number.isFinite(paidTotal)) return setError('Informe um pagamento válido.');
    if (paidTotal > 0 && !paymentDate) return setError('Informe a data do pagamento.');
    if (!shipmentDate) return setError('Informe a data do acerto.');

    setSaving(true);
    setError('');
    setMessage('');
    try {
      const { data, error: rpcError } = await supabase.rpc('register_consignment_settlement', {
        p_customer_id: partnerId,
        p_items: draftItems.map(item => ({
          variant_id: item.variant_id,
          quantity: item.quantity,
          agreed_unit_price: item.agreed_unit_price
        })),
        p_returns: returns,
        p_payment_amount: paidTotal,
        p_payment_method: paidTotal > 0 ? paymentMethod : null,
        p_payment_date: paymentDate || localDate(),
        p_payment_notes: paymentNotes.trim() || null,
        p_shipment_date: shipmentDate,
        p_notes: notes.trim() || null
      });
      if (rpcError) throw rpcError;
      const settlement = Array.isArray(data) ? data[0] : data;
      if (!settlement?.id) throw new Error('O banco não retornou o comprovante do acerto. Atualize a tela antes de repetir.');
      setMessage(`Acerto #${settlement.settlement_number} registrado com sucesso. Estoque e financeiro foram atualizados juntos.`);
      setDraftItems([]);
      setReturnQuantities({});
      setPaymentAmount('');
      setPaymentNotes('');
      setNotes('');
      await loadData(true);
      await loadHistory();
      notify(`Acerto consignado #${settlement.settlement_number} registrado.`);
    } catch (saveError) {
      setError(saveError.message || 'Não foi possível concluir o acerto integrado.');
    } finally {
      setSaving(false);
    }
  }

  if (!partnerId || !partner) return null;

  return (
    <section style={{ background: '#1a1424', border: '1px solid #8958c7', borderRadius: 16, padding: 18, display: 'grid', gap: 14 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 20, color: '#f4eaff' }}>Acerto integrado da consignação</h2>
        <p style={{ margin: '5px 0 0', color: '#b5a5c8', fontSize: 13 }}>
          Registre no mesmo acerto os novos quadros enviados, as devoluções recebidas e o pagamento. O saldo e o estoque são atualizados juntos.
        </p>
      </div>

      <form onSubmit={submitSettlement} style={{ display: 'grid', gap: 15 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(145px,1fr))', gap: 10 }}>
          <label style={{ display: 'grid', gap: 6, color: '#cdbbe2', fontSize: 12 }}>Data do acerto
            <input data-testid="settlement-date" type="date" value={shipmentDate} onChange={event => setShipmentDate(event.target.value)} style={{ width: '100%', boxSizing: 'border-box', background: '#110d19', border: '1px solid #49365f', borderRadius: 9, color: '#f4eaff', padding: 10 }} />
          </label>
          <label style={{ display: 'grid', gap: 6, color: '#cdbbe2', fontSize: 12 }}>Pagamento recebido (R$)
            <input data-testid="settlement-payment" type="number" min="0" step="0.01" value={paymentAmount} onChange={event => setPaymentAmount(event.target.value)} placeholder="Opcional" style={{ width: '100%', boxSizing: 'border-box', background: '#110d19', border: '1px solid #49365f', borderRadius: 9, color: '#f4eaff', padding: 10 }} />
          </label>
          <label style={{ display: 'grid', gap: 6, color: '#cdbbe2', fontSize: 12 }}>Forma de pagamento
            <select value={paymentMethod} onChange={event => setPaymentMethod(event.target.value)} style={{ width: '100%', boxSizing: 'border-box', background: '#110d19', border: '1px solid #49365f', borderRadius: 9, color: '#f4eaff', padding: 10 }}>
              {PAYMENT_METHODS.map(method => <option key={method.value} value={method.value}>{method.label}</option>)}
            </select>
          </label>
          <label style={{ display: 'grid', gap: 6, color: '#cdbbe2', fontSize: 12 }}>Data do pagamento
            <input type="date" value={paymentDate} onChange={event => setPaymentDate(event.target.value)} style={{ width: '100%', boxSizing: 'border-box', background: '#110d19', border: '1px solid #49365f', borderRadius: 9, color: '#f4eaff', padding: 10 }} />
          </label>
        </div>

        <div style={{ border: '1px solid #352747', borderRadius: 12, padding: 12, display: 'grid', gap: 10 }}>
          <strong style={{ color: '#f4eaff' }}>Novos quadros para enviar</strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(125px,1fr))', gap: 8, alignItems: 'end' }}>
            <label style={{ display: 'grid', gridColumn: '1 / -1', gap: 5, color: '#cdbbe2', fontSize: 12 }}>Variação do novo envio
              <select data-testid="settlement-variant" value={variantId} onChange={event => setVariantId(event.target.value)} style={{ width: '100%', minWidth: 0, background: '#110d19', border: '1px solid #49365f', borderRadius: 9, color: '#f4eaff', padding: 10 }}>
                <option value="">Selecione</option>
                {variants.map(variant => <option key={variant.id} value={variant.id}>{variantName(variant)} · estoque {quantity(variant.stock_quantity)}</option>)}
              </select>
            </label>
            <label style={{ display: 'grid', gap: 5, color: '#cdbbe2', fontSize: 12 }}>Unidades do novo envio
              <input data-testid="settlement-item-quantity" type="number" min="1" step="1" value={itemQuantity} onChange={event => setItemQuantity(event.target.value)} style={{ width: '100%', boxSizing: 'border-box', background: '#110d19', border: '1px solid #49365f', borderRadius: 9, color: '#f4eaff', padding: 10 }} />
            </label>
            <label style={{ display: 'grid', gap: 5, color: '#cdbbe2', fontSize: 12 }}>Preço unitário
              <input data-testid="settlement-item-price" type="number" min="0" step="0.01" value={itemPrice} onChange={event => setItemPrice(event.target.value)} style={{ width: '100%', boxSizing: 'border-box', background: '#110d19', border: '1px solid #49365f', borderRadius: 9, color: '#f4eaff', padding: 10 }} />
            </label>
            <button type="button" onClick={addItem} style={{ gridColumn: '1 / -1', border: '1px solid #8958c7', borderRadius: 9, background: '#8958c7', color: '#fff', padding: '10px 12px', fontWeight: 750, cursor: 'pointer' }}><Plus size={15} /> Adicionar ao acerto</button>
          </div>
          {draftItems.length ? draftItems.map(item => (
            <div key={item.variant_id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: 9, borderRadius: 9, background: '#110d19' }}>
              <div style={{ minWidth: 0 }}><strong style={{ color: '#f4eaff', fontSize: 13 }}>{variantName(item.variant)}</strong><div style={{ color: '#b5a5c8', fontSize: 12 }}>{quantity(item.quantity)} × {money(item.agreed_unit_price)} = {money(item.quantity * item.agreed_unit_price)}</div></div>
              <button type="button" aria-label={`Remover ${variantName(item.variant)}`} onClick={() => setDraftItems(current => current.filter(row => row.variant_id !== item.variant_id))} style={{ background: 'transparent', border: 0, color: '#e59b9b', cursor: 'pointer' }}><Trash2 size={16} /></button>
            </div>
          )) : <p style={{ color: '#8f7da4', fontSize: 12, margin: 0 }}>Nenhum quadro novo adicionado.</p>}
        </div>

        <div style={{ border: '1px solid #352747', borderRadius: 12, padding: 12, display: 'grid', gap: 9 }}>
          <strong style={{ color: '#f4eaff' }}>Devoluções recebidas</strong>
          {returnOptions.length ? returnOptions.map(item => (
            <label key={item.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 95px', gap: 10, alignItems: 'center', color: '#cdbbe2', fontSize: 12 }}>
              <span><strong style={{ color: '#f4eaff' }}>{variantName(item.variant)}</strong><small style={{ display: 'block', color: '#8f7da4' }}>Origem nº {item.shipment_number} · disponíveis {quantity(item.quantity_available)} · {money(item.agreed_unit_price)}/un.</small></span>
              <input data-testid={`settlement-return-${item.id}`} aria-label={`Devolver de ${variantName(item.variant)}`} type="number" min="0" max={item.quantity_available} step="1" value={returnQuantities[item.id] || ''} onChange={event => setReturnQuantities(current => ({ ...current, [item.id]: event.target.value }))} style={{ width: '100%', boxSizing: 'border-box', background: '#110d19', border: '1px solid #49365f', borderRadius: 9, color: '#f4eaff', padding: 9 }} />
            </label>
          )) : <p style={{ color: '#8f7da4', fontSize: 12, margin: 0 }}>Não há quadros disponíveis para devolução neste momento.</p>}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 10 }}>
          <label style={{ display: 'grid', gap: 5, color: '#cdbbe2', fontSize: 12 }}>Observação do pagamento
            <input value={paymentNotes} onChange={event => setPaymentNotes(event.target.value)} placeholder="Opcional" style={{ width: '100%', boxSizing: 'border-box', background: '#110d19', border: '1px solid #49365f', borderRadius: 9, color: '#f4eaff', padding: 10 }} />
          </label>
          <label style={{ display: 'grid', gap: 5, color: '#cdbbe2', fontSize: 12 }}>Observações do acerto
            <input value={notes} onChange={event => setNotes(event.target.value)} placeholder="Opcional" style={{ width: '100%', boxSizing: 'border-box', background: '#110d19', border: '1px solid #49365f', borderRadius: 9, color: '#f4eaff', padding: 10 }} />
          </label>
        </div>

        <div style={{ background: '#110d19', border: '1px solid #49365f', borderRadius: 12, padding: 13, display: 'grid', gap: 7 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}><span>Saldo anterior</span><strong>{balanceText(previousBalance)}</strong></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}><span>Novos envios</span><strong>+ {money(sentTotal)}</strong></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}><span>Devoluções</span><strong>− {money(returnedTotal)}</strong></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}><span>Pagamento</span><strong>− {money(paidTotal)}</strong></div>
          <div style={{ borderTop: '1px solid #49365f', paddingTop: 8, display: 'flex', justifyContent: 'space-between', gap: 10, color: '#d5b8ff' }}><strong>Saldo final previsto</strong><strong data-testid="settlement-final-balance">{balanceText(finalBalance)}</strong></div>
        </div>

        {error && <p role="alert" style={{ margin: 0, color: '#f1a5a5' }}>{error}</p>}
        {message && <p role="status" style={{ margin: 0, color: '#8ed6ad' }}><CheckCircle2 size={15} style={{ verticalAlign: 'middle' }} /> {message}</p>}
        <button data-testid="settlement-submit" type="submit" disabled={saving || (!draftItems.length && !returnOptions.some(item => Number(returnQuantities[item.id] || 0) > 0) && paidTotal <= 0)} style={{ border: '1px solid #8958c7', borderRadius: 10, background: '#8958c7', color: '#fff', padding: '12px 16px', fontWeight: 800, cursor: 'pointer' }}>
          <Wallet size={16} style={{ verticalAlign: 'middle', marginRight: 7 }} />{saving ? 'Registrando acerto...' : 'Registrar acerto integrado'}
        </button>
      </form>

      <div style={{ borderTop: '1px solid #352747', paddingTop: 13, display: 'grid', gap: 9 }}>
        <strong style={{ color: '#f4eaff' }}>Histórico de acertos</strong>
        {!history.length ? <p style={{ color: '#8f7da4', fontSize: 12, margin: 0 }}>Nenhum acerto integrado registrado ainda.</p> : history.map(row => (
          <div key={row.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, padding: 10, border: '1px solid #352747', borderRadius: 9 }}>
            <span style={{ color: '#cdbbe2', fontSize: 12 }}>Acerto #{row.settlement_number} · {row.created_at ? new Date(row.created_at).toLocaleString('pt-BR') : '—'}<small style={{ display: 'block', color: '#8f7da4' }}>Saldo final: {balanceText(row.final_balance)}</small></span>
            <button type="button" onClick={() => printSettlementReceipt(row, partner?.name)} style={{ ...{ border: '1px solid #49365f', borderRadius: 9, background: '#241a32', color: '#f4eaff', padding: '8px 11px', cursor: 'pointer' } }}><Printer size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} /> Imprimir comprovante</button><button type="button" onClick={() => shareSettlementReceiptImage(row, partner?.name)} style={{ border: '1px solid #8958c7', borderRadius: 9, background: '#332044', color: '#f4eaff', padding: '8px 11px', cursor: 'pointer', marginLeft: 6 }}><Printer size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} /> Imagem / WhatsApp</button>
          </div>
        ))}
      </div>
    </section>
  );
}
