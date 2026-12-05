import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';
import {
  BookOpen, Plus, RefreshCw, Save, Trash2, Package,
  AlertCircle, CheckCircle2
} from 'lucide-react';

export default function Recipes({ notify }) {
  const [products, setProducts] = useState([]);
  const [variants, setVariants] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [recipes, setRecipes] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState('');
  const [selectedVariant, setSelectedVariant] = useState('');
  const [selectedMaterial, setSelectedMaterial] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState({});
  const [error, setError] = useState('');

  const message = (text, type = 'success') => {
    if (typeof notify === 'function') notify(text, type);
    else if (type === 'error') window.alert(text);
  };

  const loadData = async () => {
    setLoading(true);
    setError('');
    const [productsResult, variantsResult, materialsResult, recipesResult] = await Promise.all([
      supabase.from('products').select('id, name, code, production_type').order('name'),
      supabase.from('product_variants').select('*').order('sku'),
      supabase.from('raw_materials').select('id, name, unit, stock_quantity, is_active').eq('is_active', true).order('name'),
      supabase.from('product_bom_items').select('*')
    ]);
    const failed = [productsResult.error, variantsResult.error, materialsResult.error, recipesResult.error].find(Boolean);
    if (failed) {
      setError(failed.message || 'Não foi possível carregar as receitas.');
      setLoading(false);
      return;
    }
    const productRows = productsResult.data || [];
    const variantRows = variantsResult.data || [];
    setProducts(productRows);
    setVariants(variantRows);
    setMaterials(materialsResult.data || []);
    setRecipes(recipesResult.data || []);
    if (!selectedProduct && productRows.length) {
      setSelectedProduct(productRows[0].id);
      const firstVariant = variantRows.find(v => v.product_id === productRows[0].id);
      if (firstVariant) setSelectedVariant(firstVariant.id);
    } else if (selectedProduct) {
      const currentVariant = variantRows.find(v => v.id === selectedVariant && v.product_id === selectedProduct);
      if (!currentVariant) {
        const firstVariant = variantRows.find(v => v.product_id === selectedProduct);
        setSelectedVariant(firstVariant?.id || '');
      }
    }
    setLoading(false);
  };

  useEffect(() => { loadData(); }, []);

  const productVariants = useMemo(() => variants.filter(v => v.product_id === selectedProduct), [variants, selectedProduct]);
  const currentVariant = variants.find(v => v.id === selectedVariant);
  const currentRecipe = recipes.filter(r => r.variant_id === selectedVariant);
  const materialById = useMemo(() => {
    const map = {};
    materials.forEach(m => { map[m.id] = m; });
    return map;
  }, [materials]);
  const availableMaterials = materials.filter(m => !currentRecipe.some(r => r.raw_material_id === m.id));

  const variantLabel = variant => {
    if (!variant) return '';
    return [variant.sku, variant.size, variant.finish, variant.style].filter(Boolean).join(' • ') || 'Variação sem descrição';
  };

  const handleProductChange = productId => {
    setSelectedProduct(productId);
    const first = variants.find(v => v.product_id === productId);
    setSelectedVariant(first?.id || '');
    setSelectedMaterial('');
    setEditing({});
  };

  const saveRecipeItem = async () => {
    if (!selectedVariant) return message('Selecione uma variação do produto.', 'error');
    if (!selectedMaterial) return message('Selecione uma matéria-prima.', 'error');
    const amount = Number(String(quantity).replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) return message('Informe uma quantidade maior que zero.', 'error');
    setSaving(true);
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData?.user) {
      setSaving(false);
      return message('Não foi possível identificar o usuário conectado.', 'error');
    }
    const { error: saveError } = await supabase.from('product_bom_items').insert({
      user_id: authData.user.id, variant_id: selectedVariant,
      raw_material_id: selectedMaterial, quantity_required: amount
    });
    setSaving(false);
    if (saveError) return message(saveError.message || 'Erro ao salvar a receita.', 'error');
    setSelectedMaterial('');
    setQuantity('1');
    await loadData();
    message('Matéria-prima adicionada à receita.');
  };

  const updateRecipeQuantity = async recipeId => {
    const amount = Number(String(editing[recipeId] ?? '').replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) return message('A quantidade precisa ser maior que zero.', 'error');
    setSaving(true);
    const { error: updateError } = await supabase.from('product_bom_items').update({ quantity_required: amount }).eq('id', recipeId);
    setSaving(false);
    if (updateError) return message(updateError.message || 'Erro ao atualizar a receita.', 'error');
    setEditing(prev => { const next = { ...prev }; delete next[recipeId]; return next; });
    await loadData();
    message('Quantidade atualizada.');
  };

  const removeRecipeItem = async recipeId => {
    if (!window.confirm('Deseja remover esta matéria-prima da receita?')) return;
    setSaving(true);
    const { error: deleteError } = await supabase.from('product_bom_items').delete().eq('id', recipeId);
    setSaving(false);
    if (deleteError) return message(deleteError.message || 'Erro ao remover a matéria-prima.', 'error');
    await loadData();
    message('Matéria-prima removida da receita.');
  };

  // Cores fixas e de alto contraste, independentes do tema global.
  const styles = {
    page: { display: 'flex', flexDirection: 'column', gap: 20, color: '#202033' },
    header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
    title: { margin: 0, fontSize: 24, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 10, color: '#202033' },
    muted: { color: '#626276', fontSize: 13 },
    panel: { background: '#fff', color: '#202033', border: '1px solid #dedee8', borderRadius: 12, padding: 18, boxShadow: '0 2px 8px rgba(25,20,50,.04)' },
    field: { display: 'flex', flexDirection: 'column', gap: 7, minWidth: 0 },
    label: { fontSize: 13, fontWeight: 600, color: '#333348' },
    input: { width: '100%', minHeight: 42, border: '1px solid #c9c9d6', borderRadius: 8, padding: '8px 11px', background: '#fff', color: '#202033', boxSizing: 'border-box', outlineColor: '#7655d9' },
    button: { minHeight: 40, border: 0, borderRadius: 8, padding: '9px 14px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer', fontWeight: 600 },
    primary: { background: '#6d4aff', color: '#fff' },
    secondary: { background: '#eeeef5', color: '#303044', border: '1px solid #d8d8e3' },
    danger: { background: '#fff0f0', color: '#a51f2b', border: '1px solid #f1caca' },
    row: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
    grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 },
    tableWrap: { overflowX: 'auto' },
    table: { width: '100%', borderCollapse: 'collapse', minWidth: 520, color: '#202033', background: '#fff' },
    th: { textAlign: 'left', fontSize: 12, color: '#55556b', padding: '11px 9px', borderBottom: '1px solid #dedee8', background: '#f6f6fa' },
    td: { padding: '12px 9px', borderBottom: '1px solid #e7e7ee', verticalAlign: 'middle', color: '#303044' },
    alert: { padding: 13, borderRadius: 9, background: '#fff7df', border: '1px solid #f0dfa9', color: '#684800', display: 'flex', alignItems: 'center', gap: 9, fontSize: 13 }
  };

  return (
    <div style={styles.page}>
      <div style={styles.header}>
        <div>
          <h1 style={styles.title}><BookOpen size={25} /> Receitas de produção</h1>
          <div style={styles.muted}>Defina os materiais necessários para produzir cada variação.</div>
        </div>
        <button style={{ ...styles.button, ...styles.secondary }} onClick={loadData} disabled={loading}>
          <RefreshCw size={16} /> Atualizar
        </button>
      </div>

      {error && <div style={styles.alert}><AlertCircle size={18} /> {error}</div>}

      <section style={styles.panel}>
        <div style={{ ...styles.grid, marginBottom: 16 }}>
          <div style={styles.field}>
            <label style={styles.label}>Produto</label>
            <select style={styles.input} value={selectedProduct} onChange={e => handleProductChange(e.target.value)} disabled={loading}>
              <option value="">Selecione um produto</option>
              {products.map(p => <option key={p.id} value={p.id}>{p.code ? `${p.code} - ` : ''}{p.name}</option>)}
            </select>
          </div>
          <div style={styles.field}>
            <label style={styles.label}>Variação / acabamento</label>
            <select style={styles.input} value={selectedVariant} onChange={e => { setSelectedVariant(e.target.value); setEditing({}); }} disabled={!productVariants.length}>
              <option value="">Selecione uma variação</option>
              {productVariants.map(v => <option key={v.id} value={v.id}>{variantLabel(v)}</option>)}
            </select>
          </div>
        </div>

        {!loading && selectedProduct && !productVariants.length && (
          <div style={styles.alert}><AlertCircle size={18} /> Este produto ainda não possui variações cadastradas.</div>
        )}

        {currentVariant && (
          <div style={{ ...styles.row, padding: '12px 14px', background: '#f1effb', border: '1px solid #ded7f8', color: '#29233f', borderRadius: 9 }}>
            <div>
              <div style={{ fontWeight: 700, color: '#29233f' }}>{products.find(p => p.id === selectedProduct)?.name}</div>
              <div style={{ ...styles.muted, color: '#5c5672' }}>{variantLabel(currentVariant)}</div>
            </div>
            <span style={{ fontSize: 12, color: '#176b43', display: 'flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
              <CheckCircle2 size={15} /> Receita por 1 unidade
            </span>
          </div>
        )}
      </section>

      {selectedVariant && (
        <>
          <section style={styles.panel}>
            <h2 style={{ margin: '0 0 14px', fontSize: 17, color: '#202033' }}>Adicionar matéria-prima</h2>
            {!materials.length ? (
              <div style={styles.alert}><AlertCircle size={18} /> Nenhuma matéria-prima ativa cadastrada. Cadastre os materiais no módulo Matérias-primas.</div>
            ) : (
              <div style={{ ...styles.grid, alignItems: 'end' }}>
                <div style={{ ...styles.field, gridColumn: 'span 2' }}>
                  <label style={styles.label}>Matéria-prima</label>
                  <select style={styles.input} value={selectedMaterial} onChange={e => setSelectedMaterial(e.target.value)}>
                    <option value="">Selecione um material</option>
                    {availableMaterials.map(m => <option key={m.id} value={m.id}>{m.name} ({m.unit || 'unidade'})</option>)}
                  </select>
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Quantidade por quadro</label>
                  <input style={styles.input} type="number" min="0.0001" step="any" value={quantity} onChange={e => setQuantity(e.target.value)} placeholder="Ex.: 1" />
                </div>
                <button style={{ ...styles.button, ...styles.primary }} onClick={saveRecipeItem} disabled={saving || !selectedMaterial}>
                  <Plus size={17} /> Adicionar
                </button>
              </div>
            )}
            {materials.length > 0 && availableMaterials.length === 0 && (
              <div style={{ ...styles.muted, marginTop: 10 }}>Todas as matérias-primas ativas já estão nesta receita.</div>
            )}
          </section>

          <section style={styles.panel}>
            <div style={{ ...styles.row, marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 17, color: '#202033' }}>Materiais desta receita</h2>
              <span style={styles.muted}>{currentRecipe.length} material(is)</span>
            </div>
            {loading ? (
              <div style={styles.muted}>Carregando receita...</div>
            ) : currentRecipe.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '30px 12px', color: '#303044' }}>
                <Package size={32} color="#77778b" />
                <div style={{ fontWeight: 600, marginTop: 8, color: '#29293d' }}>Receita ainda não cadastrada</div>
                <div style={styles.muted}>Adicione acima os materiais usados para produzir esta variação.</div>
              </div>
            ) : (
              <div style={styles.tableWrap}>
                <table style={styles.table}>
                  <thead><tr>
                    <th style={styles.th}>Matéria-prima</th>
                    <th style={styles.th}>Quantidade por unidade</th>
                    <th style={styles.th}>Unidade</th>
                    <th style={{ ...styles.th, textAlign: 'right' }}>Ações</th>
                  </tr></thead>
                  <tbody>
                    {currentRecipe.map(item => {
                      const material = materialById[item.raw_material_id];
                      const isEditing = Object.prototype.hasOwnProperty.call(editing, item.id);
                      return (
                        <tr key={item.id}>
                          <td style={styles.td}>
                            <div style={{ fontWeight: 600, color: '#303044' }}>{material?.name || 'Material não encontrado'}</div>
                            {material && Number(material.stock_quantity) < 0 && <div style={{ color: '#b42332', fontSize: 12 }}>Estoque negativo</div>}
                          </td>
                          <td style={styles.td}>
                            {isEditing ? (
                              <input style={{ ...styles.input, maxWidth: 150 }} type="number" min="0.0001" step="any" value={editing[item.id]} onChange={e => setEditing(prev => ({ ...prev, [item.id]: e.target.value }))} />
                            ) : item.quantity_required}
                          </td>
                          <td style={styles.td}>{material?.unit || '—'}</td>
                          <td style={{ ...styles.td, textAlign: 'right', whiteSpace: 'nowrap' }}>
                            {isEditing ? (
                              <>
                                <button style={{ ...styles.button, ...styles.primary, minHeight: 34, padding: '6px 9px' }} onClick={() => updateRecipeQuantity(item.id)} disabled={saving} title="Salvar quantidade"><Save size={15} /></button>
                                <button style={{ ...styles.button, ...styles.secondary, minHeight: 34, padding: '6px 9px', marginLeft: 5 }} onClick={() => setEditing(prev => { const next = { ...prev }; delete next[item.id]; return next; })} title="Cancelar edição">Cancelar</button>
                              </>
                            ) : (
                              <>
                                <button style={{ ...styles.button, ...styles.secondary, minHeight: 34, padding: '6px 9px' }} onClick={() => setEditing(prev => ({ ...prev, [item.id]: String(item.quantity_required) }))}>Editar</button>
                                <button style={{ ...styles.button, ...styles.danger, minHeight: 34, padding: '6px 9px', marginLeft: 5 }} onClick={() => removeRecipeItem(item.id)} disabled={saving} title="Remover da receita"><Trash2 size={15} /></button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
