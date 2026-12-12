const products = [
  {
    id: 'product-1',
    name: 'Quadro Demon Slayer',
    code: 'QD-001',
    category_id: 'category-1',
    categories: { name: 'Anime' },
    production_type: 'proprio'
  },
  {
    id: 'product-2',
    name: 'Quadro Batman',
    code: 'QD-002',
    category_id: 'category-2',
    categories: { name: 'HQ' },
    production_type: 'revenda'
  }
];

const categories = [
  { id: 'category-1', name: 'Anime', prefix: 'AN' },
  { id: 'category-2', name: 'HQ', prefix: 'HQ' }
];

const attributes = [
  { id: 'attribute-1', name: 'Acabamento', is_active: true }
];

const options = [
  { id: 'option-1', attribute_id: 'attribute-1', name: 'Normal', is_active: true }
];

const variants = [
  {
    id: 'variant-1',
    product_id: 'product-1',
    sku: 'QD-001-01',
    barcode: 'BL-TEST-001',
    finish: 'Normal',
    size: 'A4',
    stock_quantity: 8,
    minimum_stock: 2,
    unit_cost: 4.5,
    retail_price: 20,
    wholesale_price: 12
  },
  {
    id: 'variant-2',
    product_id: 'product-1',
    sku: 'QD-001-02',
    barcode: 'BL-TEST-002',
    finish: 'Normal',
    size: 'A3',
    stock_quantity: 3,
    minimum_stock: 1,
    unit_cost: 6,
    retail_price: 30,
    wholesale_price: 17
  },
  {
    id: 'variant-3',
    product_id: 'product-2',
    sku: 'QD-002-01',
    barcode: 'BL-TEST-003',
    finish: 'Normal',
    size: 'A4',
    stock_quantity: 5,
    minimum_stock: 1,
    unit_cost: 5,
    retail_price: 25,
    wholesale_price: 15
  }
];

const variantValues = variants.map(variant => ({
  variant_id: variant.id,
  attribute_id: 'attribute-1',
  option_id: 'option-1'
}));

const tableData = {
  products,
  categories,
  attributes,
  attribute_options: options,
  product_variants: variants,
  variant_attribute_values: variantValues,
  product_attribute_options: []
};

globalThis.__productsMockWrites = [];

class ReadOnlyQuery {
  constructor(table) {
    this.table = table;
  }

  select() { return this; }
  order() { return this; }
  eq() { return this; }

  insert() {
    globalThis.__productsMockWrites.push({ table: this.table, operation: 'insert' });
    throw new Error('Operação de escrita bloqueada pelo mock de testes.');
  }

  update() {
    globalThis.__productsMockWrites.push({ table: this.table, operation: 'update' });
    throw new Error('Operação de escrita bloqueada pelo mock de testes.');
  }

  delete() {
    globalThis.__productsMockWrites.push({ table: this.table, operation: 'delete' });
    throw new Error('Operação de escrita bloqueada pelo mock de testes.');
  }

  upsert() {
    globalThis.__productsMockWrites.push({ table: this.table, operation: 'upsert' });
    throw new Error('Operação de escrita bloqueada pelo mock de testes.');
  }

  then(resolve, reject) {
    return Promise.resolve({
      data: tableData[this.table] || [],
      error: null
    }).then(resolve, reject);
  }
}

export const isSupabaseConfigured = true;
export const supabase = {
  from(table) {
    return new ReadOnlyQuery(table);
  },
  rpc(name) {
    globalThis.__productsMockWrites.push({ table: 'rpc', operation: name });
    throw new Error('RPC bloqueada pelo mock de testes.');
  },
  storage: {
    from() {
      throw new Error('Armazenamento bloqueado pelo mock de testes.');
    }
  }
};
