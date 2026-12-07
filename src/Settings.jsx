
import React, { useState } from 'react';
import {
  Building2,
  Printer,
  Calculator,
  SlidersHorizontal,
  ShieldCheck,
  History,
  Save
} from 'lucide-react';

export default function Settings() {
  const [activeSection, setActiveSection] = useState('empresa');

  const sections = [
    { id: 'empresa', label: 'Dados da empresa', icon: Building2 },
    { id: 'equipamentos', label: 'Equipamentos', icon: Printer },
    { id: 'custos', label: 'Parâmetros de custos', icon: Calculator },
    { id: 'preferencias', label: 'Preferências do sistema', icon: SlidersHorizontal },
    { id: 'seguranca', label: 'Segurança', icon: ShieldCheck },
    { id: 'historico', label: 'Histórico de alterações', icon: History },
  ];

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
              <div className="settings-empty">
                Os campos de cadastro da empresa serão adicionados nesta seção.
              </div>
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
