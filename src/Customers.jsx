
import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Edit3,
  Plus,
  RefreshCw,
  Search,
  UserRound,
  Users,
  X,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { supabase } from './supabase';

const EMPTY_FORM = {
  name: '',
  customer_type: 'individual',
  document: '',
  phone: '',
  whatsapp: '',
  email: '',
  postal_code: '',
  address: '',
  number: '',
  complement: '',
  neighborhood: '',
  city: '',
  state: '',
  notes: '',
  wholesale_status: 'approved',
};

const STATUS_LABELS = {
  pending: 'Aguardando aprovação',
  approved: 'Aprovado',
  blocked: 'Bloqueado',
};

const styles = `
.blc-customers { color:#eee8f5; width:100%; }
.blc-customers * { box-sizing:border-box; }
.blc-customers .blc-muted { color:#a99bb9; }
.blc-customers .blc-stats { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px; margin:18px 0; }
.blc-customers .blc-stat { background:#1a1424; border:1px solid #352747; border-radius:13px; padding:16px; }
.blc-customers .blc-stat strong { display:block; font-size:25px; margin-top:8px; }
.blc-customers .blc-stat-detail { display:block; margin-top:7px; font-size:13px; color:#a99bb9; }
.blc-customers .blc-toolbar { display:flex; flex-wrap:wrap; gap:10px; align-items:center; margin:18px 0; }
.blc-customers input, .blc-customers select, .blc-customers textarea { width:100%; background:#110d19; border:1px solid #49365f; color:#eee8f5; border-radius:9px; padding:11px 12px; outline:none; font:inherit; }
.blc-customers input:focus, .blc-customers select:focus, .blc-customers textarea:focus { border-color:#bd94ff; }
.blc-customers .blc-search { flex:1 1 230px; position:relative; }
.blc-customers .blc-search input { padding-left:38px; }
.blc-customers .blc-search svg { position:absolute; left:12px; top:13px; color:#a99bb9; }
.blc-customers .blc-select { flex:0 1 190px; }
.blc-customers button { cursor:pointer; border:0; border-radius:9px; padding:11px 14px; font:inherit; font-weight:600; display:inline-flex; align-items:center; justify-content:center; gap:8px; }
.blc-customers button:disabled { opacity:.55; cursor:not-allowed; }
.blc-customers .blc-primary { background:#8958c7; color:white; }
.blc-customers .blc-secondary { background:#241a32; color:#e8dcf5; border:1px solid #49365f; }
.blc-customers .blc-icon-btn { background:#241a32; color:#d8c1f5; border:1px solid #49365f; padding:8px; }
.blc-customers .blc-delete-btn { background:#3a202b; color:#ffb7c0; border:1px solid #75404d; padding:8px; }
.blc-customers .blc-list { display:grid; gap:10px; }
.blc-customers .blc-customer { background:#1a1424; border:1px solid #352747; border-radius:12px; padding:15px; display:flex; justify-content:space-between; align-items:center; gap:14px; }
.blc-customers .blc-customer-main { display:flex; align-items:center; gap:12px; min-width:0; }
.blc-customers .blc-avatar { width:42px; height:42px; flex:0 0 42px; display:grid; place-items:center; border-radius:11px; background:#30213f; color:#bd94ff; }
.blc-customers .blc-customer-name { font-weight:700; overflow-wrap:anywhere; }
.blc-customers .blc-meta { color:#a99bb9; font-size:13px; margin-top:5px; overflow-wrap:anywhere; }
.blc-customers .blc-pill { display:inline-flex; border-radius:30px; padding:5px 9px; font-size:11px; font-weight:700; margin-top:7px; }
.blc-customers .blc-approved { background:#203b31; color:#8cdbb4; }
.blc-customers .blc-pending { background:#4a3423; color:#f0bf82; }
.blc-customers .blc-blocked { background:#4a292f; color:#f0a6ad; }
.blc-customers .blc-empty { padding:35px 15px; text-align:center; background:#1a1424; border:1px dashed #49365f; border-radius:12px; color:#a99bb9; }
.blc-customers .blc-overlay { position:fixed; inset:0; z-index:1000; background:#08060dcc; display:flex; align-items:center; justify-content:center; padding:18px; }
.blc-customers .blc-modal { width:min(760px,100%); max-height:92vh; overflow:auto; background:#1a1424; border:1px solid #49365f; border-radius:15px; padding:20px; box-shadow:0 20px 70px #0009; }
.blc-customers .blc-confirm-modal { width:min(460px,100%); }
.blc-customers .blc-modal-head { display:flex; justify-content:space-between; align-items:center; gap:12px; margin-bottom:18px; }
.blc-customers .blc-modal-head h3 { margin:0; font-size:19px; }
.blc-customers .blc-fields { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:13px; }
.blc-customers .blc-field { display:flex; flex-direction:column; gap:6px; min-width:0; }
.blc-customers .blc-field label { color:#c9bad8; font-size:13px; }
.blc-customers .blc-full { grid-column:1/-1; }
.blc-customers .blc-actions { display:flex; justify-content:flex-end; flex-wrap:wrap; gap:9px; margin-top:20px; }
.blc-customers .blc-loading { padding:30px; text-align:center; color:#a99bb9; }
.blc-customers .blc-delete-warning { background:#35232b; border:1px solid #75404d; color:#f3c2c8; border-radius:10px; padding:13px; margin:14px 0; font-size:13px; line-height:1.5; }
.blc-customers .blc-delete-title { display:flex; align-items:center; gap:10px; color:#ffb7c0; margin-bottom:12px; }
.blc-customers .blc-delete-title svg { flex-shrink:0; }
@media(max-width:650px) {
 .blc-customers .blc-stats { grid-template-columns:1fr 1fr; }
 .blc-customers .blc-stats .blc-stat:last-child { grid-column:1/-1; }
 .blc-customers .blc-fields { grid-template-columns:1fr; }
 .blc-customers .blc-full { grid-column:auto; }
 .blc-customers .blc-customer { align-items:flex-start; }
 .blc-customers .blc-customer .blc-icon-btn,
 .blc-customers .blc-customer .blc-delete-btn { flex:0 0 auto; }
}
`;

