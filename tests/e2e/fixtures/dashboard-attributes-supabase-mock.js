const attributes = [
  { id: 'attribute-color', name: 'Cor', is_active: true, created_at: '2026-01-01', attribute_options: [
    { id: 'option-black', name: 'Preto', is_active: true, created_at: '2026-01-01' },
    { id: 'option-white', name: 'Branco', is_active: true, created_at: '2026-01-02' }
  ]},
  { id: 'attribute-size', name: 'Tamanho', is_active: true, created_at: '2026-01-02', attribute_options: [
    { id: 'option-a4', name: 'A4', is_active: true, created_at: '2026-01-02' }
  ]}
];
const counts = { products: 12, raw_materials: 5, production_orders: 3, sales: 8 };
let nextId = 1;
window.__dashboardAttributesMock = { attributes, counts };
window.__dashboardAttributesWrites = [];

function makeQuery(table) {
  let operation = 'select';
  let payload = null;
  const filters = [];
  const query = {
    select(columns, options) { operation = 'select'; query.options = options || null; return query; },
    order() { return query; },
    eq(column, value) { filters.push([column, value]); return query; },
    insert(value) { operation = 'insert'; payload = value; return query; },
    update(value) { operation = 'update'; payload = value; return query; },
    then(resolve, reject) {
      try {
        let result = { data: null, error: null, count: null };
        if (table === 'attributes') {
          if (operation === 'select') {
            let rows = attributes.filter(row => filters.every(([key, value]) => row[key] === value));
            result.data = rows.map(row => ({ ...row, attribute_options: row.attribute_options.map(option => ({ ...option })) }));
          } else if (operation === 'insert') {
            const row = { id: 'attribute-new-' + nextId++, name: payload.name, is_active: true, created_at: new Date().toISOString(), attribute_options: [] };
            attributes.push(row);
            window.__dashboardAttributesWrites.push({ table, operation, payload });
            result.data = [row];
          } else if (operation === 'update') {
            const row = attributes.find(item => filters.every(([key, value]) => item[key] === value));
            if (row) Object.assign(row, payload);
            window.__dashboardAttributesWrites.push({ table, operation, payload, filters });
          }
        } else if (table === 'attribute_options') {
          if (operation === 'insert') {
            const parent = attributes.find(item => item.id === payload.attribute_id);
            if (parent) parent.attribute_options.push({ id: 'option-new-' + nextId++, name: payload.name, is_active: true, created_at: new Date().toISOString() });
            window.__dashboardAttributesWrites.push({ table, operation, payload });
          } else if (operation === 'update') {
            for (const parent of attributes) {
              const option = parent.attribute_options.find(item => filters.every(([key, value]) => item[key] === value));
              if (option) Object.assign(option, payload);
            }
            window.__dashboardAttributesWrites.push({ table, operation, payload, filters });
          }
        } else if (counts[table] !== undefined) {
          result.count = counts[table];
        }
        return Promise.resolve(result).then(resolve, reject);
      } catch (error) { return Promise.reject(error).then(resolve, reject); }
    }
  };
  return query;
}

export const isSupabaseConfigured = true;
export const supabase = {
  auth: {
    getSession: async () => ({ data: { session: { user: { email: 'teste@blstudio.local' } } } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signOut: async () => ({ error: null }),
    mfa: {
      listFactors: async () => ({
        data: { all: [], totp: [], phone: [] },
        error: null
      }),
      getAuthenticatorAssuranceLevel: async () => ({
        data: { currentLevel: 'aal1', nextLevel: 'aal1' },
        error: null
      })
    }
  },
  from: makeQuery,
  channel() {
    const channel = {
      on() { return channel; },
      subscribe() { return channel; }
    };
    return channel;
  },
  removeChannel() { return Promise.resolve('ok'); }
};
