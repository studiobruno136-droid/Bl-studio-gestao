import React from 'react';
import { createRoot } from 'react-dom/client';
import BarcodeLabelPrinter from '../../../src/BarcodeLabelPrinter';

const products = [
  { id: 'product-1', name: 'Quadro de teste A', stock_control_enabled: true },
  { id: 'product-2', name: 'Quadro de teste B', stock_control_enabled: true },
  { id: 'product-custom', name: 'Quadro personalizado sob encomenda', stock_control_enabled: false }
];

const variantsByProduct = {
  'product-1': [
    {
      id: 'variant-1',
      sku: 'QD-TEST-001',
      barcode: 'BL-TEST-001',
      finish: 'Normal',
      size: 'A4',
      stock_quantity: 4,
      attribute_values: [
        { attribute_name: 'Acabamento', option_name: 'Normal' },
        { attribute_name: 'Tamanho', option_name: 'A4' }
      ]
    },
    {
      id: 'variant-2',
      sku: 'QD-TEST-002',
      barcode: 'BL-TEST-002',
      finish: 'Dourado',
      size: 'A3',
      stock_quantity: 0,
      attribute_values: [
        { attribute_name: 'Acabamento', option_name: 'Dourado' },
        { attribute_name: 'Tamanho', option_name: 'A3' }
      ]
    },
    {
      id: 'variant-no-barcode',
      sku: 'QD-TEST-003',
      finish: 'Holográfico',
      size: 'A5',
      stock_quantity: 4
    }
  ],
  'product-2': [
    {
      id: 'variant-4',
      sku: 'QD-TEST-004',
      barcode: 'BL-TEST-004',
      finish: 'Normal',
      size: 'A5',
      stock_quantity: 2
    }
  ],
  'product-custom': [
    {
      id: 'variant-custom',
      sku: 'QD-CUSTOM-001',
      barcode: 'BL-CUSTOM-001',
      stock_quantity: 7
    }
  ]
};

const movements = [
  { variant_id: 'variant-1', movement_type: 'entry', quantity: 5 },
  { variant_id: 'variant-2', movement_type: 'entry', quantity: 2 },
  { variant_id: 'variant-4', movement_type: 'consignment_return', quantity: 1 },
  { variant_id: 'variant-no-barcode', movement_type: 'entry', quantity: 4 },
  { variant_id: 'variant-custom', movement_type: 'production', quantity: 7 },
  { variant_id: 'variant-1', movement_type: 'sale', quantity: 2 }
];

function Harness() {
  const fetchStockEntries = async (start, end) => {
    document.getElementById('query-range').textContent = `${start}|${end}`;
    return movements;
  };

  const fetchReservedConsignmentQuantities = async () => ({
    'variant-1': 1
  });

  return (
    <main>
      <BarcodeLabelPrinter
        products={products}
        variantsByProduct={variantsByProduct}
        fetchStockEntries={fetchStockEntries}
        fetchReservedConsignmentQuantities={fetchReservedConsignmentQuantities}
        onClose={() => {
          document.getElementById('closed').textContent = 'Tela fechada';
        }}
      />
      <p id="closed" aria-live="polite"></p>
      <p id="query-range" aria-live="polite"></p>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<Harness />);
