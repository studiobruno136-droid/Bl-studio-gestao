import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, BellRing, CalendarClock, CheckCircle2, Clock3, Package, RefreshCw } from 'lucide-react';
import { supabase } from './supabase';

const VAPID_PUBLIC_KEY = 'BHazDtklR_z7OVTRIxOlz8-bXwoxLXicPjalvYnBfcvuzYdEZVCELbPrAWvJKBhJ1FjG-VoaYQ3yXbWxLf8MOf0';
function vapidBytes(value) {
  const padding = '='.repeat((4 - value.length % 4) % 4);
  const raw = atob((value + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}

const money = v => Number(v || 0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const key = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const fmt = d => d ? new Intl.DateTimeFormat('pt-BR',{dateStyle:'medium',timeZone:'America/Sao_Paulo'}).format(d) : '—';
const fmtTime = v => new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(v));

function easter(year) {
  const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3);
  const h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451);
  const month=Math.floor((h+l-7*m+114)/31),day=(h+l-7*m+114)%31+1;
  return new Date(year,month-1,day);
}
function holidaySet(year) {
  const fixed=['01-01','04-09','04-21','05-01','07-09','09-07','10-12','11-02','11-15','11-20','12-08','12-25'];
  const e=easter(year), movable=[-2,60].map(n=>{const d=new Date(e);d.setDate(d.getDate()+n);return key(d);});
  return new Set([...fixed.map(x=>year+'-'+x),...movable]);
}
function businessDay(d) { return d.getDay()!==0&&d.getDay()!==6&&!holidaySet(d.getFullYear()).has(key(d)); }
function localDate(value) {
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(value));
  const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
  return new Date(Number(p.year),Number(p.month)-1,Number(p.day));
}
function deadlines(order) {
  if(order.status!=='paid'||!order.payment_verified_at) return {post:null,delivery:null};
  // Dia seguinte ao pagamento é o respiro; postar no próximo dia útil após esse dia.
  const buffer=localDate(order.payment_verified_at); buffer.setDate(buffer.getDate()+1);
  let post=new Date(buffer);
  if(businessDay(buffer)) post.setDate(post.getDate()+1);
  while(!businessDay(post)) post.setDate(post.getDate()+1);
  const days=Number(order.shipping_quote_snapshot?.delivery_days||0);
  let delivery=null;
  const local=/retirada|b&l studio/i.test(order.shipping_service_name||'');
  if(days>0&&!local) {
    delivery=new Date(post); let n=0;
    while(n<days) { delivery.setDate(delivery.getDate()+1); if(businessDay(delivery)) n++; }
  }
  return {post,delivery};
}
const statusText=s=>({paid:'Pagamento confirmado',pending_payment:'Aguardando pagamento',payment_failed:'Pagamento não concluído',cancelled:'Cancelado',refunded:'Reembolsado'})[s]||s||'—';
const isTechnicalTest=o=>(o.store_order_items||[]).some(i=>String(i.product_name_snapshot||'').startsWith('TESTE TÉCNICO'));

