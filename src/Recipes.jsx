
import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';
import './Recipes.css';
import {
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Package,
  AlertCircle,
  CheckCircle2,
  TrendingUp,
  Calculator
} from 'lucide-react';

export default function Recipes({ notify }) {
  const [products, setProducts] = useState([]);
  const [variants, setVariants] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [recipes, setRecipes] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [costItems, setCostItems] = useState([]);
  const [equipment, setEquipment] = useState([]);
  const [equipmentLinks, setEquipmentLinks] = useState([]);
  const [calculations, setCalculations] = useState([]);
  const [hourlyLaborRate, setHourlyLaborRate] = useState(15);

  const [selectedProduct, setSelectedProduct] = useState('');
  const [selectedVariant, setSelectedVariant] = useState('');
  const [selectedMaterial, setSelectedMaterial] = useState('');
  const [quantity, setQuantity] = useState('1');

  const [marginInput, setMarginInput] = useState('30');
  const [productionTime, setProductionTime] = useState('0');
  const [batchQuantity, setBatchQuantity] = useState('1');

  const [editing, setEditing] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const message = (text, type = 'success') => {
    if (typeof notify === 'function') {
      notify(text, type);
    } else if (type === 'error') {
      window.alert(text);
    }
  };

  const numberValue = value => {
    const parsed = Number(String(value ?? '').replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const money = value =>
    Number(value || 0).toLocaleString('pt-BR', {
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
        profilesRes,
        costItemsRes,
        equipmentRes,
        equipmentLinksRes,
        calculationsRes
      ] = await Promise.all([
        supabase
          .from('products')
          .select('id, name, code, production_type')
          .order('name'),

        supabase
          .from('product_variants')
          .select('*'),

        supabase
          .from('raw_materials')
          .select('*')
          .eq('is_active', true),

        supabase
          .from('product_bom_items')
          .select('*'),

        supabase
          .from('itp_settings')
          .select('hourly_labor_rate')
          .maybeSingle(),

        supabase
          .from('itp_profiles')
          .select('*'),

        supabase
          .from('itp_cost_items')
          .select('*')
          .neq('cost_type', 'labor'),

        supabase
          .from('itp_equipment')
          .select('*')
          .eq('is_operational', true)
          .eq('include_in_itp', true),

        supabase
          .from('itp_equipment_items')
          .select('*'),

        supabase
          .from('itp_variant_cost_calculation')
          .select('*')
      ]);

      const results = [
        productsRes,
        variantsRes,
        materialsRes,
        recipesRes,
        settingsRes,
        profilesRes,
        costItemsRes,
        equipmentRes,
        equipmentLinksRes,
        calculationsRes
      ];

    const queryNames = [
  'products',
  'product_variants',
  'raw_materials',
  'product_bom_items',
  'itp_settings',
  'itp_profiles',
  'itp_cost_items',
  'itp_equipment',
  'itp_equipment_items',
  'itp_variant_cost_calculation'
];

results.forEach((result, index) => {
  if (result.error) {
    console.error(
      `Erro na consulta ${queryNames[index]}:`,
      result.error
    );
  }
});

const failed = results.find(result => result.error);

if (failed) {
  throw failed.error;
}

      const productRows = productsRes.data || [];
      const variantRows = variantsRes.data || [];

      setProducts(productRows);
      setVariants(variantRows);
      setMaterials(materialsRes.data || []);
      setRecipes(recipesRes.data || []);
      setProfiles(profilesRes.data || []);
      setCostItems(costItemsRes.data || []);
      setEquipment(equipmentRes.data || []);
      setEquipmentLinks(equipmentLinksRes.data || []);
      setCalculations(calculationsRes.data || []);

      setHourlyLaborRate(
        numberValue(settingsRes.data?.hourly_labor_rate ?? 15)
      );

      // Mantém a seleção atual quando ela ainda existe.
      const productStillExists = productRows.some(
        product => product.id === selectedProduct
      );

      if (productStillExists) {
        const variantStillExists = variantRows.some(
          variant =>
            variant.id === selectedVariant &&
            variant.product_id === selectedProduct
        );

        if (!variantStillExists) {
          const firstVariant = variantRows.find(
            variant => variant.product_id === selectedProduct
          );

          setSelectedVariant(firstVariant?.id || '');
        }
      } else if (productRows.length > 0) {
        const firstProduct = productRows[0];

        setSelectedProduct(firstProduct.id);

        const firstVariant = variantRows.find(
          variant => variant.product_id === firstProduct.id
        );

        setSelectedVariant(firstVariant?.id || '');
      } else {
        setSelectedProduct('');
        setSelectedVariant('');
      }
    } catch (err) {
      console.error('Erro ao carregar ITP:', err);
      setError(
        err.message || 'Não foi possível carregar os dados do ITP.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // Carregamento inicial.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const productVariants = useMemo(
    () => variants.filter(v => v.product_id === selectedProduct),
    [variants, selectedProduct]
  );

  const currentVariant = variants.find(
    variant => variant.id === selectedVariant
  );

  const currentProfile = profiles.find(
    profile => profile.id === currentVariant?.itp_profile_id
  );

  const currentProfileId = currentProfile?.id || '';

  const currentRecipe = recipes.filter(
    recipe => recipe.variant_id === selectedVariant
  );

  const currentCalculation = calculations.find(
    calculation => calculation.variant_id === selectedVariant
  );

  const currentCostItems = costItems.filter(
    item => item.itp_profile_id === currentProfileId
  );

  const currentEquipmentLinks = equipmentLinks.filter(
    item => item.itp_profile_id === currentProfileId
  );

  const currentEquipment = currentEquipmentLinks
    .map(link => ({
      ...link,
      equipment: equipment.find(
        item => item.id === link.equipment_id
      )
    }))
    .filter(item => item.equipment);

  const materialById = useMemo(() => {
    const map = {};

    materials.forEach(material => {
      map[material.id] = material;
    });

    return map;
  }, [materials]);

  const availableMaterials = materials.filter(
    material =>
      !currentRecipe.some(
        recipe => recipe.raw_material_id === material.id
      )
  );

  const variantLabel = variant => {
    if (!variant) return '';

    return [
      variant.sku,
      variant.size,
      variant.finish,
      variant.style
    ]
      .filter(Boolean)
      .join(' • ') || 'Variação sem descrição';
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

  const materialCost = currentRecipe.reduce((total, item) => {
    const unitCost = getMaterialUnitCost(
      materialById[item.raw_material_id]
    );

    if (unitCost === null) return total;

    return (
      total +
      numberValue(item.quantity_required) * unitCost
    );
  }, 0);

  const profileTime = numberValue(
    currentProfile?.production_time_minutes
  );

  const profileBatch = numberValue(
    currentProfile?.production_batch_quantity || 1
  );

  const laborCost = profileBatch > 0
    ? (profileTime / profileBatch / 60) * hourlyLaborRate
    : 0;

  const currentCost = currentCalculation
    ? numberValue(currentCalculation.total_unit_cost)
    : null;

  const frozenCost =
    currentVariant?.itp_unit_cost != null
      ? numberValue(currentVariant.itp_unit_cost)
      : null;

  const minimumMargin = numberValue(marginInput);

  const currentPrice = numberValue(
    currentVariant?.retail_price
  );

  const currentMargin =
    currentPrice > 0 && currentCost !== null
      ? ((currentPrice - currentCost) / currentPrice) * 100
      : null;

  const suggestedPrice =
    currentCost !== null &&
    Number.isFinite(minimumMargin) &&
    minimumMargin >= 0 &&
    minimumMargin < 100
      ? currentCost / (1 - minimumMargin / 100)
      : null;

  const costIncreased =
    frozenCost !== null &&
    currentCost !== null &&
    currentCost > frozenCost + 0.000001;

  const productionTimePerUnit =
    numberValue(batchQuantity) > 0
      ? numberValue(productionTime) / numberValue(batchQuantity)
      : 0;

  const estimatedLaborCost =
    numberValue(batchQuantity) > 0
      ? (
          productionTimePerUnit / 60
        ) * hourlyLaborRate
      : 0;

  const isCostComplete =
    currentCalculation?.is_cost_complete === true;

  const missingMaterials = numberValue(
    currentCalculation?.missing_material_count
  );

  const missingEquipment = numberValue(
    currentCalculation?.missing_equipment_data_count
  );

  const missingAdditionalCosts = numberValue(
    currentCalculation?.missing_additional_cost_count
  );

  useEffect(() => {
    if (!currentVariant) return;

    setMarginInput(
      currentProfile?.min_margin != null
        ? String(currentProfile.min_margin)
        : '30'
    );

    setProductionTime(
      String(currentProfile?.production_time_minutes ?? 0)
    );

    setBatchQuantity(
      String(currentProfile?.production_batch_quantity ?? 1)
    );
  }, [
    selectedVariant,
    currentProfile?.min_margin,
    currentProfile?.production_time_minutes,
    currentProfile?.production_batch_quantity
  ]);

  const handleProductChange = productId => {
    setSelectedProduct(productId);

    const firstVariant = variants.find(
      variant => variant.product_id === productId
    );

    setSelectedVariant(firstVariant?.id || '');
    setSelectedMaterial('');
    setEditing({});
  };

  const saveRecipeItem = async () => {
    if (!selectedVariant) {
      return message(
        'Selecione uma variação do produto.',
        'error'
      );
    }

    if (!selectedMaterial) {
      return message(
        'Selecione uma matéria-prima.',
        'error'
      );
    }

    const amount = numberValue(quantity);

    if (amount <= 0) {
      return message(
        'Informe uma quantidade maior que zero.',
        'error'
      );
    }

    setSaving(true);

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData?.user) {
        throw new Error(
          'Não foi possível identificar o usuário.'
        );
      }

      const { error: saveError } = await supabase
        .from('product_bom_items')
        .insert({
          user_id: authData.user.id,
          variant_id: selectedVariant,
          raw_material_id: selectedMaterial,
          quantity_required: amount
        });

      if (saveError) throw saveError;

      setSelectedMaterial('');
      setQuantity('1');

      await loadData();
      message('Matéria-prima adicionada à receita.');
    } catch (err) {
      message(err.message || 'Erro ao adicionar material.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateRecipeQuantity = async recipeId => {
    const amount = numberValue(editing[recipeId]);

    if (amount <= 0) {
      return message(
        'A quantidade precisa ser maior que zero.',
        'error'
      );
    }

    setSaving(true);

    try {
      const { error: updateError } = await supabase
        .from('product_bom_items')
        .update({ quantity_required: amount })
        .eq('id', recipeId);

      if (updateError) throw updateError;

      setEditing(prev => {
        const next = { ...prev };
        delete next[recipeId];
        return next;
      });

      await loadData();
      message('Quantidade atualizada.');
    } catch (err) {
      message(err.message || 'Erro ao atualizar quantidade.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const removeRecipeItem = async recipeId => {
    if (
      !window.confirm(
        'Deseja remover esta matéria-prima da receita?'
      )
    ) {
      return;
    }

    setSaving(true);

    try {
      const { error: deleteError } = await supabase
        .from('product_bom_items')
        .delete()
        .eq('id', recipeId);

      if (deleteError) throw deleteError;

      await loadData();
      message('Matéria-prima removida da receita.');
    } catch (err) {
      message(err.message || 'Erro ao remover material.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const saveProfileSettings = async () => {
    if (!currentProfileId) {
      return message(
        'Esta variação não possui ficha técnica vinculada.',
        'error'
      );
    }

    const time = numberValue(productionTime);
    const batch = numberValue(batchQuantity);
    const margin = numberValue(marginInput);

    if (time < 0) {
      return message(
        'Informe um tempo de produção válido.',
        'error'
      );
    }

    if (batch <= 0) {
      return message(
        'A quantidade do lote deve ser maior que zero.',
        'error'
      );
    }

    if (margin < 0 || margin >= 100) {
      return message(
        'A margem deve estar entre 0% e 99,99%.',
        'error'
      );
    }

    setSaving(true);

    try {
      const { error: updateError } = await supabase
        .from('itp_profiles')
        .update({
          production_time_minutes: time,
          production_batch_quantity: batch,
          min_margin: margin
        })
        .eq('id', currentProfileId);

      if (updateError) throw updateError;

      await loadData();
      message('Tempo de produção e margem atualizados.');
    } catch (err) {
      message(
        err.message || 'Erro ao salvar as configurações.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const saveITP = async () => {
    if (!currentVariant) {
      return message('Selecione uma variação.', 'error');
    }

    if (!currentProfileId) {
      return message(
        'Esta variação não possui ficha técnica vinculada.',
        'error'
      );
    }

    // O custo é calculado pela view do Supabase.
    // Aqui salvamos somente as configurações do perfil.
    await saveProfileSettings();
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
   <div className="recipes-page" style={styles.page}>
      <div style={styles.header}>
        <div>
          <h1 style={styles.title}>
            <Calculator size={25} />
            ITP - Índice Técnico de Produção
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
          <RefreshCw size={16} />
          Atualizar
        </button>
      </div>

      {error && (
        <div style={styles.alert}>
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {loading && (
        <div style={styles.muted}>
          Carregando dados do ITP...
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

              {products.map(product => (
                <option key={product.id} value={product.id}>
                  {product.code ? `${product.code} - ` : ''}
                  {product.name}
                </option>
              ))}
            </select>
          </div>

          <div style={styles.field}>
            <label style={styles.label}>
              Variação / acabamento
            </label>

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

              {productVariants.map(variant => (
                <option key={variant.id} value={variant.id}>
                  {variantLabel(variant)}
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
          <div
            style={{
              ...styles.row,
              padding: '12px 14px',
              background: '#f1effb',
              border: '1px solid #ded7f8',
              borderRadius: 9
            }}
          >
            <div>
              <div style={{ fontWeight: 700 }}>
                {products.find(
                  product => product.id === selectedProduct
                )?.name}
              </div>

              <div style={styles.muted}>
                {variantLabel(currentVariant)}
              </div>
            </div>

            <span
              style={{
                fontSize: 12,
                color: '#176b43',
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                fontWeight: 600
              }}
            >
              <CheckCircle2 size={15} />
              Ficha técnica selecionada
            </span>
          </div>
        )}
      </section>

      {selectedVariant && (
        <>
          <section style={styles.panel}>
            <h2 style={{ margin: '0 0 14px', fontSize: 17 }}>
              Composição da produção
            </h2>

            {!materials.length ? (
              <div style={styles.alert}>
                <AlertCircle size={18} />
                Nenhuma matéria-prima ativa cadastrada.
              </div>
            ) : (
              <div
                style={{
                  ...styles.grid,
                  alignItems: 'end'
                }}
              >
                <div
                  style={{
                    ...styles.field,
                    gridColumn: 'span 2'
                  }}
                >
                  <label style={styles.label}>
                    Matéria-prima
                  </label>

                  <select
                    style={styles.input}
                    value={selectedMaterial}
                    onChange={e => setSelectedMaterial(e.target.value)}
                  >
                    <option value="">Selecione um material</option>

                    {availableMaterials.map(material => (
                      <option key={material.id} value={material.id}>
                        {material.name} ({material.unit || 'unidade'})
                      </option>
                    ))}
                  </select>
                </div>

                <div style={styles.field}>
                  <label style={styles.label}>
                    Quantidade por unidade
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
                  <Plus size={17} />
                  Adicionar
                </button>
              </div>
            )}

            {materials.length > 0 &&
              availableMaterials.length === 0 && (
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

            {currentRecipe.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '25px 12px'
                }}
              >
                <Package size={32} color="#77778b" />

                <div style={{ fontWeight: 600, marginTop: 8 }}>
                  Receita ainda não cadastrada
                </div>

                <div style={styles.muted}>
                  Adicione os materiais usados para produzir esta unidade.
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
                      <th
                        style={{
                          ...styles.th,
                          textAlign: 'right'
                        }}
                      >
                        Ações
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {currentRecipe.map(item => {
                      const material =
                        materialById[item.raw_material_id];

                      const unitCost =
                        getMaterialUnitCost(material);

                      const usedCost =
                        unitCost === null
                          ? null
                          : numberValue(item.quantity_required) *
                            unitCost;

                      const isEditing =
                        Object.prototype.hasOwnProperty.call(
                          editing,
                          item.id
                        );

                      return (
                        <tr key={item.id}>
                          <td style={styles.td}>
                            {material?.name || 'Material não encontrado'}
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
                                onChange={e =>
                                  setEditing(prev => ({
                                    ...prev,
                                    [item.id]: e.target.value
                                  }))
                                }
                              />
                            ) : (
                              item.quantity_required
                            )}
                          </td>

                          <td style={styles.td}>
                            {material?.unit || '—'}
                          </td>

                          <td style={styles.td}>
                            {unitCost === null
                              ? 'Não cadastrado'
                              : money(unitCost)}
                          </td>

                          <td style={styles.td}>
                            {usedCost === null
                              ? '—'
                              : money(usedCost)}
                          </td>

                          <td
                            style={{
                              ...styles.td,
                              textAlign: 'right',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {isEditing ? (
                              <>
                                <button
                                  style={{
                                    ...styles.button,
                                    ...styles.primary,
                                    minHeight: 34,
                                    padding: '6px 9px'
                                  }}
                                  onClick={() =>
                                    updateRecipeQuantity(item.id)
                                  }
                                  disabled={saving}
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
                                  onClick={() =>
                                    setEditing(prev => {
                                      const next = { ...prev };
                                      delete next[item.id];
                                      return next;
                                    })
                                  }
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
                                  onClick={() =>
                                    setEditing(prev => ({
                                      ...prev,
                                      [item.id]: String(
                                        item.quantity_required
                                      )
                                    }))
                                  }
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
                                  onClick={() =>
                                    removeRecipeItem(item.id)
                                  }
                                  disabled={saving}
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
            <h2 style={{ margin: '0 0 14px', fontSize: 17 }}>
              Tempo total de produção e mão de obra
            </h2>

            {!currentProfileId ? (
              <div style={styles.alert}>
                <AlertCircle size={18} />
                Esta variação ainda não está vinculada a uma ficha técnica.
              </div>
            ) : (
              <>
                <div style={styles.grid}>
                  <div style={styles.field}>
                    <label style={styles.label}>
                      Tempo total de produção (minutos)
                    </label>

                    <input
                      style={styles.input}
                      type="number"
                      min="0"
                      step="0.1"
                      value={productionTime}
                      onChange={e =>
                        setProductionTime(e.target.value)
                      }
                    />

                    <span style={styles.muted}>
                      Informe o tempo total gasto na produção.
                    </span>
                  </div>

                  <div style={styles.field}>
                    <label style={styles.label}>
                      Quantidade produzida nesse tempo
                    </label>

                    <input
                      style={styles.input}
                      type="number"
                      min="1"
                      step="1"
                      value={batchQuantity}
                      onChange={e =>
                        setBatchQuantity(e.target.value)
                      }
                    />

                    <span style={styles.muted}>
                      Para uma unidade, informe 1.
                    </span>
                  </div>

                  <div style={styles.metric}>
                    <div style={styles.metricLabel}>
                      Valor da mão de obra por hora
                    </div>

                    <div style={styles.metricValue}>
                      {money(hourlyLaborRate)}
                    </div>
                  </div>

                  <div style={styles.metric}>
                    <div style={styles.metricLabel}>
                      Tempo médio por unidade
                    </div>

                    <div style={styles.metricValue}>
                      {numberValue(batchQuantity) > 0
                        ? `${productionTimePerUnit.toLocaleString(
                            'pt-BR',
                            { maximumFractionDigits: 2 }
                          )} min`
                        : '—'}
                    </div>
                  </div>

                  <div style={styles.metric}>
                    <div style={styles.metricLabel}>
                      Mão de obra estimada por unidade
                    </div>

                    <div style={styles.metricValue}>
                      {money(estimatedLaborCost)}
                    </div>
                  </div>
                </div>

                <div style={{ ...styles.row, marginTop: 14 }}>
                  <span style={styles.muted}>
                    O cálculo será atualizado após salvar.
                  </span>

                  <button
                    style={{
                      ...styles.button,
                      ...styles.primary
                    }}
                    onClick={saveProfileSettings}
                    disabled={saving}
                  >
                    <Save size={16} />
                    Salvar tempo e margem
                  </button>
                </div>
              </>
            )}
          </section>

          <section style={styles.panel}>
            <h2 style={{ margin: '0 0 14px', fontSize: 17 }}>
              Equipamentos vinculados
            </h2>

            {!currentProfileId || currentEquipment.length === 0 ? (
              <div style={styles.muted}>
                Nenhum equipamento incluído nesta ficha técnica.
              </div>
            ) : (
              <div style={styles.tableWrap}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Equipamento</th>
                      <th style={styles.th}>Energia</th>
                      <th style={styles.th}>Manutenção</th>
                      <th style={styles.th}>Depreciação</th>
                    </tr>
                  </thead>

                  <tbody>
                    {currentEquipment.map(link => (
                      <tr key={link.id}>
                        <td style={styles.td}>
                          {link.equipment.name}
                        </td>

                        <td style={styles.td}>
                          {link.include_energy
                            ? 'Incluída'
                            : 'Não incluída'}
                        </td>

                        <td style={styles.td}>
                          {link.include_maintenance
                            ? 'Incluída'
                            : 'Não incluída'}
                        </td>

                        <td style={styles.td}>
                          {link.include_depreciation
                            ? 'Incluída'
                            : 'Não incluída'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section style={styles.panel}>
            <h2
              style={{
                margin: '0 0 16px',
                fontSize: 18,
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}
            >
              <Calculator size={20} />
              Análise técnica e financeira
            </h2>

            <div style={styles.grid}>
              <div style={styles.metric}>
                <div style={styles.metricLabel}>
                  Materiais por unidade
                </div>

                <div style={styles.metricValue}>
                  {money(
                    currentCalculation?.material_cost ?? materialCost
                  )}
                </div>
              </div>

              <div style={styles.metric}>
                <div style={styles.metricLabel}>
                  Mão de obra por unidade
                </div>

                <div style={styles.metricValue}>
                  {money(
                    currentCalculation?.labor_cost ?? laborCost
                  )}
                </div>
              </div>

              <div style={styles.metric}>
                <div style={styles.metricLabel}>
                  Equipamentos por unidade
                </div>

                <div style={styles.metricValue}>
                  {money(
                    currentCalculation?.equipment_cost ?? 0
                  )}
                </div>
              </div>

              <div style={styles.metric}>
                <div style={styles.metricLabel}>
                  Custos adicionais por unidade
                </div>

                <div style={styles.metricValue}>
                  {money(
                    currentCalculation?.additional_cost ?? 0
                  )}
                </div>
              </div>

              <div style={styles.metric}>
                <div style={styles.metricLabel}>
                  Custo total de produção
                </div>

                <div style={styles.metricValue}>
                  {currentCost === null
                    ? 'Não calculado'
                    : money(currentCost)}
                </div>
              </div>

              <div style={styles.metric}>
                <div style={styles.metricLabel}>
                  Custo técnico congelado
                </div>

                <div style={styles.metricValue}>
                  {frozenCost === null
                    ? 'Não definido'
                    : money(frozenCost)}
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
                    : `${currentMargin
                        .toFixed(2)
                        .replace('.', ',')}%`}
                </div>
              </div>
            </div>

            {currentCalculation &&
              !isCostComplete && (
                <div
                  style={{
                    ...styles.alert,
                    marginTop: 15
                  }}
                >
                  <AlertCircle size={18} />

                  O custo ainda está incompleto. Verifique os dados
                  pendentes da ficha técnica:
                  {' '}
                  {missingMaterials > 0 &&
                    `${missingMaterials} material(is)`}
                  {missingMaterials > 0 &&
                    (missingEquipment > 0 ||
                      missingAdditionalCosts > 0) &&
                    ', '}
                  {missingEquipment > 0 &&
                    `${missingEquipment} equipamento(s)`}
                  {missingEquipment > 0 &&
                    missingAdditionalCosts > 0 &&
                    ', '}
                  {missingAdditionalCosts > 0 &&
                    `${missingAdditionalCosts} custo(s) adicional(is)`}
                  .
                </div>
              )}

            {!currentCalculation && (
              <div
                style={{
                  ...styles.alert,
                  marginTop: 15
                }}
              >
                <AlertCircle size={18} />
                Ainda não foi possível obter o cálculo desta variação.
                Confira se ela está vinculada a uma ficha técnica.
              </div>
            )}

            {costIncreased && (
              <div
                style={{
                  ...styles.alert,
                  marginTop: 15
                }}
              >
                <TrendingUp size={18} />
                O custo atual aumentou em relação ao custo técnico
                congelado anteriormente.
              </div>
            )}

            {currentMargin !== null &&
              Number.isFinite(minimumMargin) &&
              currentMargin < minimumMargin && (
                <div
                  style={{
                    ...styles.alert,
                    marginTop: 15
                  }}
                >
                  <AlertCircle size={18} />
                  A margem atual está abaixo da margem mínima desejada.
                </div>
              )}

            <div
              style={{
                ...styles.grid,
                marginTop: 18,
                alignItems: 'end'
              }}
            >
              <div style={styles.field}>
                <label style={styles.label}>
                  Margem desejada sobre o preço de venda (%)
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

                <span style={styles.muted}>
                  Exemplo: margem de 50% significa que metade do
                  preço de venda será lucro bruto.
                </span>
              </div>

              <div style={styles.metric}>
                <div style={styles.metricLabel}>
                  Preço sugerido
                </div>

                <div style={styles.metricValue}>
                  {suggestedPrice === null || !isCostComplete
                    ? '—'
                    : money(suggestedPrice)}
                </div>
              </div>

              <div style={styles.metric}>
                <div style={styles.metricLabel}>
                  Lucro estimado no preço sugerido
                </div>

                <div style={styles.metricValue}>
                  {suggestedPrice === null || !isCostComplete
                    ? '—'
                    : money(suggestedPrice - currentCost)}
                </div>
              </div>
            </div>

            <div style={{ ...styles.row, marginTop: 18 }}>
              <div style={styles.muted}>
                O preço de venda cadastrado no produto não será alterado.
                O custo é calculado automaticamente pela ficha técnica.
              </div>

              <button
                style={{
                  ...styles.button,
                  ...styles.primary
                }}
                onClick={saveITP}
                disabled={
                  saving ||
                  loading ||
                  !currentProfileId
                }
              >
                <Save size={17} />
                {saving ? 'Salvando...' : 'Salvar / atualizar ITP'}
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
