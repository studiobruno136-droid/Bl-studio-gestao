import React, { useEffect, useState } from 'react';
import {
  Package, Plus, RefreshCw, Pencil, Trash2, X, CheckCircle2,
  AlertTriangle, Truck, ShoppingBag, MapPin, Link2, Save
} from 'lucide-react';
import { supabase } from './supabase';

const blank = { name:'', length_cm:'', width_cm:'', height_cm:'', empty_weight_kg:'', max_weight_kg:'', is_active:false };
const n = value => value === '' ? null : Number(value);
const fmt = value => value == null ? '—' : Number(value).toLocaleString('pt-BR',{maximumFractionDigits:3});
const cep = value => {
  const d=String(value||'').replace(/\D/g,'');
  return d.length===8 ? d.replace(/(\d{5})(\d{3})/,'$1-$2') : 'Não cadastrado';
};

export default function ShippingPackages({ notify=()=>{} }) {
  const [packages,setPackages]=useState([]);
  const [orders,setOrders]=useState([]);
  const [originCep,setOriginCep]=useState('');
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [assigning,setAssigning]=useState('');
  const [choices,setChoices]=useState({});
  const [open,setOpen]=useState(false);
  const [editing,setEditing]=useState(null);
  const [form,setForm]=useState(blank);

  const load=async()=>{
    setLoading(true);
    const [p,o,s]=await Promise.all([
      supabase.from('store_shipping_packages')
        .select('id,name,length_cm,width_cm,height_cm,empty_weight_kg,max_weight_kg,is_active,created_at')
        .order('created_at',{ascending:false}),
      supabase.from('store_orders')
        .select('id,order_nsu,status,customer_name,shipping_postal_code,shipping_package_id,total_amount,created_at')
        .order('created_at',{ascending:false}).limit(30),
      supabase.from('company_settings')
        .select('shipping_origin_postal_code').order('created_at',{ascending:true}).limit(1)
    ]);
    if(p.error){ setPackages([]); notify('Erro ao carregar embalagens: '+p.error.message); }
    else setPackages(p.data||[]);
    if(o.error){ setOrders([]); notify('Erro ao consultar pedidos da loja: '+o.error.message); }
    else setOrders(o.data||[]);
    setOriginCep(s.error?'':(s.data?.[0]?.shipping_origin_postal_code||''));
    setLoading(false);
  };

  useEffect(()=>{ load(); },[]);

  const active=packages.filter(x=>x.is_active&&x.length_cm!=null&&x.width_cm!=null&&x.height_cm!=null&&x.empty_weight_kg!=null);
  const complete=packages.filter(x=>x.length_cm!=null&&x.width_cm!=null&&x.height_cm!=null&&x.empty_weight_kg!=null).length;
  const waiting=orders.filter(x=>x.status==='pending_payment'&&!x.shipping_package_id).length;

  const newPackage=()=>{setEditing(null);setForm(blank);setOpen(true);};
  const editPackage=x=>{
    setEditing(x);
    setForm({name:x.name||'',length_cm:x.length_cm??'',width_cm:x.width_cm??'',height_cm:x.height_cm??'',empty_weight_kg:x.empty_weight_kg??'',max_weight_kg:x.max_weight_kg??'',is_active:!!x.is_active});
    setOpen(true);
  };

  const save=async e=>{
    e.preventDefault();
    const name=form.name.trim();
    if(!name)return notify('Informe o nome da embalagem.');
    const dims=[form.length_cm,form.width_cm,form.height_cm];
    const filled=[...dims,form.empty_weight_kg].filter(x=>x!=='').length;
    if(filled!==0&&filled!==4)return notify('Preencha as três dimensões e o peso vazio juntos, ou deixe todos em branco.');
    if(filled===4&&dims.some(x=>!Number.isFinite(Number(x))||Number(x)<=0))return notify('As três dimensões precisam ser maiores que zero.');
    if(form.empty_weight_kg!==''&&(!Number.isFinite(Number(form.empty_weight_kg))||Number(form.empty_weight_kg)<0))return notify('O peso vazio não pode ser negativo.');
    if(form.max_weight_kg!==''&&(!Number.isFinite(Number(form.max_weight_kg))||Number(form.max_weight_kg)<=0))return notify('O peso máximo deve ser maior que zero.');
    if(filled!==4&&form.max_weight_kg!=='')return notify('Informe as medidas antes do peso máximo.');

    setBusy(true);
    const {data:auth,error:authError}=await supabase.auth.getUser();
    if(authError||!auth?.user){setBusy(false);return notify('Sessão não identificada. Entre novamente.');}
    const payload={
      user_id:auth.user.id,name,
      length_cm:n(form.length_cm),width_cm:n(form.width_cm),height_cm:n(form.height_cm),
      empty_weight_kg:n(form.empty_weight_kg),max_weight_kg:n(form.max_weight_kg),
      is_active:filled===4&&!!form.is_active
    };
    const r=editing
      ? await supabase.from('store_shipping_packages').update(payload).eq('id',editing.id)
      : await supabase.from('store_shipping_packages').insert(payload);
    setBusy(false);
    if(r.error)return notify('Não foi possível salvar: '+r.error.message);
    setOpen(false);notify(editing?'Embalagem atualizada.':'Embalagem cadastrada.');load();
  };

  const toggle=async x=>{
    const measured=x.length_cm!=null&&x.width_cm!=null&&x.height_cm!=null&&x.empty_weight_kg!=null;
    if(!x.is_active&&!measured)return notify('Preencha as medidas e o peso vazio antes de ativar.');
    const {error}=await supabase.from('store_shipping_packages').update({is_active:!x.is_active}).eq('id',x.id);
    if(error)return notify('Não foi possível alterar: '+error.message);
    notify(x.is_active?'Embalagem desativada.':'Embalagem ativada para futuras cotações.');load();
  };

  const remove=async x=>{
    const linked=orders.some(o=>o.shipping_package_id===x.id);
    const msg=linked
      ? 'Esta embalagem está vinculada a um pedido. O histórico ficará salvo, mas o vínculo ativo será removido. Continuar?'
      : 'Excluir a embalagem "'+x.name+'"?';
    if(!window.confirm(msg))return;
    const {error}=await supabase.from('store_shipping_packages').delete().eq('id',x.id);
    if(error)return notify('Não foi possível excluir: '+error.message);
    notify('Embalagem excluída.');load();
  };

  const linkPackage=async order=>{
    const packageId=choices[order.id];
    if(!packageId)return notify('Selecione uma embalagem.');
    setAssigning(order.id);
    const {data,error}=await supabase.rpc('assign_store_order_shipping_package',{p_order_id:order.id,p_package_id:packageId});
    setAssigning('');
    if(error)return notify('Não foi possível vincular: '+error.message);
    notify('Embalagem '+(data?.package_name||'')+' vinculada ao pedido.');load();
  };

  return <>
    <div className="welcome-row">
      <div><div className="eyebrow">OPERAÇÃO · LOGÍSTICA</div><h1>Embalagens</h1><p>Cadastre as caixas e vincule-as aos pedidos da loja para preparar o envio.</p></div>
      <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
        <button className="secondary-button" onClick={load} disabled={loading}><RefreshCw size={16}/> Atualizar</button>
        <button className="primary-button" onClick={newPackage}><Plus size={16}/> Nova embalagem</button>
      </div>
    </div>

    <div className="mini-stats">
      <div><span>Embalagens cadastradas</span><b>{packages.length}</b></div>
      <div><span>Com medidas completas</span><b>{complete}</b></div>
      <div><span>Ativas para cotação</span><b>{active.length}</b></div>
      <div><span>Pedidos sem embalagem</span><b>{waiting}</b></div>
    </div>

    <div className="panel" style={{padding:18,marginBottom:18}}>
      <div style={{display:'flex',alignItems:'center',gap:12}}>
        <div className="empty-icon"><MapPin size={20}/></div>
        <div style={{flex:1}}><b>CEP de origem</b><p style={{margin:'4px 0 0',fontSize:12,color:'#b5a5c8'}}>Usado nas futuras cotações, conforme Configurações da empresa.</p></div>
        <strong>{cep(originCep)}</strong>
      </div>
    </div>

    <div className="panel table-panel" style={{marginBottom:18}}>
      <div className="table-toolbar"><div><h3>Caixas e embalagens</h3><p>Dimensões em centímetros e pesos em quilogramas. Use medidas reais.</p></div></div>
      <div style={{margin:'0 18px 18px',padding:'13px 15px',border:'1px solid #5a452b',borderRadius:10,background:'#241b16',color:'#f2d6a8',display:'flex',gap:10,alignItems:'flex-start'}}>
        <AlertTriangle size={18} style={{flexShrink:0,marginTop:1}}/><div style={{fontSize:12,lineHeight:1.55}}><b>Frete ainda não está ativo.</b> A integração com Melhor Envio e as medidas reais das caixas ainda são necessárias. Esta tela não calcula frete nem libera cobrança.</div>
      </div>
      {loading?<div className="empty-state">Carregando embalagens...</div>:packages.length===0?<div className="empty-state"><div className="empty-icon"><Package size={26}/></div><b>Nenhuma embalagem cadastrada</b><p>Cadastre o nome agora e complete as medidas quando tiver as caixas.</p><button className="primary-button" onClick={newPackage}><Plus size={16}/> Cadastrar primeira embalagem</button></div>:
      <div className="table-wrap mobile-card-table shipping-packages-mobile-table"><table><thead><tr><th>Embalagem</th><th>Dimensões (C × L × A)</th><th>Peso vazio</th><th>Peso máximo</th><th>Status</th><th>Ações</th></tr></thead><tbody>
        {packages.map(x=>{const measured=x.length_cm!=null&&x.width_cm!=null&&x.height_cm!=null&&x.empty_weight_kg!=null;return <tr key={x.id}>
          <td><b>{x.name}</b></td><td>{measured?[x.length_cm,x.width_cm,x.height_cm].map(fmt).join(' × ')+' cm':'Medidas pendentes'}</td>
          <td>{x.empty_weight_kg==null?'—':fmt(x.empty_weight_kg)+' kg'}</td><td>{x.max_weight_kg==null?'—':fmt(x.max_weight_kg)+' kg'}</td>
          <td><button type="button" onClick={()=>toggle(x)} className={x.is_active?'status-pill ok':'status-pill low'}>{x.is_active?<><CheckCircle2 size={13}/> Ativa</>:'Inativa'}</button></td>
          <td><div style={{display:'flex',gap:7}}><button className="small-action" onClick={()=>editPackage(x)}><Pencil size={14}/> Editar</button><button className="small-action" onClick={()=>remove(x)} title="Excluir"><Trash2 size={14}/></button></div></td>
        </tr>;})}
      </tbody></table></div>}
    </div>

    <div className="panel table-panel">
      <div className="table-toolbar"><div><h3><Truck size={17} style={{verticalAlign:'-3px',marginRight:7}}/>Pedidos da loja</h3><p>Pedidos online do Supabase. Vincule uma embalagem aos pedidos ainda aguardando pagamento.</p></div><span className="status-pill low">{orders.length} pedidos</span></div>
      {loading?<div className="empty-state">Carregando pedidos...</div>:orders.length===0?<div className="empty-state"><div className="empty-icon"><ShoppingBag size={26}/></div><b>Nenhum pedido online registrado</b><p>Quando a loja registrar pedidos no Supabase, eles aparecerão aqui.</p></div>:
      <div className="table-wrap mobile-card-table shipping-orders-mobile-table"><table><thead><tr><th>Pedido</th><th>Cliente</th><th>CEP destino</th><th>Status</th><th>Embalagem</th><th>Ação</th></tr></thead><tbody>
        {orders.map(o=>{const assigned=packages.find(x=>x.id===o.shipping_package_id);const canLink=o.status==='pending_payment'&&!o.shipping_package_id;return <tr key={o.id}>
          <td><b>{o.order_nsu}</b><div className="muted">{new Date(o.created_at).toLocaleDateString('pt-BR')}</div></td><td>{o.customer_name}</td><td>{cep(o.shipping_postal_code)}</td><td>{o.status==='pending_payment'?'Aguardando pagamento':o.status}</td>
          <td>{assigned?assigned.name:canLink?<select value={choices[o.id]||''} onChange={e=>setChoices(old=>({...old,[o.id]:e.target.value}))} disabled={!active.length}><option value="">Selecionar caixa</option>{active.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select>:'Não vinculada'}</td>
          <td>{canLink&&<button className="small-action" disabled={!active.length||assigning===o.id} onClick={()=>linkPackage(o)}><Link2 size={14}/>{assigning===o.id?'Vinculando...':'Vincular'}</button>}</td>
        </tr>;})}
      </tbody></table></div>}
      {!loading&&orders.length>0&&!active.length&&<p className="form-hint" style={{margin:'0 18px 16px'}}>Cadastre medidas e ative ao menos uma embalagem para vinculá-la aos pedidos.</p>}
    </div>

    {open&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setOpen(false);}}>
      <div className="modal" style={{maxWidth:620}}><div className="modal-header"><h3>{editing?'Editar embalagem':'Nova embalagem'}</h3><button type="button" onClick={()=>!busy&&setOpen(false)}><X size={19}/></button></div>
        <form className="modal-form" onSubmit={save}>
          <label>Nome da embalagem<input autoFocus required value={form.name} onChange={e=>setForm(old=>({...old,name:e.target.value}))} placeholder="Ex.: Caixa pequena"/></label>
          <div style={{padding:'12px 14px',border:'1px solid #49365f',borderRadius:10,background:'#110d19'}}>
            <b style={{fontSize:12,color:'#e8d9ff'}}>Medidas da caixa</b><p style={{fontSize:11,color:'#b5a5c8',margin:'5px 0 12px'}}>Deixe tudo em branco até ter a caixa em mãos.</p>
            <div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:10}}>
              {[['length_cm','Comprimento (cm)'],['width_cm','Largura (cm)'],['height_cm','Altura (cm)']].map(([key,label])=><label key={key}>{label}<input type="number" min="0.1" step="0.1" value={form[key]} onChange={e=>setForm(old=>({...old,[key]:e.target.value}))} placeholder="Ex.: 30"/></label>)}
            </div>
          </div>
          <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:10}}>
            <label>Peso da caixa vazia (kg)<input type="number" min="0" step="0.001" value={form.empty_weight_kg} onChange={e=>setForm(old=>({...old,empty_weight_kg:e.target.value}))} placeholder="Ex.: 0,250"/></label>
            <label>Peso máximo (kg)<input type="number" min="0.001" step="0.001" value={form.max_weight_kg} onChange={e=>setForm(old=>({...old,max_weight_kg:e.target.value}))} placeholder="Opcional"/></label>
          </div>
          <label style={{display:'flex',alignItems:'center',gap:9}}><input type="checkbox" checked={form.is_active} disabled={[form.length_cm,form.width_cm,form.height_cm,form.empty_weight_kg].some(x=>x==='')} onChange={e=>setForm(old=>({...old,is_active:e.target.checked}))}/> Disponível para futuras cotações</label>
          <div className="form-hint">Só é possível ativar uma embalagem com dimensões e peso vazio completos.</div>
          <div className="modal-actions"><button type="button" className="secondary-button" disabled={busy} onClick={()=>setOpen(false)}>Cancelar</button><button className="primary-button" disabled={busy}><Save size={15}/>{busy?'Salvando...':'Salvar embalagem'}</button></div>
        </form>
      </div>
    </div>}
  </>;
}
