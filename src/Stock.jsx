import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine,
  Boxes, History, Package, RefreshCw, Search, X, CheckCircle2
} from 'lucide-react';
import { supabase } from './supabase';
import './Stock.css';

const money = (value) => Number(value || 0).toLocaleString('pt-BR', {
  style: 'currency', currency: 'BRL'
});
const quantity = (value) => Number(value || 0).toLocaleString('pt-BR', {
  maximumFractionDigits: 3
});

const MOVEMENT_LABELS = {
  entry: 'Entrada',
  production: 'Entrada de produção',
  sale: 'Venda',
  return: 'Devolução',
  consignment_out: 'Envio para consignação',
  consignment_return: 'Retorno de consignação',
  withdrawal: 'Retirada',
  loss: 'Perda',
  adjustment: 'Ajuste'
};

const IN_TYPES = ['entry', 'production', 'return', 'consignment_return'];
const OUT_TYPES = ['sale', 'consignment_out', 'withdrawal', 'loss'];

function productLabel(product) {
  return product?.name || 'Produto sem nome';
}

function variantLabel(variant) {
  return [
    variant.finish,
    variant.size,
    variant.style
  ].filter(Boolean).join(' · ') || 'Variação padrão';
}

export default function Stock({ notify = () => {} }) {
  const [variants, setVariants] = useState([]);
  const [products, setProducts] = useState([]);
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [activeTab, setActiveTab] = useState('stock');
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [movement, setMovement] = useState({
    movement_type: 'entry',
    quantity: '',
    description: ''
  });
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);

    const [variantResult, productResult, movementResult] = await Promise.all([
      supabase.from('product_variants')
        .select('id, user_id, product_id, sku, barcode, size, finish, style, stock_quantity, minimum_stock, unit_cost, retail_price, wholesale_price')
        .order('created_at', { ascending: false }),
      supabase.from('products')
        .select('id, name, code, stock_control_enabled'),
      supabase.from('stock_movements')
        .select('id, user_id, variant_id, movement_type, quantity, description, created_at')
        .order('created_at', { ascending: false })
        .limit(100)
    ]);

    if (variantResult.error) {
      notify('Não foi possível carregar o estoque: ' + variantResult.error.message);
      setVariants([]);
    } else {
      setVariants(variantResult.data || []);
    }

    if (productResult.error) {
      notify('Não foi possível carregar os nomes dos produtos: ' + productResult.error.message);
      setProducts([]);
    } else {
      setProducts(productResult.data || []);
    }

    if (movementResult.error) {
      notify('Não foi possível carregar o histórico: ' + movementResult.error.message);
      setMovements([]);
    } else {
      setMovements(movementResult.data || []);
    }

    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const productById = useMemo(
    () => Object.fromEntries(products.map(product => [product.id, product])),
    [products]
  );

  const variantById = useMemo(
    () => Object.fromEntries(variants.map(variant => [variant.id, variant])),
    [variants]
  );

  const enrichedMovements = useMemo(() => movements.map(item => ({
    ...item,
    variant: variantById[item.variant_id],
    product: productById[variantById[item.variant_id]?.product_id]
  })), [movements, variantById, productById]);

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR');

    return variants.filter(variant => {
      const product = productById[variant.product_id];
      if (product?.stock_control_enabled === false) return false;
      const text = [
        product?.name,
        product?.code,
        variant.sku,
        variant.barcode,
        variant.finish,
        variant.size,
        variant.style
      ].filter(Boolean).join(' ').toLocaleLowerCase('pt-BR');

      const stock = Number(variant.stock_quantity || 0);
      const minimum = Number(variant.minimum_stock || 0);

      const matchesSearch = !term || text.includes(term);
      const matchesFilter =
        filter === 'all' ||
        (filter === 'negative' && stock < 0) ||
        (filter === 'low' && stock > 0 && stock <= minimum) ||
        (filter === 'zero' && stock === 0) ||
        (filter === 'available' && stock > minimum);

      return matchesSearch && matchesFilter;
    });
  }, [variants, productById, search, filter]);

  const stockVariants = variants.filter(item => productById[item.product_id]?.stock_control_enabled !== false);
  const totalUnits = stockVariants.reduce(
    (total, item) => total + Number(item.stock_quantity || 0), 0
  );
  const negativeCount = stockVariants.filter(item =>
    Number(item.stock_quantity || 0) < 0
  ).length;
  const lowCount = stockVariants.filter(item =>
    Number(item.stock_quantity || 0) > 0 &&
    Number(item.stock_quantity || 0) <= Number(item.minimum_stock || 0)
  ).length;
  const zeroCount = stockVariants.filter(item =>
    Number(item.stock_quantity || 0) === 0
  ).length;

  const openMovement = (variant) => {
    setSelectedVariant(variant);
    setMovement({
      movement_type: 'entry',
      quantity: '',
      description: ''
    });
  };

  const saveMovement = async (event) => {
    event.preventDefault();

    if (!selectedVariant) return;

    const amount = Number(movement.quantity);
    if (!Number.isFinite(amount) || amount === 0) {
      notify('Informe uma quantidade válida, diferente de zero.');
      return;
    }

    const type = movement.movement_type;
    if (IN_TYPES.includes(type) && amount < 0) {
      notify('Para entradas, informe uma quantidade positiva.');
      return;
    }
    if (OUT_TYPES.includes(type) && amount < 0) {
      notify('Para saídas, informe uma quantidade positiva. O sistema descontará do saldo.');
      return;
    }
    if (type === 'adjustment' && amount === 0) {
      notify('O ajuste não pode ser zero. Use positivo para acrescentar ou negativo para retirar.');
      return;
    }

    setBusy(true);

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData?.user) {
      setBusy(false);
      notify('Não foi possível identificar sua sessão. Entre novamente.');
      return;
    }

    const payload = {
      user_id: userData.user.id,
      variant_id: selectedVariant.id,
      movement_type: type,
      quantity: amount,
      description: movement.description.trim() || null
    };

    const { error } = await supabase.from('stock_movements').insert(payload);
    setBusy(false);

    if (error) {
      notify('Movimentação não realizada: ' + error.message);
      return;
    }

    setSelectedVariant(null);
    notify('Movimentação registrada! O saldo foi atualizado.');
    await load();
  };

  const movementProductName = (item) => {
    const variant = item.variant || variantById[item.variant_id];
    const product = item.product || productById[variant?.product_id];
    return productLabel(product);
  };

  return <>
    <div className="welcome-row">
      <div>
        <div className="eyebrow">CONTROLE DE PRODUTOS ACABADOS</div>
        <h1>Estoque</h1>
        <p>Consulte os saldos por produto e acabamento e registre movimentações.</p>
      </div>
      <button className="secondary-button" onClick={load} disabled={loading}>
        <RefreshCw size={16}/> Atualizar
      </button>
    </div>

    <div className="mini-stats">
      <div><span>Variações com controle de estoque</span><b>{stockVariants.length}</b></div>
      <div><span>Unidades em estoque</span><b>{quantity(totalUnits)}</b></div>
      <div>
        <span>Estoque negativo</span>
        <b style={negativeCount ? { color: '#dc2626' } : {}}>{negativeCount}</b>
      </div>
      <div><span>Estoque baixo</span><b className={lowCount ? 'warning-text' : ''}>{lowCount}</b></div>
      <div><span>Sem estoque</span><b className={zeroCount ? 'warning-text' : ''}>{zeroCount}</b></div>
    </div>

    {negativeCount > 0 && (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '12px 16px',
        marginBottom: 16,
        border: '1px solid #fecaca',
        borderRadius: 10,
        background: '#fef2f2',
        color: '#991b1b'
      }}>
        <AlertTriangle size={19} />
        <span>
          <b>Atenção:</b> {negativeCount === 1
            ? 'existe 1 variação com estoque negativo.'
            : `existem ${negativeCount} variações com estoque negativo.`}
          {' '}Confira esses saldos e faça os ajustes necessários.
        </span>
        <button
          type="button"
          onClick={() => setFilter('negative')}
          style={{
            marginLeft: 'auto',
            border: '1px solid #fca5a5',
            borderRadius: 7,
            padding: '6px 10px',
            background: '#fff',
            color: '#991b1b',
            cursor: 'pointer',
            fontWeight: 600,
            whiteSpace: 'nowrap'
          }}
        >
          Ver negativos
        </button>
      </div>
    )}

    <div className="panel table-panel stock-control-panel">
      <div className="table-toolbar">
        <div>
          <h3>Controle de estoque</h3>
          <p>Cada acabamento e tamanho possui seu próprio saldo.</p>
        </div>
        <div className="search-box">
          <Search size={16}/>
          <input
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Buscar produto, código ou acabamento..."
          />
        </div>
      </div>

      <div style={{display:'flex', gap:8, flexWrap:'wrap', padding:'0 18px 16px'}}>
        {[
          ['all', 'Todos'],
          ['available', 'Disponíveis'],
          ['low', 'Estoque baixo'],
          ['zero', 'Zerados'],
          ['negative', `Negativos (${negativeCount})`]
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={filter === value ? 'primary-button' : 'secondary-button'}
            onClick={() => setFilter(value)}
          >{label}</button>
        ))}
      </div>

      {loading ? <div className="empty-state">Carregando estoque...</div> :
        filtered.length === 0 ? <div className="empty-state">
          <div className="empty-icon"><Boxes size={26}/></div>
          <b>{search || filter !== 'all' ? 'Nenhum resultado encontrado' : 'Nenhuma variação cadastrada'}</b>
          <p>{search || filter !== 'all'
            ? 'Altere a pesquisa ou o filtro para ver outros produtos.'
            : 'Cadastre produtos e suas variações no módulo Produtos para que apareçam aqui.'}</p>
        </div> :
        <>
        <div className="stock-mobile-list" aria-label="Produtos em estoque">
          {filtered.map(variant => {
            const product = productById[variant.product_id];
            const stock = Number(variant.stock_quantity || 0);
            const negative = stock < 0;
            const zero = stock === 0;
            const low = stock > 0 && stock <= Number(variant.minimum_stock || 0);

            return <article className={`stock-mobile-card ${negative ? 'is-negative' : ''}`} key={variant.id}>
              <div className="stock-mobile-card-heading">
                <div className="stock-mobile-product">
                  <strong>{productLabel(product)}</strong>
                  <span>{variantLabel(variant)}</span>
                </div>
                {negative ? (
                  <span className="stock-mobile-status negative"><AlertTriangle size={13}/> Negativo</span>
                ) : (
                  <span className={`stock-mobile-status ${zero || low ? 'low' : 'ok'}`}>
                    {zero ? 'Zerado' : low ? 'Estoque baixo' : 'Disponível'}
                  </span>
                )}
              </div>
              <div className="stock-mobile-details">
                <div><span>Código / SKU</span><b>{variant.sku || variant.barcode || '—'}</b></div>
                <div><span>Saldo atual</span><b className={negative ? 'negative-value' : ''}>{quantity(stock)}</b></div>
                <div><span>Saldo mínimo</span><b>{quantity(variant.minimum_stock)}</b></div>
              </div>
              <button type="button" className="stock-mobile-action" onClick={() => openMovement(variant)}>
                <ArrowLeftRight size={16}/> Movimentar estoque
              </button>
            </article>;
          })}
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Produto</th>
                <th>Variação</th>
                <th>Código / SKU</th>
                <th>Saldo</th>
                <th>Mínimo</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(variant => {
                const product = productById[variant.product_id];
                const stock = Number(variant.stock_quantity || 0);
                const negative = stock < 0;
                const zero = stock === 0;
                const low = stock > 0 && stock <= Number(variant.minimum_stock || 0);

                return <tr key={variant.id} style={negative ? { background: '#fff7f7' } : {}}>
                  <td>
                    <b>{productLabel(product)}</b>
                    <small>{product?.code || 'Sem código'}</small>
                  </td>
                  <td>{variantLabel(variant)}</td>
                  <td className="numeric">{variant.sku || variant.barcode || '—'}</td>
                  <td className="numeric">
                    <b style={negative ? { color: '#dc2626' } : {}}>
                      {quantity(stock)}
                    </b>
                  </td>
                  <td className="numeric">{quantity(variant.minimum_stock)}</td>
                  <td>
                    {negative ? (
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        borderRadius: 20,
                        padding: '4px 9px',
                        background: '#fee2e2',
                        color: '#b91c1c',
                        fontSize: 12,
                        fontWeight: 700
                      }}>
                        <AlertTriangle size={13}/> Negativo
                      </span>
                    ) : (
                      <span className={`status-pill ${zero || low ? 'low' : 'ok'}`}>
                        {zero ? 'Zerado' : low ? 'Estoque baixo' : 'Disponível'}
                      </span>
                    )}
                  </td>
                  <td>
                    <button className="small-action" onClick={() => openMovement(variant)}>
                      <ArrowLeftRight size={15}/> Movimentar
                    </button>
                  </td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
        </>
      }
    </div>

    <div className="panel table-panel" style={{marginTop:18}}>
      <div className="table-toolbar">
        <div>
          <h3>Movimentações recentes</h3>
          <p>Últimas 100 movimentações registradas.</p>
        </div>
        <button className="secondary-button" onClick={() => setActiveTab(activeTab === 'history' ? 'stock' : 'history')}>
          <History size={16}/> {activeTab === 'history' ? 'Ocultar detalhes' : 'Ver histórico'}
        </button>
      </div>

      {activeTab === 'history' && (
        loading ? <div className="empty-state">Carregando histórico...</div> :
        enrichedMovements.length === 0 ? <div className="empty-state">Nenhuma movimentação registrada ainda.</div> :
        <div className="table-wrap">
          <table>
            <thead><tr><th>Data</th><th>Produto</th><th>Variação</th><th>Tipo</th><th>Quantidade</th><th>Descrição</th></tr></thead>
            <tbody>
              {enrichedMovements.map(item => {
                const isOut = OUT_TYPES.includes(item.movement_type) ||
                  (item.movement_type === 'adjustment' && Number(item.quantity) < 0);
                return <tr key={item.id}>
                  <td>{new Date(item.created_at).toLocaleString('pt-BR')}</td>
                  <td><b>{movementProductName(item)}</b></td>
                  <td>{variantLabel(item.variant || {})}</td>
                  <td>{MOVEMENT_LABELS[item.movement_type] || item.movement_type}</td>
                  <td className="numeric">
                    <span className={isOut ? 'warning-text' : ''}>
                      {isOut ? '−' : '+'}{quantity(Math.abs(Number(item.quantity)))}
                    </span>
                  </td>
                  <td>{item.description || '—'}</td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>

    {selectedVariant && <div className="modal-backdrop" onMouseDown={event => {
      if (event.target === event.currentTarget) setSelectedVariant(null);
    }}>
      <div className="modal">
        <div className="modal-header">
          <h3>Movimentar estoque</h3>
          <button type="button" onClick={() => setSelectedVariant(null)}><X size={19}/></button>
        </div>

        <form onSubmit={saveMovement} className="modal-form">
          <div className="current-stock">
            <span>{productLabel(productById[selectedVariant.product_id])}</span>
            <b>{variantLabel(selectedVariant)}</b>
            <small>Saldo atual: {quantity(selectedVariant.stock_quantity)} unidades</small>
          </div>

          <label>Tipo de movimentação
            <select
              value={movement.movement_type}
              onChange={event => setMovement(old => ({...old, movement_type:event.target.value}))}
            >
              <option value="entry">Entrada</option>
              <option value="sale">Venda</option>
              <option value="return">Devolução</option>
              <option value="consignment_out">Envio para consignação</option>
              <option value="consignment_return">Retorno de consignação</option>
              <option value="withdrawal">Retirada para uso próprio</option>
              <option value="loss">Perda / produto danificado</option>
              <option value="adjustment">Ajuste de estoque</option>
            </select>
          </label>

          <label>Quantidade
            <input
              type="number"
              step="0.001"
              required
              value={movement.quantity}
              onChange={event => setMovement(old => ({...old, quantity:event.target.value}))}
              placeholder={movement.movement_type === 'adjustment'
                ? 'Positivo para acrescentar; negativo para retirar'
                : 'Informe a quantidade positiva'}
            />
          </label>

          <label>Motivo / observação
            <textarea
              rows="2"
              value={movement.description}
              onChange={event => setMovement(old => ({...old, description:event.target.value}))}
              placeholder={movement.movement_type === 'loss'
                ? 'Ex.: quadro danificado durante a produção'
                : movement.movement_type === 'withdrawal'
                  ? 'Ex.: uso em exposição'
                  : 'Observação opcional'}
            />
          </label>

          <div className="form-hint">
            {OUT_TYPES.includes(movement.movement_type)
              ? 'Essa movimentação descontará a quantidade informada do estoque. Se a retirada for maior que o saldo, o estoque ficará negativo.'
              : movement.movement_type === 'adjustment'
                ? 'No ajuste, use um número positivo para aumentar o saldo ou negativo para diminuir. O saldo poderá ficar negativo.'
                : 'Essa movimentação acrescentará a quantidade informada ao estoque.'}
          </div>

          <div className="modal-actions">
            <button type="button" className="secondary-button" onClick={() => setSelectedVariant(null)}>Cancelar</button>
            <button className="primary-button" disabled={busy}>
              {busy ? 'Registrando...' : 'Registrar movimentação'}
            </button>
          </div>
        </form>
      </div>
    </div>}
  </>;
}
