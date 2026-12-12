const user = { id: 'user-settings-test' };
const tables = {
  company_settings: [],
  itp_equipment: [
    { id: 'eq-1', user_id: user.id, name: 'Epson EcoTank', model: 'L3250', power_watts: 12, acquisition_cost: 900, useful_life_hours: 5000, is_operational: true, include_in_itp: true, notes: '' },
    { id: 'eq-2', user_id: user.id, name: 'Prensa térmica', model: 'A4', power_watts: 800, acquisition_cost: null, useful_life_hours: null, is_operational: false, include_in_itp: false, notes: '' }
  ],
  itp_equipment_items: [{ id: 'link-1', user_id: user.id, equipment_id: 'eq-1' }]
};
window.__settingsMockWrites = [];

function builder(table) {
  let operation = 'select';
  let payload = null;
  let filters = [];
  let single = false;
  const query = {
    select() { return query; },
    eq(key, value) { filters.push([key, value]); return query; },
    order(key, options = {}) { query.orderKey = key; query.ascending = options.ascending !== false; return query; },
    limit(count) { query.limitCount = count; return query; },
    maybeSingle() { single = true; return query; },
    upsert(value) { operation = 'upsert'; payload = value; return query; },
    insert(value) { operation = 'insert'; payload = value; return query; },
    update(value) { operation = 'update'; payload = value; return query; },
    delete() { operation = 'delete'; return query; },
    then(resolve, reject) { return Promise.resolve().then(() => execute()).then(resolve, reject); }
  };
  function execute() {
    const rows = tables[table] || [];
    const matches = rows.filter(row => filters.every(([key, value]) => row[key] === value));
    if (operation === 'select') {
      let data = [...matches];
      if (query.orderKey) data.sort((a,b) => String(a[query.orderKey] || '').localeCompare(String(b[query.orderKey] || '')) * (query.ascending ? 1 : -1));
      if (query.limitCount) data = data.slice(0, query.limitCount);
      return { data: single ? (data[0] || null) : data, error: null };
    }
    window.__settingsMockWrites.push({ table, operation });
    if (operation === 'upsert') {
      const index = rows.findIndex(row => row.user_id === payload.user_id);
      if (index >= 0) rows[index] = { ...rows[index], ...payload }; else rows.push({ id: 'company-1', ...payload });
    } else if (operation === 'insert') {
      rows.push({ id: 'eq-' + (rows.length + 1), ...payload });
    } else if (operation === 'update') {
      matches.forEach(row => Object.assign(row, payload));
    } else if (operation === 'delete') {
      tables[table] = rows.filter(row => !matches.includes(row));
    }
    return { data: null, error: null };
  }
  return query;
}

export const isSupabaseConfigured = true;
export const supabase = {
  auth: { getUser: async () => ({ data: { user }, error: null }) },
  from: (table) => builder(table)
};
