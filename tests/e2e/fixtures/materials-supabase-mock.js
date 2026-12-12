const materials = [
  { id: 'material-1', user_id: 'test-user', name: 'Papel fotográfico Ultra', category: 'paper', unit: 'sheet', stock_quantity: 19, minimum_stock: 5, package_quantity: 200, package_price: 95.01, notes: 'Papel de alta qualidade', is_active: true },
  { id: 'material-2', user_id: 'test-user', name: 'MDF A4 3mm', category: 'wood', unit: 'piece', stock_quantity: 50, minimum_stock: 10, package_quantity: 50, package_price: 56.90, notes: null, is_active: true },
  { id: 'material-3', user_id: 'test-user', name: 'Vinil holográfico', category: 'vinyl', unit: 'meter', stock_quantity: 0, minimum_stock: 2, package_quantity: 10, package_price: 37.90, notes: null, is_active: true }
];

globalThis.__materialsMockWrites = [];
globalThis.__materialsMockAuthCalls = 0;
globalThis.__materialsLastNotice = '';

class MockQuery {
  constructor(table) { this.table = table; this.operation = 'select'; this.payload = null; this.sort = null; }
  select() { return this; }
  order(column, options = {}) { this.sort = { column, ascending: options.ascending !== false }; return this; }
  insert(payload) { this.operation = 'insert'; this.payload = payload; return this; }
  async execute() {
    if (this.operation === 'select') {
      let data = this.table === 'raw_materials' ? materials : [];
      data = [...data];
      if (this.sort) {
        const { column, ascending } = this.sort;
        data.sort((a, b) => String(a[column] ?? '').localeCompare(String(b[column] ?? '')) * (ascending ? 1 : -1));
      }
      return { data, error: null };
    }
    if (this.table === 'raw_materials') {
      const item = { id: `material-${materials.length + 1}`, stock_quantity: 0, ...this.payload };
      materials.push(item);
      globalThis.__materialsMockWrites.push({ table: this.table, operation: this.operation, payload: this.payload });
      return { data: null, error: null };
    }
    if (this.table === 'raw_material_movements') {
      globalThis.__materialsMockWrites.push({ table: this.table, operation: this.operation, payload: this.payload });
      const material = materials.find(row => row.id === this.payload.raw_material_id);
      if (material) {
        const q = Number(this.payload.quantity);
        if (this.payload.movement_type === 'adjustment') material.stock_quantity = Number(material.stock_quantity) + q;
        else if (this.payload.movement_type === 'consumption') material.stock_quantity = Number(material.stock_quantity) - q;
        else material.stock_quantity = Number(material.stock_quantity) + q;
      }
      return { data: null, error: null };
    }
    return { data: null, error: null };
  }
  then(resolve, reject) { return this.execute().then(resolve, reject); }
}

export const supabase = {
  from(table) { return new MockQuery(table); },
  auth: { async getUser() {
    globalThis.__materialsMockAuthCalls += 1;
    return { data: { user: { id: 'test-user' } }, error: null };
  }}
};
