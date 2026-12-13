import React, { useEffect, useState } from 'react';
import { Package, Plus, RefreshCw, Pencil, Trash2, X, CheckCircle2, AlertTriangle } from 'lucide-react';
import { supabase } from './supabase';

const emptyForm = {
  name: '',
  length_cm: '',
  width_cm: '',
  height_cm: '',
  empty_weight_kg: '',
  max_weight_kg: '',
  is_active: false
};

const numberOrNull = value => value === '' ? null : Number(value);
const formatNumber = value => value == null ? '—' : Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 3 });

export default function ShippingPackages({ notify = () => {} }) {
  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('store_shipping_packages')
      .select('id, name, length_cm, width_cm, height_cm, empty_weight_kg, max_weight_kg, is_active, created_at, updated_at')
      .order('created_at', { ascending: false });

    if (error) {
      notify('Não foi possível carregar as embalagens: ' + error.message);
      setPackages([]);
    } else {
      setPackages(data || []);
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const openNew = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormOpen(true);
  };

  const openEdit = item => {
    setEditing(item);
    setForm({
      name: item.name || '',
      length_cm: item.length_cm ?? '',
      width_cm: item.width_cm ?? '',
      height_cm: item.height_cm ?? '',
      empty_weight_kg: item.empty_weight_kg ?? '',
      max_weight_kg: item.max_weight_kg ?? '',
      is_active: Boolean(item.is_active)
    });
    setFormOpen(true);
  };

  const save = async event => {
    event.preventDefault();
    const name = form.name.trim();
    if (!name) return notify('Informe o nome da embalagem.');

    const dimensionValues = [form.length_cm, form.width_cm, form.height_cm, form.empty_weight_kg];
    const filledCount = dimensionValues.filter(value => value !== '').length;
    if (filledCount !== 0 && filledCount !== dimensionValues.length) {
      return notify('Preencha comprimento, largura, altura e peso vazio juntos — ou deixe todos em branco por enquanto.');
    }

    const hasMeasurements = filledCount === dimensionValues.length;
    const numericValues = dimensionValues.map(Number);
    if (hasMeasurements && numericValues.some(value => !Number.isFinite(value) || value <= 0 && dimensionValues.indexOf(String(value)) < 3)) {
      return notify('Confira as medidas: comprimento, largura e altura devem ser maiores que zero; o peso vazio não pode ser negativo.');
    }
    if (hasMeasurements && Number(form.empty_weight_kg) < 0) {
      return notify('O peso vazio não pode ser negativo.');
    }
    if (form.max_weight_kg !== '' && (!Number.isFinite(Number(form.max_weight_kg)) || Number(form.max_weight_kg) <= 0)) {
      return notify('O peso máximo deve ser maior que zero.');
    }
    if (!hasMeasurements && form.max_weight_kg !== '') {
      return notify('Informe as medidas da caixa antes de cadastrar o peso máximo.');
    }

    setBusy(true);
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData?.user) {
      setBusy(false);
      return notify('Sua sessão não foi identificada. Entre novamente.');
    }

    const payload = {
      user_id: userData.user.id,
      name,
      length_cm: numberOrNull(form.length_cm),
      width_cm: numberOrNull(form.width_cm),
      height_cm: numberOrNull(form.height_cm),
      empty_weight_kg: numberOrNull(form.empty_weight_kg),
      max_weight_kg: numberOrNull(form.max_weight_kg),
      is_active: hasMeasurements && Boolean(form.is_active)
    };

    const result = editing
      ? await supabase.from('store_shipping_packages').update(payload).eq('id', editing.id)
      : await supabase.from('store_shipping_packages').insert(payload);

    setBusy(false);
    if (result.error) return notify('Não foi possível salvar a embalagem: ' + result.error.message);

    setFormOpen(false);
    notify(editing ? 'Embalagem atualizada.' : 'Embalagem cadastrada.');
    await load();
  };

  const toggleActive = async item => {
    const complete = item.length_cm != null && item.width_cm != null &&
      item.height_cm != null && item.empty_weight_kg != null;
    if (!complete) return notify('Complete as medidas e o peso vazio antes de ativar esta embalagem.');

    const { error } = await supabase
      .from('store_shipping_packages')
      .update({ is_active: !item.is_active })
      .eq('id', item.id);

    if (error) return notify('Não foi possível alterar o status: ' + error.message);
    notify(item.is_active ? 'Embalagem desativada.' : 'Embalagem ativada.');
    await load();
  };

  const remove = async item => {
    if (!window.confirm('Excluir a embalagem "' + item.name + '"?')) return;
    const { error } = await supabase.from('store_shipping_packages').delete().eq('id', item.id);
    if (error) return notify('Não foi possível excluir: ' + error.message);
    notify('Embalagem excluída.');
    await load();
  };

  const completeCount = packages.filter(item =>
    item.length_cm != null && item.width_cm != null &&
    item.height_cm != null && item.empty_weight_kg != null
  ).length;

  return <>
    <div className="welcome-row">
      <div>
        <div className="eyebrow">CONFIGURAÇÃO DE FRETE</div>
        <h1>Embalagens</h1>
        <p>Cadastre as caixas usadas para agrupar os quadros e calcular o frete.</p>
      </div>
      <div style={{display:'flex', gap:8, flexWrap:'wrap'}}>
        <button className="secondary-button" onClick={load} disabled={loading}>
          <RefreshCw size={16}/> Atualizar
        </button>
        <button className="primary-button" onClick={openNew}>
          <Plus size={16}/> Nova embalagem
        </button>
      </div>
    </div>

    <div className="mini-stats">
      <div><span>Embalagens cadastradas</span><b>{packages.length}</b></div>
      <div><span>Com medidas completas</span><b>{completeCount}</b></div>
      <div><span>Ativas para cotação</span><b>{packages.filter(item => item.is_active).length}</b></div>
    </div>

    <div className="panel table-panel">
      <div className="table-toolbar">
        <div>
          <h3>Caixas e embalagens</h3>
          <p>As medidas devem ser informadas em centímetros e os pesos em quilogramas.</p>
        </div>
      </div>

      <div style={{margin:'0 18px 18px', padding:'13px 15px', border:'1px solid #5a452b', borderRadius:10, background:'#241b16', color:'#f2d6a8', display:'flex', gap:10, alignItems:'flex-start'}}>
        <AlertTriangle size={18} style={{flexShrink:0, marginTop:1}}/>
        <div style={{fontSize:12, lineHeight:1.55}}>
          <b>Frete ainda não está ativo.</b> Cadastre as embalagens quando tiver as caixas em mãos e puder medir cada uma. Nenhuma cobrança será liberada por esta tela.
        </div>
      </div>

      {loading ? <div className="empty-state">Carregando embalagens...</div> :
        packages.length === 0 ? <div className="empty-state">
          <div className="empty-icon"><Package size={26}/></div>
          <b>Nenhuma embalagem cadastrada</b>
          <p>Você pode cadastrar o nome da caixa agora e preencher as medidas depois, quando escolher os tamanhos.</p>
          <button className="primary-button" onClick={openNew}><Plus size={16}/> Cadastrar primeira embalagem</button>
        </div> :
        <div className="table-wrap">
          <table>
            <thead><tr>
              <th>Embalagem</th><th>Dimensões (C × L × A)</th><th>Peso vazio</th><th>Peso máximo</th><th>Status</th><th>Ações</th>
            </tr></thead>
            <tbody>
              {packages.map(item => {
                const measured = item.length_cm != null && item.width_cm != null &&
                  item.height_cm != null && item.empty_weight_kg != null;
                return <tr key={item.id}>
                  <td><b>{item.name}</b></td>
                  <td>{measured ? [item.length_cm, item.width_cm, item.height_cm].map(formatNumber).join(' × ') + ' cm' : 'Medidas pendentes'}</td>
                  <td>{item.empty_weight_kg == null ? '—' : formatNumber(item.empty_weight_kg) + ' kg'}</td>
                  <td>{item.max_weight_kg == null ? '—' : formatNumber(item.max_weight_kg) + ' kg'}</td>
                  <td>
                    <button type="button" onClick={() => toggleActive(item)}
                      className={item.is_active ? 'status-pill ok' : 'status-pill low'}
                      title={measured ? 'Clique para alterar o status' : 'Complete as medidas para ativar'}>
                      {item.is_active ? <><CheckCircle2 size={13}/> Ativa</> : 'Inativa'}
                    </button>
                  </td>
                  <td>
                    <div style={{display:'flex', gap:7}}>
                      <button className="small-action" onClick={() => openEdit(item)}><Pencil size={14}/> Editar</button>
                      <button className="small-action" onClick={() => remove(item)} title="Excluir"><Trash2 size={14}/></button>
                    </div>
                  </td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
      }
    </div>

    {formOpen && <div className="modal-backdrop" onMouseDown={event => {
      if (event.target === event.currentTarget && !busy) setFormOpen(false);
    }}>
      <div className="modal" style={{maxWidth:620}}>
        <div className="modal-header">
          <h3>{editing ? 'Editar embalagem' : 'Nova embalagem'}</h3>
          <button type="button" onClick={() => !busy && setFormOpen(false)}><X size={19}/></button>
        </div>
        <form className="modal-form" onSubmit={save}>
          <label>Nome da embalagem
            <input autoFocus required value={form.name} onChange={event => setForm(old => ({...old, name:event.target.value}))} placeholder="Ex.: Caixa pequena"/>
          </label>
          <div style={{padding:'12px 14px', border:'1px solid #49365f', borderRadius:10, background:'#110d19'}}>
            <b style={{fontSize:12, color:'#e8d9ff'}}>Medidas da caixa</b>
            <p style={{fontSize:11, color:'#b5a5c8', margin:'5px 0 12px'}}>Deixe todos os campos em branco se ainda não escolheu ou mediu a caixa.</p>
            <div style={{display:'grid', gridTemplateColumns:'repeat(3,minmax(0,1fr))', gap:10}}>
              {[
                ['length_cm','Comprimento (cm)'],
                ['width_cm','Largura (cm)'],
                ['height_cm','Altura (cm)']
              ].map(([key,label]) => <label key={key}>{label}
                <input type="number" min="0.1" step="0.1" value={form[key]} onChange={event => setForm(old => ({...old,[key]:event.target.value}))} placeholder="Ex.: 30"/>
              </label>)}
            </div>
          </div>
          <div style={{display:'grid', gridTemplateColumns:'repeat(2,minmax(0,1fr))', gap:10}}>
            <label>Peso da caixa vazia (kg)
              <input type="number" min="0" step="0.001" value={form.empty_weight_kg} onChange={event => setForm(old => ({...old,empty_weight_kg:event.target.value}))} placeholder="Ex.: 0,250"/>
            </label>
            <label>Peso máximo suportado (kg)
              <input type="number" min="0.001" step="0.001" value={form.max_weight_kg} onChange={event => setForm(old => ({...old,max_weight_kg:event.target.value}))} placeholder="Opcional"/>
            </label>
          </div>
          <label style={{display:'flex', alignItems:'center', gap:9}}>
            <input type="checkbox" checked={form.is_active} disabled={[form.length_cm,form.width_cm,form.height_cm,form.empty_weight_kg].some(value => value === '')} onChange={event => setForm(old => ({...old,is_active:event.target.checked}))}/>
            Usar esta embalagem nas futuras cotações
          </label>
          <div className="form-hint">Uma embalagem só pode ser ativada depois que as três dimensões e o peso vazio forem preenchidos. As medidas não serão estimadas automaticamente.</div>
          <div className="modal-actions">
            <button type="button" className="secondary-button" disabled={busy} onClick={() => setFormOpen(false)}>Cancelar</button>
            <button className="primary-button" disabled={busy}>{busy ? 'Salvando...' : 'Salvar embalagem'}</button>
          </div>
        </form>
      </div>
    </div>}
  </>;
}
