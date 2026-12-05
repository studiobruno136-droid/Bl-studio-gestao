import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';
import ProductImages from './ProductImages';
import {
  Plus, RefreshCw, Search, Package, X, Save,
  Trash2, Layers
} from 'lucide-react';

export default function Products({ notify }) {
  const [products, setProducts] = useState([]);
  const [variantsByProduct, setVariantsByProduct] = useState({});
  const [expandedProductId, setExpandedProductId] = useState(null);
  const [categories, setCategories] = useState([]);
  const [attributes, setAttributes] = useState([]);
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [showCategory, setShowCategory] = useState(false);

  const [form, setForm] = useState({
    name: '',
    category_id: '',
    description: '',
    product_type: '',
    production_type: 'proprio',
    publication_status: 'unpublished'
  });

  const [categoryForm, setCategoryForm] = useState({
    name: '',
    prefix: ''
  });

  const [selectedAttributes, setSelectedAttributes] = useState({});
  const [variants, setVariants] = useState([]);

  function message(text) {
    if (notify) notify(text);
    else alert(text);
  }

  const inputStyle = {
    width: '100%',
    padding: '10px 12px',
    border: '1px solid var(--border, #444)',
    borderRadius: 8,
    background: 'var(--card, #171717)',
    color: 'inherit',
    fontSize: 14,
    boxSizing: 'border-box'
  };

  const labelStyle = {
    display: 'block',
    marginBottom: 7,
    fontSize: 13,
    fontWeight: 600
  };

  const buttonStyle = {
    padding: '10px 14px',
    borderRadius: 8,
    border: '1px solid var(--border, #444)',
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    background: 'var(--card, #222)',
    color: 'inherit'
  };

  const primaryButton = {
    ...buttonStyle,
    background: '#7138c8',
    color: '#fff',
    border: 0
  };

  async function loadData() {
    setLoading(true);

    const [p, c, a, o, v, av] = await Promise.all([
      supabase.from('products')
        .select('*, categories(name)')
        .order('created_at', { ascending: false }),
      supabase.from('categories').select('*').order('name'),
      supabase.from('attributes').select('*').eq('is_active', true).order('name'),
      supabase.from('attribute_options').select('*').eq('is_active', true).order('name'),
      supabase.from('product_variants').select('*').order('created_at'),
      supabase.from('variant_attribute_values').select('*')
    ]);

    if (p.error) message('Erro ao carregar produtos: ' + p.error.message);
    else setProducts(p.data || []);

    if (c.error) message('Erro ao carregar categorias: ' + c.error.message);
    else setCategories(c.data || []);

    if (a.error) message('Erro ao carregar atributos: ' + a.error.message);
    else setAttributes(a.data || []);

    if (o.error) message('Erro ao carregar opções: ' + o.error.message);
    else setOptions(o.data || []);

    if (v.error) message('Erro ao carregar variações: ' + v.error.message);
    if (av.error) message('Erro ao carregar atributos das variações: ' + av.error.message);

    const attributeMap = Object.fromEntries((a.data || []).map(item => [item.id, item.name]));
    const optionMap = Object.fromEntries((o.data || []).map(item => [item.id, item.name]));
    const valuesByVariant = {};

    (av.data || []).forEach(value => {
      if (!valuesByVariant[value.variant_id]) valuesByVariant[value.variant_id] = [];
      valuesByVariant[value.variant_id].push({
        attribute_name: attributeMap[value.attribute_id] || 'Atributo',
        option_name: optionMap[value.option_id] || 'Opção'
      });
    });

    const grouped = {};
    (v.data || []).forEach(variant => {
      if (!grouped[variant.product_id]) grouped[variant.product_id] = [];
      grouped[variant.product_id].push({
        ...variant,
        attribute_values: valuesByVariant[variant.id] || []
      });
    });

    setVariantsByProduct(grouped);
    setLoading(false);
  }

  useEffect(() => {
    loadData();
  }, []);

  function resetForm() {
    setForm({
      name: '',
      category_id: '',
      description: '',
      product_type: '',
      production_type: 'proprio',
      publication_status: 'unpublished'
    });
    setSelectedAttributes({});
    setVariants([]);
  }

  async function createCategory(e) {
    e.preventDefault();

    const name = categoryForm.name.trim();
    const prefix = categoryForm.prefix.trim().toUpperCase();

    if (!name || !prefix) {
      message('Preencha o nome e a sigla da categoria.');
      return;
    }

    const { data, error } = await supabase
      .from('categories')
      .insert([{ name, prefix }])
      .select()
      .single();

    if (error) {
      message('Erro ao criar categoria: ' + error.message);
      return;
    }

    setCategories(current =>
      [...current, data].sort((a, b) => a.name.localeCompare(b.name))
    );

    setForm(current => ({ ...current, category_id: data.id }));
    setCategoryForm({ name: '', prefix: '' });
    setShowCategory(false);
    message('Categoria criada!');
  }

  function toggleAttribute(attributeId) {
    setSelectedAttributes(current => {
      const updated = { ...current };

      if (updated[attributeId]) {
        delete updated[attributeId];
      } else {
        updated[attributeId] = [];
      }

      return updated;
    });

    setVariants([]);
  }

  function toggleOption(attributeId, optionId) {
    setSelectedAttributes(current => {
      const currentOptions = current[attributeId] || [];
      const updatedOptions = currentOptions.includes(optionId)
        ? currentOptions.filter(id => id !== optionId)
        : [...currentOptions, optionId];

      return {
        ...current,
        [attributeId]: updatedOptions
      };
    });

    setVariants([]);
  }

  function generateCombinations() {
    const selected = Object.entries(selectedAttributes)
      .filter(([, optionIds]) => optionIds.length > 0);

    if (selected.length === 0) {
      message('Selecione pelo menos um atributo e uma opção.');
      return;
    }

    let combinations = [{}];

    for (const [attributeId, optionIds] of selected) {
      const attribute = attributes.find(a => a.id === attributeId);

      const selectedOptions = optionIds.map(optionId =>
        options.find(o => o.id === optionId)
      ).filter(Boolean);

      if (!attribute || selectedOptions.length === 0) {
        message('Confira as opções selecionadas.');
        return;
      }

      combinations = combinations.flatMap(combination =>
        selectedOptions.map(option => ({
          ...combination,
          [attributeId]: {
            attribute_id: attributeId,
            attribute_name: attribute.name,
            option_id: option.id,
            option_name: option.name
          }
        }))
      );
    }

    setVariants(combinations.map((combination, index) => ({
      id: `${Date.now()}-${index}`,
      combination,
      stock_quantity: '0',
      minimum_stock: '0',
      unit_cost: '0',
      retail_price: '0',
      wholesale_price: '0'
    })));

    message(`${combinations.length} combinação(ões) gerada(s)!`);
  }

  function updateVariant(index, field, value) {
    setVariants(current => current.map((variant, i) =>
      i === index ? { ...variant, [field]: value } : variant
    ));
  }

  function removeVariant(index) {
    setVariants(current => current.filter((_, i) => i !== index));
  }

  async function createProduct(e) {
    e.preventDefault();

    if (!form.name.trim()) {
      message('Informe o nome do produto.');
      return;
    }

    if (!form.category_id) {
      message('Selecione uma categoria.');
      return;
    }

    if (variants.length === 0) {
      message('Gere pelo menos uma variação antes de salvar.');
      return;
    }

    setSaving(true);

    const attributeIds = Object.keys(selectedAttributes)
      .filter(id => selectedAttributes[id].length > 0);

    const preparedVariants = variants.map(variant => {
      const values = Object.values(variant.combination);

      const findValue = names => {
        const found = values.find(value =>
          names.some(name =>
            value.attribute_name.toLowerCase().includes(name)
          )
        );
        return found?.option_name || null;
      };

      return {
        size: findValue(['tamanho', 'size']),
        finish: findValue(['acabamento', 'finish']),
        style: findValue(['estilo', 'style']),
        stock_quantity: variant.stock_quantity || '0',
        minimum_stock: variant.minimum_stock || '0',
        unit_cost: variant.unit_cost || '0',
        retail_price: variant.retail_price || '0',
        wholesale_price: variant.wholesale_price || '0',
        attribute_values: values.map(value => ({
          attribute_id: value.attribute_id,
          option_id: value.option_id
        }))
      };
    });

    const { data: productId, error } = await supabase.rpc(
      'create_product_with_variants',
      {
        p_product: {
          name: form.name.trim(),
          category_id: form.category_id,
          description: form.description.trim(),
          product_type: form.product_type,
          production_type: form.production_type,
          publication_status: form.publication_status
        },
        p_attribute_ids: attributeIds,
        p_variants: preparedVariants
      }
    );

    if (error) {
      setSaving(false);
      message('Erro ao salvar produto: ' + error.message);
      return;
    }

    if (!productId) {
      setSaving(false);
      message('O produto foi processado, mas o banco não retornou o ID. Atualize o catálogo para conferir.');
      await loadData();
      return;
    }

    message('Produto e todas as variações foram salvos!');
    resetForm();
    setShowForm(false);

    await loadData();
    setExpandedProductId(productId);
    setSaving(false);
    message('Agora você pode adicionar fotos separadas em cada variação.');
  }

  const filteredProducts = products.filter(product =>
    (product.name || '').toLowerCase().includes(search.toLowerCase()) ||
    (product.code || '').toLowerCase().includes(search.toLowerCase())
  );

  function combinationName(variant) {
    return Object.values(variant.combination)
      .map(value => `${value.attribute_name}: ${value.option_name}`)
      .join(' / ');
  }

  return (
    <div>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12,
        marginBottom: 22
      }}>
        <div>
          <div style={{ fontSize: 12, opacity: 0.65, marginBottom: 6 }}>
            CATÁLOGO DA LOJA
          </div>
          <h1 style={{ margin: 0 }}>Produtos</h1>
          <p style={{ opacity: 0.7 }}>
            Cadastre produtos e organize suas variações.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button style={buttonStyle} onClick={loadData}>
            <RefreshCw size={16} /> Atualizar
          </button>
          <button style={primaryButton} onClick={() => setShowForm(true)}>
            <Plus size={17} /> Novo produto
          </button>
        </div>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
        gap: 12,
        marginBottom: 22
      }}>
        {[
          ['Produtos cadastrados', products.length],
          ['Categorias disponíveis', categories.length],
          ['Atributos disponíveis', attributes.length]
        ].map(([title, value]) => (
          <div key={title} style={{
            padding: 17,
            border: '1px solid var(--border, #333)',
            borderRadius: 10,
            background: 'var(--card, #171717)'
          }}>
            <div style={{ fontSize: 12, opacity: 0.7 }}>{title}</div>
            <strong style={{ fontSize: 25 }}>{value}</strong>
          </div>
        ))}
      </div>

      <div style={{
        padding: 18,
        border: '1px solid var(--border, #333)',
        borderRadius: 10
      }}>
        <h3 style={{ marginTop: 0 }}>Catálogo de produtos</h3>

        <div style={{ position: 'relative', marginBottom: 16 }}>
          <Search size={17} style={{
            position: 'absolute',
            left: 12,
            top: 12,
            opacity: 0.6
          }} />
          <input
            style={{ ...inputStyle, paddingLeft: 38 }}
            placeholder="Buscar por nome ou código..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        {loading ? (
          <p>Carregando produtos...</p>
        ) : filteredProducts.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 35, opacity: 0.7 }}>
            <Package size={35} />
            <p><strong>Nenhum produto encontrado</strong></p>
            <p>Cadastre um produto para começar seu catálogo.</p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ textAlign: 'left', opacity: 0.7 }}>
                  <th style={{ padding: 10 }}>Código</th>
                  <th style={{ padding: 10 }}>Produto</th>
                  <th style={{ padding: 10 }}>Categoria</th>
                  <th style={{ padding: 10 }}>Produção</th>
                  <th style={{ padding: 10 }}>Variações</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.map(product => (
                  <React.Fragment key={product.id}>
                    <tr style={{ borderTop: '1px solid var(--border, #333)' }}>
                      <td style={{ padding: 10 }}>{product.code || '—'}</td>
                      <td style={{ padding: 10 }}>{product.name}</td>
                      <td style={{ padding: 10 }}>
                        {product.categories?.name || '—'}
                      </td>
                      <td style={{ padding: 10 }}>
                        {product.production_type === 'proprio' ? 'Própria' : 'Revenda'}
                      </td>
                      <td style={{ padding: 10 }}>
                        <button
                          type="button"
                          style={buttonStyle}
                          onClick={() => setExpandedProductId(current => current === product.id ? null : product.id)}
                        >
                          <Layers size={15} />
                          {expandedProductId === product.id
                            ? 'Ocultar'
                            : `Ver ${(variantsByProduct[product.id] || []).length}`}
                        </button>
                      </td>
                    </tr>

                    {expandedProductId === product.id && (
                      <tr>
                        <td colSpan={5} style={{
                          padding: 14,
                          background: 'rgba(113,56,200,0.08)'
                        }}>
                          <strong>Variações de {product.name}</strong>

                          {(variantsByProduct[product.id] || []).length === 0 ? (
                            <p style={{ opacity: 0.7 }}>
                              Nenhuma variação encontrada para este produto.
                            </p>
                          ) : (
                            <div style={{
                              display: 'grid',
                              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                              gap: 12,
                              marginTop: 12
                            }}>
                              {(variantsByProduct[product.id] || []).map(variant => (
                                <div key={variant.id} style={{
                                  border: '1px solid var(--border, #444)',
                                  borderRadius: 9,
                                  padding: 12,
                                  background: 'var(--card, #171717)'
                                }}>
                                  <strong>
                                    {variant.attribute_values.map(value =>
                                      `${value.attribute_name}: ${value.option_name}`
                                    ).join(' / ') || variant.finish || variant.size || 'Variação'}
                                  </strong>
                                  <div style={{ fontSize: 12, opacity: 0.7, marginTop: 5 }}>
                                    Acabamento: {variant.finish || '—'} · Tamanho: {variant.size || '—'}
                                  </div>
                                  <div style={{ fontSize: 12, opacity: 0.7, marginTop: 3 }}>
                                    SKU: {variant.sku || '—'} · Código de barras: {variant.barcode || '—'}
                                  </div>
                                  <div style={{
                                    display: 'grid',
                                    gridTemplateColumns: '1fr 1fr',
                                    gap: 7,
                                    marginTop: 10,
                                    fontSize: 13
                                  }}>
                                    <span>Estoque: <b>{Number(variant.stock_quantity || 0)}</b></span>
                                    <span>Mínimo: <b>{Number(variant.minimum_stock || 0)}</b></span>
                                    <span>Custo: <b>{Number(variant.unit_cost || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</b></span>
                                    <span>Varejo: <b>{Number(variant.retail_price || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</b></span>
                                    <span>Atacado: <b>{Number(variant.wholesale_price || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</b></span>
                                  </div>

                                  <ProductImages
                                    variant={variant}
                                    productName={product.name}
                                    notify={notify}
                                  />
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showForm && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.75)',
          zIndex: 1000,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 15
        }}>
          <div style={{
            width: '100%',
            maxWidth: 850,
            maxHeight: '92vh',
            overflowY: 'auto',
            background: 'var(--card, #171717)',
            border: '1px solid var(--border, #444)',
            borderRadius: 14,
            padding: 22
          }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div>
                <h2 style={{ marginTop: 0 }}>Novo produto</h2>
                <p style={{ opacity: 0.65, marginTop: -8 }}>
                  Preencha os dados e configure as variações.
                </p>
              </div>
              <button
                style={buttonStyle}
                onClick={() => setShowForm(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={createProduct}>
              <h3>1. Dados do produto</h3>

              <div style={{ marginBottom: 15 }}>
                <label style={labelStyle}>Nome do produto *</label>
                <input
                  style={inputStyle}
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                  placeholder="Ex.: Quadro decorativo"
                  required
                />
              </div>

              <div style={{ marginBottom: 15 }}>
                <label style={labelStyle}>Categoria *</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <select
                    style={inputStyle}
                    value={form.category_id}
                    onChange={e => setForm({
                      ...form,
                      category_id: e.target.value
                    })}
                    required
                  >
                    <option value="">Selecione uma categoria</option>
                    {categories.map(category => (
                      <option key={category.id} value={category.id}>
                        {category.name} ({category.prefix})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    style={buttonStyle}
                    onClick={() => setShowCategory(true)}
                  >
                    <Plus size={17} />
                  </button>
                </div>
              </div>

              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: 12
              }}>
                <div>
                  <label style={labelStyle}>Tipo de produto</label>
                  <input
                    style={inputStyle}
                    value={form.product_type}
                    onChange={e => setForm({
                      ...form,
                      product_type: e.target.value
                    })}
                    placeholder="Ex.: Quadro, camiseta..."
                  />
                </div>
                <div>
                  <label style={labelStyle}>Produção</label>
                  <select
                    style={inputStyle}
                    value={form.production_type}
                    onChange={e => setForm({
                      ...form,
                      production_type: e.target.value
                    })}
                  >
                    <option value="proprio">Produção própria</option>
                    <option value="revenda">Revenda</option>
                  </select>
                </div>
              </div>

              <div style={{ marginTop: 15 }}>
                <label style={labelStyle}>Descrição</label>
                <textarea
                  style={{ ...inputStyle, minHeight: 75 }}
                  value={form.description}
                  onChange={e => setForm({
                    ...form,
                    description: e.target.value
                  })}
                  placeholder="Descrição do produto..."
                />
              </div>

              <div style={{
                borderTop: '1px solid var(--border, #444)',
                margin: '24px 0'
              }} />

              <h3>2. Atributos e opções</h3>
              <p style={{ opacity: 0.7, fontSize: 13 }}>
                Selecione os atributos que definem as variações deste produto.
              </p>

              {attributes.length === 0 ? (
                <p>
                  Nenhum atributo ativo encontrado. Cadastre atributos na tela Atributos.
                </p>
              ) : (
                <div style={{ display: 'grid', gap: 14 }}>
                  {attributes.map(attribute => {
                    const selected = Object.prototype.hasOwnProperty.call(
                      selectedAttributes,
                      attribute.id
                    );
                    const attributeOptions = options.filter(
                      option => option.attribute_id === attribute.id
                    );

                    return (
                      <div key={attribute.id} style={{
                        border: '1px solid var(--border, #444)',
                        borderRadius: 10,
                        padding: 14
                      }}>
                        <label style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 9,
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}>
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => toggleAttribute(attribute.id)}
                          />
                          {attribute.name}
                        </label>

                        {selected && (
                          <div style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: 12,
                            marginTop: 12
                          }}>
                            {attributeOptions.length === 0 ? (
                              <span style={{ opacity: 0.65, fontSize: 13 }}>
                                Este atributo ainda não possui opções.
                              </span>
                            ) : attributeOptions.map(option => (
                              <label key={option.id} style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                fontSize: 13,
                                cursor: 'pointer'
                              }}>
                                <input
                                  type="checkbox"
                                  checked={(selectedAttributes[attribute.id] || []).includes(option.id)}
                                  onChange={() => toggleOption(attribute.id, option.id)}
                                />
                                {option.name}
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                style={{ ...buttonStyle, marginTop: 15 }}
                onClick={generateCombinations}
              >
                <Layers size={17} /> Gerar combinações
              </button>

              {variants.length > 0 && (
                <>
                  <div style={{
                    borderTop: '1px solid var(--border, #444)',
                    margin: '24px 0'
                  }} />

                  <h3>3. Dados de cada variação</h3>
                  <p style={{ opacity: 0.7, fontSize: 13 }}>
                    {variants.length} combinação(ões) gerada(s). Preencha os valores individuais.
                  </p>

                  <div style={{ display: 'grid', gap: 14 }}>
                    {variants.map((variant, index) => (
                      <div key={variant.id} style={{
                        border: '1px solid var(--border, #444)',
                        borderRadius: 10,
                        padding: 14
                      }}>
                        <div style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 10,
                          marginBottom: 12
                        }}>
                          <strong>{combinationName(variant)}</strong>
                          <button
                            type="button"
                            style={{ ...buttonStyle, padding: 7 }}
                            onClick={() => removeVariant(index)}
                            title="Remover variação"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>

                        <div style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(125px, 1fr))',
                          gap: 10
                        }}>
                          {[
                            ['stock_quantity', 'Estoque'],
                            ['minimum_stock', 'Estoque mínimo'],
                            ['unit_cost', 'Custo unitário'],
                            ['retail_price', 'Preço varejo'],
                            ['wholesale_price', 'Preço atacado']
                          ].map(([field, title]) => (
                            <div key={field}>
                              <label style={labelStyle}>{title}</label>
                              <input
                                style={inputStyle}
                                type="number"
                                min="0"
                                step="0.01"
                                value={variant[field]}
                                onChange={e => updateVariant(index, field, e.target.value)}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              <div style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 8,
                marginTop: 24
              }}>
                <button
                  type="button"
                  style={buttonStyle}
                  onClick={() => setShowForm(false)}
                  disabled={saving}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  style={{
                    ...primaryButton,
                    opacity: saving ? 0.6 : 1
                  }}
                  disabled={saving}
                >
                  <Save size={16} />
                  {saving ? 'Salvando tudo...' : 'Salvar produto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showCategory && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.75)',
          zIndex: 1100,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 15
        }}>
          <form
            onSubmit={createCategory}
            style={{
              width: '100%',
              maxWidth: 400,
              background: 'var(--card, #171717)',
              border: '1px solid var(--border, #444)',
              borderRadius: 14,
              padding: 22
            }}
          >
            <h3 style={{ marginTop: 0 }}>Nova categoria</h3>

            <div style={{ marginBottom: 15 }}>
              <label style={labelStyle}>Nome *</label>
              <input
                style={inputStyle}
                value={categoryForm.name}
                onChange={e => setCategoryForm({
                  ...categoryForm,
                  name: e.target.value
                })}
                placeholder="Ex.: Camisetas"
                required
              />
            </div>

            <div style={{ marginBottom: 20 }}>
              <label style={labelStyle}>Sigla do código *</label>
              <input
                style={inputStyle}
                value={categoryForm.prefix}
                onChange={e => setCategoryForm({
                  ...categoryForm,
                  prefix: e.target.value.toUpperCase()
                })}
                placeholder="Ex.: CAM"
                maxLength={10}
                required
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                style={buttonStyle}
                onClick={() => setShowCategory(false)}
              >
                Cancelar
              </button>
              <button type="submit" style={primaryButton}>
                <Plus size={16} /> Criar categoria
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
