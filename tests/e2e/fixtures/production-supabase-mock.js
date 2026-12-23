const orders = [
  { id: 'order-1', user_id: 'test-user', order_number: 101, status: 'waiting', destination: 'Estoque próprio', confirmation_date: '2026-12-10', due_date: '2026-12-20', notes: 'Reposição semanal', created_at: '2026-12-10T10:00:00Z' },
  { id: 'order-2', user_id: 'test-user', order_number: 100, status: 'ready', destination: 'Pedido de cliente', confirmation_date: '2026-12-09', due_date: null, notes: 'Pedido urgente', created_at: '2026-12-09T10:00:00Z' }
];
const items = [
  { id: 'item-1', user_id: 'test-user', production_order_id: 'order-1', variant_id: 'variant-1', quantity_requested: 10, quantity_produced: 4, unit_cost_snapshot: 2.5, notes: null },
  { id: 'item-2', user_id: 'test-user', production_order_id: 'order-2', variant_id: 'variant-2', quantity_requested: 5, quantity_produced: 5, unit_cost_snapshot: 3, notes: null }
];
const products = [
  { id: 'product-1', name: 'Quadro Levi', code: 'QD-001', production_type: 'producao' },
  { id: 'product-2', name: 'Quadro Mikasa', code: 'QD-002', production_type: 'producao' },
  { id: 'product-3', name: 'Caneca pronta', code: 'RV-001', production_type: 'revenda' }
];
const variants = [
  { id: 'variant-1', product_id: 'product-1', finish: 'Normal', size: 'A4', sku: 'QD-001-01', unit_cost: 2.5, created_at: '2026-12-01T10:00:00Z' },
  { id: 'variant-2', product_id: 'product-2', finish: 'Dourado', size: 'A4', sku: 'QD-002-01', unit_cost: 3, created_at: '2026-12-02T10:00:00Z' },
  { id: 'variant-3', product_id: 'product-3', finish: 'Branca', size: 'Único', sku: 'RV-001-01', unit_cost: 4, created_at: '2026-12-03T10:00:00Z' }
];

globalThis.__productionMockBomItems = [{ id: 'bom-1', variant_id: 'variant-1' }];
globalThis.__productionMockWrites = [];
globalThis.__productionLastNotice = '';
globalThis.__productionMockAuthCalls = 0;
globalThis.__productionMockSuppressUpdates = false;

class MockQuery {
  constructor(table) { this.table = table; this.operation = 'select'; this.payload = null; this.filters = []; this.sort = null; this.singleResult = false; }
  select() { return this; }
  order(column, options = {}) { this.sort = { column, ascending: options.ascending !== false }; return this; }
  insert(payload) { this.operation = 'insert'; this.payload = payload; return this; }
  update(payload) { this.operation = 'update'; this.payload = payload; return this; }
  delete() { this.operation = 'delete'; return this; }
  eq(column, value) { this.filters.push([column, value]); return this; }
  single() { this.singleResult = true; return this.execute(); }
  matches(row) { return this.filters.every(([key, value]) => row[key] === value); }
  async execute() {
    const tableData = { production_orders: orders, production_items: items, products, product_variants: variants, product_bom_items: globalThis.__productionMockBomItems }[this.table] || [];
    let data = null;
    if (this.operation === 'select') {
      data = tableData.filter(row => this.matches(row)).map(row => ({ ...row }));
      if (this.sort) {
        const { column, ascending } = this.sort;
        data.sort((a,b) => String(a[column] ?? '').localeCompare(String(b[column] ?? '')) * (ascending ? 1 : -1));
      }
    } else if (this.operation === 'insert') {
      const rows = Array.isArray(this.payload) ? this.payload : [this.payload];
      const inserted = rows.map((payload, index) => ({
        id: `${this.table}-${Date.now()}-${index}`,
        ...(this.table === 'production_orders' ? { order_number: Math.max(0, ...orders.map(o => Number(o.order_number))) + 1, created_at: new Date().toISOString() } : {}),
        ...payload
      }));
      tableData.push(...inserted);
      globalThis.__productionMockWrites.push({ table: this.table, operation: this.operation, payload: this.payload });
      data = inserted;
    } else if (this.operation === 'update') {
      const changed = globalThis.__productionMockSuppressUpdates
        ? []
        : tableData.filter(row => this.matches(row));
      changed.forEach(row => Object.assign(row, this.payload));
      globalThis.__productionMockWrites.push({ table: this.table, operation: this.operation, payload: this.payload, filters: this.filters });
      data = changed;
    } else if (this.operation === 'delete') {
      const removed = tableData.filter(row => this.matches(row));
      for (const row of removed) tableData.splice(tableData.indexOf(row), 1);
      globalThis.__productionMockWrites.push({ table: this.table, operation: this.operation, filters: this.filters });
      data = removed;
    }
    return { data: this.singleResult ? (data?.[0] || null) : data, error: null };
  }
  then(resolve, reject) { return this.execute().then(resolve, reject); }
}

export const supabase = {
  from(table) { return new MockQuery(table); },
  auth: { async getUser() {
    globalThis.__productionMockAuthCalls += 1;
    return { data: { user: { id: 'test-user' } }, error: null };
  }}
};
