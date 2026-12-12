const products = [
  { id: 'product-1', name: 'Quadro Levi', code: 'QD-006' },
  { id: 'product-2', name: 'Quadro Naruto', code: 'QD-010' },
  { id: 'product-3', name: 'Quadro One Piece', code: 'QD-015' }
];

const variants = [
  { id: 'variant-1', user_id: 'test-user', product_id: 'product-1', sku: 'QD-006-01', barcode: 'BL-LEVI-01', size: 'A4', finish: 'Dourado', style: 'Normal', stock_quantity: 12, minimum_stock: 3, unit_cost: 5, retail_price: 20, wholesale_price: 12, created_at: '2026-05-01T10:00:00.000Z' },
  { id: 'variant-2', user_id: 'test-user', product_id: 'product-2', sku: 'QD-010-01', barcode: 'BL-NARUTO-01', size: 'A3', finish: 'Preto', style: 'Especial', stock_quantity: 2, minimum_stock: 5, unit_cost: 8, retail_price: 30, wholesale_price: 17, created_at: '2026-05-02T10:00:00.000Z' },
  { id: 'variant-3', user_id: 'test-user', product_id: 'product-3', sku: 'QD-015-01', barcode: 'BL-OP-01', size: 'A5', finish: 'Prata', style: 'Normal', stock_quantity: 0, minimum_stock: 2, unit_cost: 4, retail_price: 20, wholesale_price: 12, created_at: '2026-05-03T10:00:00.000Z' },
  { id: 'variant-4', user_id: 'test-user', product_id: 'product-1', sku: 'QD-006-02', barcode: 'BL-LEVI-02', size: 'A4', finish: 'Holográfico', style: 'Especial', stock_quantity: -2, minimum_stock: 2, unit_cost: 9, retail_price: 30, wholesale_price: 17, created_at: '2026-05-04T10:00:00.000Z' }
];

const movements = [
  { id: 'movement-1', user_id: 'test-user', variant_id: 'variant-1', movement_type: 'entry', quantity: 5, description: 'Reposição inicial', created_at: '2026-05-05T12:00:00.000Z' },
  { id: 'movement-2', user_id: 'test-user', variant_id: 'variant-2', movement_type: 'loss', quantity: 1, description: 'Peça danificada', created_at: '2026-05-06T12:00:00.000Z' }
];

globalThis.__stockMockWrites = [];
globalThis.__stockMockAuthCalls = 0;

class MockQuery {
  constructor(table) {
    this.table = table;
    this.operation = 'select';
    this.payload = null;
    this.sort = null;
    this.maxRows = null;
  }
  select() { return this; }
  order(column, options = {}) { this.sort = { column, ascending: options.ascending !== false }; return this; }
  limit(value) { this.maxRows = value; return this; }
  insert(payload) { this.operation = 'insert'; this.payload = payload; return this; }
  async execute() {
    if (this.operation === 'select') {
      let data = this.table === 'product_variants' ? variants :
        this.table === 'products' ? products :
        this.table === 'stock_movements' ? movements : [];
      data = [...data];
      if (this.sort) {
        const { column, ascending } = this.sort;
        data.sort((a, b) => {
          const result = String(a[column] ?? '').localeCompare(String(b[column] ?? ''));
          return ascending ? result : -result;
        });
      }
      if (this.maxRows != null) data = data.slice(0, this.maxRows);
      return { data, error: null };
    }

    if (this.table === 'stock_movements' && this.operation === 'insert') {
      const item = { id: `movement-${movements.length + 1}`, created_at: '2026-05-07T12:00:00.000Z', ...this.payload };
      movements.unshift(item);
      globalThis.__stockMockWrites.push({ table: this.table, operation: this.operation, payload: this.payload });
      const variant = variants.find(row => row.id === item.variant_id);
      if (variant) {
        const amount = Number(item.quantity);
        if (['sale', 'consignment_out', 'withdrawal', 'loss'].includes(item.movement_type)) {
          variant.stock_quantity = Number(variant.stock_quantity) - amount;
        } else if (item.movement_type === 'adjustment') {
          variant.stock_quantity = Number(variant.stock_quantity) + amount;
        } else {
          variant.stock_quantity = Number(variant.stock_quantity) + amount;
        }
      }
      return { data: null, error: null };
    }
    return { data: null, error: null };
  }
  then(resolve, reject) { return this.execute().then(resolve, reject); }
}

export const supabase = {
  from(table) { return new MockQuery(table); },
  auth: {
    async getUser() {
      globalThis.__stockMockAuthCalls += 1;
      return { data: { user: { id: 'test-user' } }, error: null };
    }
  }
};