export default function Orders({notify=()=>{}}) {
  const [orders,setOrders]=useState([]);
  const [loading,setLoading]=useState(true);
  const [filter,setFilter]=useState('all');
  const [expanded,setExpanded]=useState('');
  const [permission,setPermission]=useState(typeof Notification!=='undefined'?Notification.permission:'unsupported');
  const [pushEnabled,setPushEnabled]=useState(false);
  const [testingPush,setTestingPush]=useState(false);
  const [testCustomerName,setTestCustomerName]=useState('Teste B&L Studio');
  const [testCustomerEmail,setTestCustomerEmail]=useState('');
  const [testCustomerPhone,setTestCustomerPhone]=useState('');
  const [creatingTestPayment,setCreatingTestPayment]=useState(false);
  const [testCheckoutUrl,setTestCheckoutUrl]=useState('');
  const [testOrderNsu,setTestOrderNsu]=useState('');
  const load=useCallback(async()=>{
    setLoading(true);
    const {data,error}=await supabase.from('store_orders')
      .select('id,order_nsu,status,customer_name,customer_email,customer_phone,shipping_postal_code,shipping_street,shipping_number,shipping_complement,shipping_neighborhood,shipping_city,shipping_state,items_subtotal,shipping_amount,total_amount,shipping_service_name,shipping_quote_snapshot,payment_verified_at,payment_settled_at,payment_refund_reported_at,payment_review_status,payment_risk_note,expires_at,stock_reserved_at,stock_released_at,created_at,store_order_items(id,product_name_snapshot,variant_description_snapshot,quantity,unit_price,line_total),store_order_payment_events(id,event_type,verification_status,transaction_nsu,received_at,verified_at)')
      .order('created_at',{ascending:false}).limit(100);
    if(error) { notify('Erro ao carregar pedidos do site: '+error.message); setOrders([]); }
    else setOrders(data||[]);
    setLoading(false);
  },[notify]);
  useEffect(()=>{load();},[load]);
  useEffect(()=>{
    const channel=supabase.channel('bl-site-orders')
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'store_orders'},()=>{
        load(); notify('Novo pedido recebido pelo site!');
        if(typeof Notification!=='undefined'&&Notification.permission==='granted') new Notification('Novo pedido na B&L Studio',{body:'Abra a Gestão para conferir os detalhes.'});
      })
      .on('postgres_changes',{event:'UPDATE',schema:'public',table:'store_orders'},payload=>{
        if(payload.new?.status==='paid'&&payload.old?.status!=='paid') {
          notify('Pagamento confirmado! Pedido pronto para separação.');
          if(typeof Notification!=='undefined'&&Notification.permission==='granted') new Notification('Pagamento confirmado!',{body:'Um pedido da B&L Studio foi pago.'});
        }
        load();
      }).subscribe();
    return ()=>{supabase.removeChannel(channel);};
  },[load,notify]);
  const askPermission=async()=>{
    try {
      if(typeof Notification==='undefined'||!('serviceWorker' in navigator)||!('PushManager' in window)) {
        return notify('Este navegador não oferece notificações push. Abra a Gestão no Chrome e tente novamente.');
      }
      const result=await Notification.requestPermission();
      setPermission(result);
      if(result!=='granted') return notify('Permissão de notificação não concedida.');
      const {data:{user},error:userError}=await supabase.auth.getUser();
      if(userError||!user) throw new Error('Não foi possível identificar sua conta da Gestão.');
      const registration=await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      let subscription=await registration.pushManager.getSubscription();
      if(!subscription) subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:vapidBytes(VAPID_PUBLIC_KEY)});
      const json=subscription.toJSON();
      const {error}=await supabase.from('store_push_subscriptions').upsert({
        user_id:user.id, endpoint:json.endpoint, p256dh:json.keys?.p256dh, auth:json.keys?.auth
      },{onConflict:'endpoint'});
      if(error) throw error;
      setPushEnabled(true);
      notify('Notificações push ativadas neste aparelho!');
    } catch(error) {
      console.error('Push subscription error',error);
      notify('Não foi possível ativar o push: '+(error?.message||'verifique a configuração.'));
    }
  };
  const testPush=async()=>{
    setTestingPush(true);
    try {
      const {data,error}=await supabase.functions.invoke('send-order-push',{body:{test:true}});
      if(error) throw error;
      if(!data?.sent) throw new Error(data?.message||'Nenhum aparelho recebeu o teste.');
      notify('Notificação de teste enviada ao celular! Confira a tela do aparelho.');
    } catch(error) {
      console.error('Push test error',error);
      notify('Falha no teste de notificação: '+(error?.message||'tente novamente.'));
    } finally { setTestingPush(false); }
  };
  const visible=useMemo(()=>orders.filter(o=>filter==='all'||(filter==='paid'?o.status==='paid':o.status==='pending_payment')),[orders,filter]);
  const businessOrders=orders.filter(o=>!isTechnicalTest(o));
  const paid=businessOrders.filter(o=>o.status==='paid').length;
  const pending=businessOrders.filter(o=>o.status==='pending_payment').length;
  const dueSoon=businessOrders.filter(o=>{const d=deadlines(o).post;if(!d)return false;const today=localDate(Date.now());return (d-today)/86400000<=1&&(d-today)/86400000>=0;}).length;
  const createTestPayment=async()=>{
    if(testCustomerName.trim().length<2||!/^\S+@\S+\.\S+$/.test(testCustomerEmail.trim())||testCustomerPhone.replace(/\D/g,'').length<10) return notify('Preencha nome, e-mail e WhatsApp válidos para o teste.');
    setCreatingTestPayment(true);setTestCheckoutUrl('');setTestOrderNsu('');
    try {
      const {data,error}=await supabase.functions.invoke('create-infinitepay-test-checkout',{body:{customer:{name:testCustomerName.trim(),email:testCustomerEmail.trim(),phone_number:testCustomerPhone.trim()}}});
      if(error) throw error;
      if(!data?.checkout_url||data?.test_only!==true) throw new Error(data?.error||'A resposta do teste não foi validada.');
      setTestCheckoutUrl(data.checkout_url);setTestOrderNsu(data.order_nsu||'');
      await load();
      notify('Link de teste de R$ 1,00 criado. Nenhuma cobrança foi feita ainda.');
    } catch(error) {
      console.error('InfinitePay test checkout error',error);
      notify('Não foi possível criar o link de teste: '+(error?.message||'verifique a conexão.'));
    } finally {setCreatingTestPayment(false);}
  };

  return <>
    <div className="welcome-row">
      <div><div className="eyebrow">COMERCIAL · LOJA ONLINE</div><h1>Pedidos do site</h1><p>Pedidos, pagamentos, separação e prazos de postagem.</p></div>
      <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
        <button className="secondary-button" onClick={load} disabled={loading}><RefreshCw size={16}/> Atualizar</button>
        <button className="secondary-button" onClick={askPermission} disabled={pushEnabled||permission==='unsupported'}><Bell size={16}/> {pushEnabled?'Push ativado neste aparelho':'Ativar notificações no celular'}</button>
        <button className="secondary-button" onClick={testPush} disabled={testingPush||permission!=='granted'}><BellRing size={16}/> {testingPush?'Enviando teste...':'Testar notificação'}</button>
      </div>
    </div>
    <div className="panel" style={{marginBottom:16,padding:16,border:'1px solid #7b5aa6',background:'#1a1424'}}>
      <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:6}}><Package size={17}/><h3 style={{margin:0}}>Teste controlado InfinitePay · R$ 1,00</h3></div>
      <p style={{fontSize:13,color:'#cdbce0',margin:'0 0 12px'}}>Cria um pedido técnico privado para validar o pagamento. Não aparece no catálogo, não reserva nem consome estoque e não gera produção ou envio. Criar o link não cobra nada; a cobrança só acontece se você abrir e concluir o pagamento.</p>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:10}}>
        <label style={{fontSize:12,color:'#cdbce0'}}>Nome<input value={testCustomerName} onChange={e=>setTestCustomerName(e.target.value)} placeholder="Nome para o teste" style={{display:'block',width:'100%',marginTop:5,padding:10,borderRadius:8,border:'1px solid #49365f',background:'#110d19',color:'#f4eaff'}}/></label>
        <label style={{fontSize:12,color:'#cdbce0'}}>E-mail<input type="email" value={testCustomerEmail} onChange={e=>setTestCustomerEmail(e.target.value)} placeholder="Seu e-mail" style={{display:'block',width:'100%',marginTop:5,padding:10,borderRadius:8,border:'1px solid #49365f',background:'#110d19',color:'#f4eaff'}}/></label>
        <label style={{fontSize:12,color:'#cdbce0'}}>WhatsApp<input value={testCustomerPhone} onChange={e=>setTestCustomerPhone(e.target.value)} placeholder="DDD + número" style={{display:'block',width:'100%',marginTop:5,padding:10,borderRadius:8,border:'1px solid #49365f',background:'#110d19',color:'#f4eaff'}}/></label>
      </div>
      <div style={{display:'flex',gap:10,alignItems:'center',flexWrap:'wrap',marginTop:12}}>
        <button className="primary-button" onClick={createTestPayment} disabled={creatingTestPayment}>{creatingTestPayment?'Preparando link...':'Gerar link de teste de R$ 1,00'}</button>
        {testCheckoutUrl&&<a href={testCheckoutUrl} target="_blank" rel="noopener noreferrer" className="secondary-button">Abrir pagamento de teste</a>}
      </div>
      {testOrderNsu&&<small style={{display:'block',marginTop:8,color:'#cdbce0'}}>Pedido técnico: {testOrderNsu} · Link válido por 1 hora. Não produza nem envie este item.</small>}
    </div>
    <div className="mini-stats">
      <div><span>Pedidos registrados</span><b>{businessOrders.length}</b></div>
      <div><span>Pagamentos confirmados</span><b>{paid}</b></div>
      <div><span>Aguardando pagamento</span><b>{pending}</b></div>
      <div><span>Postagem próxima</span><b>{dueSoon}</b></div>
      <div><span>Pagamentos em revisão</span><b style={{color:orders.some(o=>o.payment_review_status==='review_required')?'#ff9b9b':undefined}}>{orders.filter(o=>o.payment_review_status==='review_required').length}</b></div>
    </div>
    <div className="panel table-panel">
      <div className="table-toolbar" style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap'}}>
        <div><h3><Package size={17} style={{verticalAlign:'-3px',marginRight:7}}/>Fila de pedidos</h3><p>O estoque fica reservado na criação do pedido; ao pagar, a reserva é confirmada. Sem pagamento em 1 hora, o pedido é cancelado e o estoque liberado.</p></div>
        <div style={{display:'flex',gap:7}}>{['all','paid','pending'].map(k=><button key={k} className={filter===k?'primary-button':'secondary-button'} onClick={()=>setFilter(k)}>{k==='all'?'Todos':k==='paid'?'Pagos':'Aguardando'}</button>)}</div>
      </div>
      {loading?<div className="empty-state">Carregando pedidos...</div>:visible.length===0?<div className="empty-state"><div className="empty-icon"><Package size={26}/></div><b>Nenhum pedido nesta categoria</b><p>Os pedidos iniciados na loja aparecerão aqui.</p></div>:
      <div style={{display:'grid',gap:12,padding:16}}>
        {visible.map(o=>{
          const d=deadlines(o),open=expanded===o.id,local=/retirada|b&l studio/i.test(o.shipping_service_name||'');
          const today=localDate(Date.now()),delta=d.post?Math.round((d.post-today)/86400000):99,late=delta<0,urgent=delta>=0&&delta<=1;
          return <article key={o.id} style={{border:'1px solid #49365f',borderRadius:12,padding:14,background:'#110d19'}}>
            <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}>
              <div><b>Pedido {String(o.order_nsu||'').slice(0,8).toUpperCase()}</b><div style={{fontSize:12,color:'#b5a5c8',marginTop:4}}>Recebido: {fmtTime(o.created_at)}</div></div>
              <span className={o.status==='paid'?'status-pill ok':o.status==='pending_payment'?'status-pill low':'status-pill'}>{o.status==='paid'?<CheckCircle2 size={13}/>:<Clock3 size={13}/>} {statusText(o.status)}</span>
              {isTechnicalTest(o)&&<span className="status-pill" style={{background:'#39294b',color:'#e3c9ff',border:'1px solid #7b5aa6'}}>TESTE · NÃO PRODUZIR</span>}{o.payment_review_status==='review_required'&&<span className="status-pill" style={{background:'#4a2028',color:'#ffb3b3',border:'1px solid #8d3c49'}}>Revisão financeira necessária</span>}
            </div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))',gap:12,marginTop:14}}>
              <div><small style={{color:'#b5a5c8'}}>Cliente</small><div><b>{o.customer_name}</b></div><small>{o.customer_phone}</small></div>
              <div><small style={{color:'#b5a5c8'}}>Total</small><div><b>{money(o.total_amount)}</b></div><small>Produtos {money(o.items_subtotal)} + envio {money(o.shipping_amount)}</small></div>
              <div><small style={{color:'#b5a5c8'}}>Envio</small><div><b>{o.shipping_service_name||'—'}</b></div><small>{o.shipping_city}/{o.shipping_state} · CEP {o.shipping_postal_code}</small></div>
              <div><small style={{color:'#b5a5c8'}}>Postagem até</small><div><b style={{color:late?'#ff8b8b':urgent?'#ffd38a':'#e8d9ff'}}>{d.post?fmt(d.post):'Após pagamento'}</b></div><small>{d.post?'Dia seguinte reservado para preparação.':'Aguardando confirmação.'}</small></div>
              {o.status==='pending_payment'&&<div><small style={{color:'#b5a5c8'}}>Limite para pagamento</small><div><b style={{color:'#ffd38a'}}>{o.expires_at?fmtTime(o.expires_at):'1 hora após o pedido'}</b></div><small>Após esse horário, o pedido é cancelado e o estoque volta a ficar disponível.</small></div>}
            </div>
            {d.delivery&&<p style={{fontSize:12,color:'#cdbce0',margin:'10px 0 0'}}>Previsão estimada de entrega: <b>{fmt(d.delivery)}</b> (prazo informado pela transportadora).</p>}
            {d.post&&local&&<p style={{fontSize:12,color:'#cdbce0',margin:'10px 0 0'}}>Combine a retirada/entrega local diretamente com o cliente.</p>}
            {late&&<p style={{fontSize:12,color:'#ff9b9b',fontWeight:700,margin:'10px 0 0'}}>Prazo de postagem vencido.</p>}
            {urgent&&!late&&<p style={{fontSize:12,color:'#ffd38a',fontWeight:700,margin:'10px 0 0'}}>Atenção: postagem próxima.</p>}
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginTop:13,gap:8}}><span style={{fontSize:12,color:'#b5a5c8'}}>{o.store_order_items?.length||0} item(ns)</span><button className="secondary-button" onClick={()=>setExpanded(open?'':o.id)}>{open?'Ocultar detalhes':'Ver detalhes'}</button></div>
            {open&&<div style={{borderTop:'1px solid #352747',marginTop:12,paddingTop:12}}>
              <b>Produtos do pedido</b>
              <div style={{margin:'12px 0',padding:12,borderRadius:10,border:'1px solid '+(o.payment_review_status==='review_required'?'#8d3c49':'#49365f'),background:o.payment_review_status==='review_required'?'#2a151b':'#1a1424'}}>
                <b style={{display:'block',marginBottom:6}}>Conferência financeira</b>
                <div style={{fontSize:13,color:'#d8c9e8'}}>Pagamento aprovado: {o.payment_verified_at?fmtTime(o.payment_verified_at):'Ainda não confirmado'}</div>
                <div style={{fontSize:13,color:'#d8c9e8'}}>Liquidação informada: {o.payment_settled_at?fmtTime(o.payment_settled_at):'Ainda não informada'}</div>
                <div style={{fontSize:13,color:'#d8c9e8'}}>Estorno reportado: {o.payment_refund_reported_at?fmtTime(o.payment_refund_reported_at):'Nenhum registro'}</div>
                {o.payment_risk_note&&<p style={{fontSize:13,color:'#ffb3b3',fontWeight:600,margin:'8px 0 0'}}>{o.payment_risk_note}</p>}
                <small style={{display:'block',marginTop:7,color:'#b5a5c8'}}>Notificações de estorno/cancelamento não alteram o pedido nem devolvem estoque automaticamente. Confira diretamente no painel InfinitePay.</small>
                {(o.store_order_payment_events||[]).length>0&&<div style={{marginTop:10,borderTop:'1px solid #49365f',paddingTop:8}}>
                  <b style={{fontSize:12}}>Histórico de notificações</b>
                  {[...(o.store_order_payment_events||[])].sort((a,b)=>new Date(b.received_at)-new Date(a.received_at)).map(ev=><div key={ev.id} style={{fontSize:12,color:'#cdbce0',padding:'5px 0',borderBottom:'1px solid #352747'}}>
                    <b>{({created:'Checkout criado',paid:'Pagamento aprovado',settled:'Pagamento liquidado',canceled:'Cancelamento reportado',refunded:'Estorno reportado',payment_failed:'Falha reportada'})[ev.event_type]||ev.event_type}</b> · {({verified:'Verificado na InfinitePay',unverified_report:'Aviso não verificado',not_paid:'Pagamento não confirmado',duplicate_payment:'Transação diferente/possível duplicidade',mismatch:'Divergência de dados',verification_error:'Falha na verificação'})[ev.verification_status]||ev.verification_status}
                    <div>{fmtTime(ev.received_at)}{ev.transaction_nsu?' · Transação '+ev.transaction_nsu:''}</div>
                  </div>)}
                </div>}
              </div>
              {(o.store_order_items||[]).map(i=><div key={i.id} style={{display:'flex',justifyContent:'space-between',gap:12,padding:'9px 0',borderBottom:'1px solid #241a32',fontSize:13}}><div><b>{i.product_name_snapshot}</b><div style={{color:'#b5a5c8'}}>{i.variant_description_snapshot||'—'} · Qtd. {i.quantity}</div></div><b>{money(i.line_total)}</b></div>)}
              <p style={{fontSize:13,color:'#d8c9e8'}}><b>Endereço:</b> {o.shipping_street}, {o.shipping_number}{o.shipping_complement?' · '+o.shipping_complement:''}, {o.shipping_neighborhood}, {o.shipping_city}/{o.shipping_state}</p>
              <p style={{fontSize:13,color:'#d8c9e8'}}><b>E-mail:</b> {o.customer_email||'—'}</p>
            </div>}
          </article>;
        })}
      </div>}
    </div>
    <div className="form-hint" style={{marginTop:12,display:'flex',gap:8,alignItems:'flex-start'}}><CalendarClock size={16}/> Regra de prazo: o dia seguinte ao pagamento é o respiro para separar e conferir. A postagem vence no próximo dia útil depois desse dia. Fins de semana e feriados nacionais, estaduais de SP e municipais de Mogi Guaçu são considerados.</div>
    <div className="form-hint" style={{marginTop:7,display:'flex',gap:8,alignItems:'flex-start'}}><Clock3 size={16}/> Pedidos aguardando pagamento têm validade de 1 hora, qualquer que seja a forma de pagamento ou o frete. Ao vencer, são cancelados e a reserva retorna ao estoque automaticamente.</div>
    <div className="form-hint" style={{marginTop:7,display:'flex',gap:8,alignItems:'flex-start'}}><BellRing size={16}/> O push envia aviso mesmo com a Gestão fechada, depois que as chaves do serviço forem cadastradas no Supabase. Ative neste aparelho e mantenha as permissões do navegador liberadas.</div>
  </>;
}
