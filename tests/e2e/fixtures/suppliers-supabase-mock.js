const suppliers = [
  { id: 'supplier-1', name: 'Papelaria Alfa', document: null, phone: '(11) 1111-1111', whatsapp: null, email: 'contato@alfa.test', city: 'Sumaré', state: 'SP', created_at: '2026-01-10T12:00:00.000Z' },
  { id: 'supplier-2', name: 'MDF Beta', document: '12.345.678/0001-90', phone: null, whatsapp: '(11) 99999-9999', email: null, city: 'Campinas', state: 'SP', created_at: '2026-02-10T12:00:00.000Z' }
];
globalThis.__suppliersMockWrites = [];
let nextId = 3;

class MockQuery {
  constructor(table) { this.table = table; this.operation = 'select'; this.payload = null; this.filters = []; }
  select() { return this; }
  order(column, options = {}) {
    if (this.operation === 'select' && column === 'name' && options.ascending) {
      this.sortByName = true;
    }
    return this;
  }
  eq(column, value) { this.filters.push([column, value]); return this; }
  insert(payload) { this.operation = 'insert'; this.payload = payload; return this; }
  update(payload) { this.operation = 'update'; this.payload = payload; return this; }
  delete() { this.operation = 'delete'; return this; }
  matches(row) { return this.filters.every(([key, value]) => row[key] === value); }
  async execute() {
    const rows = suppliers;
    if (this.operation === 'select') {
      let data = rows.filter(row => this.matches(row));
      if (this.sortByName) data = [...data].sort((a, b) => a.name.localeCompare(b.name));
      return { data, error: null };
    }
    globalThis.__suppliersMockWrites.push({ table: this.table, operation: this.operation });
    if (this.operation === 'insert') {
      rows.push({ id: `supplier-${nextId++}`, created_at: new Date('2026-03-01T12:00:00.000Z').toISOString(), ...this.payload });
      return { data: null, error: null };
    }
    const index = rows.findIndex(row => this.matches(row));
    if (this.operation === 'update') {
      if (index < 0) return { data: null, error: null };
      rows[index] = { ...rows[index], ...this.payload };
      return { data: rows[index], error: null };
    }
    if (this.operation === 'delete') {
      if (index >= 0) rows.splice(index, 1);
      return { data: null, error: null };
    }
    return { data: null, error: null };
  }
  async maybeSingle() {
    const result = await this.execute();
    return { data: Array.isArray(result.data) ? result.data[0] || null : result.data, error: result.error };
  }
  then(resolve, reject) { return this.execute().then(resolve, reject); }
}

export const supabase = {
  from(table) { return new MockQuery(table); },
  auth: { async getUser() { return { data: { user: { id: 'user-test-only' } }, error: null }; } }
};
