
import React, { useEffect, useMemo, useState } from 'react';
import {
  Truck, Plus, Search, RefreshCw, Eye, Pencil, Trash2,
  X, Building2
} from 'lucide-react';
import { supabase } from './supabase';

const EMPTY_FORM = {
  name: '',
  document: '',
  phone: '',
  whatsapp: '',
  email: '',
  website: '',
  postal_code: '',
  address: '',
  number: '',
  complement: '',
  neighborhood: '',
  city: '',
  state: '',
  notes: ''
};

const formatDate = (value) => {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('pt-BR');
};

function SupplierModal({ title, close, children }) {
  return (
    <div
      className="modal-backdrop"
      onMouseDown={e => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="modal">
        <div className="modal-header">
          <h3>{title}</h3>
          <button type="button" onClick={close}>
            <X size={19} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export default function Suppliers({ notify = () => {} }) {
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const load = async () => {
    setLoading(true);

    try {
      const { data, error } = await supabase
        .from('suppliers')
        .select('*')
        .order('name', { ascending: true });

      if (error) throw error;

      setSuppliers(data || []);
    } catch (error) {
      notify('Não foi possível carregar os fornecedores: ' + (error.message || 'Erro inesperado.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return suppliers;

    return suppliers.filter(supplier => [
      supplier.name,
      supplier.document,
      supplier.phone,
      supplier.whatsapp,
      supplier.email,
      supplier.city,
      supplier.state
    ].some(value => String(value || '').toLowerCase().includes(term)));
  }, [suppliers, search]);

  const setField = (key, value) => {
    setForm(old => ({ ...old, [key]: value }));
  };

  const openNew = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM });
    setShowForm(true);
  };

  const openEdit = (supplier) => {
    setEditing(supplier);
    setForm({
      ...EMPTY_FORM,
      ...supplier,
      name: supplier.name || ''
    });
    setShowForm(true);
    setViewing(null);
  };

  const closeForm = () => {
    if (busy) return;
    setShowForm(false);
    setEditing(null);
    setForm({ ...EMPTY_FORM });
  };

  const save = async (e) => {
    e.preventDefault();

    if (busy) return;

    const name = form.name.trim();

    if (!name) {
      notify('Informe o nome do fornecedor.');
      return;
    }

    const wasEditing = Boolean(editing);

    const safeText = (value) => String(value ?? '').trim();

const payload = {
  name: safeText(form.name),
  document: safeText(form.document) || null,
  phone: safeText(form.phone) || null,
  whatsapp: safeText(form.whatsapp) || null,
  email: safeText(form.email) || null,
  website: safeText(form.website) || null,
  postal_code: safeText(form.postal_code) || null,
  address: safeText(form.address) || null,
  number: safeText(form.number) || null,
  complement: safeText(form.complement) || null,
  neighborhood: safeText(form.neighborhood) || null,
  city: safeText(form.city) || null,
  state: safeText(form.state) || null,
  notes: safeText(form.notes) || null
};

    setBusy(true);

    try {
      if (wasEditing) {
        const { data, error } = await supabase
          .from('suppliers')
          .update(payload)
          .eq('id', editing.id)
          .select('id')
          .maybeSingle();

        if (error) throw error;

        if (!data) {
          throw new Error(
            'Nenhum registro foi atualizado. Verifique se o fornecedor ainda existe e se você tem permissão para editá-lo.'
          );
        }
      } else {
        const { data: userData, error: userError } =
          await supabase.auth.getUser();

        if (userError) throw userError;

        if (!userData?.user) {
          throw new Error('Não foi possível identificar o usuário conectado.');
        }

        const { error } = await supabase
          .from('suppliers')
          .insert({
            ...payload,
            user_id: userData.user.id
          });

        if (error) throw error;
      }

      setShowForm(false);
      setEditing(null);
      setForm({ ...EMPTY_FORM });

      notify(wasEditing ? 'Fornecedor atualizado!' : 'Fornecedor cadastrado!');

      await load();
    } catch (error) {
      console.error('Erro ao salvar fornecedor:', error);
      notify(
        'Não foi possível salvar o fornecedor: ' +
        (error.message || 'Erro inesperado. Verifique sua conexão e tente novamente.')
      );
    } finally {
      setBusy(false);
    }
  };

  const remove = async (supplier) => {
    const confirmed = window.confirm(
      `Deseja realmente excluir o fornecedor "${supplier.name}"?`
    );

    if (!confirmed || busy) return;

    setBusy(true);

    try {
      const { error } = await supabase
        .from('suppliers')
        .delete()
        .eq('id', supplier.id);

      if (error) throw error;

      setViewing(null);
      notify('Fornecedor excluído!');
      await load();
    } catch (error) {
      console.error('Erro ao excluir fornecedor:', error);
      notify(
        'Não foi possível excluir. Verifique se existem compras vinculadas a este fornecedor. Detalhe: ' +
        (error.message || 'Erro inesperado.')
      );
    } finally {
      setBusy(false);
    }
  };

  const total = suppliers.length;
  const withEmail = suppliers.filter(s => s.email).length;
  const withPhone = suppliers.filter(s => s.phone || s.whatsapp).length;

  return (
    <>
      <div className="welcome-row">
        <div>
          <div className="eyebrow">GESTÃO DE PARCEIROS</div>
          <h1>Fornecedores</h1>
          <p>Organize os contatos e os dados dos fornecedores da B&L Studio.</p>
        </div>

        <button className="primary-button" onClick={openNew}>
          <Plus size={17} /> Novo fornecedor
        </button>
      </div>

      <div className="mini-stats">
        <div>
          <span>Fornecedores cadastrados</span>
          <b>{total}</b>
        </div>
        <div>
          <span>Com telefone</span>
          <b>{withPhone}</b>
        </div>
        <div>
          <span>Com e-mail</span>
          <b>{withEmail}</b>
        </div>
      </div>

      <div className="panel table-panel">
        <div className="table-toolbar">
          <div>
            <h3>Lista de fornecedores</h3>
            <p>Consulte, edite e organize seus parceiros comerciais.</p>
          </div>

          <div className="search-box">
            <Search size={16} />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar fornecedor..."
            />
            <button
              type="button"
              onClick={load}
              title="Atualizar lista"
              disabled={loading}
            >
              <RefreshCw size={15} />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="empty-state">Carregando fornecedores...</div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">
              <Truck size={26} />
            </div>
            <b>
              {search
                ? 'Nenhum fornecedor encontrado'
                : 'Nenhum fornecedor cadastrado'}
            </b>
            <p>
              {search
                ? 'Tente pesquisar por outro nome, documento ou cidade.'
                : 'Cadastre seu primeiro fornecedor para começar.'}
            </p>

            {!search && (
              <button className="primary-button" onClick={openNew}>
                <Plus size={16} /> Cadastrar primeiro fornecedor
              </button>
            )}
          </div>
        ) : (
          <div className="table-wrap mobile-card-table suppliers-mobile-table">
            <table>
              <thead>
                <tr>
                  <th>Fornecedor</th>
                  <th>Documento</th>
                  <th>Contato</th>
                  <th>Cidade</th>
                  <th>Cadastro</th>
                  <th>Ações</th>
                </tr>
              </thead>

              <tbody>
                {filtered.map(supplier => (
                  <tr key={supplier.id}>
                    <td>
                      <b>{supplier.name}</b>
                      <small>{supplier.email || 'Sem e-mail cadastrado'}</small>
                    </td>

                    <td>{supplier.document || '—'}</td>

                    <td>
                      {supplier.phone || supplier.whatsapp || '—'}
                      {supplier.whatsapp && supplier.phone && (
                        <small>WhatsApp: {supplier.whatsapp}</small>
                      )}
                    </td>

                    <td>
                      {supplier.city
                        ? `${supplier.city}${supplier.state ? ' / ' + supplier.state : ''}`
                        : '—'}
                    </td>

                    <td>{formatDate(supplier.created_at)}</td>

                    <td>
                      <div style={{
                        display: 'flex',
                        gap: 6,
                        flexWrap: 'wrap'
                      }}>
                        <button
                          className="small-action"
                          title="Visualizar"
                          onClick={() => setViewing(supplier)}
                        >
                          <Eye size={15} />
                        </button>

                        <button
                          className="small-action"
                          title="Editar"
                          onClick={() => openEdit(supplier)}
                          disabled={busy}
                        >
                          <Pencil size={15} />
                        </button>

                        <button
                          className="small-action"
                          title="Excluir"
                          onClick={() => remove(supplier)}
                          disabled={busy}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showForm && (
        <SupplierModal
          title={editing ? 'Editar fornecedor' : 'Novo fornecedor'}
          close={closeForm}
        >
          <form onSubmit={save} className="modal-form">
            <div className="field-grid">
              <label className="span-2">
                Nome / Razão social *
                <input
                  required
                  autoFocus
                  value={form.name}
                  onChange={e => setField('name', e.target.value)}
                  placeholder="Nome do fornecedor"
                />
              </label>

              <label>
                CPF / CNPJ
                <input
                  value={form.document}
                  onChange={e => setField('document', e.target.value)}
                  placeholder="Documento"
                />
              </label>

              <label>
                Telefone
                <input
                  value={form.phone}
                  onChange={e => setField('phone', e.target.value)}
                  placeholder="(00) 00000-0000"
                />
              </label>

              <label>
                WhatsApp
                <input
                  value={form.whatsapp}
                  onChange={e => setField('whatsapp', e.target.value)}
                  placeholder="(00) 00000-0000"
                />
              </label>

              <label>
                E-mail
                <input
                  type="email"
                  value={form.email}
                  onChange={e => setField('email', e.target.value)}
                  placeholder="contato@empresa.com"
                />
              </label>

              <label className="span-2">
                Site
                <input
                  value={form.website}
                  onChange={e => setField('website', e.target.value)}
                  placeholder="https://..."
                />
              </label>

              <label>
                CEP
                <input
                  value={form.postal_code}
                  onChange={e => setField('postal_code', e.target.value)}
                  placeholder="00000-000"
                />
              </label>

              <label>
                Estado
                <input
                  maxLength={2}
                  value={form.state}
                  onChange={e => setField('state', e.target.value.toUpperCase())}
                  placeholder="SP"
                />
              </label>

              <label className="span-2">
                Endereço
                <input
                  value={form.address}
                  onChange={e => setField('address', e.target.value)}
                  placeholder="Rua, avenida..."
                />
              </label>

              <label>
                Número
                <input
                  value={form.number}
                  onChange={e => setField('number', e.target.value)}
                  placeholder="Número"
                />
              </label>

              <label>
                Complemento
                <input
                  value={form.complement}
                  onChange={e => setField('complement', e.target.value)}
                  placeholder="Sala, bloco..."
                />
              </label>

              <label>
                Bairro
                <input
                  value={form.neighborhood}
                  onChange={e => setField('neighborhood', e.target.value)}
                />
              </label>

              <label>
                Cidade
                <input
                  value={form.city}
                  onChange={e => setField('city', e.target.value)}
                />
              </label>

              <label className="span-2">
                Observações
                <textarea
                  rows="3"
                  value={form.notes}
                  onChange={e => setField('notes', e.target.value)}
                  placeholder="Informações adicionais sobre o fornecedor..."
                />
              </label>
            </div>

            <div className="form-hint">
              Os campos marcados com * são obrigatórios. Os demais são
              opcionais e podem ser preenchidos posteriormente.
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={closeForm}
                disabled={busy}
              >
                Cancelar
              </button>

              <button
                type="submit"
                className="primary-button"
                disabled={busy}
              >
                {busy
                  ? 'Salvando...'
                  : editing
                    ? 'Salvar alterações'
                    : 'Cadastrar fornecedor'}
              </button>
            </div>
          </form>
        </SupplierModal>
      )}

      {viewing && (
        <SupplierModal
          title="Dados do fornecedor"
          close={() => setViewing(null)}
        >
          <div style={{ padding: 18 }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: 13,
              marginBottom: 20
            }}>
              <div className="stat-icon purple">
                <Building2 size={23} />
              </div>
              <div>
                <h3 style={{ margin: 0 }}>{viewing.name}</h3>
                <small style={{ opacity: .65 }}>
                  Cadastrado em {formatDate(viewing.created_at)}
                </small>
              </div>
            </div>

            <div className="field-grid">
              {[
                ['Documento', viewing.document],
                ['Telefone', viewing.phone],
                ['WhatsApp', viewing.whatsapp],
                ['E-mail', viewing.email],
                ['Site', viewing.website],
                ['CEP', viewing.postal_code],
                ['Endereço', viewing.address],
                ['Número', viewing.number],
                ['Complemento', viewing.complement],
                ['Bairro', viewing.neighborhood],
                ['Cidade', viewing.city],
                ['Estado', viewing.state]
              ].map(([label, value]) => (
                <div key={label}>
                  <small style={{ opacity: .6 }}>{label}</small>
                  <div style={{ fontWeight: 600, marginTop: 3 }}>
                    {value || '—'}
                  </div>
                </div>
              ))}
            </div>

            {viewing.notes && (
              <div style={{
                marginTop: 18,
                padding: 13,
                borderRadius: 10,
                background: 'rgba(189,148,255,.07)',
                border: '1px solid rgba(189,148,255,.18)'
              }}>
                <b>Observações</b>
                <p style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}>
                  {viewing.notes}
                </p>
              </div>
            )}

            <div className="modal-actions">
              <button
                className="secondary-button"
                onClick={() => openEdit(viewing)}
                disabled={busy}
              >
                <Pencil size={15} /> Editar
              </button>

              <button
                className="primary-button"
                onClick={() => setViewing(null)}
              >
                Fechar
              </button>
            </div>
          </div>
        </SupplierModal>
      )}
    </>
  );
}
