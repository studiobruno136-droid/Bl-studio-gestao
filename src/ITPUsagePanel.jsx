import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';
import { RefreshCw, Printer, AlertCircle, Factory, PlusCircle } from 'lucide-react';

const money = value => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const number = value => Number(value || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

const styles = {
  panel: { background: '#1a1424', border: '1px solid #352747', borderRadius: 13, padding: 16, color: '#f4eaff' },
  muted: { color: '#b5a5c8', fontSize: 12 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(145px,1fr))', gap: 10, marginTop: 14 },
  metric: { background: '#241a32', border: '1px solid #352747', borderRadius: 10, padding: 12, minWidth: 0 },
  value: { fontSize: 21, fontWeight: 800, color: '#e8d5ff', marginTop: 5, overflowWrap: 'anywhere' },
  button: { border: '1px solid #49365f', borderRadius: 9, padding: '8px 11px', background: '#241a30', color: '#e8d5ff', fontWeight: 650, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 7 },
  tableWrap: { overflowX: 'auto', marginTop: 12 },
  table: { width: '100%', borderCollapse: 'collapse', minWidth: 620 },
  th: { textAlign: 'left', fontSize: 11, color: '#bd94ff', padding: '9px 8px', borderBottom: '1px solid #352747', whiteSpace: 'nowrap' },
  td: { padding: '10px 8px', borderBottom: '1px solid #30243e', fontSize: 12, color: '#e8e0f0', whiteSpace: 'nowrap' },
};

export default function ITPUsagePanel() {
  const [equipment, setEquipment] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [variants, setVariants] = useState([]);
  const [products, setProducts] = useState([]);
  const [selectedVariant, setSelectedVariant] = useState('');
  const [productionQuantity, setProductionQuantity] = useState('1');
  const [productionNotes, setProductionNotes] = useState('');
  const [savingProduction, setSavingProduction] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [equipmentResult, logsResult, variantsResult, productsResult] = await Promise.all([
        supabase.from('itp_equipment').select('id,name,model,purchase_date,acquisition_cost,useful_life_years,useful_life_hours,power_watts').eq('include_in_itp', true),
        supabase.from('itp_equipment_usage_logs').select('*').order('created_at', { ascending: false }).limit(1000),
        supabase.from('product_variants').select('id,product_id,sku,size,finish,style,unit_cost,itp_profile_id').order('created_at', { ascending: false }),
        supabase.from('products').select('id,name,production_type').order('name'),
      ]);
      if (equipmentResult.error) throw equipmentResult.error;
      if (logsResult.error) throw logsResult.error;
      if (variantsResult.error) throw variantsResult.error;
      if (productsResult.error) throw productsResult.error;
      setEquipment(equipmentResult.data || []);
      setLogs(logsResult.data || []);
      setVariants(variantsResult.data || []);
      setProducts(productsResult.data || []);
    } catch (err) {
      console.error('Erro ao carregar histórico de equipamentos do ITP:', err);
      setError(err.message || 'Não foi possível carregar o histórico de uso.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const summaries = useMemo(() => equipment.map(item => {
    const rows = logs.filter(log => log.equipment_id === item.id);
    const quantity = rows.reduce((sum, log) => sum + Number(log.quantity_delta || 0), 0);
    const runtimeMinutes = rows.reduce((sum, log) => sum + Number(log.runtime_minutes || 0), 0);
    const energy = rows.reduce((sum, log) => sum + Number(log.energy_cost || 0), 0);
    const depreciation = rows.reduce((sum, log) => sum + Number(log.depreciation_cost || 0), 0);
    const maintenance = rows.reduce((sum, log) => sum + Number(log.maintenance_cost || 0), 0);
    const oldest = rows.reduce((min, log) => !min || log.created_at < min ? log.created_at : min, null);
    const elapsedDays = oldest ? Math.max(1, (Date.now() - new Date(oldest).getTime()) / 86400000) : 0;
    const dailyAverage = elapsedDays ? quantity / elapsedDays : 0;
    return { ...item, quantity, runtimeMinutes, energy, depreciation, maintenance, dailyAverage, daysTracked: elapsedDays, logCount: rows.length };
  }), [equipment, logs]);

  const recentLogs = logs.slice(0, 12);
  const productMap = Object.fromEntries(products.map(product => [product.id, product]));
  const ownProductionVariants = variants.filter(variant => {
    const product = productMap[variant.product_id];
    return product && product.production_type !== 'revenda' && variant.itp_profile_id;
  });

  const registerProduction = async (event) => {
    event.preventDefault();
    const variant = variants.find(item => item.id === selectedVariant);
    const amount = Number(productionQuantity);
    if (!variant) return setError('Selecione o quadro que foi fabricado.');
    if (!Number.isInteger(amount) || amount <= 0) return setError('Informe uma quantidade inteira maior que zero.');
    setSavingProduction(true);
    setError('');
    try {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!auth?.user) throw new Error('Sua sessão expirou. Entre novamente.');
      const localDate = new Date();
      const confirmationDate = [
        localDate.getFullYear(),
        String(localDate.getMonth() + 1).padStart(2, '0'),
        String(localDate.getDate()).padStart(2, '0')
      ].join('-');

      const { data: order, error: orderError } = await supabase
        .from('production_orders')
        .insert({
          user_id: auth.user.id,
          status: 'in_production',
          confirmation_date: confirmationDate,
          destination: 'Estoque próprio',
          notes: 'Registro rápido de produção real pelo acompanhamento ITP.'
        })
        .select('id,order_number')
        .single();
      if (orderError) throw orderError;

      const { data: item, error: itemError } = await supabase
        .from('production_items')
        .insert({
          user_id: auth.user.id,
          production_order_id: order.id,
          variant_id: variant.id,
          quantity_requested: amount,
          quantity_produced: 0,
          unit_cost_snapshot: Number(variant.unit_cost || 0),
          notes: productionNotes.trim() || 'Produção real registrada pelo ITP.'
        })
        .select('id')
        .single();
      if (itemError) throw itemError;

      const { error: producedError } = await supabase
        .from('production_items')
        .update({ quantity_produced: amount })
        .eq('id', item.id);
      if (producedError) throw producedError;

      setSelectedVariant('');
      setProductionQuantity('1');
      setProductionNotes('');
      await load();
    } catch (err) {
      console.error('Erro ao registrar produção real:', err);
      setError('Não foi possível concluir o registro de produção: ' + (err.message || 'erro desconhecido') + '. Confira a tela Produção antes de tentar novamente para evitar duplicidade.');
    } finally {
      setSavingProduction(false);
    }
  };

  return (
    <section style={styles.panel}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18, display: 'flex', alignItems: 'center', gap: 8 }}><Printer size={19} /> Acompanhamento automático dos equipamentos</h2>
          <div style={{ ...styles.muted, marginTop: 5 }}>O histórico é atualizado quando você registra ou corrige a quantidade produzida.</div>
        </div>
        <button type="button" style={styles.button} onClick={load} disabled={loading}><RefreshCw size={14} /> Atualizar</button>
      </div>

      <form onSubmit={registerProduction} style={{ marginTop: 16, padding: 14, borderRadius: 11, background: '#110d19', border: '1px solid #49365f' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, marginBottom: 6 }}><Factory size={17} /> Registrar produção real</div>
        <div style={styles.muted}>Use somente quando os quadros acabarem de ser fabricados. O registro atualiza o ITP, consome os materiais da ficha e acrescenta a quantidade ao estoque automaticamente. Não use para cadastrar quadros que já estavam prontos.</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,2fr) minmax(90px,1fr)', gap: 10, marginTop: 12 }}>
          <label style={{ fontSize: 12, color: '#c7b5da', fontWeight: 700 }}>Quadro / acabamento
            <select required value={selectedVariant} onChange={e => setSelectedVariant(e.target.value)} style={{ display: 'block', width: '100%', boxSizing: 'border-box', marginTop: 6, border: '1px solid #49365f', borderRadius: 8, padding: 10, background: '#1a1424', color: '#f4eaff' }}>
              <option value="">Selecione o quadro</option>
              {ownProductionVariants.map(variant => <option key={variant.id} value={variant.id}>{productMap[variant.product_id]?.name || 'Produto'} · {[variant.finish, variant.size, variant.sku].filter(Boolean).join(' · ') || 'Padrão'}</option>)}
            </select>
          </label>
          <label style={{ fontSize: 12, color: '#c7b5da', fontWeight: 700 }}>Quantidade
            <input required type="number" min="1" step="1" value={productionQuantity} onChange={e => setProductionQuantity(e.target.value)} style={{ display: 'block', width: '100%', boxSizing: 'border-box', marginTop: 6, border: '1px solid #49365f', borderRadius: 8, padding: 10, background: '#1a1424', color: '#f4eaff' }} />
          </label>
        </div>
        <label style={{ display: 'block', fontSize: 12, color: '#c7b5da', fontWeight: 700, marginTop: 10 }}>Observação (opcional)
          <input value={productionNotes} onChange={e => setProductionNotes(e.target.value)} placeholder="Ex.: reposição para evento" style={{ display: 'block', width: '100%', boxSizing: 'border-box', marginTop: 6, border: '1px solid #49365f', borderRadius: 8, padding: 10, background: '#1a1424', color: '#f4eaff' }} />
        </label>
        <button type="submit" disabled={savingProduction || ownProductionVariants.length === 0} style={{ ...styles.button, marginTop: 12, opacity: savingProduction || ownProductionVariants.length === 0 ? .6 : 1 }}>
          <PlusCircle size={15} /> {savingProduction ? 'Registrando produção...' : 'Registrar quadros fabricados'}
        </button>
        {ownProductionVariants.length === 0 && <div style={{ ...styles.muted, marginTop: 8 }}>Não há variações de fabricação própria com ficha ITP vinculada disponíveis para registro.</div>}
      </form>
      {error && <div style={{ marginTop: 12, color: '#ffb4bd', fontSize: 13 }}>{error}</div>}
      {loading ? <div style={{ ...styles.muted, padding: 18 }}>Carregando histórico...</div> : summaries.length === 0 ? (
        <div style={{ ...styles.muted, padding: 18 }}>Nenhum equipamento incluído no ITP.</div>
      ) : (
        summaries.map(item => (
          <div key={item.id} style={{ marginTop: 16 }}>
            <div style={{ fontWeight: 800 }}>{item.name}</div>
            <div style={styles.muted}>
              Compra: {item.purchase_date ? new Date(item.purchase_date + 'T12:00:00').toLocaleDateString('pt-BR') : 'não informada'}
              {' · '}Aquisição: {money(item.acquisition_cost)}
              {' · '}Vida econômica provisória: {item.useful_life_years ? number(item.useful_life_years) + ' anos' : 'não definida'}
            </div>
            <div style={styles.grid}>
              <div style={styles.metric}><div style={styles.muted}>Quadros registrados (líquido)</div><div style={styles.value}>{number(item.quantity)}</div></div>
              <div style={styles.metric}><div style={styles.muted}>Tempo acumulado</div><div style={styles.value}>{number(item.runtimeMinutes / 60)} h</div></div>
              <div style={styles.metric}><div style={styles.muted}>Média diária desde o 1º registro</div><div style={styles.value}>{number(item.dailyAverage)} quadros</div></div>
              <div style={styles.metric}><div style={styles.muted}>Média semanal projetada</div><div style={styles.value}>{number(item.dailyAverage * 7)} quadros</div></div>
              <div style={styles.metric}><div style={styles.muted}>Média mensal projetada (30 dias)</div><div style={styles.value}>{number(item.dailyAverage * 30)} quadros</div></div>
              <div style={styles.metric}><div style={styles.muted}>Energia acumulada</div><div style={styles.value}>{money(item.energy)}</div></div>
              <div style={styles.metric}><div style={styles.muted}>Depreciação registrada</div><div style={styles.value}>{money(item.depreciation)}</div></div>
              <div style={styles.metric}><div style={styles.muted}>Manutenção registrada</div><div style={styles.value}>{money(item.maintenance)}</div></div>
            </div>
            {item.useful_life_hours ? (
              <div style={{ ...styles.muted, marginTop: 9 }}>Vida útil em horas estimada pelo histórico: {number(item.useful_life_hours)} h. A depreciação por hora já pode ser calculada.</div>
            ) : (
              <div style={{ marginTop: 10, padding: 11, borderRadius: 9, background: '#302440', color: '#e8d5ff', fontSize: 12, display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                <AlertCircle size={15} />
                {item.logCount === 0
                  ? 'Aguardando os primeiros registros de produção. Após 30 dias de histórico, o sistema estimará as horas de vida útil usando sua média real de funcionamento.'
                  : 'Histórico iniciado há ' + number(item.daysTracked) + ' dia(s). A estimativa automática da vida útil será liberada após 30 dias de registros.'}
              </div>
            )}
          </div>
        ))
      )}

      <div style={{ marginTop: 18, fontWeight: 800, fontSize: 14 }}>Últimos registros de utilização</div>
      {recentLogs.length === 0 ? (
        <div style={{ ...styles.muted, marginTop: 8 }}>Nenhuma produção foi registrada para os equipamentos desde a ativação deste acompanhamento. Os lançamentos antigos não serão inventados nem retroativamente estimados.</div>
      ) : (
        <div style={styles.tableWrap}>
          <table style={styles.table}>
            <thead><tr><th style={styles.th}>DATA</th><th style={styles.th}>QUANTIDADE</th><th style={styles.th}>TEMPO</th><th style={styles.th}>ENERGIA</th><th style={styles.th}>DEPRECIAÇÃO</th></tr></thead>
            <tbody>{recentLogs.map(log => (
              <tr key={log.id}>
                <td style={styles.td}>{new Date(log.created_at).toLocaleString('pt-BR')}</td>
                <td style={styles.td}>{number(log.quantity_delta)}</td>
                <td style={styles.td}>{number(log.runtime_minutes)} min</td>
                <td style={styles.td}>{money(log.energy_cost)}</td>
                <td style={styles.td}>{money(log.depreciation_cost)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}
