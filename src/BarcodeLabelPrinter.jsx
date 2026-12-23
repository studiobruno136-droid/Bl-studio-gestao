import React, { useEffect, useMemo, useState } from 'react';
import JsBarcode from 'jsbarcode';
import { X, Printer, Search, CalendarDays, RefreshCw, AlertCircle } from 'lucide-react';

const INBOUND_MOVEMENTS = ['entry', 'production', 'return', 'consignment_return', 'adjustment'];

function localDateValue(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function dateStartIso(value) {
  return new Date(`${value}T00:00:00`).toISOString();
}

function dateAfterIso(value) {
  const date = new Date(`${value}T00:00:00`);
  date.setDate(date.getDate() + 1);
  return date.toISOString();
}

export default function BarcodeLabelPrinter({
  products,
  variantsByProduct,
  fetchStockEntries,
  fetchReservedConsignmentQuantities,
  onClose
}) {
  const today = localDateValue();
  const [mode, setMode] = useState('stock');
  const [dateFrom, setDateFrom] = useState(today);
  const [dateTo, setDateTo] = useState(today);
  const [periodVariantIds, setPeriodVariantIds] = useState(null);
  const [periodLoading, setPeriodLoading] = useState(false);
  const [reservedQuantities, setReservedQuantities] = useState(null);
  const [reservationError, setReservationError] = useState('');
  const [periodError, setPeriodError] = useState('');
  const [search, setSearch] = useState('');
  const [labelQuantities, setLabelQuantities] = useState({});
  const [offsetX, setOffsetX] = useState('0');
  const [offsetY, setOffsetY] = useState('0');

  useEffect(() => {
    let active = true;

    async function loadReservations() {
      if (typeof fetchReservedConsignmentQuantities !== 'function') {
        setReservedQuantities({});
        return;
      }

      try {
        const reserved = await fetchReservedConsignmentQuantities();
        if (active) setReservedQuantities(reserved || {});
      } catch (error) {
        if (active) {
          setReservationError(error?.message || 'Não foi possível conferir as remessas em rascunho.');
        }
      }
    }

    loadReservations();
    return () => { active = false; };
  }, [fetchReservedConsignmentQuantities]);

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

  const allStockVariants = useMemo(() => {
    if (reservedQuantities === null) return [];
    return products.flatMap(product =>
      (variantsByProduct[product.id] || []).map(variant => ({
        ...variant,
        product_id: product.id,
        product_name: product.name || 'Produto sem nome',
        stock_control_enabled: product.stock_control_enabled !== false,
        stock_quantity: Math.max(0, Math.floor(Number(variant.stock_quantity || 0) - Number(reservedQuantities[variant.id] || 0))),
        variant_name: (variant.attribute_values || [])
          .map(value => `${value.attribute_name}: ${value.option_name}`)
          .join(' / ') || variant.finish || variant.size || 'Variação'
      }))
    ).filter(variant =>
      variant.stock_control_enabled && variant.stock_quantity > 0
    );
  }, [products, variantsByProduct, reservedQuantities]);

  const activeStockVariants = useMemo(() => {
    if (mode === 'stock') return allStockVariants;
    if (!periodVariantIds) return [];
    const ids = new Set(periodVariantIds);
    return allStockVariants.filter(variant => ids.has(variant.id));
  }, [mode, allStockVariants, periodVariantIds]);

  const printableVariants = activeStockVariants.filter(variant =>
    String(variant.barcode || '').trim()
  );

  useEffect(() => {
    setLabelQuantities(current => {
      const next = { ...current };
      printableVariants.forEach(variant => {
        if (!Object.prototype.hasOwnProperty.call(next, variant.id)) {
          next[variant.id] = variant.stock_quantity;
        }
      });
      return next;
    });
  }, [printableVariants]);

  const filteredVariants = printableVariants.filter(variant => {
    const term = search.trim().toLocaleLowerCase('pt-BR');
    if (!term) return true;
    return [
      variant.product_name,
      variant.variant_name,
      variant.sku,
      variant.barcode
    ].filter(Boolean).join(' ').toLocaleLowerCase('pt-BR').includes(term);
  });

  const totalLabels = printableVariants.reduce(
    (total, variant) => total + Math.max(0, Math.floor(Number(labelQuantities[variant.id] ?? variant.stock_quantity) || 0)), 0
  );
  const totalSheets = Math.ceil(totalLabels / 33);
  const missingBarcodeCount = activeStockVariants.length - printableVariants.length;

  async function loadPeriodEntries() {
    if (!dateFrom || !dateTo || dateFrom > dateTo) {
      setPeriodError('Informe um intervalo de datas válido.');
      setPeriodVariantIds(null);
      return;
    }

    if (typeof fetchStockEntries !== 'function') {
      setPeriodError('Não foi possível consultar o histórico de entradas do estoque.');
      return;
    }

    setPeriodLoading(true);
    setPeriodError('');
    setPeriodVariantIds(null);

    try {
      const movements = await fetchStockEntries(
        dateStartIso(dateFrom),
        dateAfterIso(dateTo)
      );
      const ids = [...new Set((movements || [])
        .filter(item =>
          INBOUND_MOVEMENTS.includes(item.movement_type) &&
          Number(item.quantity || 0) > 0
        )
        .map(item => item.variant_id)
        .filter(Boolean))];

      setPeriodVariantIds(ids);
    } catch (error) {
      setPeriodError(error?.message || 'Erro ao consultar as entradas do estoque.');
    } finally {
      setPeriodLoading(false);
    }
  }

  function printLabels() {
    const selected = printableVariants.flatMap(variant => {
      const quantity = Math.max(0, Math.floor(Number(labelQuantities[variant.id] ?? variant.stock_quantity) || 0));
      return Array.from({ length: quantity }, () => variant);
    });

    if (selected.length === 0) {
      alert('Não há unidades disponíveis com código de barras para imprimir.');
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
          @page { size: A4; margin: 0; }
          * { box-sizing: border-box; }
          html, body {
            margin: 0; padding: 0; background: white; color: black;
            font-family: Arial, sans-serif;
          }
          .sheet {
            width: 210mm; height: 297mm;
            padding-top: ${8.8 + verticalOffset}mm;
            padding-left: ${9.75 + horizontalOffset}mm;
            overflow: hidden; page-break-after: always; break-after: page;
          }
          .sheet:last-child { page-break-after: auto; break-after: auto; }
          .grid {
            width: 190.5mm; height: 279.4mm; display: grid;
            grid-template-columns: repeat(3, 63.5mm);
            grid-template-rows: repeat(11, 25.4mm); gap: 0;
          }
          .label {
            width: 63.5mm; height: 25.4mm; overflow: hidden;
            padding: 1mm 2mm 0.5mm; display: flex; flex-direction: column;
            align-items: center; justify-content: flex-start; text-align: center;
          }
          .product {
            width: 100%; font-size: 7pt; font-weight: bold; line-height: 1.1;
            white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
          }
          .variant {
            width: 100%; font-size: 6pt; line-height: 1.1;
            white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
            margin-top: 0.4mm;
          }
          .barcode { display: block; width: 100%; height: 10mm; margin-top: 0.5mm; }
          .barcode-text { font-size: 6.5pt; line-height: 1; letter-spacing: 0.2mm; margin-top: 0.3mm; }
          @media screen {
            body { background: #ddd; }
            .sheet { margin: 10px auto; background: white; box-shadow: 0 1px 8px #888; }
          }
        </style>
      </head>
      <body><div id="print-root"></div></body>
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
      const items = selected.slice(sheetIndex * 33, (sheetIndex + 1) * 33);

      items.forEach(variant => {
        const label = popup.document.createElement('div');
        label.className = 'label';
        const product = popup.document.createElement('div');
        product.className = 'product';
        product.textContent = variant.product_name;
        const variantName = popup.document.createElement('div');
        variantName.className = 'variant';
        variantName.textContent = variant.variant_name;
        const barcode = popup.document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        barcode.classList.add('barcode');
        const barcodeText = popup.document.createElement('div');
        barcodeText.className = 'barcode-text';
        barcodeText.textContent = variant.barcode;

        try {
          JsBarcode(barcode, String(variant.barcode), {
            format: 'CODE128', displayValue: false, margin: 0,
            width: 1.15, height: 38, background: '#ffffff', lineColor: '#000000'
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
    setTimeout(() => popup.print(), 700);
  }

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 1500,
      background: 'rgba(0,0,0,0.78)', display: 'flex',
      justifyContent: 'center', alignItems: 'center', padding: 12
    }}>
      <div style={{
        width: '100%', maxWidth: 850, maxHeight: '94vh', overflowY: 'auto',
        background: 'var(--card, #171717)', border: '1px solid var(--border, #444)',
        borderRadius: 14, padding: 20, color: 'inherit'
      }}>
        <div style={{
          display: 'flex', justifyContent: 'space-between',
          alignItems: 'center', gap: 12
        }}>
          <div>
            <h2 style={{ margin: 0 }}>Imprimir etiquetas</h2>
            <p style={{ opacity: 0.7, fontSize: 13, marginBottom: 0 }}>
              A4 · 33 etiquetas por folha · 63,5 × 25,4 mm
            </p>
          </div>
          <button type="button" style={buttonStyle} onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: 10, margin: '16px 0'
        }}>
          <button
            type="button"
            style={mode === 'stock' ? primaryButton : buttonStyle}
            onClick={() => { setMode('stock'); setSearch(''); }}
          >
            <Printer size={16} /> Estoque atual para venda
          </button>
          <button
            type="button"
            style={mode === 'period' ? primaryButton : buttonStyle}
            onClick={() => { setMode('period'); setPeriodVariantIds(null); setPeriodError(''); setSearch(''); }}
          >
            <CalendarDays size={16} /> Por período de entrada
          </button>
        </div>

        {mode === 'period' && (
          <section style={{
            padding: 14, border: '1px solid var(--border, #444)',
            borderRadius: 10, marginBottom: 14, display: 'grid', gap: 12
          }}>
            <div>
              <strong>Escolha o período de entrada no estoque</strong>
              <p style={{ margin: '4px 0 0', opacity: 0.7, fontSize: 12 }}>
                A data considera a movimentação que adicionou as unidades ao estoque.
                A quantidade de etiquetas será calculada pelo saldo disponível hoje.
              </p>
            </div>
            <div style={{
              display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: 10
            }}>
              <label style={{ fontSize: 12, display: 'grid', gap: 5 }}>
                Data inicial
                <input type="date" style={inputStyle} value={dateFrom}
                  onChange={event => { setDateFrom(event.target.value); setPeriodVariantIds(null); }} />
              </label>
              <label style={{ fontSize: 12, display: 'grid', gap: 5 }}>
                Data final
                <input type="date" style={inputStyle} value={dateTo}
                  onChange={event => { setDateTo(event.target.value); setPeriodVariantIds(null); }} />
              </label>
            </div>
            <div>
              <button type="button" style={primaryButton}
                disabled={periodLoading || !dateFrom || !dateTo}
                onClick={loadPeriodEntries}>
                <RefreshCw size={15} /> {periodLoading ? 'Consultando...' : 'Buscar lançamentos'}
              </button>
            </div>
            {periodError && <p role="alert" style={{ color: '#f0a0a0', margin: 0, fontSize: 13 }}>{periodError}</p>}
            {periodVariantIds && (
              <p role="status" style={{ color: '#bda1e8', margin: 0, fontSize: 12 }}>
                {activeStockVariants.length} variação(ões) do período ainda possuem saldo disponível para venda.
              </p>
            )}
          </section>
        )}

        {reservedQuantities === null && !reservationError && (
          <p role="status" style={{ fontSize: 12, opacity: 0.75 }}>
            Conferindo unidades separadas para consignação...
          </p>
        )}
        {reservationError && (
          <p role="alert" style={{ color: '#f0a0a0', fontSize: 13 }}>
            {reservationError} A impressão foi bloqueada para evitar etiquetas incorretas.
          </p>
        )}

        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
          gap: 10, margin: '14px 0'
        }}>
          <div style={{ padding: 13, border: '1px solid var(--border, #444)', borderRadius: 9 }}>
            <div style={{ fontSize: 12, opacity: 0.7 }}>Etiquetas na prévia</div>
            <strong style={{ fontSize: 23 }}>{totalLabels}</strong>
          </div>
          <div style={{ padding: 13, border: '1px solid var(--border, #444)', borderRadius: 9 }}>
            <div style={{ fontSize: 12, opacity: 0.7 }}>Folhas necessárias</div>
            <strong style={{ fontSize: 23 }}>{totalSheets}</strong>
          </div>
          <div style={{ padding: 13, border: '1px solid var(--border, #444)', borderRadius: 9 }}>
            <div style={{ fontSize: 12, opacity: 0.7 }}>Variações para etiquetar</div>
            <strong style={{ fontSize: 23 }}>{printableVariants.length}</strong>
          </div>
        </div>

        {missingBarcodeCount > 0 && (
          <div role="status" style={{
            display: 'flex', gap: 8, alignItems: 'flex-start', padding: 11,
            borderRadius: 9, background: '#d6a84b18', border: '1px solid #d6a84b55',
            color: '#e8cf98', fontSize: 12, marginBottom: 12
          }}>
            <AlertCircle size={16} />
            <span>{missingBarcodeCount} variação(ões) com estoque disponível não possuem código de barras e foram deixadas fora da impressão.</span>
          </div>
        )}

        <div style={{ marginBottom: 12, position: 'relative' }}>
          <Search size={17} style={{ position: 'absolute', left: 11, top: 11, opacity: 0.6 }} />
          <input
            style={{ ...inputStyle, paddingLeft: 36 }}
            placeholder="Buscar produto, variação, SKU ou código..."
            value={search}
            onChange={event => setSearch(event.target.value)}
          />
        </div>

        <section style={{
          border: '1px solid var(--border, #444)', borderRadius: 9, overflow: 'hidden'
        }}>
          <div style={{
            padding: 12, background: 'rgba(113,56,200,0.12)',
            borderBottom: '1px solid var(--border, #444)', fontWeight: 700
          }}>
            Prévia da impressão
          </div>
          {mode === 'period' && !periodVariantIds ? (
            <p style={{ padding: 16, opacity: 0.7, fontSize: 13, margin: 0 }}>
              Selecione as datas e clique em “Buscar lançamentos” para montar a prévia.
            </p>
          ) : filteredVariants.length === 0 ? (
            <p style={{ padding: 16, opacity: 0.7, fontSize: 13, margin: 0 }}>
              Nenhum quadro com saldo disponível e código de barras foi encontrado neste modo.
            </p>
          ) : (
            <div>
              {filteredVariants.map(variant => (
                <div key={variant.id} data-testid={`label-preview-${variant.id}`} style={{
                  display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 90px',
                  gap: 12, alignItems: 'center', padding: 12,
                  borderBottom: '1px solid var(--border, #333)'
                }}>
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ display: 'block', overflowWrap: 'anywhere' }}>
                      {variant.product_name}
                    </strong>
                    <div style={{ fontSize: 12, opacity: 0.7 }}>{variant.variant_name}</div>
                    <div style={{ fontSize: 11, opacity: 0.6, overflowWrap: 'anywhere' }}>
                      Código: {variant.barcode}
                    </div>
                    <div style={{ fontSize: 11, opacity: 0.65, marginTop: 4 }}>
                      Disponível no estoque: {variant.stock_quantity}
                    </div>
                  </div>
                  <label style={{ textAlign: 'right', display: 'grid', gap: 5, fontSize: 11 }}>
                    Quantidade para imprimir
                    <input
                      aria-label={`Quantidade de etiquetas para ${variant.product_name} - ${variant.variant_name}`}
                      data-testid={`label-quantity-${variant.id}`}
                      type="number"
                      min="0"
                      step="1"
                      inputMode="numeric"
                      style={{ ...inputStyle, width: 90, textAlign: 'center', justifySelf: 'end', fontSize: 17, fontWeight: 700 }}
                      value={labelQuantities[variant.id] ?? variant.stock_quantity}
                      onChange={event => {
                        const raw = event.target.value;
                        setLabelQuantities(current => ({
                          ...current,
                          [variant.id]: raw === '' ? 0 : Math.max(0, Math.floor(Number(raw) || 0))
                        }));
                      }}
                    />
                  </label>
                </div>
              ))}
            </div>
          )}
        </section>

        <div style={{
          borderTop: '1px solid var(--border, #444)', marginTop: 18, paddingTop: 16
        }}>
          <p style={{ fontSize: 12, opacity: 0.7, marginTop: -6, marginBottom: 14 }}>
            Você pode imprimir mais ou menos etiquetas do que o saldo atual. Isso serve para reimpressões e não altera o estoque.
          </p>
          <h3 style={{ marginTop: 0 }}>Ajuste de alinhamento</h3>
          <p style={{ fontSize: 12, opacity: 0.7 }}>
            Use estes ajustes para corrigir a posição da impressão no papel.
            Valores positivos deslocam para a direita ou para baixo.
          </p>
          <div style={{
            display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: 12
          }}>
            <label style={{ display: 'grid', gap: 6, fontSize: 12 }}>
              Ajuste horizontal (mm)
              <input style={inputStyle} type="number" step="0.5" value={offsetX}
                onChange={event => setOffsetX(event.target.value)} />
            </label>
            <label style={{ display: 'grid', gap: 6, fontSize: 12 }}>
              Ajuste vertical (mm)
              <input style={inputStyle} type="number" step="0.5" value={offsetY}
                onChange={event => setOffsetY(event.target.value)} />
            </label>
          </div>
        </div>

        <div style={{
          display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap',
          gap: 8, marginTop: 22
        }}>
          <button type="button" style={buttonStyle} onClick={onClose}>Cancelar</button>
          <button
            type="button"
            style={{ ...primaryButton, opacity: totalLabels === 0 ? 0.5 : 1 }}
            disabled={totalLabels === 0 || reservedQuantities === null || !!reservationError || (mode === 'period' && !periodVariantIds)}
            onClick={printLabels}
          >
            <Printer size={17} /> Imprimir {totalLabels} etiqueta(s)
          </button>
        </div>
      </div>
    </div>
  );
}
