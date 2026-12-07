
import React, { useEffect, useState } from 'react';
import {
  Building2,
  Printer,
  Calculator,
  SlidersHorizontal,
  ShieldCheck,
  History,
  Save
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

export default function Settings() {
  const [activeSection, setActiveSection] = useState('empresa');
  const [company, setCompany] = useState(initialCompany);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const sections = [
    { id: 'empresa', label: 'Dados da empresa', icon: Building2 },
    { id: 'equipamentos', label: 'Equipamentos', icon: Printer },
    { id: 'custos', label: 'Parâmetros de custos', icon: Calculator },
    { id: 'preferencias', label: 'Preferências do sistema', icon: SlidersHorizontal },
    { id: 'seguranca', label: 'Segurança', icon: ShieldCheck },
    { id: 'historico', label: 'Histórico de alterações', icon: History },
  ];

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

  function handleChange(event) {
    const { name, value } = event.target;
    setCompany(previous => ({ ...previous, [name]: value }));
    setMessage('');
  }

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

          {activeSection === 'equipamentos' && (
            <div className="settings-card">
              <h2>Equipamentos</h2>
              <p>Cadastre e gerencie os equipamentos utilizados na produção.</p>
              <div className="settings-empty">
                O cadastro e a edição de equipamentos serão adicionados aqui.
              </div>
            </div>
          )}

          {activeSection === 'custos' && (
            <div className="settings-card">
              <h2>Parâmetros de custos</h2>
              <p>Defina os valores utilizados nos cálculos do sistema.</p>
              <div className="settings-empty">
                Os parâmetros de custos serão configurados nesta seção.
              </div>
            </div>
          )}

          {activeSection === 'preferencias' && (
            <div className="settings-card">
              <h2>Preferências do sistema</h2>
              <p>Personalize o funcionamento do sistema.</p>
              <div className="settings-empty">
                As preferências serão adicionadas aqui.
              </div>
            </div>
          )}

          {activeSection === 'seguranca' && (
            <div className="settings-card">
              <h2>Segurança</h2>
              <p>Configurações de acesso e proteção da conta.</p>
              <div className="settings-empty">
                As opções de segurança serão adicionadas aqui.
              </div>
            </div>
          )}

          {activeSection === 'historico' && (
            <div className="settings-card">
              <h2>Histórico de alterações</h2>
              <p>Acompanhe as alterações realizadas nas configurações.</p>
              <div className="settings-empty">
                O histórico será implementado nesta seção.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
