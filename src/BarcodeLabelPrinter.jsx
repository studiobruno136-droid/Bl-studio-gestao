
import React, { useMemo, useState } from 'react';
import JsBarcode from 'jsbarcode';
import { X, Printer, Search, CheckSquare, Square } from 'lucide-react';

export default function BarcodeLabelPrinter({
  products,
  variantsByProduct,
  onClose
}) {
  const [search, setSearch] = useState('');
  const [quantities, setQuantities] = useState({});
  const [offsetX, setOffsetX] = useState('0');
  const [offsetY, setOffsetY] = useState('0');

  const inputStyle = {
    width: '100%',
    padding: '9px 11px',
    border: '1px solid var(--border, #444)',
    borderRadius: 8,
    background: 'var(--card, #171717)',
    color: 'inherit',
    boxSizing: 'border-box'
  };

  const buttonStyle = {
    padding: '9px 12px',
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

  const allVariants = useMemo(() => {
    return products.flatMap(product =>
      (variantsByProduct[product.id] || []).map(variant => ({
        ...variant,
        product_name: product.name || 'Produto sem nome',
        variant_name: (variant.attribute_values || [])
          .map(value => `${value.attribute_name}: ${value.option_name}`)
          .join(' / ') || variant.finish || variant.size || 'Variação'
      }))
    ).filter(variant => variant.barcode);
  }, [products, variantsByProduct]);

  const filteredVariants = allVariants.filter(variant => {
    const term = search.toLowerCase();

    return (
      variant.product_name.toLowerCase().includes(term) ||
      variant.variant_name.toLowerCase().includes(term) ||
      String(variant.sku || '').toLowerCase().includes(term) ||
      String(variant.barcode || '').toLowerCase().includes(term)
    );
  });

  const totalLabels = Object.values(quantities)
    .reduce((total, quantity) => total + Number(quantity || 0), 0);

  const totalSheets = Math.ceil(totalLabels / 33);

  function updateQuantity(id, value) {
    const quantity = Math.max(
      0,
      Math.min(3300, Math.floor(Number(value) || 0))
    );

    setQuantities(current => ({
      ...current,
      [id]: quantity
    }));
  }

  function selectAll() {
    const updated = {};

    filteredVariants.forEach(variant => {
      updated[variant.id] = 1;
    });

    setQuantities(current => ({ ...current, ...updated }));
  }

  function clearSelection() {
    setQuantities({});
  }

  function printLabels() {
    const selected = allVariants.flatMap(variant => {
      const quantity = Number(quantities[variant.id] || 0);

      return Array.from({ length: quantity }, () => variant);
    });

    if (selected.length === 0) {
      alert('Selecione pelo menos uma variação para imprimir.');
      return;
    }

    const popup = window.open('', '_blank');

    if (!popup) {
      alert('O navegador bloqueou a janela de impressão. Permita pop-ups para este site e tente novamente.');
      return;
    }

    const horizontalOffset = Number(offsetX) || 0;
    const verticalOffset = Number(offsetY) || 0;

    popup.document.open();
    popup.document.write(`
      <!DOCTYPE html>
      <html lang="pt-BR">
      <head>
        <meta charset="UTF-8">
        <title>Etiquetas B&L Studio</title>
        <style>
          @page {
            size: A4;
            margin: 0;
          }

          * {
            box-sizing: border-box;
          }

          html, body {
            margin: 0;
            padding: 0;
            background: white;
            color: black;
            font-family: Arial, sans-serif;
          }

          .sheet {
            width: 210mm;
            height: 297mm;
            padding-top: ${8.8 + verticalOffset}mm;
            padding-left: ${9.75 + horizontalOffset}mm;
            overflow: hidden;
            page-break-after: always;
            break-after: page;
          }

          .sheet:last-child {
            page-break-after: auto;
            break-after: auto;
          }

          .grid {
            width: 190.5mm;
            height: 279.4mm;
            display: grid;
            grid-template-columns: repeat(3, 63.5mm);
            grid-template-rows: repeat(11, 25.4mm);
            gap: 0;
          }

          .label {
            width: 63.5mm;
            height: 25.4mm;
            overflow: hidden;
            padding: 1mm 2mm 0.5mm;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: flex-start;
            text-align: center;
          }

          .product {
            width: 100%;
            font-size: 7pt;
            font-weight: bold;
            line-height: 1.1;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          .variant {
            width: 100%;
            font-size: 6pt;
            line-height: 1.1;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            margin-top: 0.4mm;
          }

          .barcode {
            display: block;
            width: 100%;
            height: 10mm;
            margin-top: 0.5mm;
          }

          .barcode-text {
            font-size: 6.5pt;
            line-height: 1;
            letter-spacing: 0.2mm;
            margin-top: 0.3mm;
          }

          @media screen {
            body {
              background: #ddd;
            }

            .sheet {
              margin: 10px auto;
              background: white;
              box-shadow: 0 1px 8px #888;
            }
          }
        </style>
      </head>
      <body>
        <div id="print-root"></div>
      </body>
      </html>
    `);
    popup.document.close();

    const root = popup.document.getElementById('print-root');
    const numberOfSheets = Math.ceil(selected.length / 33);

    for (let sheetIndex = 0; sheetIndex < numberOfSheets; sheetIndex++) {
      const sheet = popup.document.createElement('div');
      sheet.className = 'sheet';

      const grid = popup.document.createElement('div');
      grid.className = 'grid';

      const items = selected.slice(
        sheetIndex * 33,
        (sheetIndex + 1) * 33
      );

      items.forEach(variant => {
        const label = popup.document.createElement('div');
        label.className = 'label';

        const product = popup.document.createElement('div');
        product.className = 'product';
        product.textContent = variant.product_name;

        const variantName = popup.document.createElement('div');
        variantName.className = 'variant';
        variantName.textContent = variant.variant_name;

        const barcode = popup.document.createElementNS(
          'http://www.w3.org/2000/svg',
          'svg'
        );
        barcode.classList.add('barcode');

        const barcodeText = popup.document.createElement('div');
        barcodeText.className = 'barcode-text';
        barcodeText.textContent = variant.barcode;

        try {
          JsBarcode(barcode, String(variant.barcode), {
            format: 'CODE128',
            displayValue: false,
            margin: 0,
            width: 1.15,
            height: 38,
            background: '#ffffff',
            lineColor: '#000000'
          });
        } catch (error) {
          console.error('Erro ao gerar barcode:', error);
          barcodeText.textContent = 'CÓDIGO INVÁLIDO: ' + variant.barcode;
        }

        label.appendChild(product);
        label.appendChild(variantName);
        label.appendChild(barcode);
        label.appendChild(barcodeText);

        grid.appendChild(label);
      });

      sheet.appendChild(grid);
      root.appendChild(sheet);
    }

    popup.focus();

    setTimeout(() => {
      popup.print();
    }, 700);
  }

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      zIndex: 1500,
      background: 'rgba(0,0,0,0.78)',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 12
    }}>
      <div style={{
        width: '100%',
        maxWidth: 850,
        maxHeight: '94vh',
        overflowY: 'auto',
        background: 'var(--card, #171717)',
        border: '1px solid var(--border, #444)',
        borderRadius: 14,
        padding: 20,
        color: 'inherit'
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12
        }}>
          <div>
            <h2 style={{ margin: 0 }}>Imprimir etiquetas</h2>
            <p style={{ opacity: 0.7, fontSize: 13 }}>
              Link 9013 · A4 · 33 etiquetas por folha
            </p>
          </div>

          <button type="button" style={buttonStyle} onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: 10,
          margin: '15px 0'
        }}>
          <div style={{
            padding: 13,
            border: '1px solid var(--border, #444)',
            borderRadius: 9
          }}>
            <div style={{ fontSize: 12, opacity: 0.7 }}>Etiquetas selecionadas</div>
            <strong style={{ fontSize: 23 }}>{totalLabels}</strong>
          </div>

          <div style={{
            padding: 13,
            border: '1px solid var(--border, #444)',
            borderRadius: 9
          }}>
            <div style={{ fontSize: 12, opacity: 0.7 }}>Folhas necessárias</div>
            <strong style={{ fontSize: 23 }}>{totalSheets}</strong>
          </div>

          <div style={{
            padding: 13,
            border: '1px solid var(--border, #444)',
            borderRadius: 9
          }}>
            <div style={{ fontSize: 12, opacity: 0.7 }}>Variações com código</div>
            <strong style={{ fontSize: 23 }}>{allVariants.length}</strong>
          </div>
        </div>

        <div style={{ marginBottom: 12 }}>
          <div style={{ position: 'relative' }}>
            <Search size={17} style={{
              position: 'absolute',
              left: 11,
              top: 11,
              opacity: 0.6
            }} />
            <input
              style={{ ...inputStyle, paddingLeft: 36 }}
              placeholder="Buscar produto, variação, SKU ou código..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          marginBottom: 13
        }}>
          <button type="button" style={buttonStyle} onClick={selectAll}>
            <CheckSquare size={15} /> Selecionar resultados
          </button>

          <button type="button" style={buttonStyle} onClick={clearSelection}>
            <Square size={15} /> Limpar seleção
          </button>
        </div>

        {allVariants.length === 0 ? (
          <p style={{ opacity: 0.7 }}>
            Nenhuma variação com código de barras foi encontrada.
          </p>
        ) : filteredVariants.length === 0 ? (
          <p style={{ opacity: 0.7 }}>
            Nenhuma variação corresponde à busca.
          </p>
        ) : (
          <div style={{
            border: '1px solid var(--border, #444)',
            borderRadius: 9,
            overflow: 'hidden'
          }}>
            {filteredVariants.map(variant => (
              <div key={variant.id} style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr) 95px',
                gap: 12,
                alignItems: 'center',
                padding: 12,
                borderBottom: '1px solid var(--border, #333)'
              }}>
                <div style={{ minWidth: 0 }}>
                  <strong style={{
                    display: 'block',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}>
                    {variant.product_name}
                  </strong>

                  <div style={{ fontSize: 12, opacity: 0.7 }}>
                    {variant.variant_name}
                  </div>

                  <div style={{
                    fontSize: 11,
                    opacity: 0.6,
                    overflowWrap: 'anywhere'
                  }}>
                    Código: {variant.barcode}
                  </div>
                </div>

                <div>
                  <label style={{
                    display: 'block',
                    fontSize: 11,
                    marginBottom: 5,
                    opacity: 0.7
                  }}>
                    Quantidade
                  </label>
                  <input
                    style={inputStyle}
                    type="number"
                    min="0"
                    max="3300"
                    step="1"
                    value={quantities[variant.id] || 0}
                    onChange={e => updateQuantity(variant.id, e.target.value)}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        <div style={{
          borderTop: '1px solid var(--border, #444)',
          marginTop: 18,
          paddingTop: 16
        }}>
          <h3 style={{ marginTop: 0 }}>Ajuste de alinhamento</h3>

          <p style={{ fontSize: 12, opacity: 0.7 }}>
            Use estes ajustes para corrigir a posição da impressão no papel.
            Valores positivos deslocam para a direita ou para baixo.
          </p>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: 12
          }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, marginBottom: 6 }}>
                Ajuste horizontal (mm)
              </label>
              <input
                style={inputStyle}
                type="number"
                step="0.5"
                value={offsetX}
                onChange={e => setOffsetX(e.target.value)}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, marginBottom: 6 }}>
                Ajuste vertical (mm)
              </label>
              <input
                style={inputStyle}
                type="number"
                step="0.5"
                value={offsetY}
                onChange={e => setOffsetY(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div style={{
          display: 'flex',
          justifyContent: 'flex-end',
          flexWrap: 'wrap',
          gap: 8,
          marginTop: 22
        }}>
          <button type="button" style={buttonStyle} onClick={onClose}>
            Cancelar
          </button>

          <button
            type="button"
            style={{
              ...primaryButton,
              opacity: totalLabels === 0 ? 0.5 : 1
            }}
            disabled={totalLabels === 0}
            onClick={printLabels}
          >
            <Printer size={17} /> Imprimir {totalLabels} etiqueta(s)
          </button>
        </div>
      </div>
    </div>
  );
}
