
import React, { useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import ProductImages from './ProductImages';
import BarcodeLabelPrinter from './BarcodeLabelPrinter';
import {
  Plus, RefreshCw, Search, Package, X, Save,
  Trash2, Layers, Pencil, Printer, Eye, EyeOff
} from 'lucide-react';


const BUCKET = 'product-images';

async function fetchDraftConsignmentQuantities() {
  const pageSize = 1000;
  const shipmentIds = [];
  let start = 0;

  while (true) {
    const { data, error } = await supabase
      .from('consignment_shipments')
      .select('id')
      .eq('status', 'draft')
      .is('stock_posted_at', null)
      .order('created_at', { ascending: true })
      .range(start, start + pageSize - 1);

    if (error) {
      throw new Error('Não foi possível conferir as remessas de consignação em rascunho: ' + error.message);
    }

    shipmentIds.push(...(data || []).map(row => row.id));
    if (!data || data.length < pageSize) break;
    start += pageSize;
  }

  if (!shipmentIds.length) return {};

  const quantities = {};
  start = 0;

  while (true) {
    const { data, error } = await supabase
      .from('consignment_items')
      .select('variant_id, quantity_sent')
      .in('shipment_id', shipmentIds)
      .range(start, start + pageSize - 1);

    if (error) {
      throw new Error('Não foi possível conferir os itens separados para consignação: ' + error.message);
    }

    (data || []).forEach(item => {
      quantities[item.variant_id] = (quantities[item.variant_id] || 0) + Number(item.quantity_sent || 0);
    });

    if (!data || data.length < pageSize) break;
    start += pageSize;
  }

  return quantities;
}

export default function Products({ notify }) {
  const [products, setProducts] = useState([]);
  const [variantsByProduct, setVariantsByProduct] = useState({});
  const [expandedProductId, setExpandedProductId] = useState(null);
  const [activeVariantPage, setActiveVariantPage] = useState(0);
  const variantsCarouselRef = useRef(null);
  const [categories, setCategories] = useState([]);
  const [attributes, setAttributes] = useState([]);
  const [options, setOptions] = useState([]);
  const [productOptionLinks, setProductOptionLinks] = useState([]);
  const [optionLinkAttributeId, setOptionLinkAttributeId] = useState('');
  const [optionLinkOptionId, setOptionLinkOptionId] = useState('');
  const [linkingOption, setLinkingOption] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [showCategory, setShowCategory] = useState(false);
  const [showBarcodePrinter, setShowBarcodePrinter] = useState(false);

  const [editingProduct, setEditingProduct] = useState(null);

  // Estados para adicionar uma variação a um produto existente.
  const [newVariantAttributes, setNewVariantAttributes] = useState({});
  const [addingVariant, setAddingVariant] = useState(false);
  const [newVariantForm, setNewVariantForm] = useState({
    stock_quantity: '0',
    minimum_stock: '0',
    unit_cost: '0',
    retail_price: '0',
    wholesale_price: '0'
  });

  const [productEditForm, setProductEditForm] = useState({
    name: '',
    collection_name: '',
    category_id: '',
    description: '',
    product_type: '',
    production_type: 'proprio',
    publication_status: 'unpublished'
  });

  const [editingVariant, setEditingVariant] = useState(null);
  const [variantEditForm, setVariantEditForm] = useState({
    stock_quantity: '0',
    minimum_stock: '0',
    unit_cost: '0',
    retail_price: '0',
    wholesale_price: '0'
  });

  const [deletingProductId, setDeletingProductId] = useState(null);
  const [updatingPublicationId, setUpdatingPublicationId] = useState(null);
  const [deletingVariantId, setDeletingVariantId] = useState(null);

  const [form, setForm] = useState({
    name: '',
    collection_name: '',
    category_id: '',
    description: '',
    product_type: '',
    production_type: 'proprio',
    publication_status: 'unpublished'
  });

  const [categoryForm, setCategoryForm] = useState({
    name: '',
    prefix: '',
    main_category: 'Outros'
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

  const dangerButton = {
    ...buttonStyle,
    color: '#e57373',
    borderColor: 'rgba(229,115,115,0.35)'
  };

  async function loadData() {
    setLoading(true);

    const [p, c, a, o, v, av, po] = await Promise.all([
      supabase.from('products')
        .select('*, categories(name)')
        .order('created_at', { ascending: false }),
      supabase.from('categories').select('*').order('name'),
      supabase.from('attributes').select('*').eq('is_active', true).order('name'),
      supabase.from('attribute_options').select('*').eq('is_active', true).order('name'),
      supabase.from('product_variants').select('*').order('created_at'),
      supabase.from('variant_attribute_values').select('*'),
      supabase.from('product_attribute_options').select('*')
    ]);

    if (p.error) message('Erro ao carregar produtos: ' + p.error.message);
    else setProducts(p.data || []);

    if (c.error) message('Erro ao carregar categorias: ' + c.error.message);
    else setCategories(c.data || []);

    if (a.error) message('Erro ao carregar atributos: ' + a.error.message);
    else setAttributes(a.data || []);

    if (o.error) message('Erro ao carregar opções: ' + o.error.message);
    else setOptions(o.data || []);

    if (po.error) {
      message('Erro ao carregar opções vinculadas aos produtos: ' + po.error.message);
      setProductOptionLinks([]);
    } else {
      setProductOptionLinks(po.data || []);
    }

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
  
  async function fetchStockEntries(startIso, endExclusiveIso) {
    const pageSize = 1000;
    const entries = [];
    let start = 0;

    while (true) {
      const { data, error } = await supabase
        .from('stock_movements')
        .select('variant_id, movement_type, quantity, created_at')
        .in('movement_type', ['entry', 'production', 'return', 'consignment_return', 'adjustment'])
        .gt('quantity', 0)
        .gte('created_at', startIso)
        .lt('created_at', endExclusiveIso)
        .order('created_at', { ascending: true })
        .range(start, start + pageSize - 1);

      if (error) {
        throw new Error('Não foi possível consultar o histórico de entradas: ' + error.message);
      }

      entries.push(...(data || []));
      if (!data || data.length < pageSize) break;
      start += pageSize;
    }

    return entries;
  }

  function resetForm() {
    setForm({
      name: '',
      collection_name: '',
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

    if (!name || !prefix || !categoryForm.main_category) {
      message('Preencha o nome, a sigla e a categoria principal do tema.');
      return;
    }

    const { data, error } = await supabase
      .from('categories')
      .insert([{ name, prefix, main_category: categoryForm.main_category }])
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
    setCategoryForm({ name: '', prefix: '', main_category: 'Outros' });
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

    const selectedTheme = categories.find(category => category.id === form.category_id);
    const defaultMinimumStock = selectedTheme?.main_category === 'Animes' ? '2' : '1';

    setVariants(combinations.map((combination, index) => ({
      id: `${Date.now()}-${index}`,
      combination,
      stock_quantity: '0',
      minimum_stock: defaultMinimumStock,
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
        if (!found?.option_name) return null;
        const isSizeAttribute = names.some(name => name === 'tamanho' || name === 'size');
        return isSizeAttribute
          ? found.option_name.replace(/^Tamanho /i, '').trim().toUpperCase()
          : found.option_name;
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

    const finalProductName = [
      form.name.trim(),
      form.collection_name.trim()
    ].filter(Boolean).join(' — ');

    const { data: productId, error } = await supabase.rpc(
      'create_product_with_variants',
      {
        p_product: {
          name: finalProductName,
          category_id: form.category_id,
          description: form.description.trim(),
          product_type: form.product_type,
          production_type: form.production_type,
          publication_status: 'unpublished'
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

  function openProductEditor(product) {
    const [characterName, ...collectionParts] = (product.name || '').split(' — ');
    setProductEditForm({
      name: characterName || '',
      collection_name: collectionParts.join(' — '),
      category_id: product.category_id || '',
      description: product.description || '',
      product_type: product.product_type || '',
      production_type: product.production_type || 'proprio',
      publication_status: product.publication_status || 'unpublished'
    });

    setNewVariantAttributes({});
    setOptionLinkAttributeId('');
    setOptionLinkOptionId('');
    setNewVariantForm({
      stock_quantity: '0',
      minimum_stock: categories.find(category => category.id === product.category_id)?.main_category === 'Animes' ? '2' : '1',
      unit_cost: '0',
      retail_price: '0',
      wholesale_price: '0'
    });

    setEditingProduct(product);
  }

  async function saveProductChanges(e) {
    e.preventDefault();
    if (!editingProduct) return;

    if (!productEditForm.name.trim()) {
      message('Informe o nome do produto.');
      return;
    }

    if (!productEditForm.category_id) {
      message('Selecione uma categoria.');
      return;
    }

    setSaving(true);
    const { error } = await supabase
      .from('products')
      .update({
        name: [
          productEditForm.name.trim(),
          productEditForm.collection_name.trim()
        ].filter(Boolean).join(' — '),
        category_id: productEditForm.category_id,
        description: productEditForm.description.trim(),
        product_type: productEditForm.product_type,
        production_type: productEditForm.production_type
      })
      .eq('id', editingProduct.id);

    setSaving(false);

    if (error) {
      message('Erro ao atualizar produto: ' + error.message);
      return;
    }

    message('Produto atualizado!');
    setEditingProduct(null);
    await loadData();
  }

  async function toggleVariantPublication(variant, productName) {
    const isPublished = variant.publication_status === 'published';
    const nextStatus = isPublished ? 'unpublished' : 'published';

    if (!isPublished && (
      Number(variant.stock_quantity || 0) <= 0 ||
      Number(variant.retail_price || 0) <= 0
    )) {
      message('Para publicar esta variação, cadastre estoque e preço de varejo maiores que zero.');
      return;
    }

    setUpdatingPublicationId(variant.id);
    const { error } = await supabase
      .from('product_variants')
      .update({ publication_status: nextStatus })
      .eq('id', variant.id);
    setUpdatingPublicationId(null);

    if (error) {
      message('Não foi possível alterar a publicação da variação: ' + error.message);
      return;
    }

    setVariantsByProduct(current => ({
      ...current,
      [variant.product_id]: (current[variant.product_id] || []).map(item =>
        item.id === variant.id ? { ...item, publication_status: nextStatus } : item
      )
    }));

    message(nextStatus === 'published'
      ? `Variação de "${productName}" publicada na loja!`
      : `Variação de "${productName}" retirada da loja. Ela continua cadastrada no sistema.`);
  }

  // Vincula uma opção já cadastrada ao produto que está sendo editado.
  async function addOptionToProduct() {
    if (!editingProduct || !optionLinkAttributeId || !optionLinkOptionId) {
      message('Selecione um atributo e uma opção para vincular.');
      return;
    }

    const option = options.find(item => item.id === optionLinkOptionId);
    if (!option || option.attribute_id !== optionLinkAttributeId) {
      message('A opção selecionada não pertence ao atributo escolhido.');
      return;
    }

    const alreadyLinked = productOptionLinks.some(link =>
      link.product_id === editingProduct.id &&
      link.attribute_id === optionLinkAttributeId &&
      link.option_id === optionLinkOptionId
    );

    if (alreadyLinked) {
      message('Essa opção já está liberada para este produto.');
      return;
    }

    setLinkingOption(true);

    try {
      const { data: existingAttributeLinks, error: attributeReadError } = await supabase
        .from('product_attributes')
        .select('attribute_id')
        .eq('product_id', editingProduct.id)
        .eq('attribute_id', optionLinkAttributeId);

      if (attributeReadError) {
        throw new Error('Erro ao consultar o atributo: ' + attributeReadError.message);
      }

      if (!existingAttributeLinks || existingAttributeLinks.length === 0) {
        const { error: attributeInsertError } = await supabase
          .from('product_attributes')
          .insert({
            product_id: editingProduct.id,
            attribute_id: optionLinkAttributeId
          });

        if (attributeInsertError) {
          throw new Error('Erro ao vincular o atributo ao produto: ' + attributeInsertError.message);
        }
      }

      const { error: optionInsertError } = await supabase
        .from('product_attribute_options')
        .upsert({
          product_id: editingProduct.id,
          attribute_id: optionLinkAttributeId,
          option_id: optionLinkOptionId
        }, {
          onConflict: 'product_id,attribute_id,option_id',
          ignoreDuplicates: true
        });

      if (optionInsertError) {
        throw new Error('Erro ao liberar a opção para este produto: ' + optionInsertError.message);
      }

      setOptionLinkOptionId('');
      await loadData();
      message('Opção vinculada ao produto!');
    } catch (error) {
      message(error.message || 'Não foi possível vincular a opção.');
    } finally {
      setLinkingOption(false);
    }
  }

  // Adiciona uma nova variação ao produto que já existe.
  async function addVariantToExistingProduct() {
    if (!editingProduct) return;

    const selected = Object.entries(newVariantAttributes)
      .filter(([, optionId]) => optionId);

    if (selected.length === 0) {
      message('Selecione pelo menos um atributo e uma opção.');
      return;
    }

    const numericFields = [
      'stock_quantity',
      'minimum_stock',
      'unit_cost',
      'retail_price',
      'wholesale_price'
    ];

    const numericValues = {};

    for (const field of numericFields) {
      const value = Number(newVariantForm[field]);

      if (!Number.isFinite(value) || value < 0) {
        message('Confira os valores: use números iguais ou maiores que zero.');
        return;
      }

      numericValues[field] = value;
    }

    const attributeValues = [];

    for (const [attributeId, optionId] of selected) {
      const attribute = attributes.find(item => item.id === attributeId);
      const option = options.find(item => item.id === optionId);

      if (!attribute || !option || option.attribute_id !== attributeId) {
        message('Uma das opções selecionadas é inválida. Confira os atributos.');
        return;
      }

      attributeValues.push({
        attribute_id: attributeId,
        option_id: optionId,
        attribute_name: attribute.name,
        option_name: option.name
      });
    }

    const findValue = names => {
      const found = attributeValues.find(value =>
        names.some(name =>
          value.attribute_name.toLowerCase().includes(name)
        )
      );

      if (!found?.option_name) return null;
        const isSizeAttribute = names.some(name => name === 'tamanho' || name === 'size');
        return isSizeAttribute
          ? found.option_name.replace(/^Tamanho /i, '').trim().toUpperCase()
          : found.option_name;
    };

    setAddingVariant(true);

    try {
      const { data: existingLinks, error: linksError } = await supabase
        .from('product_attributes')
        .select('attribute_id')
        .eq('product_id', editingProduct.id);

      if (linksError) {
        throw new Error('Erro ao consultar atributos do produto: ' + linksError.message);
      }

      const linkedIds = new Set(
        (existingLinks || []).map(item => item.attribute_id)
      );

      const missingLinks = attributeValues
        .filter(value => !linkedIds.has(value.attribute_id))
        .map(value => ({
          product_id: editingProduct.id,
          attribute_id: value.attribute_id
        }));

      if (missingLinks.length > 0) {
        const { error: insertLinksError } = await supabase
          .from('product_attributes')
          .insert(missingLinks);

        if (insertLinksError) {
          throw new Error('Erro ao vincular atributos ao produto: ' + insertLinksError.message);
        }
      }

      const { error: optionLinksError } = await supabase
        .from('product_attribute_options')
        .upsert(attributeValues.map(value => ({
          product_id: editingProduct.id,
          attribute_id: value.attribute_id,
          option_id: value.option_id
        })), {
          onConflict: 'product_id,attribute_id,option_id',
          ignoreDuplicates: true
        });

      if (optionLinksError) {
        throw new Error('Erro ao vincular as opções ao produto: ' + optionLinksError.message);
      }

      // Não informar SKU nem barcode: o gatilho do banco gera os dois.
      const { data: newVariant, error: variantError } = await supabase
        .from('product_variants')
        .insert({
          product_id: editingProduct.id,
          size: findValue(['tamanho', 'size']),
          finish: findValue(['acabamento', 'finish']),
          style: findValue(['estilo', 'style']),
          ...numericValues
        })
        .select()
        .single();

      if (variantError) {
        throw new Error('Erro ao criar variação: ' + variantError.message);
      }

      const valuesToInsert = attributeValues.map(value => ({
        variant_id: newVariant.id,
        attribute_id: value.attribute_id,
        option_id: value.option_id
      }));

      const { error: valuesError } = await supabase
        .from('variant_attribute_values')
        .insert(valuesToInsert);

      if (valuesError) {
        const { error: rollbackError } = await supabase
          .from('product_variants')
          .delete()
          .eq('id', newVariant.id);

        if (rollbackError) {
          throw new Error(
            'Não foi possível salvar os atributos da variação. ' +
            'Também houve um erro ao tentar desfazer a criação: ' +
            rollbackError.message
          );
        }

        throw new Error('Não foi possível salvar os atributos da variação: ' + valuesError.message);
      }

      setNewVariantAttributes({});
      setNewVariantForm({
        stock_quantity: '0',
        minimum_stock: categories.find(category => category.id === editingProduct.category_id)?.main_category === 'Animes' ? '2' : '1',
        unit_cost: '0',
        retail_price: '0',
        wholesale_price: '0'
      });

      await loadData();
      setExpandedProductId(editingProduct.id);

      message(
        `Nova variação adicionada! SKU: ${newVariant.sku || '—'} · Código: ${newVariant.barcode || '—'}`
      );
    } catch (error) {
      message(error.message || 'Não foi possível adicionar a variação.');
    } finally {
      setAddingVariant(false);
    }
  }

  function openVariantEditor(variant) {
    setVariantEditForm({
      stock_quantity: String(variant.stock_quantity ?? 0),
      minimum_stock: String(variant.minimum_stock ?? 0),
      unit_cost: String(variant.unit_cost ?? 0),
      retail_price: String(variant.retail_price ?? 0),
      wholesale_price: String(variant.wholesale_price ?? 0)
    });
    setEditingVariant(variant);
  }

  async function saveVariantChanges(e) {
    e.preventDefault();
    if (!editingVariant) return;

    const numericFields = [
      'stock_quantity',
      'minimum_stock',
      'unit_cost',
      'retail_price',
      'wholesale_price'
    ];

    const updates = {};
    for (const field of numericFields) {
      const value = Number(variantEditForm[field]);
      if (!Number.isFinite(value) || value < 0) {
        message('Confira os valores: use apenas números iguais ou maiores que zero.');
        return;
      }
      updates[field] = value;
    }

    setSaving(true);
    const { error } = await supabase
      .from('product_variants')
      .update(updates)
      .eq('id', editingVariant.id);

    setSaving(false);

    if (error) {
      message('Erro ao atualizar variação: ' + error.message);
      return;
    }

    message('Dados da variação atualizados! SKU e código de barras foram preservados.');
    setEditingVariant(null);
    await loadData();
  }

  function getStoragePath(imageUrl) {
    if (!imageUrl || typeof imageUrl !== 'string') return null;
    const marker = `/${BUCKET}/`;
    const markerIndex = imageUrl.indexOf(marker);
    if (markerIndex < 0) return null;

    try {
      return decodeURIComponent(
        imageUrl.slice(markerIndex + marker.length).split('?')[0]
      );
    } catch {
      return null;
    }
  }

  async function removeImageFiles(imageRows) {
    const paths = [...new Set(
      (imageRows || []).map(image => getStoragePath(image.image_url)).filter(Boolean)
    )];

    for (let index = 0; index < paths.length; index += 100) {
      const batch = paths.slice(index, index + 100);
      const { error } = await supabase.storage.from(BUCKET).remove(batch);
      if (error) {
        throw new Error('Não foi possível excluir os arquivos de imagem: ' + error.message);
      }
    }
  }

  async function deleteVariant(variant, productName) {
    const confirmed = window.confirm(
      `Deseja excluir a variação "${variant.sku || variant.id}" do produto "${productName}"?\n\nAs fotos desta variação também serão excluídas. Esta ação não pode ser desfeita.`
    );
    if (!confirmed) return;

    setDeletingVariantId(variant.id);

    try {
      const { data: imageRows, error: imageReadError } = await supabase
        .from('product_images')
        .select('id, image_url')
        .eq('variant_id', variant.id);

      if (imageReadError) throw new Error('Erro ao localizar fotos: ' + imageReadError.message);

      const { error: variantError } = await supabase
        .from('product_variants')
        .delete()
        .eq('id', variant.id);

      if (variantError) {
        throw new Error('Erro ao excluir variação: ' + variantError.message);
      }

      try {
        await removeImageFiles(imageRows || []);
        message('Variação e suas fotos excluídas!');
      } catch (storageError) {
        message('Variação excluída, mas alguns arquivos de foto podem ter permanecido no armazenamento: ' + storageError.message);
      }

      await loadData();
    } catch (error) {
      message(error.message || 'Não foi possível excluir a variação.');
    } finally {
      setDeletingVariantId(null);
    }
  }

  async function deleteProduct(product) {
    const productVariants = variantsByProduct[product.id] || [];
    const confirmed = window.confirm(
      `Deseja excluir o produto "${product.name}" e suas ${productVariants.length} variação(ões)?\n\nAs fotos das variações também serão excluídas. Esta ação não pode ser desfeita.`
    );
    if (!confirmed) return;

    setDeletingProductId(product.id);

    try {
      const variantIds = productVariants.map(variant => variant.id);
      let imageRows = [];

      if (variantIds.length) {
        const { data, error } = await supabase
          .from('product_images')
          .select('id, image_url')
          .in('variant_id', variantIds);

        if (error) throw new Error('Erro ao localizar fotos das variações: ' + error.message);
        imageRows = imageRows.concat(data || []);
      }

      const { data: productImages, error: productImagesError } = await supabase
        .from('product_images')
        .select('id, image_url')
        .eq('product_id', product.id);

      if (productImagesError) {
        throw new Error('Erro ao localizar fotos do produto: ' + productImagesError.message);
      }

      imageRows = imageRows.concat(productImages || []);
      imageRows = [...new Map(imageRows.map(image => [image.id, image])).values()];

      const { error: productError } = await supabase
        .from('products')
        .delete()
        .eq('id', product.id);

      if (productError) {
        throw new Error('O banco não permitiu excluir este produto: ' + productError.message);
      }

      if (expandedProductId === product.id) setExpandedProductId(null);

      try {
        await removeImageFiles(imageRows);
        message('Produto, variações e fotos excluídos!');
      } catch (storageError) {
        message('Produto excluído, mas alguns arquivos de foto podem ter permanecido no armazenamento: ' + storageError.message);
      }

      await loadData();
    } catch (error) {
      message(error.message || 'Não foi possível excluir o produto.');
    } finally {
      setDeletingProductId(null);
    }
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
      {/* Cabeçalho do módulo */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12,
        marginBottom: 22
      }}>
        <div>
          <h2 style={{ margin: 0 }}>Produtos</h2>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            style={buttonStyle}
            onClick={loadData}
          >
            <RefreshCw size={16} /> Atualizar
          </button>

          <button
            type="button"
            style={buttonStyle}
            onClick={() => setShowBarcodePrinter(true)}
          >
            <Printer size={16} /> Imprimir etiquetas
          </button>

          <button
            type="button"
            style={primaryButton}
            onClick={() => setShowForm(true)}
          >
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
          <div className="mobile-products-table" style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ textAlign: 'left', opacity: 0.7 }}>
                  <th style={{ padding: 10 }}>Código</th>
                  <th style={{ padding: 10 }}>Produto</th>
                  <th style={{ padding: 10 }}>Categoria</th>
                  <th style={{ padding: 10 }}>Produção</th>
                  <th style={{ padding: 10 }}>Variações</th>
                  <th style={{ padding: 10 }}>Ações</th>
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
                          onClick={() => {
                            setActiveVariantPage(0);
                            if (variantsCarouselRef.current) variantsCarouselRef.current.scrollTo({ left: 0 });
                            setExpandedProductId(current => current === product.id ? null : product.id);
                          }}
                        >
                          <Layers size={15} />
                          {expandedProductId === product.id
                            ? 'Ocultar'
                            : `Ver ${(variantsByProduct[product.id] || []).length}`}
                        </button>
                      </td>
                      <td style={{ padding: 10 }}>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            style={{ ...buttonStyle, padding: 8 }}
                            title="Editar produto"
                            onClick={() => openProductEditor(product)}
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            style={{ ...dangerButton, padding: 8, opacity: deletingProductId === product.id ? 0.5 : 1 }}
                            title="Excluir produto"
                            disabled={deletingProductId === product.id}
                            onClick={() => deleteProduct(product)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>

                    {expandedProductId === product.id && (
                      <tr>
                        <td colSpan={6} className="product-variants-cell" style={{
                          padding: 14,
                          background: 'rgba(113,56,200,0.08)'
                        }}>
                          <strong>Variações de {product.name}</strong>

                          {(variantsByProduct[product.id] || []).length === 0 ? (
                            <p style={{ opacity: 0.7 }}>
                              Nenhuma variação encontrada para este produto.
                            </p>
                          ) : (
                             <>
                            <div
                              className="product-variants-carousel"
                              ref={variantsCarouselRef}
                              onScroll={event => {
                                const width = event.currentTarget.clientWidth || 1;
                                setActiveVariantPage(Math.round(event.currentTarget.scrollLeft / width));
                              }}
                              
                            >
                              {(variantsByProduct[product.id] || []).map(variant => (
                                <div className="product-variant-slide" key={variant.id}>
                                <div className="product-variant-card" style={{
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
                                    display: 'inline-flex', alignItems: 'center', gap: 5,
                                    marginTop: 9, padding: '5px 8px', borderRadius: 20,
                                    fontSize: 11, fontWeight: 700,
                                    color: variant.publication_status === 'published' ? '#86efac' : '#c4b5fd',
                                    background: variant.publication_status === 'published' ? 'rgba(34,197,94,.12)' : 'rgba(139,92,246,.13)'
                                  }}>
                                    {variant.publication_status === 'published' ? 'Publicado na loja' : 'Não publicado'}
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

                                  <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
                                    <button
                                      type="button"
                                      style={{
                                        ...buttonStyle, width: '100%',
                                        color: variant.publication_status === 'published' ? '#fca5a5' : '#86efac',
                                        borderColor: variant.publication_status === 'published' ? 'rgba(248,113,113,.35)' : 'rgba(34,197,94,.35)'
                                      }}
                                      disabled={updatingPublicationId === variant.id}
                                      onClick={() => toggleVariantPublication(variant, product.name)}
                                    >
                                      {variant.publication_status === 'published' ? <EyeOff size={14} /> : <Eye size={14} />}
                                      {updatingPublicationId === variant.id ? 'Atualizando...' : variant.publication_status === 'published' ? 'Retirar da loja' : 'Publicar na loja'}
                                    </button>
                                    <div style={{ display: 'flex', gap: 8 }}>
                                    <button
                                      type="button"
                                      style={{ ...buttonStyle, flex: 1 }}
                                      onClick={() => openVariantEditor(variant)}
                                    >
                                      <Pencil size={14} /> Editar valores
                                    </button>
                                    <button
                                      type="button"
                                      style={{ ...dangerButton, padding: '9px 11px', opacity: deletingVariantId === variant.id ? 0.5 : 1 }}
                                      disabled={deletingVariantId === variant.id}
                                      onClick={() => deleteVariant(variant, product.name)}
                                      title="Excluir variação"
                                    >
                                      <Trash2 size={15} />
                                    </button>
                                    </div>
                                  </div>

                                  <ProductImages
                                    variant={variant}
                                    productName={product.name}
                                    notify={notify}
                                  />
                                </div>
                                </div>
                              ))}
                            </div>
                            <div className="product-variants-pagination" aria-label="Navegação das variações">
                              {(variantsByProduct[product.id] || []).map((variant, index) => (
                                <button
                                  key={variant.id}
                                  type="button"
                                  className={activeVariantPage === index ? 'active' : ''}
                                  aria-label={`Ver variação ${index + 1} de ${(variantsByProduct[product.id] || []).length}`}
                                  aria-current={activeVariantPage === index ? 'true' : undefined}
                                  onClick={() => {
                                    const carousel = variantsCarouselRef.current;
                                    if (carousel) carousel.scrollTo({ left: index * carousel.clientWidth, behavior: 'smooth' });
                                    setActiveVariantPage(index);
                                  }}
                                />
                              ))}
                            </div>
                             </>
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

      {editingProduct && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.75)',
          zIndex: 1200,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 15
        }}>
          <form
            onSubmit={saveProductChanges}
            style={{
              width: '100%',
              maxWidth: 600,
              maxHeight: '92vh',
              overflowY: 'auto',
              background: 'var(--card, #171717)',
              border: '1px solid var(--border, #444)',
              borderRadius: 14,
              padding: 22
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ marginTop: 0 }}>Editar produto</h2>
              <button type="button" style={buttonStyle} onClick={() => setEditingProduct(null)}>
                <X size={18} />
              </button>
            </div>

            <div style={{ marginBottom: 15 }}>
              <label style={labelStyle}>Nome do personagem/produto *</label>
              <input
                style={inputStyle}
                value={productEditForm.name}
                onChange={e => setProductEditForm({ ...productEditForm, name: e.target.value })}
                placeholder="Ex.: Seiya"
                required
              />
            </div>

            <div style={{ marginBottom: 15 }}>
              <label style={labelStyle}>Nome do conjunto/coleção (opcional)</label>
              <input
                style={inputStyle}
                value={productEditForm.collection_name}
                onChange={e => setProductEditForm({ ...productEditForm, collection_name: e.target.value })}
                placeholder="Ex.: Fragmentos do Cosmo"
              />
            </div>

            <div style={{ marginBottom: 15 }}>
              <label style={labelStyle}>Categoria *</label>
              <select
                style={inputStyle}
                value={productEditForm.category_id}
                onChange={e => setProductEditForm({ ...productEditForm, category_id: e.target.value })}
                required
              >
                <option value="">Selecione uma categoria</option>
                {categories.map(category => (
                  <option key={category.id} value={category.id}>
                    {category.main_category || 'Outros'} · {category.main_category || 'Outros'} · {category.name} ({category.prefix})
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
              <div>
                <label style={labelStyle}>Tipo de produto</label>
                <input
                  style={inputStyle}
                  value={productEditForm.product_type}
                  onChange={e => setProductEditForm({ ...productEditForm, product_type: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle}>Produção</label>
                <select
                  style={inputStyle}
                  value={productEditForm.production_type}
                  onChange={e => setProductEditForm({ ...productEditForm, production_type: e.target.value })}
                >
                  <option value="proprio">Produção própria</option>
                  <option value="revenda">Revenda</option>
                </select>
              </div>
            </div>

<div style={{ marginTop: 15 }}>
              <label style={labelStyle}>Descrição</label>
              <textarea
                style={{ ...inputStyle, minHeight: 85 }}
                value={productEditForm.description}
                onChange={e => setProductEditForm({ ...productEditForm, description: e.target.value })}
              />
            </div>

            <div style={{
              borderTop: '1px solid var(--border, #444)',
              margin: '24px 0'
            }} />

            <h3>Adicionar variação a este produto</h3>

            <p style={{ fontSize: 13, opacity: 0.7 }}>
              Cadastre outro acabamento, tamanho ou estilo sem precisar criar um novo produto.
            </p>

            {attributes.length === 0 ? (
              <p style={{ opacity: 0.7 }}>
                Nenhum atributo ativo encontrado. Cadastre atributos na tela Atributos.
              </p>
            ) : (
              <>
                <div style={{
                  border: '1px solid var(--border, #444)',
                  borderRadius: 10,
                  padding: 13,
                  marginBottom: 16
                }}>
                  <strong>Opções liberadas para este produto</strong>
                  <p style={{ fontSize: 12, opacity: 0.7, marginTop: 5 }}>
                    Escolha opções já cadastradas. Elas só aparecerão nas variações deste produto depois de vinculadas aqui.
                  </p>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 9 }}>
                    <select
                      style={inputStyle}
                      value={optionLinkAttributeId}
                      onChange={e => {
                        setOptionLinkAttributeId(e.target.value);
                        setOptionLinkOptionId('');
                      }}
                    >
                      <option value="">Selecione o atributo</option>
                      {attributes.map(attribute => (
                        <option key={attribute.id} value={attribute.id}>{attribute.name}</option>
                      ))}
                    </select>

                    <select
                      style={inputStyle}
                      value={optionLinkOptionId}
                      onChange={e => setOptionLinkOptionId(e.target.value)}
                      disabled={!optionLinkAttributeId}
                    >
                      <option value="">Selecione a opção</option>
                      {options
                        .filter(option => option.attribute_id === optionLinkAttributeId)
                        .filter(option => !productOptionLinks.some(link =>
                          link.product_id === editingProduct.id &&
                          link.attribute_id === optionLinkAttributeId &&
                          link.option_id === option.id
                        ))
                        .map(option => (
                          <option key={option.id} value={option.id}>{option.name}</option>
                        ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    style={{ ...primaryButton, width: '100%', marginTop: 9 }}
                    onClick={addOptionToProduct}
                    disabled={linkingOption || !optionLinkAttributeId || !optionLinkOptionId}
                  >
                    <Plus size={15} />
                    {linkingOption ? 'Vinculando...' : 'Liberar opção para este produto'}
                  </button>

                  <div style={{ marginTop: 13 }}>
                    {attributes.map(attribute => {
                      const linkedOptions = productOptionLinks
                        .filter(link => link.product_id === editingProduct.id && link.attribute_id === attribute.id)
                        .map(link => options.find(option => option.id === link.option_id))
                        .filter(Boolean);

                      if (linkedOptions.length === 0) return null;

                      return (
                        <div key={attribute.id} style={{ marginTop: 8, fontSize: 12 }}>
                          <strong>{attribute.name}:</strong>{' '}
                          {linkedOptions.map(option => option.name).join(', ')}
                        </div>
                      );
                    })}
                    {!productOptionLinks.some(link => link.product_id === editingProduct.id) && (
                      <p style={{ fontSize: 12, opacity: 0.65, marginBottom: 0 }}>
                        Nenhuma opção foi liberada para este produto ainda.
                      </p>
                    )}
                  </div>
                </div>

                <strong style={{ display: 'block', marginBottom: 10 }}>Escolha as opções da nova variação</strong>
                <div style={{ display: 'grid', gap: 12 }}>
                  {attributes.map(attribute => {
                    const linkedOptionIds = productOptionLinks
                      .filter(link => link.product_id === editingProduct.id && link.attribute_id === attribute.id)
                      .map(link => link.option_id);
                    const attributeOptions = options.filter(option =>
                      option.attribute_id === attribute.id && linkedOptionIds.includes(option.id)
                    );

                    if (attributeOptions.length === 0) return null;

                    return (
                      <div key={attribute.id}>
                        <label style={labelStyle}>{attribute.name}</label>
                        <select
                          style={inputStyle}
                          value={newVariantAttributes[attribute.id] || ''}
                          onChange={e => setNewVariantAttributes(current => ({
                            ...current,
                            [attribute.id]: e.target.value
                          }))}
                        >
                          <option value="">Não selecionar</option>
                          {attributeOptions.map(option => (
                            <option key={option.id} value={option.id}>{option.name}</option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            <h4 style={{ marginBottom: 12 }}>Valores da nova variação</h4>

            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: 10
            }}>
              {[
                ['stock_quantity', 'Estoque'],
                ['minimum_stock', 'Estoque mínimo'],
                ['unit_cost', 'Custo unitário (R$)'],
                ['retail_price', 'Preço varejo (R$)'],
                ['wholesale_price', 'Preço atacado (R$)']
              ].map(([field, title]) => (
                <div key={field}>
                  <label style={labelStyle}>{title}</label>
                  <input
                    style={inputStyle}
                    type="number"
                    min="0"
                    step={
                      field === 'stock_quantity' || field === 'minimum_stock'
                        ? '1'
                        : '0.01'
                    }
                    value={newVariantForm[field]}
                    onChange={e => setNewVariantForm(current => ({
                      ...current,
                      [field]: e.target.value
                    }))}
                  />
                </div>
              ))}
            </div>

            <button
              type="button"
              style={{
                ...primaryButton,
                width: '100%',
                marginTop: 16,
                opacity: addingVariant ? 0.6 : 1
              }}
              disabled={addingVariant || saving}
              onClick={addVariantToExistingProduct}
            >
              <Plus size={16} />
              {addingVariant ? 'Adicionando variação...' : 'Adicionar variação ao produto'}
            </button>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 22 }}>
              <button type="button" style={buttonStyle} onClick={() => setEditingProduct(null)} disabled={saving || addingVariant}>
                Cancelar
              </button>
              <button type="submit" style={primaryButton} disabled={saving || addingVariant}>
                <Save size={16} /> {saving ? 'Salvando...' : 'Salvar alterações'}
              </button>
            </div>
          </form>
        </div>
      )}

      {editingVariant && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.75)',
          zIndex: 1200,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 15
        }}>
          <form
            onSubmit={saveVariantChanges}
            style={{
              width: '100%',
              maxWidth: 600,
              maxHeight: '92vh',
              overflowY: 'auto',
              background: 'var(--card, #171717)',
              border: '1px solid var(--border, #444)',
              borderRadius: 14,
              padding: 22
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ marginTop: 0 }}>Editar variação</h2>
                <p style={{ opacity: 0.7, marginTop: -8, fontSize: 13 }}>
                  SKU: {editingVariant.sku || '—'} · Código: {editingVariant.barcode || '—'}
                </p>
              </div>
              <button type="button" style={buttonStyle} onClick={() => setEditingVariant(null)}>
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: 13, opacity: 0.7 }}>
              Os identificadores SKU e código de barras não serão alterados.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
              {[
                ['stock_quantity', 'Estoque'],
                ['minimum_stock', 'Estoque mínimo'],
                ['unit_cost', 'Custo unitário (R$)'],
                ['retail_price', 'Preço varejo (R$)'],
                ['wholesale_price', 'Preço atacado (R$)']
              ].map(([field, title]) => (
                <div key={field}>
                  <label style={labelStyle}>{title}</label>
                  <input
                    style={inputStyle}
                    type="number"
                    min="0"
                    step={field === 'stock_quantity' || field === 'minimum_stock' ? '1' : '0.01'}
                    value={variantEditForm[field]}
                    onChange={e => setVariantEditForm({ ...variantEditForm, [field]: e.target.value })}
                    required
                  />
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 22 }}>
              <button type="button" style={buttonStyle} onClick={() => setEditingVariant(null)} disabled={saving}>
                Cancelar
              </button>
              <button type="submit" style={primaryButton} disabled={saving}>
                <Save size={16} /> {saving ? 'Salvando...' : 'Salvar alterações'}
              </button>
            </div>
          </form>
        </div>
      )}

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
                type="button"
                style={buttonStyle}
                onClick={() => setShowForm(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={createProduct}>
              <h3>1. Dados do produto</h3>

              <div style={{ marginBottom: 15 }}>
                <label style={labelStyle}>Nome do personagem/produto *</label>
                <input
                  style={inputStyle}
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                  placeholder="Ex.: Seiya"
                  required
                />
              </div>

              <div style={{ marginBottom: 15 }}>
                <label style={labelStyle}>Nome do conjunto/coleção (opcional)</label>
                <input
                  style={inputStyle}
                  value={form.collection_name}
                  onChange={e => setForm({ ...form, collection_name: e.target.value })}
                  placeholder="Ex.: Fragmentos do Cosmo"
                />
                <small style={{ display: 'block', marginTop: 6, opacity: 0.65 }}>
                  O nome será exibido como: personagem — conjunto.
                </small>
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
            <h3 style={{ marginTop: 0 }}>Novo tema / franquia</h3>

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

            <div style={{ marginBottom: 15 }}>
              <label style={labelStyle}>Categoria principal *</label>
              <select
                style={inputStyle}
                value={categoryForm.main_category}
                onChange={e => setCategoryForm({ ...categoryForm, main_category: e.target.value })}
                required
              >
                {['Animes','Games','Bandas','HQs','Filmes','Séries','Desenhos','Esportes','Coleções','Outros'].map(item => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
              <small style={{ display: 'block', marginTop: 6, opacity: 0.65 }}>
                A categoria principal organiza a loja e define o estoque mínimo padrão.
              </small>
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

      {/* Janela de impressão de etiquetas: fora dos outros formulários */}
      {showBarcodePrinter && (
        <BarcodeLabelPrinter
          products={products}
          variantsByProduct={variantsByProduct}
          fetchStockEntries={fetchStockEntries}
          fetchReservedConsignmentQuantities={fetchDraftConsignmentQuantities}
          onClose={() => setShowBarcodePrinter(false)}
        />
      )}
    </div>
  );
}
