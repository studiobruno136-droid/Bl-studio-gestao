const customers = [
  { id: 'customer-1', name: 'Ana Silva', customer_type: 'individual', document: '111.111.111-11', phone: '(19) 1111-1111', whatsapp: null, email: 'ana@cliente.test', postal_code: null, address: null, number: null, complement: null, neighborhood: null, city: 'Sumaré', state: 'SP', notes: null, wholesale_status: 'approved', created_at: '2026-01-10T12:00:00.000Z', updated_at: '2026-01-10T12:00:00.000Z' },
  { id: 'customer-2', name: 'Loja Geek', customer_type: 'business', document: '12.345.678/0001-90', phone: '(19) 2222-2222', whatsapp: '(19) 99999-2222', email: 'contato@geek.test', postal_code: null, address: null, number: null, complement: null, neighborhood: null, city: 'Campinas', state: 'SP', notes: 'Cliente atacadista', wholesale_status: 'pending', created_at: '2026-02-10T12:00:00.000Z', updated_at: '2026-02-10T12:00:00.000Z' },
  { id: 'customer-3', name: 'Loja Otaku', customer_type: 'business', document: null, phone: null, whatsapp: null, email: 'otaku@loja.test', postal_code: null, address: null, number: null, complement: null, neighborhood: null, city: 'Sumaré', state: 'SP', notes: null, wholesale_status: 'approved', created_at: '2026-03-10T12:00:00.000Z', updated_at: '2026-03-10T12:00:00.000Z' },
  { id: 'customer-4', name: 'Loja Bloqueada', customer_type: 'business', document: null, phone: null, whatsapp: null, email: null, postal_code: null, address: null, number: null, complement: null, neighborhood: null, city: 'Hortolândia', state: 'SP', notes: null, wholesale_status: 'blocked', created_at: '2026-04-10T12:00:00.000Z', updated_at: '2026-04-10T12:00:00.000Z' }
];

globalThis.__customersMockWrites = [];
globalThis.__customersMockRpcCalls = [];
globalThis.__customersMockRelations = {};
let nextId = 5;

class MockQuery {
  constructor(table) {
    this.table = table;
    this.operation = 'select';
    this.payload = null;
    this.filters = [];
    this.columns = null;
  }
  select(columns) { this.columns = columns; return this; }
  order(column, options = {}) {
    if (this.operation === 'select' && column === 'name' && options.ascending) this.sortByName = true;
    return this;
  }
  eq(column, value) { this.filters.push([column, value]); return this; }
  insert(payload) { this.operation = 'insert'; this.payload = payload; return this; }
  update(payload) { this.operation = 'update'; this.payload = payload; return this; }
  delete() { this.operation = 'delete'; return this; }
  matches(row) { return this.filters.every(([key, value]) => row[key] === value); }
  async execute() {
    if (this.operation === 'select') {
      let data = customers.filter(row => this.matches(row));
      if (this.sortByName) data = [...data].sort((a, b) => a.name.localeCompare(b.name));
      return { data, error: null };
    }
    globalThis.__customersMockWrites.push({ table: this.table, operation: this.operation });
    if (this.operation === 'insert') {
      customers.push({
        id: `customer-${nextId++}`,
        created_at: '2026-05-01T12:00:00.000Z',
        ...this.payload
      });
      return { data: null, error: null };
    }
    const index = customers.findIndex(row => this.matches(row));
    if (this.operation === 'update') {
      if (index < 0) return { data: null, error: null };
      customers[index] = { ...customers[index], ...this.payload };
      return { data: customers[index], error: null };
    }
    if (this.operation === 'delete') {
      if (index >= 0) customers.splice(index, 1);
      return { data: null, error: null };
    }
    return { data: null, error: null };
  }
  then(resolve, reject) { return this.execute().then(resolve, reject); }
}

export const supabase = {
  from(table) { return new MockQuery(table); },
  async rpc(name, args) {
    globalThis.__customersMockRpcCalls.push({ name, args });
    return { data: globalThis.__customersMockRelations[args?.p_customer_id] || [], error: null };
  }
};
