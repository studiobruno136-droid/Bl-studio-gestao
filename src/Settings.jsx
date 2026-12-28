
import React, { useEffect, useState } from 'react';
import CurrencyInput from './CurrencyInput';
import './Settings.css';
import SettingsAdvanced from './SettingsAdvanced';
import {
  Building2,
  Printer,
  Calculator,
  SlidersHorizontal,
  ShieldCheck,
  History,
  Save,
  Plus,
  Pencil,
  X,
  Power,
  Trash2,
  Truck,
  ExternalLink
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from './supabase';

const initialCompany = {
  company_name: 'B&L Studio',
  cnpj: '',
  phone: '',
  email: '',
  instagram: '',
  address: '',
  logo_url: ''
};

const initialEquipment = {
  name: '',
  model: '',
  purchase_date: '',
  acquisition_cost: '',
  useful_life_hours: '',
  useful_life_years: '',
  power_watts: '',
  is_operational: true,
  include_in_itp: false,
  notes: ''
};

export default function Settings() {
  const [activeSection, setActiveSection] = useState('empresa');
  const [melhorEnvioLoading, setMelhorEnvioLoading] = useState(false);
  const [melhorEnvioMessage, setMelhorEnvioMessage] = useState('');

  // Dados da empresa
  const [company, setCompany] = useState(initialCompany);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  // Equipamentos
  const [equipment, setEquipment] = useState([]);
  const [equipmentForm, setEquipmentForm] = useState(initialEquipment);
  const [equipmentLoading, setEquipmentLoading] = useState(false);
  const [equipmentSaving, setEquipmentSaving] = useState(false);
  const [equipmentMessage, setEquipmentMessage] = useState('');
  const [editingEquipmentId, setEditingEquipmentId] = useState(null);
  const [showEquipmentForm, setShowEquipmentForm] = useState(false);
  const [deletingEquipmentId, setDeletingEquipmentId] = useState(null);

  const sections = [
    { id: 'empresa', label: 'Dados da empresa', icon: Building2 },
    { id: 'integracoes', label: 'Integrações', icon: Truck },
    { id: 'equipamentos', label: 'Equipamentos', icon: Printer },
    { id: 'custos', label: 'Parâmetros de custos', icon: Calculator },
    { id: 'preferencias', label: 'Preferências do sistema', icon: SlidersHorizontal },
    { id: 'seguranca', label: 'Segurança', icon: ShieldCheck },
    { id: 'historico', label: 'Histórico de alterações', icon: History },
  ];

  async function connectMelhorEnvio() {
    if (!supabase || !isSupabaseConfigured) {
      setMelhorEnvioMessage('Supabase não está configurado.');
      return;
    }

    setMelhorEnvioLoading(true);
    setMelhorEnvioMessage('');

    try {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !session?.access_token) {
        throw new Error('Sua sessão expirou. Entre novamente no Gestão e tente conectar.');
      }

      const { data, error } = await supabase.functions.invoke('melhor-envio-oauth-start', {
        method: 'POST'
      });
      if (error) throw error;
      if (!data?.authorization_url) {
        throw new Error(data?.error || 'Não foi possível iniciar a autorização do Melhor Envio.');
      }

      window.location.assign(data.authorization_url);
    } catch (error) {
      console.error('Erro ao iniciar conexão com Melhor Envio:', error);
      setMelhorEnvioMessage(error.message || 'Não foi possível iniciar a conexão.');
      setMelhorEnvioLoading(false);
    }
  }

  // Carregar dados da empresa
  useEffect(() => {
    async function loadCompany() {
      if (!isSupabaseConfigured || !supabase) {
        setMessage('Supabase não está configurado.');
        setLoading(false);
        return;
      }

      const { data: { user }, error: userError } = await supabase.auth.getUser();

      if (userError || !user) {
        setMessage('Não foi possível identificar o usuário conectado.');
        setLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from('company_settings')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();

      if (error) {
        console.error('Erro ao carregar dados da empresa:', error);
        setMessage('Não foi possível carregar os dados da empresa.');
      } else if (data) {
        setCompany({
          company_name: data.company_name || 'B&L Studio',
          cnpj: data.cnpj || '',
          phone: data.phone || '',
          email: data.email || '',
          instagram: data.instagram || '',
          address: data.address || '',
          logo_url: data.logo_url || ''
        });
      }

      setLoading(false);
    }

    loadCompany();
  }, []);

  // Carregar equipamentos quando abrir a seção
  useEffect(() => {
    if (activeSection === 'equipamentos') {
      loadEquipment();
    }
  }, [activeSection]);

  async function loadEquipment() {
    if (!isSupabaseConfigured || !supabase) {
      setEquipmentMessage('Supabase não está configurado.');
      return;
    }

    setEquipmentLoading(true);
    setEquipmentMessage('');

    try {
      const { data, error } = await supabase
        .from('itp_equipment')
        .select('*')
        .order('name', { ascending: true });

      if (error) throw error;

      setEquipment(data || []);
    } catch (error) {
      console.error('Erro ao carregar equipamentos:', error);
      setEquipmentMessage(error.message || 'Não foi possível carregar os equipamentos.');
    } finally {
      setEquipmentLoading(false);
    }
  }

  // Alterações nos dados da empresa
  function handleChange(event) {
    const { name, value } = event.target;
    setCompany(previous => ({ ...previous, [name]: value }));
    setMessage('');
  }

  // Salvar dados da empresa
  async function saveCompany(event) {
    event.preventDefault();
    setSaving(true);
    setMessage('');

    try {
      if (!isSupabaseConfigured || !supabase) {
        throw new Error('Supabase não está configurado.');
      }

      const { data: { user }, error: userError } = await supabase.auth.getUser();

      if (userError || !user) {
        throw new Error('Usuário não autenticado. Entre novamente no sistema.');
      }

      const payload = {
        ...company,
        user_id: user.id,
        updated_at: new Date().toISOString()
      };

      const { error } = await supabase
        .from('company_settings')
        .upsert(payload, { onConflict: 'user_id' });

      if (error) throw error;

      setMessage('Dados da empresa salvos com sucesso!');
    } catch (error) {
      console.error('Erro ao salvar dados da empresa:', error);
      setMessage(error.message || 'Erro ao salvar os dados.');
    } finally {
      setSaving(false);
    }
  }

  // Alterações no formulário de equipamentos
  function handleEquipmentChange(event) {
    const { name, value, type, checked } = event.target;

    setEquipmentForm(previous => ({
      ...previous,
      [name]: type === 'checkbox' ? checked : value
    }));

    setEquipmentMessage('');
  }

  // Abrir formulário para novo equipamento
  function newEquipment() {
    setEquipmentForm(initialEquipment);
    setEditingEquipmentId(null);
    setEquipmentMessage('');
    setShowEquipmentForm(true);
  }

  // Abrir formulário para editar equipamento
  function editEquipment(item) {
    setEquipmentForm({
      name: item.name || '',
      model: item.model || '',
      purchase_date: item.purchase_date || '',
      acquisition_cost: item.acquisition_cost ?? '',
      useful_life_hours: item.useful_life_hours ?? '',
      useful_life_years: item.useful_life_years ?? '',
      power_watts: item.power_watts ?? '',
      is_operational: item.is_operational,
      include_in_itp: item.include_in_itp,
      notes: item.notes || ''
    });

    setEditingEquipmentId(item.id);
    setEquipmentMessage('');
    setShowEquipmentForm(true);
  }

  // Cancelar formulário
  function cancelEquipmentForm() {
    setEquipmentForm(initialEquipment);
    setEditingEquipmentId(null);
    setShowEquipmentForm(false);
    setEquipmentMessage('');
  }

  // Salvar equipamento
  async function saveEquipment(event) {
    event.preventDefault();
    setEquipmentSaving(true);
    setEquipmentMessage('');

    try {
      if (!isSupabaseConfigured || !supabase) {
        throw new Error('Supabase não está configurado.');
      }

      const { data: { user }, error: userError } = await supabase.auth.getUser();

      if (userError || !user) {
        throw new Error('Usuário não autenticado. Entre novamente no sistema.');
      }

      const payload = {
        user_id: user.id,
        name: equipmentForm.name.trim(),
        model: equipmentForm.model.trim() || null,
        purchase_date: equipmentForm.purchase_date || null,
        acquisition_cost: equipmentForm.acquisition_cost === ''
          ? null
          : Number(equipmentForm.acquisition_cost),
        useful_life_hours: equipmentForm.useful_life_hours === ''
          ? null
          : Number(equipmentForm.useful_life_hours),
        useful_life_years: equipmentForm.useful_life_years === ''
          ? null
          : Number(equipmentForm.useful_life_years),
        power_watts: equipmentForm.power_watts === ''
          ? null
          : Number(equipmentForm.power_watts),
        is_operational: equipmentForm.is_operational,
        include_in_itp: equipmentForm.include_in_itp,
        notes: equipmentForm.notes.trim() || null,
        updated_at: new Date().toISOString()
      };

      if (
        (payload.acquisition_cost !== null && (!Number.isFinite(payload.acquisition_cost) || payload.acquisition_cost < 0)) ||
        (payload.useful_life_hours !== null && (!Number.isFinite(payload.useful_life_hours) || payload.useful_life_hours < 0)) ||
        (payload.useful_life_years !== null && (!Number.isFinite(payload.useful_life_years) || payload.useful_life_years <= 0)) ||
        (payload.power_watts !== null && (!Number.isFinite(payload.power_watts) || payload.power_watts < 0))
      ) {
        throw new Error('Confira os valores numéricos informados.');
      }

      let result;

      if (editingEquipmentId) {
        result = await supabase
          .from('itp_equipment')
          .update(payload)
          .eq('id', editingEquipmentId)
          .eq('user_id', user.id);
      } else {
        result = await supabase
          .from('itp_equipment')
          .insert(payload);
      }

      if (result.error) throw result.error;

      const wasEditing = Boolean(editingEquipmentId);

      await loadEquipment();

      setEquipmentForm(initialEquipment);
      setEditingEquipmentId(null);
      setShowEquipmentForm(false);
      setEquipmentMessage(
        wasEditing
          ? 'Equipamento atualizado com sucesso!'
          : 'Equipamento cadastrado com sucesso!'
      );
    } catch (error) {
      console.error('Erro ao salvar equipamento:', error);
      setEquipmentMessage(error.message || 'Erro ao salvar equipamento.');
    } finally {
      setEquipmentSaving(false);
    }
  }

  // Ativar ou desativar equipamento
  async function toggleEquipment(item) {
    if (!supabase || !isSupabaseConfigured) {
      setEquipmentMessage('Supabase não está configurado.');
      return;
    }

    setEquipmentMessage('');

    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();

      if (userError || !user) {
        throw new Error('Usuário não autenticado. Entre novamente no sistema.');
      }

      const { error } = await supabase
        .from('itp_equipment')
        .update({
          is_operational: !item.is_operational,
          updated_at: new Date().toISOString()
        })
        .eq('id', item.id)
        .eq('user_id', user.id);

      if (error) throw error;

      await loadEquipment();
      setEquipmentMessage('Status do equipamento atualizado.');
    } catch (error) {
      console.error('Erro ao alterar equipamento:', error);
      setEquipmentMessage(error.message || 'Não foi possível alterar o equipamento.');
    }
  }

  // Excluir equipamento com proteção do histórico do ITP
  async function deleteEquipment(item) {
    if (!supabase || !isSupabaseConfigured) {
      setEquipmentMessage('Supabase não está configurado.');
      return;
    }

    const confirmed = window.confirm(
      `Tem certeza que deseja excluir o equipamento "${item.name}"?\n\nEssa ação não poderá ser desfeita.`
    );

    if (!confirmed) return;

    setDeletingEquipmentId(item.id);
    setEquipmentMessage('');

    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();

      if (userError || !user) {
        throw new Error('Usuário não autenticado. Entre novamente no sistema.');
      }

      // Verifica se o equipamento já foi usado em algum perfil do ITP
      const { data: linkedItems, error: linkedError } = await supabase
        .from('itp_equipment_items')
        .select('id')
        .eq('equipment_id', item.id)
        .eq('user_id', user.id)
        .limit(1);

      if (linkedError) {
        throw new Error(
          'Não foi possível verificar o histórico do equipamento. Nenhum dado foi excluído. Detalhe: ' +
          linkedError.message
        );
      }

      if (linkedItems && linkedItems.length > 0) {
        throw new Error(
          'Este equipamento já está vinculado a um cálculo do ITP. Para preservar o histórico, desative-o em vez de excluí-lo.'
        );
      }

      const { error: deleteError } = await supabase
        .from('itp_equipment')
        .delete()
        .eq('id', item.id)
        .eq('user_id', user.id);

      if (deleteError) throw deleteError;

      await loadEquipment();
      setEquipmentMessage(`Equipamento "${item.name}" excluído com sucesso!`);
    } catch (error) {
      console.error('Erro ao excluir equipamento:', error);
      setEquipmentMessage(error.message || 'Não foi possível excluir o equipamento.');
    } finally {
      setDeletingEquipmentId(null);
    }
  }

  return (
    <div className="module-page">
      <div className="page-header">
        <div>
          <h1>Configurações</h1>
          <p>Gerencie os dados e parâmetros do sistema B&L Studio.</p>
        </div>
      </div>

      <div className="settings-layout">
        <div className="settings-menu">
          {sections.map((section) => {
            const Icon = section.icon;

            return (
              <button
                key={section.id}
                className={`settings-menu-item ${
                  activeSection === section.id ? 'active' : ''
                }`}
                onClick={() => setActiveSection(section.id)}
              >
                <Icon size={18} />
                <span>{section.label}</span>
              </button>
            );
          })}
        </div>

        <div className="settings-content">

          {/* DADOS DA EMPRESA */}
          {activeSection === 'empresa' && (
            <div className="settings-card">
              <h2>Dados da empresa</h2>
              <p>Informações principais da B&L Studio.</p>

              {loading ? (
                <div className="settings-empty">Carregando dados...</div>
              ) : (
                <form onSubmit={saveCompany} className="settings-form">
                  <div className="settings-field">
                    <label>Nome da empresa</label>
                    <input
                      name="company_name"
                      value={company.company_name}
                      onChange={handleChange}
                      placeholder="B&L Studio"
                      required
                    />
                  </div>

                  <div className="settings-field">
                    <label>CNPJ</label>
                    <input
                      name="cnpj"
                      value={company.cnpj}
                      onChange={handleChange}
                      placeholder="00.000.000/0000-00"
                    />
                  </div>

                  <div className="settings-field">
                    <label>Telefone / WhatsApp</label>
                    <input
                      name="phone"
                      value={company.phone}
                      onChange={handleChange}
                      placeholder="(00) 00000-0000"
                    />
                  </div>

                  <div className="settings-field">
                    <label>E-mail</label>
                    <input
                      type="email"
                      name="email"
                      value={company.email}
                      onChange={handleChange}
                      placeholder="contato@empresa.com"
                    />
                  </div>

                  <div className="settings-field">
                    <label>Instagram</label>
                    <input
                      name="instagram"
                      value={company.instagram}
                      onChange={handleChange}
                      placeholder="@blstudio"
                    />
                  </div>

                  <div className="settings-field">
                    <label>Endereço</label>
                    <textarea
                      name="address"
                      value={company.address}
                      onChange={handleChange}
                      placeholder="Endereço da empresa"
                      rows={3}
                    />
                  </div>

                  <div className="settings-field">
                    <label>URL do logotipo</label>
                    <input
                      name="logo_url"
                      value={company.logo_url}
                      onChange={handleChange}
                      placeholder="https://..."
                    />
                  </div>

                  {message && (
                    <div className="settings-message">{message}</div>
                  )}

                  <button type="submit" disabled={saving}>
                    <Save size={17} />
                    {saving ? 'Salvando...' : 'Salvar dados da empresa'}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* INTEGRAÇÕES */}
          {activeSection === 'integracoes' && (
            <div className="settings-card">
              <h2>Integrações</h2>
              <p>Conecte serviços externos usados pela B&L Studio.</p>

              <div className="settings-integration-card">
                <div className="settings-integration-icon"><Truck size={22} /></div>
                <div className="settings-integration-info">
                  <h3>Melhor Envio</h3>
                  <p>Autorize a consulta de cotações de frete no checkout da loja.</p>
                  <small>Permissão solicitada nesta etapa: somente cálculo de frete. A integração não compra fretes nem gera etiquetas.</small>
                </div>
                <button type="button" onClick={connectMelhorEnvio} disabled={melhorEnvioLoading}>
                  <ExternalLink size={16} />
                  {melhorEnvioLoading ? 'Abrindo autorização...' : 'Conectar Melhor Envio'}
                </button>
              </div>

              {melhorEnvioMessage && <div className="settings-message" role="alert">{melhorEnvioMessage}</div>}
            </div>
          )}

          {/* EQUIPAMENTOS */}
          {activeSection === 'equipamentos' && (
            <div className="settings-card">
              <div className="settings-section-header">
                <div>
                  <h2>Equipamentos</h2>
                  <p>Gerencie os equipamentos utilizados na produção e seus consumos.</p>
                </div>

                {!showEquipmentForm && (
                  <button type="button" onClick={newEquipment}>
                    <Plus size={17} />
                    Novo equipamento
                  </button>
                )}
              </div>

              {equipmentMessage && (
                <div className="settings-message">{equipmentMessage}</div>
              )}

              {showEquipmentForm && (
                <form onSubmit={saveEquipment} className="settings-form">
                  <h3>
                    {editingEquipmentId ? 'Editar equipamento' : 'Cadastrar equipamento'}
                  </h3>

                  <div className="settings-field">
                    <label>Nome do equipamento *</label>
                    <input
                      name="name"
                      value={equipmentForm.name}
                      onChange={handleEquipmentChange}
                      placeholder="Ex.: Epson EcoTank L3250"
                      required
                    />
                  </div>

                  <div className="settings-field">
                    <label>Modelo</label>
                    <input
                      name="model"
                      value={equipmentForm.model}
                      onChange={handleEquipmentChange}
                      placeholder="Ex.: L3250"
                    />
                  </div>

                  <div className="settings-field">
                    <label>Data de aquisição</label>
                    <input
                      type="date"
                      name="purchase_date"
                      value={equipmentForm.purchase_date}
                      onChange={handleEquipmentChange}
                    />
                  </div>

                  <div className="settings-field">
                    <label>Valor de aquisição (R$)</label>
                    <input
                      type="number"
                      name="acquisition_cost"
                      value={equipmentForm.acquisition_cost}
                      onChange={handleEquipmentChange}
                      min="0"
                      step="0.01"
                      placeholder="0,00"
                    />
                  </div>

                  <div className="settings-field">
                    <label>Horizonte de vida útil (anos)</label>
                    <input
                      type="number"
                      name="useful_life_years"
                      value={equipmentForm.useful_life_years}
                      onChange={handleEquipmentChange}
                      min="0.1"
                      step="0.1"
                      placeholder="Ex.: 5"
                    />
                    <small>Referência econômica provisória. Não representa horas já utilizadas nem exige inventar um total.</small>
                  </div>

                  <div className="settings-field">
                    <label>Vida útil calculada/observada (horas)</label>
                    <input
                      type="number"
                      name="useful_life_hours"
                      value={equipmentForm.useful_life_hours}
                      onChange={handleEquipmentChange}
                      min="0"
                      step="0.01"
                      placeholder="Deixe vazio para estimativa automática"
                    />
                    <small>Se ficar vazio, o sistema poderá estimar as horas após 30 dias de histórico real de uso.</small>
                  </div>

                  <div className="settings-field">
                    <label>Potência / consumo elétrico (Watts) *</label>
                    <input
                      type="number"
                      name="power_watts"
                      value={equipmentForm.power_watts}
                      onChange={handleEquipmentChange}
                      min="0"
                      step="0.01"
                      placeholder="Ex.: 12"
                      required
                    />
                    <small>
                      Informe a potência em W. O sistema converterá para kWh
                      conforme o tempo de utilização.
                    </small>
                  </div>

                  <div className="settings-field">
                    <label>
                      <input
                        type="checkbox"
                        name="is_operational"
                        checked={equipmentForm.is_operational}
                        onChange={handleEquipmentChange}
                      />
                      Equipamento em funcionamento
                    </label>
                  </div>

                  <div className="settings-field">
                    <label>
                      <input
                        type="checkbox"
                        name="include_in_itp"
                        checked={equipmentForm.include_in_itp}
                        onChange={handleEquipmentChange}
                      />
                      Incluir nos cálculos do ITP
                    </label>
                  </div>

                  <div className="settings-field">
                    <label>Observações</label>
                    <textarea
                      name="notes"
                      value={equipmentForm.notes}
                      onChange={handleEquipmentChange}
                      placeholder="Informações adicionais sobre o equipamento"
                      rows={3}
                    />
                  </div>

                  <div className="settings-form-actions">
                    <button type="submit" disabled={equipmentSaving}>
                      <Save size={17} />
                      {equipmentSaving ? 'Salvando...' : 'Salvar equipamento'}
                    </button>

                    <button type="button" onClick={cancelEquipmentForm}>
                      <X size={17} />
                      Cancelar
                    </button>
                  </div>
                </form>
              )}

              {equipmentLoading ? (
                <div className="settings-empty">Carregando equipamentos...</div>
              ) : equipment.length === 0 ? (
                <div className="settings-empty">
                  Nenhum equipamento encontrado.
                </div>
              ) : (
                <div className="settings-equipment-list">
                  {equipment.map(item => (
                    <div className="settings-equipment-item" key={item.id}>
                      <div>
                        <h3>{item.name}</h3>

                        {item.model && <p>Modelo: {item.model}</p>}

                        <p>
                          Potência: {item.power_watts ?? 'Não informada'} W
                        </p>

                        <p>
                          Consumo por hora: {
                            item.power_watts == null
                              ? 'Não calculado'
                              : `${(Number(item.power_watts) / 1000).toFixed(4)} kWh`
                          }
                        </p>

                        <p>
                          Horizonte de vida útil: {item.useful_life_years ?? 'Não informado'} anos
                        </p>
                        <p>
                          Horas de vida útil: {item.useful_life_hours ?? 'Aguardando histórico real'}
                        </p>

                        <p>
                          ITP: {item.include_in_itp ? 'Incluído' : 'Não incluído'}
                        </p>

                        <span>
                          {item.is_operational ? 'Em funcionamento' : 'Desativado'}
                        </span>
                      </div>

                      <div className="settings-equipment-actions">
                        <button
                          type="button"
                          onClick={() => editEquipment(item)}
                        >
                          <Pencil size={16} />
                          Editar
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleEquipment(item)}
                        >
                          <Power size={16} />
                          {item.is_operational ? 'Desativar' : 'Ativar'}
                        </button>

                        <button
                          type="button"
                          onClick={() => deleteEquipment(item)}
                          disabled={deletingEquipmentId === item.id}
                        >
                          <Trash2 size={16} />
                          {deletingEquipmentId === item.id ? 'Excluindo...' : 'Excluir'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeSection === 'custos' && <SettingsAdvanced section="custos" />}

          {activeSection === 'preferencias' && <SettingsAdvanced section="preferencias" />}

          {activeSection === 'seguranca' && <SettingsAdvanced section="seguranca" />}

          {activeSection === 'historico' && <SettingsAdvanced section="historico" />}

        </div>
      </div>
    </div>
  );
}
