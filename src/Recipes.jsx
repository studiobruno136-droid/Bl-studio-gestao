import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';
import {
  BookOpen, Plus, RefreshCw, Save, Trash2, Package,
  AlertCircle, CheckCircle2, TrendingUp, Calculator
} from 'lucide-react';

export default function Recipes({ notify }) {
  const [products, setProducts] = useState([]);
  const [variants, setVariants] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [recipes, setRecipes] = useState([]);
  const [costItems, setCostItems] = useState([]);
  const [hourlyLaborRate, setHourlyLaborRate] = useState(15);
  const [laborEditing, setLaborEditing] = useState({});
  const [selectedProduct, setSelectedProduct] = useState('');
  const [selectedVariant, setSelectedVariant] = useState('');
  const [selectedMaterial, setSelectedMaterial] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [marginInput, setMarginInput] = useState('30');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState({});
  const [error, setError] = useState('');

  const message = (text, type = 'success') => {
    if (typeof notify === 'function') notify(text, type);
    else if (type === 'error') window.alert(text);
  };

  const money = value => Number(value || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });

 
const loadData = async () => {
  try {
    setLoading(true);
    setError('');

    const [
      productsRes,
      variantsRes,
      materialsRes,
      recipesRes,
      settingsRes,
      costItemsRes,
      equipmentRes,
      equipmentLinksRes,
      calculationsRes
    ] = await Promise.all([
      supabase.from('products').select('id, name, code, production_type').order('name'),
      supabase.from('product_variants').select('*'),
      supabase.from('raw_materials').select('*').eq('is_active', true),
      supabase.from('product_bom_items').select('*'),
      supabase.from('itp_settings').select('hourly_labor_rate').maybeSingle(),
      supabase.from('itp_cost_items').select('*').neq('cost_type', 'labor'),
      supabase.from('itp_equipment').select('*').eq('is_active', true).eq('include_in_itp', true),
      supabase.from('itp_equipment_items').select('*'),
      supabase.from('itp_variant_cost_calculation').select('*')
    ]);

    const results = [
      productsRes, variantsRes, materialsRes, recipesRes,
      settingsRes, costItemsRes, equipmentRes,
      equipmentLinksRes, calculationsRes
    ];

    const failed = results.find(result => result.error);
    if (failed) throw failed.error;

    setProducts(productsRes.data || []);
    setVariants(variantsRes.data || []);
    setMaterials(materialsRes.data || []);
    setRecipes(recipesRes.data || []);
    setHourlyLaborRate(Number(settingsRes.data?.hourly_labor_rate || 15));
    setCostItems(costItemsRes.data || []);
    setEquipment(equipmentRes.data || []);
    setEquipmentLinks(equipmentLinksRes.data || []);
    setCalculations(calculationsRes.data || []);

  } catch (err) {
    console.error('Erro ao carregar dados do ITP:', err);
    setError(err.message || 'Não foi possível carregar os dados do ITP.');
  } finally {
    setLoading(false);
  }
};


    const failed = [
      productsResult.error,
      variantsResult.error,
      materialsResult.error,
      recipesResult.error,
      costItemsResult.error,
      settingsResult.error
    ].find(Boolean);

    if (failed) {
      setError(failed.message || 'Não foi possível carregar os dados.');
      setLoading(false);
      return;
    }

    const productRows = productsResult.data || [];
    const variantRows = variantsResult.data || [];

    setProducts(productRows);
    setVariants(variantRows);
    setMaterials(materialsResult.data || []);
    setRecipes(recipesResult.data || []);
    setCostItems(costItemsResult.data || []);
    setHourlyLaborRate(Number(settingsResult.data?.hourly_labor_rate ?? 15));

    if (!selectedProduct && productRows.length) {
      setSelectedProduct(productRows[0].id);

      const firstVariant = variantRows.find(
        v => v.product_id === productRows[0].id
      );

      if (firstVariant) setSelectedVariant(firstVariant.id);
    } else if (selectedProduct) {
      const currentVariant = variantRows.find(
        v => v.id === selectedVariant &&
        v.product_id === selectedProduct
      );

      if (!currentVariant) {
        const firstVariant = variantRows.find(
          v => v.product_id === selectedProduct
        );

        setSelectedVariant(firstVariant?.id || '');
      }
    }

    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const productVariants = useMemo(
    () => variants.filter(v => v.product_id === selectedProduct),
    [variants, selectedProduct]
  );

  const currentVariant = variants.find(
    v => v.id === selectedVariant
  );

  const currentRecipe = recipes.filter(
    r => r.variant_id === selectedVariant
  );

  const materialById = useMemo(() => {
    const map = {};

    materials.forEach(m => {
      map[m.id] = m;
    });

    return map;
  }, [materials]);

  const availableMaterials = materials.filter(
    m => !currentRecipe.some(r => r.raw_material_id === m.id)
  );

  const variantLabel = variant => {
    if (!variant) return '';

    return [
      variant.sku,
      variant.size,
      variant.finish,
      variant.style
    ].filter(Boolean).join(' • ') || 'Variação sem descrição';
  };

  const getMaterialUnitCost = material => {
    if (!material) return null;

    const price = Number(material.package_price);
    const amount = Number(material.package_quantity);

    if (
      !Number.isFinite(price) ||
      !Number.isFinite(amount) ||
      price < 0 ||
      amount <= 0
    ) {
      return null;
    }

    return price / amount;
  };

  const costCalculation = useMemo(() => {
    let total = 0;
    let incomplete = false;

    currentRecipe.forEach(item => {
      const material = materialById[item.raw_material_id];
      const unitCost = getMaterialUnitCost(material);

      if (unitCost === null) {
        incomplete = true;
        return;
      }

      total += Number(item.quantity_required || 0) * unitCost;
    });

    return {
      total,
      incomplete,
      count: currentRecipe.length
    };
  }, [currentRecipe, materialById]);

  const currentProfileId = currentVariant?.itp_profile_id || '';
  const currentLaborItems = costItems.filter(
    item => item.itp_profile_id === currentProfileId
  );

  const laborCost = currentLaborItems.reduce((total, item) => {
    const minutes = Number(item.duration_minutes || 0);
    const rate = Number(item.hourly_rate ?? hourlyLaborRate ?? 0);

    if (item.calculation_method === 'per_hour') {
      return total + (minutes / 60) * rate;
    }

    return total + Number(item.quantity || 0) * Number(item.unit_cost || 0);
  }, 0);

  const currentCost = costCalculation.total + laborCost;

  const frozenCost = currentVariant?.itp_unit_cost != null
    ? Number(currentVariant.itp_unit_cost)
    : null;

  const minimumMargin = Number(marginInput.replace(',', '.'));

  const currentPrice = Number(currentVariant?.retail_price || 0);

  const currentMargin = currentPrice > 0
    ? ((currentPrice - currentCost) / currentPrice) * 100
    : null;

  const suggestedPrice =
    Number.isFinite(minimumMargin) &&
    minimumMargin >= 0 &&
    minimumMargin < 100
      ? currentCost / (1 - minimumMargin / 100)
      : null;

  const costIncreased =
    frozenCost !== null &&
    currentCost > frozenCost + 0.000001;

  useEffect(() => {
    if (currentVariant) {
      setMarginInput(
        currentVariant.itp_min_margin != null
          ? String(currentVariant.itp_min_margin)
          : '30'
      );
    }
  }, [selectedVariant, currentVariant?.itp_min_margin]);

  const handleProductChange = productId => {
    setSelectedProduct(productId);

    const first = variants.find(
      v => v.product_id === productId
    );

    setSelectedVariant(first?.id || '');
    setSelectedMaterial('');
    setEditing({});
  };

  const saveRecipeItem = async () => {
    if (!selectedVariant) {
      return message('Selecione uma variação do produto.', 'error');
    }

    if (!selectedMaterial) {
      return message('Selecione uma matéria-prima.', 'error');
    }

    const amount = Number(String(quantity).replace(',', '.'));

    if (!Number.isFinite(amount) || amount <= 0) {
      return message('Informe uma quantidade maior que zero.', 'error');
    }

    setSaving(true);

    const { data: authData, error: authError } =
      await supabase.auth.getUser();

    if (authError || !authData?.user) {
      setSaving(false);
      return message('Não foi possível identificar o usuário.', 'error');
    }

    const { error: saveError } = await supabase
      .from('product_bom_items')
      .insert({
        user_id: authData.user.id,
        variant_id: selectedVariant,
        raw_material_id: selectedMaterial,
        quantity_required: amount
      });

    setSaving(false);

    if (saveError) {
      return message(saveError.message, 'error');
    }

    setSelectedMaterial('');
    setQuantity('1');

    await loadData();

    message('Matéria-prima adicionada à receita.');
  };

  const updateRecipeQuantity = async recipeId => {
    const amount = Number(
      String(editing[recipeId] ?? '').replace(',', '.')
    );

    if (!Number.isFinite(amount) || amount <= 0) {
      return message('A quantidade precisa ser maior que zero.', 'error');
    }

    setSaving(true);

    const { error: updateError } = await supabase
      .from('product_bom_items')
      .update({ quantity_required: amount })
      .eq('id', recipeId);

    setSaving(false);

    if (updateError) {
      return message(updateError.message, 'error');
    }

    setEditing(prev => {
      const next = { ...prev };
      delete next[recipeId];
      return next;
    });

    await loadData();

    message('Quantidade atualizada.');
  };

  const removeRecipeItem = async recipeId => {
    if (!window.confirm('Deseja remover esta matéria-prima da receita?')) {
      return;
    }

    setSaving(true);

    const { error: deleteError } = await supabase
      .from('product_bom_items')
      .delete()
      .eq('id', recipeId);

    setSaving(false);

    if (deleteError) {
      return message(deleteError.message, 'error');
    }

    await loadData();

    message('Matéria-prima removida da receita.');
  };

  const updateLaborDuration = async itemId => {
    const rawValue = String(laborEditing[itemId] ?? '').replace(',', '.');
    const minutes = Number(rawValue);

    if (!Number.isFinite(minutes) || minutes < 0) {
      return message('Informe um tempo válido, igual ou maior que zero.', 'error');
    }

    setSaving(true);
    const { error: updateError } = await supabase
      .from('itp_cost_items')
      .update({ duration_minutes: minutes })
      .eq('id', itemId);
    setSaving(false);

    if (updateError) return message(updateError.message, 'error');

    setLaborEditing(prev => {
      const next = { ...prev };
      delete next[itemId];
      return next;
    });

    await loadData();
    message('Tempo da etapa atualizado.');
  };

  const saveITP = async () => {
    if (!currentVariant) {
      return message('Selecione uma variação.', 'error');
    }

    if (!currentRecipe.length) {
      return message('Cadastre os materiais da receita antes de salvar o ITP.', 'error');
    }

    if (costCalculation.incomplete) {
      return message(
        'Preencha o preço e a quantidade da embalagem de todas as matérias-primas.',
        'error'
      );
    }

    const margin = Number(String(marginInput).replace(',', '.'));

    if (!Number.isFinite(margin) || margin < 0 || margin >= 100) {
      return message('A margem deve estar entre 0% e 99,99%.', 'error');
    }

    setSaving(true);

    const { error: saveError } = await supabase
      .from('product_variants')
      .update({
        itp_unit_cost: currentCost,
        itp_min_margin: margin,
        itp_updated_at: new Date().toISOString()
      })
      .eq('id', selectedVariant);

    setSaving(false);

    if (saveError) {
      return message(saveError.message, 'error');
    }

    await loadData();

    message('ITP atualizado. O custo técnico foi congelado.');
  };

  const styles = {
    page: {
      display: 'flex',
      flexDirection: 'column',
      gap: 20,
      color: '#202033'
    },
    header: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      flexWrap: 'wrap'
    },
    title: {
      margin: 0,
      fontSize: 24,
      fontWeight: 700,
      display: 'flex',
      alignItems: 'center',
      gap: 10,
      color: '#202033'
    },
    muted: {
      color: '#626276',
      fontSize: 13
    },
    panel: {
      background: '#fff',
      color: '#202033',
      border: '1px solid #dedee8',
      borderRadius: 12,
      padding: 18,
      boxShadow: '0 2px 8px rgba(25,20,50,.04)'
    },
    field: {
      display: 'flex',
      flexDirection: 'column',
      gap: 7,
      minWidth: 0
    },
    label: {
      fontSize: 13,
      fontWeight: 600,
      color: '#333348'
    },
    input: {
      width: '100%',
      minHeight: 42,
      border: '1px solid #c9c9d6',
      borderRadius: 8,
      padding: '8px 11px',
      background: '#fff',
      color: '#202033',
      boxSizing: 'border-box',
      outlineColor: '#7655d9'
    },
    button: {
      minHeight: 40,
      border: 0,
      borderRadius: 8,
      padding: '9px 14px',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      cursor: 'pointer',
      fontWeight: 600
    },
    primary: {
      background: '#6d4aff',
      color: '#fff'
    },
    secondary: {
      background: '#eeeef5',
      color: '#303044',
      border: '1px solid #d8d8e3'
    },
    danger: {
      background: '#fff0f0',
      color: '#a51f2b',
      border: '1px solid #f1caca'
    },
    row: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      flexWrap: 'wrap'
    },
    grid: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
      gap: 14
    },
    tableWrap: {
      overflowX: 'auto'
    },
    table: {
      width: '100%',
      borderCollapse: 'collapse',
      minWidth: 520,
      color: '#202033',
      background: '#fff'
    },
    th: {
      textAlign: 'left',
      fontSize: 12,
      color: '#55556b',
      padding: '11px 9px',
      borderBottom: '1px solid #dedee8',
      background: '#f6f6fa'
    },
    td: {
      padding: '12px 9px',
      borderBottom: '1px solid #e7e7ee',
      verticalAlign: 'middle',
      color: '#303044'
    },
    alert: {
      padding: 13,
      borderRadius: 9,
      background: '#fff7df',
      border: '1px solid #f0dfa9',
      color: '#684800',
      display: 'flex',
      alignItems: 'center',
      gap: 9,
      fontSize: 13
    },
    metric: {
      padding: 15,
      borderRadius: 10,
      background: '#f6f5fb',
      border: '1px solid #e4e0f2'
    },
    metricLabel: {
      fontSize: 12,
      color: '#626276',
      marginBottom: 6
    },
    metricValue: {
      fontSize: 21,
      fontWeight: 700,
      color: '#29233f'
    }
  };

  return (
    <div style={styles.page}>
      <div style={styles.header}>
        <div>
          <h1 style={styles.title}>
            <Calculator size={25} /> ITP - Índice Técnico de Produção
          </h1>
          <div style={styles.muted}>
            Custos, composição técnica e margem de cada produto.
          </div>
        </div>

        <button
          style={{ ...styles.button, ...styles.secondary }}
          onClick={loadData}
          disabled={loading}
        >
          <RefreshCw size={16} /> Atualizar
        </button>
      </div>

      {error && (
        <div style={styles.alert}>
          <AlertCircle size={18} /> {error}
        </div>
      )}

      <section style={styles.panel}>
        <div style={{ ...styles.grid, marginBottom: 16 }}>
          <div style={styles.field}>
            <label style={styles.label}>Produto</label>

            <select
              style={styles.input}
              value={selectedProduct}
              onChange={e => handleProductChange(e.target.value)}
              disabled={loading}
            >
              <option value="">Selecione um produto</option>

              {products.map(p => (
                <option key={p.id} value={p.id}>
                  {p.code ? `${p.code} - ` : ''}{p.name}
                </option>
              ))}
            </select>
          </div>

          <div style={styles.field}>
            <label style={styles.label}>Variação / acabamento</label>

            <select
              style={styles.input}
              value={selectedVariant}
              onChange={e => {
                setSelectedVariant(e.target.value);
                setEditing({});
              }}
              disabled={!productVariants.length}
            >
              <option value="">Selecione uma variação</option>

              {productVariants.map(v => (
                <option key={v.id} value={v.id}>
                  {variantLabel(v)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!loading && selectedProduct && !productVariants.length && (
          <div style={styles.alert}>
            <AlertCircle size={18} />
            Este produto ainda não possui variações cadastradas.
          </div>
        )}

        {currentVariant && (
          <div style={{
            ...styles.row,
            padding: '12px 14px',
            background: '#f1effb',
            border: '1px solid #ded7f8',
            borderRadius: 9
          }}>
            <div>
              <div style={{ fontWeight: 700 }}>
                {products.find(p => p.id === selectedProduct)?.name}
              </div>
              <div style={styles.muted}>
                {variantLabel(currentVariant)}
              </div>
            </div>

            <span style={{
              fontSize: 12,
              color: '#176b43',
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              fontWeight: 600
            }}>
              <CheckCircle2 size={15} /> Receita por 1 unidade
            </span>
          </div>
        )}
      </section>

      {selectedVariant && (
        <>
          <section style={styles.panel}>
            <h2 style={{
              margin: '0 0 14px',
              fontSize: 17
            }}>
              Composição da produção
            </h2>

            {!materials.length ? (
              <div style={styles.alert}>
                <AlertCircle size={18} />
                Nenhuma matéria-prima ativa cadastrada.
              </div>
            ) : (
              <div style={{ ...styles.grid, alignItems: 'end' }}>
                <div style={{
                  ...styles.field,
                  gridColumn: 'span 2'
                }}>
                  <label style={styles.label}>Matéria-prima</label>

                  <select
                    style={styles.input}
                    value={selectedMaterial}
                    onChange={e => setSelectedMaterial(e.target.value)}
                  >
                    <option value="">Selecione um material</option>

                    {availableMaterials.map(m => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.unit || 'unidade'})
                      </option>
                    ))}
                  </select>
                </div>

                <div style={styles.field}>
                  <label style={styles.label}>
                    Quantidade por quadro
                  </label>

                  <input
                    style={styles.input}
                    type="number"
                    min="0.0001"
                    step="any"
                    value={quantity}
                    onChange={e => setQuantity(e.target.value)}
                  />
                </div>

                <button
                  style={{ ...styles.button, ...styles.primary }}
                  onClick={saveRecipeItem}
                  disabled={saving || !selectedMaterial}
                >
                  <Plus size={17} /> Adicionar
                </button>
              </div>
            )}

            {materials.length > 0 && availableMaterials.length === 0 && (
              <div style={{ ...styles.muted, marginTop: 10 }}>
                Todas as matérias-primas ativas já estão nesta receita.
              </div>
            )}
          </section>

          <section style={styles.panel}>
            <div style={{ ...styles.row, marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 17 }}>
                Materiais desta receita
              </h2>

              <span style={styles.muted}>
                {currentRecipe.length} material(is)
              </span>
            </div>

            {loading ? (
              <div style={styles.muted}>Carregando receita...</div>
            ) : currentRecipe.length === 0 ? (
              <div style={{
                textAlign: 'center',
                padding: '30px 12px'
              }}>
                <Package size={32} color="#77778b" />

                <div style={{ fontWeight: 600, marginTop: 8 }}>
                  Receita ainda não cadastrada
                </div>

                <div style={styles.muted}>
                  Adicione os materiais usados para produzir esta variação.
                </div>
              </div>
            ) : (
              <div style={styles.tableWrap}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Matéria-prima</th>
                      <th style={styles.th}>Quantidade</th>
                      <th style={styles.th}>Unidade</th>
                      <th style={styles.th}>Custo unitário</th>
                      <th style={styles.th}>Custo utilizado</th>
                      <th style={{
                        ...styles.th,
                        textAlign: 'right'
                      }}>
                        Ações
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {currentRecipe.map(item => {
                      const material = materialById[item.raw_material_id];
                      const unitCost = getMaterialUnitCost(material);
                      const usedCost = unitCost === null
                        ? null
                        : Number(item.quantity_required) * unitCost;

                      const isEditing = Object.prototype.hasOwnProperty.call(
                        editing,
                        item.id
                      );

                      return (
                        <tr key={item.id}>
                          <td style={styles.td}>
                            <div style={{ fontWeight: 600 }}>
                              {material?.name || 'Material não encontrado'}
                            </div>
                          </td>

                          <td style={styles.td}>
                            {isEditing ? (
                              <input
                                style={{
                                  ...styles.input,
                                  maxWidth: 110
                                }}
                                type="number"
                                min="0.0001"
                                step="any"
                                value={editing[item.id]}
                                onChange={e => setEditing(prev => ({
                                  ...prev,
                                  [item.id]: e.target.value
                                }))}
                              />
                            ) : item.quantity_required}
                          </td>

                          <td style={styles.td}>
                            {material?.unit || '—'}
                          </td>

                          <td style={styles.td}>
                            {unitCost === null
                              ? 'Custo não cadastrado'
                              : money(unitCost)}
                          </td>

                          <td style={styles.td}>
                            {usedCost === null
                              ? '—'
                              : money(usedCost)}
                          </td>

                          <td style={{
                            ...styles.td,
                            textAlign: 'right',
                            whiteSpace: 'nowrap'
                          }}>
                            {isEditing ? (
                              <>
                                <button
                                  style={{
                                    ...styles.button,
                                    ...styles.primary,
                                    minHeight: 34,
                                    padding: '6px 9px'
                                  }}
                                  onClick={() => updateRecipeQuantity(item.id)}
                                  disabled={saving}
                                  title="Salvar quantidade"
                                >
                                  <Save size={15} />
                                </button>

                                <button
                                  style={{
                                    ...styles.button,
                                    ...styles.secondary,
                                    minHeight: 34,
                                    padding: '6px 9px',
                                    marginLeft: 5
                                  }}
                                  onClick={() => setEditing(prev => {
                                    const next = { ...prev };
                                    delete next[item.id];
                                    return next;
                                  })}
                                >
                                  Cancelar
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  style={{
                                    ...styles.button,
                                    ...styles.secondary,
                                    minHeight: 34,
                                    padding: '6px 9px'
                                  }}
                                  onClick={() => setEditing(prev => ({
                                    ...prev,
                                    [item.id]: String(item.quantity_required)
                                  }))}
                                >
                                  Editar
                                </button>

                                <button
                                  style={{
                                    ...styles.button,
                                    ...styles.danger,
                                    minHeight: 34,
                                    padding: '6px 9px',
                                    marginLeft: 5
                                  }}
                                  onClick={() => removeRecipeItem(item.id)}
                                  disabled={saving}
                                  title="Remover da receita"
                                >
                                  <Trash2 size={15} />
                                </button>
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

          <section style={styles.panel}>
            <div style={{ ...styles.row, marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 17 }}>
                Etapas de produção e mão de obra
              </h2>
              <span style={styles.muted}>Valor por hora: {money(hourlyLaborRate)}</span>
            </div>

            {!currentProfileId ? (
              <div style={styles.alert}>
                <AlertCircle size={18} />
                Esta variação ainda não está vinculada a uma ficha técnica.
              </div>
            ) : currentLaborItems.length === 0 ? (
              <div style={styles.alert}>
                <AlertCircle size={18} />
                Nenhuma etapa de mão de obra encontrada para esta ficha técnica.
              </div>
            ) : (
              <>
                <div style={styles.tableWrap}>
                  <table style={styles.table}>
                    <thead>
                      <tr>
                        <th style={styles.th}>Etapa</th>
                        <th style={styles.th}>Tempo (minutos)</th>
                        <th style={styles.th}>Custo da etapa</th>
                        <th style={{ ...styles.th, textAlign: 'right' }}>Ação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {currentLaborItems.map(item => {
                        const isEditing = Object.prototype.hasOwnProperty.call(laborEditing, item.id);
                        const minutes = Number(item.duration_minutes || 0);
                        const rate = Number(item.hourly_rate ?? hourlyLaborRate ?? 0);
                        const itemLaborCost = item.calculation_method === 'per_hour'
                          ? (minutes / 60) * rate
                          : Number(item.quantity || 0) * Number(item.unit_cost || 0);

                        return (
                          <tr key={item.id}>
                            <td style={styles.td}>
                              <div style={{ fontWeight: 600 }}>{item.description}</div>
                            </td>
                            <td style={styles.td}>
                              {isEditing ? (
                                <input
                                  style={{ ...styles.input, maxWidth: 130 }}
                                  type="number"
                                  min="0"
                                  step="0.1"
                                  value={laborEditing[item.id]}
                                  onChange={e => setLaborEditing(prev => ({
                                    ...prev,
                                    [item.id]: e.target.value
                                  }))}
                                />
                              ) : `${minutes.toLocaleString('pt-BR')} min`}
                            </td>
                            <td style={styles.td}>{money(itemLaborCost)}</td>
                            <td style={{ ...styles.td, textAlign: 'right', whiteSpace: 'nowrap' }}>
                              {isEditing ? (
                                <>
                                  <button
                                    style={{ ...styles.button, ...styles.primary, minHeight: 34, padding: '6px 9px' }}
                                    onClick={() => updateLaborDuration(item.id)}
                                    disabled={saving}
                                    title="Salvar tempo"
                                  >
                                    <Save size={15} />
                                  </button>
                                  <button
                                    style={{ ...styles.button, ...styles.secondary, minHeight: 34, padding: '6px 9px', marginLeft: 5 }}
                                    onClick={() => setLaborEditing(prev => {
                                      const next = { ...prev };
                                      delete next[item.id];
                                      return next;
                                    })}
                                    disabled={saving}
                                  >
                                    Cancelar
                                  </button>
                                </>
                              ) : (
                                <button
                                  style={{ ...styles.button, ...styles.secondary, minHeight: 34, padding: '6px 9px' }}
                                  onClick={() => setLaborEditing(prev => ({
                                    ...prev,
                                    [item.id]: String(minutes)
                                  }))}
                                >
                                  Editar tempo
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div style={{ ...styles.row, marginTop: 12 }}>
                  <span style={styles.muted}>
                    Tempo total: {currentLaborItems.reduce(
                      (sum, item) => sum + Number(item.duration_minutes || 0), 0
                    ).toLocaleString('pt-BR')} minutos
                  </span>
                  <strong>Custo total da mão de obra: {money(laborCost)}</strong>
                </div>
              </>
            )}
          </section>

          <section style={styles.panel}>
            <h2 style={{
              margin: '0 0 16px',
              fontSize: 18,
              display: 'flex',
              alignItems: 'center',
              gap: 8
            }}>
              <Calculator size={20} />
              Análise técnica e financeira
            </h2>

            <div style={styles.grid}>
              <div style={styles.metric}>
                <div style={styles.metricLabel}>
                  Custo total de produção
                </div>
                <div style={styles.metricValue}>
                  {money(currentCost)}
                </div>
                <div style={{ ...styles.muted, marginTop: 5 }}>
                  Materiais: {money(costCalculation.total)} · Mão de obra: {money(laborCost)}
                </div>
              </div>

              <div style={styles.metric}>
                <div style={styles.metricLabel}>
                  Custo técnico congelado
                </div>
                <div style={styles.metricValue}>
                  {frozenCost === null ? 'Não definido' : money(frozenCost)}
                </div>
              </div>

              <div style={styles.metric}>
                <div style={styles.metricLabel}>
                  Preço de venda atual
                </div>
                <div style={styles.metricValue}>
                  {money(currentPrice)}
                </div>
              </div>

              <div style={styles.metric}>
                <div style={styles.metricLabel}>
                  Margem atual estimada
                </div>
                <div style={styles.metricValue}>
                  {currentMargin === null
                    ? '—'
                    : `${currentMargin.toFixed(2).replace('.', ',')}%`}
                </div>
              </div>
            </div>

            {costCalculation.incomplete && (
              <div style={{ ...styles.alert, marginTop: 15 }}>
                <AlertCircle size={18} />
                Existem matérias-primas sem preço ou quantidade de embalagem válida.
                O custo total ainda está incompleto.
              </div>
            )}

            {costIncreased && (
              <div style={{ ...styles.alert, marginTop: 15 }}>
                <TrendingUp size={18} />
                O custo atual dos materiais aumentou em relação ao custo técnico congelado.
                Avalie a margem e o preço de venda.
              </div>
            )}

            {currentMargin !== null &&
              Number.isFinite(minimumMargin) &&
              currentMargin < minimumMargin && (
                <div style={{ ...styles.alert, marginTop: 15 }}>
                  <AlertCircle size={18} />
                  A margem atual está abaixo da margem mínima desejada.
                </div>
              )}

            <div style={{
              ...styles.grid,
              marginTop: 18,
              alignItems: 'end'
            }}>
              <div style={styles.field}>
                <label style={styles.label}>
                  Margem mínima desejada (%)
                </label>

                <input
                  style={styles.input}
                  type="number"
                  min="0"
                  max="99.99"
                  step="0.01"
                  value={marginInput}
                  onChange={e => setMarginInput(e.target.value)}
                />
              </div>

              <div style={styles.metric}>
                <div style={styles.metricLabel}>
                  Preço sugerido para essa margem
                </div>

                <div style={styles.metricValue}>
                  {suggestedPrice === null || costCalculation.incomplete
                    ? '—'
                    : money(suggestedPrice)}
                </div>
              </div>
            </div>

            <div style={{
              ...styles.row,
              marginTop: 18
            }}>
              <div style={styles.muted}>
                Ao salvar, o custo atual será registrado como novo custo técnico.
                O preço de venda não será alterado.
              </div>

              <button
                style={{ ...styles.button, ...styles.primary }}
                onClick={saveITP}
                disabled={
                  saving ||
                  loading ||
                  !currentRecipe.length ||
                  costCalculation.incomplete
                }
              >
                <Save size={17} />
                {saving ? 'Salvando...' : 'Salvar / atualizar ITP'}
              </button>
            </div>

            {currentVariant?.itp_updated_at && (
              <div style={{ ...styles.muted, marginTop: 12 }}>
                Última atualização do ITP:{' '}
                {new Date(currentVariant.itp_updated_at).toLocaleString('pt-BR')}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
