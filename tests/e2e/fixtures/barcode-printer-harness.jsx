import React from 'react';
import { createRoot } from 'react-dom/client';
import BarcodeLabelPrinter from '../../../src/BarcodeLabelPrinter';

const products = [
  { id: 'product-1', name: 'Quadro de teste A' },
  { id: 'product-2', name: 'Quadro de teste B' }
];

const variantsByProduct = {
  'product-1': [
    {
      id: 'variant-1',
      sku: 'QD-TEST-001',
      barcode: 'BL-TEST-001',
      finish: 'Normal',
      size: 'A4',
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
      attribute_values: [
        { attribute_name: 'Acabamento', option_name: 'Dourado' },
        { attribute_name: 'Tamanho', option_name: 'A3' }
      ]
    },
    {
      id: 'variant-no-barcode',
      sku: 'QD-TEST-003',
      finish: 'Holográfico',
      size: 'A5'
    }
  ],
  'product-2': [
    {
      id: 'variant-4',
      sku: 'QD-TEST-004',
      barcode: 'BL-TEST-004',
      finish: 'Normal',
      size: 'A5'
    }
  ]
};

function Harness() {
  return (
    <main>
      <BarcodeLabelPrinter
        products={products}
        variantsByProduct={variantsByProduct}
        onClose={() => {
          document.getElementById('closed').textContent = 'Tela fechada';
        }}
      />
      <p id="closed" aria-live="polite"></p>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<Harness />);
