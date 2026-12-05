
import React, { useState } from 'react';
import { supabase } from './supabase';
import { Plus, Save } from 'lucide-react';

export default function AddProductVariant({
  product,
  attributes,
  options,
  onCreated
}) {
  const [selectedOptions, setSelectedOptions] = useState({});
  const [form, setForm] = useState({
    stock_quantity: '0',
    minimum_stock: '0',
    unit_cost: '0',
    retail_price: '0',
    wholesale_price: '0'
  });
  const [saving, setSaving] = useState(false);
  const [expanded, setExpanded] = useState(false);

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

  function message(text) {
    if (typeof window !== 'undefined') {
      window.alert(text);
    }
  }

  function selectOption(attributeId, optionId) {
    setSelectedOptions(current => ({
      ...current,
      [attributeId]: optionId
    }));
  }

  async function saveVariant(e) {
    e.preventDefault();

    const selected = Object.entries(selectedOptions)
      .filter(([, optionId]) => Boolean(optionId));

    if (selected.length === 0) {
      message('Selecione pelo menos um atributo e uma opção.');
      return;
    }

    const values = selected.map(([attributeId, optionId]) => {
      const attribute = attributes.find(item => item.id === attributeId);
      const option = options.find(item => item.id === optionId);

      if (!attribute || !option || option.attribute_id !== attributeId) {
        return null;
      }

      return {
        attribute_id: attributeId,
        attribute_name: attribute.name,
        option_id: optionId,
        option_name: option.name
      };
    });

    if (values.some(value => !value)) {
      message('Uma das opções selecionadas é inválida. Confira os atributos.');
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
      const value = Number(form[field]);

      if (!Number.isFinite(value) || value < 0) {
        message('Confira os valores: use números iguais ou maiores que zero.');
        return;
      }

      numericValues[field] = value;
    }

    const findValue = names => {
      const found = values.find(value =>
        names.some(name =>
          value.attribute_name.toLowerCase().includes(name)
        )
      );

      return found?.option_name || null;
    };

    setSaving(true);

    try {
      // Confere quais atributos já estão vinculados ao produto.
      const { data: existingLinks, error: linksError } = await supabase
        .from('product_attributes')
        .select('attribute_id')
        .eq('product_id', product.id);

      if (linksError) {
        throw new Error('Erro ao verificar atributos do produto: ' + linksError.message);
      }

      const existingIds = new Set(
        (existingLinks || []).map(item => item.attribute_id)
      );

      const missingLinks = values
        .filter(value => !existingIds.has(value.attribute_id))
        .map(value => ({
          product_id: product.id,
          attribute_id: value.attribute_id
        }));

      // Vincula ao produto somente os atributos que ainda não existem.
      if (missingLinks.length > 0) {
        const { error: linkInsertError } = await supabase
          .from('product_attributes')
          .insert(missingLinks);

        if (linkInsertError) {
          throw new Error('Erro ao vincular atributos ao produto: ' + linkInsertError.message);
        }
      }

      // Não enviamos SKU nem código de barras.
      // O gatilho do Supabase gera os dois automaticamente.
      const { data: newVariant, error: variantError } = await supabase
        .from('product_variants')
        .insert([{
          product_id: product.id,
          size: findValue(['tamanho', 'size']),
          finish: findValue(['acabamento', 'finish']),
          style: findValue(['estilo', 'style']),
          ...numericValues
        }])
        .select()
        .single();

      if (variantError) {
        throw new Error('Erro ao criar a variação: ' + variantError.message);
      }

      // Grava as opções escolhidas para esta variante.
      const attributeRows = values.map(value => ({
        variant_id: newVariant.id,
        attribute_id: value.attribute_id,
        option_id: value.option_id
      }));

      const { error: valuesError } = await supabase
        .from('variant_attribute_values')
        .insert(attributeRows);

      if (valuesError) {
        // Tenta remover a variante recém-criada se o vínculo falhar.
        await supabase
          .from('product_variants')
          .delete()
          .eq('id', newVariant.id);

        throw new Error('Não foi possível salvar os atributos da variação: ' + valuesError.message);
      }

      message(
        `Variação criada com sucesso!\nSKU: ${newVariant.sku || 'gerado pelo banco'}`
      );

      setSelectedOptions({});
      setForm({
        stock_quantity: '0',
        minimum_stock: '0',
        unit_cost: '0',
        retail_price: '0',
        wholesale_price: '0'
      });
      setExpanded(false);

      if (onCreated) {
        await onCreated(newVariant);
      }
    } catch (error) {
      message(error.message || 'Não foi possível criar a variação.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{
      marginTop: 20,
      padding: 15,
      border: '1px solid var(--border, #444)',
      borderRadius: 10,
      background: 'rgba(113,56,200,0.06)'
    }}>
      <button
        type="button"
        style={primaryButton}
        onClick={() => setExpanded(current => !current)}
      >
        <Plus size={16} />
        {expanded ? 'Fechar cadastro de variante' : 'Adicionar variante'}
      </button>

      {expanded && (
        <form onSubmit={saveVariant} style={{ marginTop: 18 }}>
          <h3 style={{ marginTop: 0 }}>Nova variante de {product.name}</h3>

          <p style={{ fontSize: 13, opacity: 0.7 }}>
            Escolha uma opção para cada atributo que deseja utilizar nesta variante.
            Os atributos não selecionados não serão vinculados a ela.
          </p>

          {attributes.length === 0 ? (
            <p>Nenhum atributo ativo encontrado.</p>
          ) : (
            <div style={{ display: 'grid', gap: 12 }}>
              {attributes.map(attribute => {
                const attributeOptions = options.filter(
                  option => option.attribute_id === attribute.id
                );

                return (
                  <div key={attribute.id}>
                    <label style={labelStyle}>{attribute.name}</label>

                    <select
                      style={inputStyle}
                      value={selectedOptions[attribute.id] || ''}
                      onChange={e => selectOption(attribute.id, e.target.value)}
                    >
                      <option value="">Não utilizar este atributo</option>
                      {attributeOptions.map(option => (
                        <option key={option.id} value={option.id}>
                          {option.name}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          )}

          <div style={{
            borderTop: '1px solid var(--border, #444)',
            margin: '20px 0'
          }} />

          <h4>Estoque e preços</h4>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
            gap: 12
          }}>
            {[
              ['stock_quantity', 'Estoque inicial'],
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
                  value={form[field]}
                  onChange={e => setForm(current => ({
                    ...current,
                    [field]: e.target.value
                  }))}
                  required
                />
              </div>
            ))}
          </div>

          <div style={{
            display: 'flex',
            justifyContent: 'flex-end',
            marginTop: 18
          }}>
            <button
              type="submit"
              style={{
                ...primaryButton,
                opacity: saving ? 0.6 : 1
              }}
              disabled={saving}
            >
              <Save size={16} />
              {saving ? 'Salvando...' : 'Salvar nova variante'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
