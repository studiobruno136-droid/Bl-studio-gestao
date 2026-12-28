import React, { useEffect, useMemo, useState } from 'react';
import CurrencyInput from './CurrencyInput';
import { supabase } from './supabase';
import { ArrowLeftRight, Boxes, Pencil, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';

const money = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const unitMoney = (v) => Math.abs(Number(v || 0)) > 0 && Math.abs(Number(v || 0)) < 0.01
  ? Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 6, maximumFractionDigits: 6 })
  : money(v);
const num = (v) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });

function Materials({ notify }) {
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState(null);
  const [showMovement, setShowMovement] = useState(null);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    name: '',
    category: 'general',
    unit: 'unit',
    minimum_stock: '0',
    package_quantity: '',
    package_price: '',
    notes: ''
  });

  const [movement, setMovement] = useState({
    movement_type: 'entry',
    quantity: '',
    unit_cost: '',
    description: ''
  });

  const load = async () => {
    setLoading(true);

    const { data, error } = await supabase
      .from('raw_materials')
      .select('*')
      .order('name');

    if (error) notify('Não foi possível carregar matérias-primas: ' + error.message);

    setMaterials(data || []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(
    () => materials.filter(m =>
      `${m.name} ${m.category} ${m.unit}`.toLowerCase().includes(search.toLowerCase())
    ),
    [materials, search]
  );

  const setF = (k, v) => setForm(old => ({ ...old, [k]: v }));

  const openNewForm = () => {
    setEditingMaterial(null);
    setForm({ name: '', category: 'general', unit: 'unit', minimum_stock: '0', package_quantity: '', package_price: '', notes: '' });
    setShowForm(true);
  };

  const openEditForm = (material) => {
    setEditingMaterial(material);
    setForm({
      name: material.name || '',
      category: material.category || 'general',
      unit: material.unit || 'unit',
      minimum_stock: String(material.minimum_stock ?? 0),
      package_quantity: material.package_quantity == null ? '' : String(material.package_quantity),
      package_price: material.package_price == null ? '' : String(material.package_price),
      notes: material.notes || ''
    });
    setShowForm(true);
  };

  const saveMaterial = async (e) => {
    e.preventDefault();
    setBusy(true);

    const { data: userData } = await supabase.auth.getUser();

    const payload = {
      user_id: userData.user.id,
      name: form.name.trim(),
      category: form.category,
      unit: form.unit,
      minimum_stock: Number(form.minimum_stock || 0),
      package_quantity: form.package_quantity === '' ? null : Number(form.package_quantity),
      package_price: form.package_price === '' ? null : Number(form.package_price),
      notes: form.notes || null
    };

    const { error } = editingMaterial
      ? await supabase.from('raw_materials').update(payload).eq('id', editingMaterial.id)
      : await supabase.from('raw_materials').insert(payload);

    setBusy(false);

    if (error) {
      notify('Erro ao cadastrar: ' + error.message);
      return;
    }

    setShowForm(false);

    setForm({
      name: '',
      category: 'general',
      unit: 'unit',
      minimum_stock: '0',
      package_quantity: '',
      package_price: '',
      notes: ''
    });

    notify(editingMaterial ? 'Matéria-prima atualizada com sucesso.' : 'Matéria-prima cadastrada! O estoque inicial começa em zero.');
    setEditingMaterial(null);
    load();
  };

  const deleteMaterial = async (material) => {
    if (!window.confirm(`Excluir a matéria-prima "${material.name}"? Esta ação não poderá ser desfeita.`)) return;
    if (Number(material.stock_quantity) !== 0) {
      notify('Não é possível excluir: o saldo precisa estar zerado. Registre um ajuste de estoque antes.');
      return;
    }

    setBusy(true);
    const linkedTables = [
      ['purchase_items', 'compras'],
      ['itp_material_items', 'fichas de ITP / receitas'],
      ['raw_material_movements', 'histórico de movimentações']
    ];

    for (const [table, label] of linkedTables) {
      const { count, error } = await supabase.from(table)
        .select('id', { count: 'exact', head: true })
        .eq('raw_material_id', material.id);
      if (error) {
        setBusy(false);
        notify('Não foi possível verificar os vínculos em ' + label + '. Nenhum dado foi excluído.');
        return;
      }
      if (Number(count || 0) > 0) {
        setBusy(false);
        notify(`Não é possível excluir: este material possui vínculos em ${label}. Edite o cadastro para corrigir as informações sem perder o histórico.`);
        return;
      }
    }

    const { error } = await supabase.from('raw_materials').delete().eq('id', material.id);
    setBusy(false);
    if (error) {
      notify('Erro ao excluir matéria-prima: ' + error.message);
      return;
    }
    notify('Matéria-prima excluída.');
    load();
  };

  const saveMovement = async (e) => {
    e.preventDefault();
    setBusy(true);

    const { data: userData } = await supabase.auth.getUser();
    const q = Number(movement.quantity);
    const positiveTypes = ['entry', 'return', 'consumption'];

    if (!Number.isFinite(q) || q === 0 || (positiveTypes.includes(movement.movement_type) && q < 0)) {
      notify('Informe uma quantidade válida.');
      setBusy(false);
      return;
    }

    const payload = {
      user_id: userData.user.id,
      raw_material_id: showMovement.id,
      movement_type: movement.movement_type,
      quantity: q,
      unit_cost: movement.unit_cost === '' ? null : Number(movement.unit_cost),
      description: movement.description || null
    };

    const { error } = await supabase.from('raw_material_movements').insert(payload);

    setBusy(false);

    if (error) {
      notify('Movimentação não realizada: ' + error.message);
      return;
    }

    setShowMovement(null);

    setMovement({
      movement_type: 'entry',
      quantity: '',
      unit_cost: '',
      description: ''
    });

    notify('Movimentação registrada e estoque atualizado.');
    load();
  };

  const lowCount = materials.filter(
    m => Number(m.stock_quantity) <= Number(m.minimum_stock)
  ).length;

  return (
    <>
      <div className="welcome-row">
        <div>
          <div className="eyebrow">CONTROLE DE INSUMOS</div>
          <h1>Matérias-primas</h1>
          <p>Gerencie materiais, custos de embalagem e movimentações.</p>
        </div>

        <button className="primary-button" onClick={openNewForm}>
          <Plus size={17} /> Nova matéria-prima
        </button>
      </div>

      <div className="mini-stats">
        <div><span>Materiais cadastrados</span><b>{materials.length}</b></div>
        <div>
          <span>Estoque baixo / zerado</span>
          <b className={lowCount ? 'warning-text' : ''}>{lowCount}</b>
        </div>
        <div>
          <span>Valor unitário calculável</span>
          <b>{materials.filter(m => m.package_price != null && m.package_quantity > 0).length}</b>
        </div>
      </div>

      <div className="panel table-panel">
        <div className="table-toolbar">
          <div>
            <h3>Lista de materiais</h3>
            <p>O saldo é atualizado pelas movimentações registradas.</p>
          </div>

          <div className="search-box">
            <Search size={16} />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar material..."
            />
            <button onClick={load} title="Atualizar">
              <RefreshCw size={15} />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="empty-state">Carregando matérias-primas...</div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon"><Boxes size={26} /></div>
            <b>{search ? 'Nenhum material encontrado' : 'Nenhuma matéria-prima cadastrada'}</b>
            <p>
              {search
                ? 'Tente outro termo.'
                : 'Cadastre o primeiro material para começar os testes de estoque.'}
            </p>
            {!search && (
              <button className="primary-button" onClick={() => setShowForm(true)}>
                <Plus size={16} /> Cadastrar primeiro material
              </button>
            )}
          </div>
        ) : (
          <div className="table-wrap mobile-card-table materials-mobile-table">
            <table>
              <thead>
                <tr>
                  <th>Material</th>
                  <th>Categoria</th>
                  <th>Saldo</th>
                  <th>Estoque mínimo</th>
                  <th>Custo unitário</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>

              <tbody>
                {filtered.map(m => {
                  const low = Number(m.stock_quantity) <= Number(m.minimum_stock);
                  const cost = m.package_price != null && m.package_quantity > 0
                    ? Number(m.package_price) / Number(m.package_quantity)
                    : null;

                  return (
                    <tr key={m.id}>
                      <td>
                        <b>{m.name}</b>
                        <small>{m.unit === 'unit' ? 'Unidade' : m.unit}</small>
                      </td>
                      <td>{m.category}</td>
                      <td className="numeric">{num(m.stock_quantity)} {m.unit}</td>
                      <td className="numeric">{num(m.minimum_stock)} {m.unit}</td>
                      <td className="numeric">{cost === null ? '—' : unitMoney(cost)}</td>
                      <td>
                        <span className={`status-pill ${low ? 'low' : 'ok'}`}>
                          {low ? 'Estoque baixo' : 'Disponível'}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button className="small-action" onClick={() => openEditForm(m)} disabled={busy} title="Editar matéria-prima">
                            <Pencil size={14} /> Editar
                          </button>
                          <button className="small-action" onClick={() => deleteMaterial(m)} disabled={busy} title="Excluir matéria-prima">
                            <Trash2 size={14} /> Excluir
                          </button>
                          <button className="small-action" onClick={() => setShowMovement(m)} disabled={busy}>
                            <ArrowLeftRight size={14} /> Movimentar
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showForm && (
        <Modal title={editingMaterial ? "Editar matéria-prima" : "Cadastrar matéria-prima"} close={() => { setShowForm(false); setEditingMaterial(null); }}>
          <form onSubmit={saveMaterial} className="modal-form">
            <div className="field-grid">
              <label className="span-2">
                Nome do material
                <input
                  required
                  value={form.name}
                  onChange={e => setF('name', e.target.value)}
                  placeholder="Ex.: MDF A4, papel fotográfico"
                />
              </label>

              <label>
                Categoria
                <select value={form.category} onChange={e => setF('category', e.target.value)}>
                  <option value="general">Geral</option>
                  <option value="paper">Papel</option>
                  <option value="vinyl">Vinil</option>
                  <option value="wood">MDF / Madeira</option>
                  <option value="packaging">Embalagem</option>
                  <option value="other">Outro</option>
                </select>
              </label>

              <label>
                Unidade
                <select value={form.unit} onChange={e => setF('unit', e.target.value)}>
                  <option value="unit">Unidade</option>
                  <option value="sheet">Folha</option>
                  <option value="piece">Peça</option>
                  <option value="meter">Metro</option>
                  <option value="cm">Centímetro</option>
                  <option value="gram">Grama</option>
                  <option value="ml">Mililitro</option>
                </select>
              </label>

              <label>
                Estoque mínimo
                <input
                  type="number"
                  min="0"
                  step="0.001"
                  value={form.minimum_stock}
                  onChange={e => setF('minimum_stock', e.target.value)}
                />
              </label>

              <label>
                Quantidade por pacote
                <input
                  type="number"
                  min="0.001"
                  step="0.001"
                  value={form.package_quantity}
                  onChange={e => setF('package_quantity', e.target.value)}
                  placeholder="Opcional"
                />
              </label>

              <label>
                Preço do pacote (R$)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.package_price}
                  onChange={e => setF('package_price', e.target.value)}
                  placeholder="Opcional"
                />
              </label>

              <label className="span-2">
                Observações
                <textarea
                  value={form.notes}
                  onChange={e => setF('notes', e.target.value)}
                  rows="2"
                />
              </label>
            </div>

            <div className="form-hint">
              O cadastro começa com saldo zero. Para adicionar estoque, registre uma movimentação
              de entrada. Se informar preço e quantidade do pacote, o custo unitário será calculado automaticamente.
            </div>

            <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={() => { setShowForm(false); setEditingMaterial(null); }}>
                Cancelar
              </button>
              <button className="primary-button" disabled={busy}>
                {busy ? 'Salvando...' : editingMaterial ? 'Salvar alterações' : 'Salvar material'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {showMovement && (
        <Modal title={`Movimentar: ${showMovement.name}`} close={() => setShowMovement(null)}>
          <form onSubmit={saveMovement} className="modal-form">
            <div className="current-stock">
              Saldo atual <b>{num(showMovement.stock_quantity)} {showMovement.unit}</b>
            </div>

            <label>
              Tipo de movimentação
              <select
                value={movement.movement_type}
                onChange={e => setMovement(o => ({ ...o, movement_type: e.target.value }))}
              >
                <option value="entry">Entrada de compra</option>
                <option value="adjustment">Ajuste de estoque (+ ou -)</option>
                <option value="return">Devolução ao estoque</option>
                <option value="consumption">Consumo manual</option>
              </select>
            </label>

            <label>
              Quantidade
              <input
                type="number"
                step="0.001"
                required
                value={movement.quantity}
                onChange={e => setMovement(o => ({ ...o, quantity: e.target.value }))}
                placeholder={movement.movement_type === 'adjustment' ? 'Use negativo para retirar' : 'Quantidade positiva'}
              />
            </label>

            <label>
              Custo unitário (R$)
              <input
                type="number"
                min="0"
                step="0.000001"
                value={movement.unit_cost}
                onChange={e => setMovement(o => ({ ...o, unit_cost: e.target.value }))}
                placeholder="Opcional"
              />
            </label>

            <label>
              Descrição
              <input
                value={movement.description}
                onChange={e => setMovement(o => ({ ...o, description: e.target.value }))}
                placeholder="Ex.: Compra de um pacote"
              />
            </label>

            <div className="form-hint">
              A movimentação é registrada no histórico e o banco atualiza o saldo automaticamente.
              O estoque pode ficar negativo, então acompanhe os saldos para evitar falta de materiais.
            </div>

            <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={() => setShowMovement(null)}>
                Cancelar
              </button>
              <button className="primary-button" disabled={busy}>
                {busy ? 'Registrando...' : 'Registrar movimentação'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

function Modal({ title, close, children }) {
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
          <button onClick={close}><X size={19} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export default Materials;
