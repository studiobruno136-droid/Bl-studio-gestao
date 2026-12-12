```jsx
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';

export default function Reports() {
  const [period, setPeriod] = useState('month');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sales, setSales] = useState([]);

  const loadReports = async () => {
    setLoading(true);
    setError('');

    try {
      const now = new Date();
      let start = new Date(now);

      if (period === 'today') {
        start.setHours(0, 0, 0, 0);
      } else if (period === '7days') {
        start.setDate(now.getDate() - 6);
        start.setHours(0, 0, 0, 0);
      } else if (period === 'month') {
        start = new Date(now.getFullYear(), now.getMonth(), 1);
      } else if (period === 'previous') {
        start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      }

      const end = period === 'previous'
        ? new Date(now.getFullYear(), now.getMonth(), 1)
        : now;

      const { data, error: queryError } = await supabase
        .from('sales')
        .select('id,total_amount,status,created_at')
        .eq('status', 'completed')
        .gte('created_at', start.toISOString())
        .lt('created_at', end.toISOString())
        .order('created_at', { ascending: false });

      if (queryError) throw queryError;

      setSales(data || []);
    } catch (err) {
      setError(err.message || 'Não foi possível carregar os relatórios.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, [period]);

  const total = sales.reduce(
    (sum, sale) => sum + Number(sale.total_amount || 0),
    0
  );

  const average = sales.length ? total / sales.length : 0;

  const money = value =>
    Number(value || 0).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL'
    });

  const cardStyle = {
    background: '#1a1424',
    border: '1px solid #352747',
    borderRadius: 12,
    padding: 18
  };

  return (
    <div style={{ color: '#f4eaff', padding: 20 }}>
      <h2>Relatórios</h2>
      <p style={{ color: '#b5a5c8' }}>
        Indicadores de vendas, produção, estoque e resultados.
      </p>

      <div style={{ margin: '20px 0' }}>
        <label>Período: </label>
        <select
          value={period}
          onChange={e => setPeriod(e.target.value)}
          style={{
            background: '#110d19',
            color: '#f4eaff',
            border: '1px solid #49365f',
            borderRadius: 8,
            padding: 10
          }}
        >
          <option value="today">Hoje</option>
          <option value="7days">Últimos 7 dias</option>
          <option value="month">Mês atual</option>
          <option value="previous">Mês anterior</option>
        </select>
      </div>

      {loading ? (
        <p>Carregando relatórios...</p>
      ) : error ? (
        <p style={{ color: '#f87171' }}>{error}</p>
      ) : (
        <>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 14
          }}>
            <div style={cardStyle}>
              <small style={{ color: '#b5a5c8' }}>Faturamento</small>
              <h2>{money(total)}</h2>
            </div>

            <div style={cardStyle}>
              <small style={{ color: '#b5a5c8' }}>Vendas concluídas</small>
              <h2>{sales.length}</h2>
            </div>

            <div style={cardStyle}>
              <small style={{ color: '#b5a5c8' }}>Ticket médio</small>
              <h2>{money(average)}</h2>
            </div>
          </div>

          <h3 style={{ marginTop: 28 }}>Vendas recentes</h3>

          <div style={{ ...cardStyle, overflowX: 'auto' }}>
            {sales.length === 0 ? (
              <p style={{ color: '#b5a5c8' }}>
                Nenhuma venda concluída neste período.
              </p>
            ) : (
              <table style={{
                width: '100%',
                borderCollapse: 'collapse',
                textAlign: 'left'
              }}>
                <thead>
                  <tr>
                    <th style={{ padding: 10 }}>Data</th>
                    <th style={{ padding: 10 }}>Venda</th>
                    <th style={{ padding: 10 }}>Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {sales.map(sale => (
                    <tr key={sale.id}>
                      <td style={{ padding: 10 }}>
                        {new Date(sale.created_at).toLocaleDateString('pt-BR')}
                      </td>
                      <td style={{ padding: 10 }}>
                        {sale.id.slice(0, 8)}
                      </td>
                      <td style={{ padding: 10 }}>
                        {money(sale.total_amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}
```
