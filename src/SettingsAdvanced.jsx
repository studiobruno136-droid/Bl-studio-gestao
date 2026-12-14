import React, { useEffect, useState } from 'react';
import './SettingsAdvanced.css';
import { supabase, isSupabaseConfigured } from './supabase';
import SecurityMFA from './SecurityMFA';
import { Save, RefreshCw, ShieldCheck, History, Calculator, SlidersHorizontal, KeyRound, Mail, LogOut } from 'lucide-react';

const money = value => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function SettingsAdvanced({ section }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [costs, setCosts] = useState({ hourly_labor_rate: '15', electricity_rate_per_kwh: '' });
  const [defaultSalesMode, setDefaultSalesMode] = useState('standard');
  const [history, setHistory] = useState([]);
  const [email, setEmail] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    let alive = true;
    async function load() {
      setLoading(true); setMessage('');
      try {
        if (!isSupabaseConfigured || !supabase) throw new Error('Supabase não está configurado.');
        const { data: { user: currentUser }, error: authError } = await supabase.auth.getUser();
        if (authError || !currentUser) throw new Error('Sessão não encontrada. Entre novamente no sistema.');
        if (!alive) return;
        setUser(currentUser); setEmail(currentUser.email || '');
        if (section === 'custos') {
          const { data, error } = await supabase.from('itp_settings').select('hourly_labor_rate,electricity_rate_per_kwh').eq('user_id', currentUser.id).maybeSingle();
          if (error) throw error;
          if (data) setCosts({ hourly_labor_rate: data.hourly_labor_rate ?? '', electricity_rate_per_kwh: data.electricity_rate_per_kwh ?? '' });
        }
        if (section === 'preferencias') {
          const { data, error } = await supabase.from('settings_preferences').select('default_sales_mode').eq('user_id', currentUser.id).maybeSingle();
          if (error) throw error;
          if (data?.default_sales_mode) {
            setDefaultSalesMode(data.default_sales_mode);
            window.localStorage.setItem('bl_sales_mode', data.default_sales_mode);
          } else {
            setDefaultSalesMode(window.localStorage.getItem('bl_sales_mode') || 'standard');
          }
        }
        if (section === 'historico') {
          const { data, error } = await supabase.from('settings_change_log').select('id,category,action,entity,old_values,new_values,created_at').eq('user_id', currentUser.id).order('created_at', { ascending: false }).limit(100);
          if (error) throw error;
          setHistory(data || []);
        }
      } catch (error) { if (alive) setMessage(error.message || 'Não foi possível carregar esta seção.'); }
      finally { if (alive) setLoading(false); }
    }
    load();
    return () => { alive = false; };
  }, [section]);

  async function saveCosts(event) {
    event.preventDefault(); setSaving(true); setMessage('');
    try {
      const labor = costs.hourly_labor_rate === '' ? null : Number(costs.hourly_labor_rate);
      const energy = costs.electricity_rate_per_kwh === '' ? null : Number(costs.electricity_rate_per_kwh);
      if (labor === null || !Number.isFinite(labor) || labor < 0) throw new Error('Informe um valor válido para mão de obra por hora.');
      if (energy !== null && (!Number.isFinite(energy) || energy < 0)) throw new Error('Informe um valor válido para energia por kWh.');
      const { error } = await supabase.from('itp_settings').upsert({ user_id: user.id, hourly_labor_rate: labor, electricity_rate_per_kwh: energy, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (error) throw error;
      setMessage('Parâmetros de custo salvos com sucesso.');
    } catch (error) { setMessage(error.message || 'Erro ao salvar parâmetros.'); }
    finally { setSaving(false); }
  }

  async function savePreferences(event) {
    event.preventDefault(); setSaving(true); setMessage('');
    try {
      const { error } = await supabase.from('settings_preferences').upsert({ user_id: user.id, default_sales_mode: defaultSalesMode, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (error) throw error;
      window.localStorage.setItem('bl_sales_mode', defaultSalesMode);
      setMessage('Preferência salva. O modo padrão do PDV foi atualizado neste dispositivo.');
    } catch (error) { setMessage(error.message || 'Erro ao salvar preferência.'); }
    finally { setSaving(false); }
  }

  async function changeEmail(event) {
    event.preventDefault(); setSaving(true); setMessage('');
    try {
      const value = newEmail.trim().toLowerCase();
      if (!value || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new Error('Informe um e-mail válido.');
      const { error } = await supabase.auth.updateUser({ email: value });
      if (error) throw error;
      const { error: logError } = await supabase.from('settings_change_log').insert({ user_id: user.id, category: 'Segurança', action: 'Solicitação de alteração de e-mail', entity: 'Conta de acesso', new_values: { email: value, confirmation_required: true } });
      if (logError) console.warn('Não foi possível registrar a alteração no histórico:', logError);
      setMessage('Solicitação enviada. Se a confirmação de e-mail estiver habilitada, confirme pelo link enviado ao novo endereço.');
      setNewEmail('');
    } catch (error) { setMessage(error.message || 'Não foi possível atualizar o e-mail.'); }
    finally { setSaving(false); }
  }

  async function changePassword(event) {
    event.preventDefault(); setSaving(true); setMessage('');
    try {
      if (password.length < 8) throw new Error('A senha deve ter pelo menos 8 caracteres.');
      if (password !== confirmPassword) throw new Error('As senhas não coincidem.');
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      const { error: logError } = await supabase.from('settings_change_log').insert({ user_id: user.id, category: 'Segurança', action: 'Senha da conta alterada', entity: 'Conta de acesso', new_values: { password_changed: true } });
      if (logError) console.warn('Não foi possível registrar a alteração no histórico:', logError);
      setPassword(''); setConfirmPassword(''); setMessage('Senha atualizada com sucesso.');
    } catch (error) { setMessage(error.message || 'Não foi possível atualizar a senha.'); }
    finally { setSaving(false); }
  }

  async function signOutEverywhere() {
    if (!window.confirm('Isso encerrará sua sessão neste dispositivo e nos demais dispositivos conectados. Deseja continuar?')) return;
    setSaving(true); setMessage('');
    try {
      const { error } = await supabase.auth.signOut({ scope: 'global' });
      if (error) throw error;
      setMessage('Sessões encerradas. Faça login novamente.');
    } catch (error) { setMessage(error.message || 'Não foi possível encerrar as sessões.'); }
    finally { setSaving(false); }
  }

  const title = section === 'custos' ? 'Parâmetros de custos' : section === 'preferencias' ? 'Preferências do sistema' : section === 'seguranca' ? 'Segurança' : 'Histórico de alterações';
  const Icon = section === 'custos' ? Calculator : section === 'preferencias' ? SlidersHorizontal : section === 'seguranca' ? ShieldCheck : History;

  return <div className="settings-card settings-advanced">
    <div className="settings-section-header"><div><h2><Icon size={20} /> {title}</h2><p>{section === 'custos' ? 'Valores-base utilizados nos cálculos do ITP.' : section === 'preferencias' ? 'Defina o modo padrão de abertura do PDV.' : section === 'seguranca' ? 'Gerencie os dados de acesso e as sessões da sua conta.' : 'Registro das alterações realizadas nas configurações.'}</p></div>{section === 'historico' && <button type="button" onClick={() => window.location.reload()}><RefreshCw size={16} /> Atualizar</button>}</div>
    {message && <div className="settings-message">{message}</div>}
    {loading ? <div className="settings-empty">Carregando...</div> : <>
      {section === 'custos' && <form className="settings-form" onSubmit={saveCosts}>
        <div className="settings-field"><label htmlFor="settings-hourly-labor">Mão de obra por hora (R$)</label><input id="settings-hourly-labor" type="number" min="0" step="0.01" value={costs.hourly_labor_rate} onChange={e => setCosts(v => ({ ...v, hourly_labor_rate: e.target.value }))} required /><small>Valor utilizado no cálculo do custo de mão de obra por tempo de produção. Atualmente cadastrado: {money(costs.hourly_labor_rate)} por hora.</small></div>
        <div className="settings-field"><label htmlFor="settings-electricity-kwh">Custo da energia elétrica por kWh (R$)</label><input id="settings-electricity-kwh" type="number" min="0" step="0.0001" value={costs.electricity_rate_per_kwh} onChange={e => setCosts(v => ({ ...v, electricity_rate_per_kwh: e.target.value }))} placeholder="Informe o valor por kWh da sua conta" /><small>Informe o preço por kWh. A potência dos equipamentos continua cadastrada em Watts e o consumo calculado em kWh.</small></div>
        <div className="settings-form-actions"><button type="submit" disabled={saving}><Save size={17} /> {saving ? 'Salvando...' : 'Salvar parâmetros'}</button></div>
      </form>}
      {section === 'preferencias' && <form className="settings-form" onSubmit={savePreferences}>
        <div className="settings-field"><label htmlFor="settings-default-sales-mode">Modo padrão ao abrir o PDV</label><select id="settings-default-sales-mode" value={defaultSalesMode} onChange={e => setDefaultSalesMode(e.target.value)}><option value="standard">Venda padrão</option><option value="wholesale">Atacadista</option><option value="event">Modo evento</option></select><small>Esta opção também atualiza a preferência usada pelo módulo Vendas neste dispositivo.</small></div>
        <div className="settings-form-actions"><button type="submit" disabled={saving}><Save size={17} /> {saving ? 'Salvando...' : 'Salvar preferência'}</button></div>
      </form>}
      {section === 'seguranca' && <div className="settings-security-grid">
        <SecurityMFA />
        <form className="settings-form" onSubmit={changeEmail}><h3><Mail size={18} /> E-mail de acesso</h3><div className="settings-field"><label htmlFor="settings-current-email">E-mail atual</label><input id="settings-current-email" value={email} readOnly /></div><div className="settings-field"><label htmlFor="settings-new-email">Novo e-mail</label><input id="settings-new-email" type="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} placeholder="novo@email.com" required /></div><button type="submit" disabled={saving}>Solicitar alteração de e-mail</button></form>
        <form className="settings-form" onSubmit={changePassword}><h3><KeyRound size={18} /> Alterar senha</h3><div className="settings-field"><label htmlFor="settings-new-password">Nova senha</label><input id="settings-new-password" type="password" minLength="8" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} required /></div><div className="settings-field"><label htmlFor="settings-confirm-password">Confirmar nova senha</label><input id="settings-confirm-password" type="password" minLength="8" autoComplete="new-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required /></div><button type="submit" disabled={saving}>Atualizar senha</button></form>
        <div className="settings-security-action"><div><h3><LogOut size={18} /> Encerrar sessões</h3><p>Encerra a sessão desta conta em todos os dispositivos, inclusive este.</p></div><button type="button" onClick={signOutEverywhere} disabled={saving}>Encerrar todas as sessões</button></div>
      </div>}
      {section === 'historico' && (history.length === 0 ? <div className="settings-empty">Nenhuma alteração de configuração registrada ainda.</div> : <div className="settings-history-list">{history.map(item => <article className="settings-history-item" key={item.id}><div><strong>{item.action}</strong><span>{item.category}{item.entity ? ' · ' + item.entity : ''}</span></div><time>{new Date(item.created_at).toLocaleString('pt-BR')}</time>{(item.old_values || item.new_values) && <details><summary>Ver detalhes</summary><pre>{JSON.stringify({ antes: item.old_values, depois: item.new_values }, null, 2)}</pre></details>}</article>)}</div>)}
    </>}
  </div>;
}
