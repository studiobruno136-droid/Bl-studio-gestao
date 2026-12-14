const tables = {
  product_variants: [
    { id: 'variant-1', product_id: 'product-1', sku: 'QD-006-08', size: 'A4', finish: 'Normal', style: 'Normal', retail_price: 20, itp_unit_cost: 2.5, unit_cost: 2.5, itp_profile_id: 'profile-1' }
  ],
  raw_materials: [
    { id: 'material-1', name: 'Papel fotográfico Ultra', unit: 'sheet', package_quantity: 200, package_price: 95.01, is_active: true },
    { id: 'material-2', name: 'MDF A4 3mm', unit: 'piece', package_quantity: 50, package_price: 56.9, is_active: true }
  ],
  itp_material_items: [
    { id: 'bom-1', user_id: 'test-user', itp_profile_id: 'profile-1', raw_material_id: 'material-1', quantity_required: 1 }
  ],
  itp_settings: [{ id: 'settings-1', hourly_labor_rate: 15 }],
  itp_profiles: [
    { id: 'profile-1', name: 'Ficha A4 Normal', is_active: true, production_time_minutes: 6, production_batch_quantity: 1, min_margin: 30 }
  ],
  itp_cost_items: [
    { id: 'cost-1', itp_profile_id: 'profile-1', name: 'Fita', cost_type: 'fixed', unit_cost: 0.1 }
  ],
  itp_equipment: [
    { id: 'equipment-1', name: 'Epson L3250', is_operational: true, include_in_itp: true }
  ],
  itp_equipment_items: [
    { id: 'equipment-link-1', itp_profile_id: 'profile-1', equipment_id: 'equipment-1', include_energy: true, include_maintenance: false, include_depreciation: false }
  ],
  itp_variant_cost_calculation: [
    { variant_id: 'variant-1', material_cost: 0.47505, labor_cost: 1.5, equipment_cost: 0.02, additional_cost: 0.1, total_unit_cost: 2.09505, is_cost_complete: true, missing_material_count: 0, missing_equipment_data_count: 0, missing_additional_cost_count: 0 }
  ]
};

globalThis.__itpWrites = [];
globalThis.__itpAuthCalls = 0;

class Query {
  constructor(table) {
    this.table = table;
    this.op = 'select';
    this.payload = null;
    this.filters = [];
    this.excluded = [];
    this.sort = null;
  }
  select() { return this; }
  eq(key, value) { this.filters.push([key, value]); return this; }
  neq(key, value) { this.excluded.push([key, value]); return this; }
  order(key, options = {}) { this.sort = [key, options.ascending !== false]; return this; }
  insert(payload) { this.op = 'insert'; this.payload = payload; return this; }
  update(payload) { this.op = 'update'; this.payload = payload; return this; }
  delete() { this.op = 'delete'; return this; }
  async execute(single = false) {
    const rows = tables[this.table] || [];
    if (this.op === 'select') {
      let data = rows.filter(row =>
        this.filters.every(([key, value]) => row[key] === value) &&
        this.excluded.every(([key, value]) => row[key] !== value)
      );
      if (this.sort) {
        const [key, ascending] = this.sort;
        data = [...data].sort((a, b) =>
          String(a[key] ?? '').localeCompare(String(b[key] ?? '')) * (ascending ? 1 : -1)
        );
      }
      return { data: single ? (data[0] || null) : data, error: null };
    }
    if (this.op === 'insert') {
      const list = Array.isArray(this.payload) ? this.payload : [this.payload];
      list.forEach((row, index) => rows.push({
        id: row.id || this.table.replaceAll('_', '-') + '-' + (rows.length + index + 1),
        ...row
      }));
      globalThis.__itpWrites.push({ table: this.table, operation: this.op, payload: this.payload });
      return { data: null, error: null };
    }
    const matches = rows.filter(row => this.filters.every(([key, value]) => row[key] === value));
    if (this.op === 'update') matches.forEach(row => Object.assign(row, this.payload));
    if (this.op === 'delete') tables[this.table] = rows.filter(row => !matches.includes(row));
    globalThis.__itpWrites.push({ table: this.table, operation: this.op, payload: this.payload, filters: this.filters });
    return { data: null, error: null };
  }
  then(resolve, reject) { return this.execute().then(resolve, reject); }
  maybeSingle() { return this.execute(true); }
}

export const isSupabaseConfigured = true;

export const supabase = {
  from(table) { return new Query(table); },
  auth: {
    async getUser() {
      globalThis.__itpAuthCalls++;
      return { data: { user: { id: 'test-user' } }, error: null };
    }
  }
};