function StatusPill({ status }) {
  const value = status || 'approved';
  const className =
    value === 'approved'
      ? 'blc-approved'
      : value === 'blocked'
        ? 'blc-blocked'
        : 'blc-pending';

  return (
    <span className={`blc-pill ${className}`}>
      {STATUS_LABELS[value] || STATUS_LABELS.pending}
    </span>
  );
}

export default function Customers({ notify = () => {} }) {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [deletingCustomer, setDeletingCustomer] = useState(null);

  const load = async () => {
    setLoading(true);

    const { data, error } = await supabase
      .from('customers')
      .select(
        'id, name, customer_type, document, phone, whatsapp, email, postal_code, address, number, complement, neighborhood, city, state, notes, wholesale_status, created_at, updated_at'
      )
      .order('name', { ascending: true });

    if (error) {
      notify('Não foi possível carregar os clientes: ' + error.message);
      setCustomers([]);
    } else {
      setCustomers(data || []);
    }

    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR');

    return customers.filter((customer) => {
      const matchesSearch =
        !term ||
        [
          customer.name,
          customer.document,
          customer.phone,
          customer.whatsapp,
          customer.email,
          customer.city,
          customer.state,
        ].some((value) =>
          String(value || '').toLocaleLowerCase('pt-BR').includes(term)
        );

      const matchesType =
        typeFilter === 'all' || customer.customer_type === typeFilter;

      const matchesStatus =
        statusFilter === 'all' ||
        (customer.customer_type === 'business' &&
          (customer.wholesale_status || 'approved') === statusFilter);

      return matchesSearch && matchesType && matchesStatus;
    });
  }, [customers, search, typeFilter, statusFilter]);

  const individuals = customers.filter(
    (item) => item.customer_type === 'individual'
  ).length;

  const businesses = customers.filter(
    (item) => item.customer_type === 'business'
  ).length;

  const pending = customers.filter(
    (item) =>
      item.customer_type === 'business' &&
      (item.wholesale_status || 'approved') === 'pending'
  ).length;

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const openNew = (type = 'individual') => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, customer_type: type });
    setShowForm(true);
  };

  const openEdit = (customer) => {
    setEditing(customer);
    setForm({
      ...EMPTY_FORM,
      ...customer,
      wholesale_status: customer.wholesale_status || 'approved',
    });
    setShowForm(true);
  };

  const closeForm = () => {
    if (busy) return;
    setShowForm(false);
    setEditing(null);
    setForm(EMPTY_FORM);
  };

  const save = async (event) => {
    event.preventDefault();

    const clean = (value) => String(value ?? '').trim();
    const name = clean(form.name);

    if (!name) {
      notify(
        form.customer_type === 'business'
          ? 'Informe o nome da loja.'
          : 'Informe o nome do cliente.'
      );
      return;
    }

    if (form.customer_type === 'business' && !form.wholesale_status) {
      notify('Selecione a situação do lojista.');
      return;
    }

    const payload = {
      name,
      customer_type: form.customer_type,
      document: clean(form.document) || null,
      phone: clean(form.phone) || null,
      whatsapp: clean(form.whatsapp) || null,
      email: clean(form.email) || null,
      postal_code: clean(form.postal_code) || null,
      address: clean(form.address) || null,
      number: clean(form.number) || null,
      complement: clean(form.complement) || null,
      neighborhood: clean(form.neighborhood) || null,
      city: clean(form.city) || null,
      state: clean(form.state) || null,
      notes: clean(form.notes) || null,
      wholesale_status:
        form.customer_type === 'business'
          ? form.wholesale_status
          : 'approved',
      updated_at: new Date().toISOString(),
    };

    setBusy(true);

    try {
      let result;

      if (editing) {
        result = await supabase
          .from('customers')
          .update(payload)
          .eq('id', editing.id);
      } else {
        result = await supabase.from('customers').insert(payload);
      }

      if (result.error) {
        notify('Não foi possível salvar: ' + result.error.message);
        return;
      }

      notify(
        editing
          ? 'Cadastro atualizado com sucesso!'
          : 'Cliente cadastrado com sucesso!'
      );

      setShowForm(false);
      setEditing(null);
      setForm(EMPTY_FORM);
      await load();
    } catch (error) {
      notify('Erro ao salvar cadastro: ' + error.message);
    } finally {
      setBusy(false);
    }
  };

  // Verifica os vínculos através da função segura criada no Supabase.
  const checkCustomerRelations = async (customerId) => {
    const { data, error } = await supabase.rpc(
      'check_customer_delete_dependencies',
      {
        p_customer_id: customerId,
      }
    );

    if (error) {
      throw new Error(
        'Não foi possível verificar os vínculos do cliente. Por segurança, a exclusão foi cancelada. Detalhe: ' +
          error.message
      );
    }

    return Array.isArray(data) ? data : [];
  };

  const confirmDelete = async () => {
    if (!deletingCustomer || busy) return;

    setBusy(true);

    try {
      const linkedRecords = await checkCustomerRelations(
        deletingCustomer.id
      );

      if (linkedRecords.length > 0) {
        notify(
          `Não é possível excluir ${deletingCustomer.name}. Existem registros vinculados: ${linkedRecords.join(', ')}. O histórico foi preservado.`
        );
        setDeletingCustomer(null);
        return;
      }

      const { error } = await supabase
        .from('customers')
        .delete()
        .eq('id', deletingCustomer.id);

      if (error) {
        notify(
          'Não foi possível excluir o cliente. O banco protegeu os registros vinculados: ' +
            error.message
        );
        return;
      }

      notify('Cliente excluído com sucesso!');
      setDeletingCustomer(null);
      await load();
    } catch (error) {
      notify(error.message || 'Erro ao verificar os vínculos do cliente.');
    } finally {
      setBusy(false);
    }
  };

  const field = (label, key, options = {}) => (
    <div className={`blc-field ${options.full ? 'blc-full' : ''}`}>
      <label htmlFor={`customer-${key}`}>{label}</label>
      <input
        id={`customer-${key}`}
        type={options.type || 'text'}
        value={form[key] || ''}
        onChange={(event) => updateField(key, event.target.value)}
        placeholder={options.placeholder || ''}
        required={options.required || false}
      />
    </div>
  );

  return (
    <div className="blc-customers">
      <style>{styles}</style>

      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 23 }}>Clientes</h2>
            <p className="blc-muted" style={{ margin: '6px 0 0' }}>
              Cadastro e gerenciamento de clientes e lojistas.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="blc-secondary" onClick={() => load()} disabled={loading || busy}>
              <RefreshCw size={16} />
              Atualizar
            </button>
            <button className="blc-primary" onClick={() => openNew('individual')} disabled={busy}>
              <Plus size={17} />
              Novo cliente
            </button>
            <button className="blc-primary" onClick={() => openNew('business')} disabled={busy}>
              <Plus size={17} />
              Novo lojista
            </button>
          </div>
        </div>

        <div className="blc-stats">
          <div className="blc-stat">
            <span className="blc-muted">Total de cadastros</span>
            <strong>{customers.length}</strong>
          </div>

          <div className="blc-stat">
            <span className="blc-muted">Clientes</span>
            <strong>{individuals}</strong>
          </div>

          <div className="blc-stat">
            <span className="blc-muted">Total de lojistas</span>
            <strong>{businesses}</strong>
            <span className="blc-stat-detail">
              Aguardando aprovação: {pending}
            </span>
          </div>
        </div>

        <div className="blc-toolbar">
          <div className="blc-search">
            <Search size={17} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por nome, documento, telefone ou cidade..."
            />
          </div>

          <div className="blc-select">
            <select
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
            >
              <option value="all">Todos os cadastros</option>
              <option value="individual">Clientes</option>
              <option value="business">Lojistas</option>
            </select>
          </div>

          <div className="blc-select">
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="all">Todos os status</option>
              <option value="pending">Aguardando aprovação</option>
              <option value="approved">Aprovados</option>
              <option value="blocked">Bloqueados</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="blc-loading">Carregando cadastros...</div>
        ) : filtered.length === 0 ? (
          <div className="blc-empty">
            <Users size={30} style={{ marginBottom: 10 }} />
            <div style={{ fontWeight: 700, color: '#eee8f5' }}>
              Nenhum cadastro encontrado
            </div>
            <p style={{ marginBottom: 0 }}>
              Tente alterar os filtros ou cadastre um novo cliente.
            </p>
          </div>
        ) : (
          <div className="blc-list">
            {filtered.map((customer) => {
              const isBusiness = customer.customer_type === 'business';

              return (
                <div className="blc-customer" key={customer.id}>
                  <div className="blc-customer-main">
                    <div className="blc-avatar">
                      {isBusiness ? <Building2 size={21} /> : <UserRound size={21} />}
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <div className="blc-customer-name">{customer.name}</div>
                      <div className="blc-meta">
                        {isBusiness ? 'Lojista' : 'Cliente'}
                        {customer.document ? ` · ${customer.document}` : ''}
                        {customer.phone ? ` · ${customer.phone}` : ''}
                      </div>

                      {isBusiness ? (
                        <StatusPill status={customer.wholesale_status} />
                      ) : (
                        <span className="blc-pill blc-approved">Cadastro ativo</span>
                      )}

                      {customer.city && (
                        <div className="blc-meta">
                          {[customer.city, customer.state].filter(Boolean).join(' / ')}
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 7, flexShrink: 0 }}>
                    <button
                      className="blc-icon-btn"
                      onClick={() => openEdit(customer)}
                      title="Editar cadastro"
                      aria-label={`Editar ${customer.name}`}
                      disabled={busy}
                    >
                      <Edit3 size={17} />
                    </button>

                    <button
                      className="blc-delete-btn"
                      onClick={() => setDeletingCustomer(customer)}
                      title="Excluir cadastro"
                      aria-label={`Excluir ${customer.name}`}
                      disabled={busy}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showForm && (
        <div
          className="blc-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeForm();
          }}
        >
          <div className="blc-modal">
            <div className="blc-modal-head">
              <div>
                <h3>{editing ? 'Editar cadastro' : form.customer_type === 'business' ? 'Cadastrar lojista' : 'Cadastrar cliente'}</h3>
                <span className="blc-muted" style={{ fontSize: 13 }}>
                  Preencha os dados do cadastro.
                </span>
              </div>

              <button
                className="blc-icon-btn"
                onClick={closeForm}
                disabled={busy}
                aria-label="Fechar"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={save}>
              <div className="blc-fields">
                <div className="blc-field blc-full">
                  <label htmlFor="customer-type">Tipo de cadastro</label>
                  <select
                    id="customer-type"
                    value={form.customer_type}
                    onChange={(event) => {
                      const type = event.target.value;
                      updateField('customer_type', type);
                      if (type === 'business' && !form.wholesale_status) {
                        updateField('wholesale_status', 'pending');
                      }
                    }}
                  >
                    <option value="individual">Cliente</option>
                    <option value="business">Lojista / Atacado</option>
                  </select>
                </div>

                {field(
                  form.customer_type === 'business' ? 'Nome da loja' : 'Nome completo',
                  'name',
                  { required: true }
                )}

                {field('CPF / CNPJ', 'document')}
                {field('Telefone', 'phone')}
                {field('WhatsApp', 'whatsapp')}
                {field('E-mail', 'email', { type: 'email' })}
                {field('CEP', 'postal_code')}
                {field('Endereço', 'address')}
                {field('Número', 'number')}
                {field('Complemento', 'complement')}
                {field('Bairro', 'neighborhood')}
                {field('Cidade', 'city')}
                {field('Estado', 'state')}

                {form.customer_type === 'business' && (
                  <div className="blc-field">
                    <label htmlFor="customer-wholesale-status">Situação do lojista</label>
                    <select
                      id="customer-wholesale-status"
                      value={form.wholesale_status}
                      onChange={(event) =>
                        updateField('wholesale_status', event.target.value)
                      }
                    >
                      <option value="pending">Aguardando aprovação</option>
                      <option value="approved">Aprovado</option>
                      <option value="blocked">Bloqueado</option>
                    </select>
                  </div>
                )}

                <div className="blc-field blc-full">
                  <label htmlFor="customer-notes">Observações</label>
                  <textarea
                    id="customer-notes"
                    rows={3}
                    value={form.notes}
                    onChange={(event) => updateField('notes', event.target.value)}
                    placeholder="Informações adicionais sobre o cadastro..."
                  />
                </div>
              </div>

              <div className="blc-actions">
                <button
                  type="button"
                  className="blc-secondary"
                  onClick={closeForm}
                  disabled={busy}
                >
                  Cancelar
                </button>

                <button type="submit" className="blc-primary" disabled={busy}>
                  {busy ? (
                    'Salvando...'
                  ) : (
                    <>
                      <Check size={17} />
                      {editing ? 'Salvar alterações' : 'Cadastrar'}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deletingCustomer && (
        <div
          className="blc-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) {
              setDeletingCustomer(null);
            }
          }}
        >
          <div className="blc-modal blc-confirm-modal">
            <div className="blc-delete-title">
              <AlertTriangle size={25} />
              <h3 style={{ margin: 0 }}>Excluir cadastro?</h3>
            </div>

            <p style={{ lineHeight: 1.6 }}>
              Você está prestes a excluir o cadastro de{' '}
              <strong>{deletingCustomer.name}</strong>.
            </p>

            <div className="blc-delete-warning">
              Antes de excluir, o sistema verificará se existem vendas,
              ordens de produção, pagamentos ou entregas de consignação
              vinculados a este cliente. Se houver qualquer vínculo, a
              exclusão será bloqueada para preservar o histórico.
            </div>

            <p className="blc-muted" style={{ fontSize: 13 }}>
              Essa ação não poderá ser desfeita.
            </p>

            <div className="blc-actions">
              <button
                type="button"
                className="blc-secondary"
                onClick={() => setDeletingCustomer(null)}
                disabled={busy}
              >
                Cancelar
              </button>

              <button
                type="button"
                className="blc-delete-btn"
                onClick={confirmDelete}
                disabled={busy}
              >
                <Trash2 size={16} />
                {busy ? 'Verificando...' : 'Confirmar exclusão'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Edit3,
  Plus,
  RefreshCw,
  Search,
  UserRound,
  Users,
  X,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { supabase } from './supabase';

const EMPTY_FORM = {
  name: '',
  customer_type: 'individual',
  document: '',
  phone: '',
  whatsapp: '',
  email: '',
  postal_code: '',
  address: '',
  number: '',
  complement: '',
  neighborhood: '',
  city: '',
  state: '',
  notes: '',
  wholesale_status: 'approved',
};

const STATUS_LABELS = {
  pending: 'Aguardando aprovação',
  approved: 'Aprovado',
  blocked: 'Bloqueado',
};

const styles = `
.blc-customers { color:#eee8f5; width:100%; }
.blc-customers * { box-sizing:border-box; }
.blc-customers .blc-muted { color:#a99bb9; }
.blc-customers .blc-stats { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px; margin:18px 0; }
.blc-customers .blc-stat { background:#1a1424; border:1px solid #352747; border-radius:13px; padding:16px; }
.blc-customers .blc-stat strong { display:block; font-size:25px; margin-top:8px; }
.blc-customers .blc-toolbar { display:flex; flex-wrap:wrap; gap:10px; align-items:center; margin:18px 0; }
.blc-customers input, .blc-customers select, .blc-customers textarea { width:100%; background:#110d19; border:1px solid #49365f; color:#eee8f5; border-radius:9px; padding:11px 12px; outline:none; font:inherit; }
.blc-customers input:focus, .blc-customers select:focus, .blc-customers textarea:focus { border-color:#bd94ff; }
.blc-customers .blc-search { flex:1 1 230px; position:relative; }
.blc-customers .blc-search input { padding-left:38px; }
.blc-customers .blc-search svg { position:absolute; left:12px; top:13px; color:#a99bb9; }
.blc-customers .blc-select { flex:0 1 190px; }
.blc-customers button { cursor:pointer; border:0; border-radius:9px; padding:11px 14px; font:inherit; font-weight:600; display:inline-flex; align-items:center; justify-content:center; gap:8px; }
.blc-customers button:disabled { opacity:.55; cursor:not-allowed; }
.blc-customers .blc-primary { background:#8958c7; color:white; }
.blc-customers .blc-secondary { background:#241a32; color:#e8dcf5; border:1px solid #49365f; }
.blc-customers .blc-icon-btn { background:#241a32; color:#d8c1f5; border:1px solid #49365f; padding:8px; }
.blc-customers .blc-delete-btn { background:#3a202b; color:#ffb7c0; border:1px solid #75404d; padding:8px; }
.blc-customers .blc-list { display:grid; gap:10px; }
.blc-customers .blc-customer { background:#1a1424; border:1px solid #352747; border-radius:12px; padding:15px; display:flex; justify-content:space-between; align-items:center; gap:14px; }
.blc-customers .blc-customer-main { display:flex; align-items:center; gap:12px; min-width:0; }
.blc-customers .blc-avatar { width:42px; height:42px; flex:0 0 42px; display:grid; place-items:center; border-radius:11px; background:#30213f; color:#bd94ff; }
.blc-customers .blc-customer-name { font-weight:700; overflow-wrap:anywhere; }
.blc-customers .blc-meta { color:#a99bb9; font-size:13px; margin-top:5px; overflow-wrap:anywhere; }
.blc-customers .blc-pill { display:inline-flex; border-radius:30px; padding:5px 9px; font-size:11px; font-weight:700; margin-top:7px; }
.blc-customers .blc-approved { background:#203b31; color:#8cdbb4; }
.blc-customers .blc-pending { background:#4a3423; color:#f0bf82; }
.blc-customers .blc-blocked { background:#4a292f; color:#f0a6ad; }
.blc-customers .blc-empty { padding:35px 15px; text-align:center; background:#1a1424; border:1px dashed #49365f; border-radius:12px; color:#a99bb9; }
.blc-customers .blc-overlay { position:fixed; inset:0; z-index:1000; background:#08060dcc; display:flex; align-items:center; justify-content:center; padding:18px; }
.blc-customers .blc-modal { width:min(760px,100%); max-height:92vh; overflow:auto; background:#1a1424; border:1px solid #49365f; border-radius:15px; padding:20px; box-shadow:0 20px 70px #0009; }
.blc-customers .blc-confirm-modal { width:min(460px,100%); }
.blc-customers .blc-modal-head { display:flex; justify-content:space-between; align-items:center; gap:12px; margin-bottom:18px; }
.blc-customers .blc-modal-head h3 { margin:0; font-size:19px; }
.blc-customers .blc-fields { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:13px; }
.blc-customers .blc-field { display:flex; flex-direction:column; gap:6px; min-width:0; }
.blc-customers .blc-field label { color:#c9bad8; font-size:13px; }
.blc-customers .blc-full { grid-column:1/-1; }
.blc-customers .blc-actions { display:flex; justify-content:flex-end; flex-wrap:wrap; gap:9px; margin-top:20px; }
.blc-customers .blc-loading { padding:30px; text-align:center; color:#a99bb9; }
.blc-customers .blc-delete-warning { background:#35232b; border:1px solid #75404d; color:#f3c2c8; border-radius:10px; padding:13px; margin:14px 0; font-size:13px; line-height:1.5; }
.blc-customers .blc-delete-title { display:flex; align-items:center; gap:10px; color:#ffb7c0; margin-bottom:12px; }
.blc-customers .blc-delete-title svg { flex-shrink:0; }
@media(max-width:650px) {
 .blc-customers .blc-stats { grid-template-columns:1fr 1fr; }
 .blc-customers .blc-stats .blc-stat:last-child { grid-column:1/-1; }
 .blc-customers .blc-fields { grid-template-columns:1fr; }
 .blc-customers .blc-full { grid-column:auto; }
 .blc-customers .blc-customer { align-items:flex-start; }
 .blc-customers .blc-customer .blc-icon-btn,
 .blc-customers .blc-customer .blc-delete-btn { flex:0 0 auto; }
}
`;

function StatusPill({ status }) {
  const value = status || 'approved';
  const className =
    value === 'approved'
      ? 'blc-approved'
      : value === 'blocked'
        ? 'blc-blocked'
        : 'blc-pending';

  return (
    <span className={`blc-pill ${className}`}>
      {STATUS_LABELS[value] || STATUS_LABELS.pending}
    </span>
  );
}

export default function Customers({ notify = () => {} }) {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [deletingCustomer, setDeletingCustomer] = useState(null);

  const load = async () => {
    setLoading(true);

    const { data, error } = await supabase
      .from('customers')
      .select(
        'id, name, customer_type, document, phone, whatsapp, email, postal_code, address, number, complement, neighborhood, city, state, notes, wholesale_status, created_at, updated_at'
      )
      .order('name', { ascending: true });

    if (error) {
      notify('Não foi possível carregar os clientes: ' + error.message);
      setCustomers([]);
    } else {
      setCustomers(data || []);
    }

    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR');

    return customers.filter((customer) => {
      const matchesSearch =
        !term ||
        [
          customer.name,
          customer.document,
          customer.phone,
          customer.whatsapp,
          customer.email,
          customer.city,
          customer.state,
        ].some((value) =>
          String(value || '').toLocaleLowerCase('pt-BR').includes(term)
        );

      const matchesType =
        typeFilter === 'all' || customer.customer_type === typeFilter;

      const matchesStatus =
        statusFilter === 'all' ||
        (customer.customer_type === 'business' &&
          (customer.wholesale_status || 'approved') === statusFilter);

      return matchesSearch && matchesType && matchesStatus;
    });
  }, [customers, search, typeFilter, statusFilter]);

  const individuals = customers.filter(
    (item) => item.customer_type === 'individual'
  ).length;

  const businesses = customers.filter(
    (item) => item.customer_type === 'business'
  ).length;

  const pending = customers.filter(
    (item) =>
      item.customer_type === 'business' &&
      (item.wholesale_status || 'approved') === 'pending'
  ).length;

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const openNew = (type = 'individual') => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, customer_type: type });
    setShowForm(true);
  };

  const openEdit = (customer) => {
    setEditing(customer);
    setForm({
      ...EMPTY_FORM,
      ...customer,
      wholesale_status: customer.wholesale_status || 'approved',
    });
    setShowForm(true);
  };

  const closeForm = () => {
    if (busy) return;
    setShowForm(false);
    setEditing(null);
    setForm(EMPTY_FORM);
  };

  const save = async (event) => {
    event.preventDefault();

    const clean = (value) => String(value ?? '').trim();
    const name = clean(form.name);

    if (!name) {
      notify(
        form.customer_type === 'business'
          ? 'Informe o nome da loja.'
          : 'Informe o nome do cliente.'
      );
      return;
    }

    if (form.customer_type === 'business' && !form.wholesale_status) {
      notify('Selecione a situação do lojista.');
      return;
    }

    const payload = {
      name,
      customer_type: form.customer_type,
      document: clean(form.document) || null,
      phone: clean(form.phone) || null,
      whatsapp: clean(form.whatsapp) || null,
      email: clean(form.email) || null,
      postal_code: clean(form.postal_code) || null,
      address: clean(form.address) || null,
      number: clean(form.number) || null,
      complement: clean(form.complement) || null,
      neighborhood: clean(form.neighborhood) || null,
      city: clean(form.city) || null,
      state: clean(form.state) || null,
      notes: clean(form.notes) || null,
      wholesale_status:
        form.customer_type === 'business'
          ? form.wholesale_status
          : 'approved',
      updated_at: new Date().toISOString(),
    };

    setBusy(true);

    try {
      let result;

      if (editing) {
        result = await supabase
          .from('customers')
          .update(payload)
          .eq('id', editing.id);
      } else {
        result = await supabase.from('customers').insert(payload);
      }

      if (result.error) {
        notify('Não foi possível salvar: ' + result.error.message);
        return;
      }

      notify(
        editing
          ? 'Cadastro atualizado com sucesso!'
          : 'Cliente cadastrado com sucesso!'
      );

      setShowForm(false);
      setEditing(null);
      setForm(EMPTY_FORM);
      await load();
    } catch (error) {
      notify('Erro ao salvar cadastro: ' + error.message);
    } finally {
      setBusy(false);
    }
  };

  // Verifica os vínculos através da função segura criada no Supabase.
  const checkCustomerRelations = async (customerId) => {
    const { data, error } = await supabase.rpc(
      'check_customer_delete_dependencies',
      {
        p_customer_id: customerId,
      }
    );

    if (error) {
      throw new Error(
        'Não foi possível verificar os vínculos do cliente. Por segurança, a exclusão foi cancelada. Detalhe: ' +
          error.message
      );
    }

    return Array.isArray(data) ? data : [];
  };

  const confirmDelete = async () => {
    if (!deletingCustomer || busy) return;

    setBusy(true);

    try {
      const linkedRecords = await checkCustomerRelations(
        deletingCustomer.id
      );

      if (linkedRecords.length > 0) {
        notify(
          `Não é possível excluir ${deletingCustomer.name}. Existem registros vinculados: ${linkedRecords.join(', ')}. O histórico foi preservado.`
        );
        setDeletingCustomer(null);
        return;
      }

      const { error } = await supabase
        .from('customers')
        .delete()
        .eq('id', deletingCustomer.id);

      if (error) {
        notify(
          'Não foi possível excluir o cliente. O banco protegeu os registros vinculados: ' +
            error.message
        );
        return;
      }

      notify('Cliente excluído com sucesso!');
      setDeletingCustomer(null);
      await load();
    } catch (error) {
      notify(error.message || 'Erro ao verificar os vínculos do cliente.');
    } finally {
      setBusy(false);
    }
  };

  const field = (label, key, options = {}) => (
    <div className={`blc-field ${options.full ? 'blc-full' : ''}`}>
      <label htmlFor={`customer-${key}`}>{label}</label>
      <input
        id={`customer-${key}`}
        type={options.type || 'text'}
        value={form[key] || ''}
        onChange={(event) => updateField(key, event.target.value)}
        placeholder={options.placeholder || ''}
        required={options.required || false}
      />
    </div>
  );

  return (
    <div className="blc-customers">
      <style>{styles}</style>

      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 23 }}>Clientes</h2>
            <p className="blc-muted" style={{ margin: '6px 0 0' }}>
              Cadastro e gerenciamento de clientes e lojistas.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="blc-secondary" onClick={() => load()} disabled={loading || busy}>
              <RefreshCw size={16} />
              Atualizar
            </button>
            <button className="blc-primary" onClick={() => openNew('individual')} disabled={busy}>
              <Plus size={17} />
              Novo cliente
            </button>
            <button className="blc-primary" onClick={() => openNew('business')} disabled={busy}>
              <Plus size={17} />
              Novo lojista
            </button>
          </div>
        </div>

        <div className="blc-stats">
          <div className="blc-stat">
            <span className="blc-muted">Total de cadastros</span>
            <strong>{customers.length}</strong>
          </div>
          <div className="blc-stat">
            <span className="blc-muted">Clientes</span>
            <strong>{individuals}</strong>
          </div>
          <div className="blc-stat">
            <span className="blc-muted">Lojistas · Pendentes: {pending}</span>
            <strong>{businesses}</strong>
          </div>
        </div>

        <div className="blc-toolbar">
          <div className="blc-search">
            <Search size={17} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por nome, documento, telefone ou cidade..."
            />
          </div>

          <div className="blc-select">
            <select
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
            >
              <option value="all">Todos os cadastros</option>
              <option value="individual">Clientes</option>
              <option value="business">Lojistas</option>
            </select>
          </div>

          <div className="blc-select">
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="all">Todos os status</option>
              <option value="pending">Aguardando aprovação</option>
              <option value="approved">Aprovados</option>
              <option value="blocked">Bloqueados</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="blc-loading">Carregando cadastros...</div>
        ) : filtered.length === 0 ? (
          <div className="blc-empty">
            <Users size={30} style={{ marginBottom: 10 }} />
            <div style={{ fontWeight: 700, color: '#eee8f5' }}>
              Nenhum cadastro encontrado
            </div>
            <p style={{ marginBottom: 0 }}>
              Tente alterar os filtros ou cadastre um novo cliente.
            </p>
          </div>
        ) : (
          <div className="blc-list">
            {filtered.map((customer) => {
              const isBusiness = customer.customer_type === 'business';

              return (
                <div className="blc-customer" key={customer.id}>
                  <div className="blc-customer-main">
                    <div className="blc-avatar">
                      {isBusiness ? <Building2 size={21} /> : <UserRound size={21} />}
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <div className="blc-customer-name">{customer.name}</div>
                      <div className="blc-meta">
                        {isBusiness ? 'Lojista' : 'Cliente'}
                        {customer.document ? ` · ${customer.document}` : ''}
                        {customer.phone ? ` · ${customer.phone}` : ''}
                      </div>

                      {isBusiness ? (
                        <StatusPill status={customer.wholesale_status} />
                      ) : (
                        <span className="blc-pill blc-approved">Cadastro ativo</span>
                      )}

                      {customer.city && (
                        <div className="blc-meta">
                          {[customer.city, customer.state].filter(Boolean).join(' / ')}
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 7, flexShrink: 0 }}>
                    <button
                      className="blc-icon-btn"
                      onClick={() => openEdit(customer)}
                      title="Editar cadastro"
                      aria-label={`Editar ${customer.name}`}
                      disabled={busy}
                    >
                      <Edit3 size={17} />
                    </button>

                    <button
                      className="blc-delete-btn"
                      onClick={() => setDeletingCustomer(customer)}
                      title="Excluir cadastro"
                      aria-label={`Excluir ${customer.name}`}
                      disabled={busy}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showForm && (
        <div
          className="blc-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeForm();
          }}
        >
          <div className="blc-modal">
            <div className="blc-modal-head">
              <div>
                <h3>{editing ? 'Editar cadastro' : form.customer_type === 'business' ? 'Cadastrar lojista' : 'Cadastrar cliente'}</h3>
                <span className="blc-muted" style={{ fontSize: 13 }}>
                  Preencha os dados do cadastro.
                </span>
              </div>

              <button
                className="blc-icon-btn"
                onClick={closeForm}
                disabled={busy}
                aria-label="Fechar"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={save}>
              <div className="blc-fields">
                <div className="blc-field blc-full">
                  <label htmlFor="customer-type">Tipo de cadastro</label>
                  <select
                    id="customer-type"
                    value={form.customer_type}
                    onChange={(event) => {
                      const type = event.target.value;
                      updateField('customer_type', type);
                      if (type === 'business' && !form.wholesale_status) {
                        updateField('wholesale_status', 'pending');
                      }
                    }}
                  >
                    <option value="individual">Cliente</option>
                    <option value="business">Lojista / Atacado</option>
                  </select>
                </div>

                {field(
                  form.customer_type === 'business' ? 'Nome da loja' : 'Nome completo',
                  'name',
                  { required: true }
                )}

                {field('CPF / CNPJ', 'document')}
                {field('Telefone', 'phone')}
                {field('WhatsApp', 'whatsapp')}
                {field('E-mail', 'email', { type: 'email' })}
                {field('CEP', 'postal_code')}
                {field('Endereço', 'address')}
                {field('Número', 'number')}
                {field('Complemento', 'complement')}
                {field('Bairro', 'neighborhood')}
                {field('Cidade', 'city')}
                {field('Estado', 'state')}

                {form.customer_type === 'business' && (
                  <div className="blc-field">
                    <label htmlFor="customer-wholesale-status">Situação do lojista</label>
                    <select
                      id="customer-wholesale-status"
                      value={form.wholesale_status}
                      onChange={(event) =>
                        updateField('wholesale_status', event.target.value)
                      }
                    >
                      <option value="pending">Aguardando aprovação</option>
                      <option value="approved">Aprovado</option>
                      <option value="blocked">Bloqueado</option>
                    </select>
                  </div>
                )}

                <div className="blc-field blc-full">
                  <label htmlFor="customer-notes">Observações</label>
                  <textarea
                    id="customer-notes"
                    rows={3}
                    value={form.notes}
                    onChange={(event) => updateField('notes', event.target.value)}
                    placeholder="Informações adicionais sobre o cadastro..."
                  />
                </div>
              </div>

              <div className="blc-actions">
                <button
                  type="button"
                  className="blc-secondary"
                  onClick={closeForm}
                  disabled={busy}
                >
                  Cancelar
                </button>

                <button type="submit" className="blc-primary" disabled={busy}>
                  {busy ? (
                    'Salvando...'
                  ) : (
                    <>
                      <Check size={17} />
                      {editing ? 'Salvar alterações' : 'Cadastrar'}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deletingCustomer && (
        <div
          className="blc-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) {
              setDeletingCustomer(null);
            }
          }}
        >
          <div className="blc-modal blc-confirm-modal">
            <div className="blc-delete-title">
              <AlertTriangle size={25} />
              <h3 style={{ margin: 0 }}>Excluir cadastro?</h3>
            </div>

            <p style={{ lineHeight: 1.6 }}>
              Você está prestes a excluir o cadastro de{' '}
              <strong>{deletingCustomer.name}</strong>.
            </p>

            <div className="blc-delete-warning">
              Antes de excluir, o sistema verificará se existem vendas,
              ordens de produção, pagamentos ou entregas de consignação
              vinculados a este cliente. Se houver qualquer vínculo, a
              exclusão será bloqueada para preservar o histórico.
            </div>

            <p className="blc-muted" style={{ fontSize: 13 }}>
              Essa ação não poderá ser desfeita.
            </p>

            <div className="blc-actions">
              <button
                type="button"
                className="blc-secondary"
                onClick={() => setDeletingCustomer(null)}
                disabled={busy}
              >
                Cancelar
              </button>

              <button
                type="button"
                className="blc-delete-btn"
                onClick={confirmDelete}
                disabled={busy}
              >
                <Trash2 size={16} />
                {busy ? 'Verificando...' : 'Confirmar exclusão'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
