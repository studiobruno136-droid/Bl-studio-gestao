
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';

import {
  Store,
  Package,
  Ticket,
  ShoppingCart,
  Sparkles
} from 'lucide-react';
import './Sales.css';

const MODES = {
  standard: {
    label: 'Venda padrão',
    description: 'Vendas para clientes',
    icon: Store
  },
  wholesale: {
    label: 'Atacadista',
    description: 'Vendas para lojistas',
    icon: Package
  },
  event: {
    label: 'Modo evento',
    description: 'Vendas realizadas em eventos',
    icon: Ticket
  }
};

export default function Sales() {
  const [mode, setMode] = useState(() => {
    try {
      const saved = localStorage.getItem('bl_sales_mode');
      return MODES[saved] ? saved : 'standard';
    } catch {
      return 'standard';
    }
  });

  useEffect(() => {
    localStorage.setItem('bl_sales_mode', mode);
  }, [mode]);

  const isEvent = mode === 'event';
  const colors = isEvent
    ? {
        background: '#BD94FF',
        panel: '#D8C2FF',
        text: '#0D0A14',
        muted: '#49365F',
        border: '#8958C7',
        accent: '#0D0A14'
      }
    : {
        background: '#0D0A14',
        panel: '#1A1424',
        text: '#F4EAFF',
        muted: '#B5A5C8',
        border: '#49365F',
        accent: '#BD94FF'
      };

  return (
    <div
      className={`sales-page ${isEvent ? 'event-mode' : ''}`}
      style={{
        '--sales-bg': colors.background,
        '--sales-panel': colors.panel,
        '--sales-text': colors.text,
        '--sales-muted': colors.muted,
        '--sales-border': colors.border,
        '--sales-accent': colors.accent,
        background: colors.background,
        color: colors.text
      }}
    >
      <div className="sales-header">
        <div>
          <div className="sales-eyebrow">
            B&L STUDIO · PONTO DE VENDA
          </div>
          <h1>Venda</h1>
          <p>Registre e acompanhe suas vendas.</p>
        </div>

        {isEvent && (
          <div className="event-active">
            <Sparkles size={18} />
            MODO EVENTO ATIVO
          </div>
        )}
      </div>

      <section className="sales-mode-section">
        <div className="sales-section-title">
          <h2>Escolha o modo de venda</h2>
          <span>Modo atual: {MODES[mode].label}</span>
        </div>

        <div className="sales-mode-grid">
          {Object.entries(MODES).map(([id, item]) => {
            const Icon = item.icon;
            const active = mode === id;

            return (
              <button
                key={id}
                type="button"
                className={`sales-mode-card ${active ? 'active' : ''} ${id === 'event' ? 'event-option' : ''}`}
                onClick={() => setMode(id)}
                aria-pressed={active}
              >
                <Icon size={25} />
                <strong>{item.label}</strong>
                <span>{item.description}</span>
                {active && <small>MODO SELECIONADO</small>}
              </button>
            );
          })}
        </div>
      </section>

      <section className="sales-workspace">
        <div className="sales-workspace-icon">
          {isEvent ? <Ticket size={30} /> : <ShoppingCart size={30} />}
        </div>

        <h2>{MODES[mode].label}</h2>

        <p>
          {isEvent
            ? 'Área exclusiva para registrar as vendas de eventos e acompanhar o total arrecadado.'
            : mode === 'wholesale'
              ? 'Área de vendas para lojistas, com as condições comerciais do atacado.'
              : 'Área de vendas para clientes, com os preços e promoções do varejo.'}
        </p>

        <div className="sales-coming">
          A estrutura do caixa será construída nesta área.
        </div>
      </section>
    </div>
  );
}
