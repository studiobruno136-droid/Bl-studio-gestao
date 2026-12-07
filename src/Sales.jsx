
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';

import {
  Store,
  Package,
  Ticket,
  ShoppingCart,
  Sparkles,
  CheckCircle2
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

  const [events, setEvents] = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [eventsError, setEventsError] = useState('');
  const [selectedEvent, setSelectedEvent] = useState(null);

  useEffect(() => {
    localStorage.setItem('bl_sales_mode', mode);
  }, [mode]);

  useEffect(() => {
    if (mode !== 'event') return;

    async function loadEvents() {
      setLoadingEvents(true);
      setEventsError('');

      const { data, error } = await supabase
        .from('sales_events')
        .select('id, name, location, start_date, end_date, status, notes')
        .order('start_date', { ascending: false });

      if (error) {
        console.error('Erro ao carregar eventos:', error);
        setEventsError('Não foi possível carregar os eventos.');
      } else {
        setEvents(data || []);
      }

      setLoadingEvents(false);
    }

    loadEvents();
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

        {isEvent && (
          <div className="sales-events-list">
            <h3>Selecione o evento</h3>

            <p>
              Escolha o evento em que você está trabalhando para continuar.
            </p>

            {loadingEvents && (
              <p>Carregando eventos...</p>
            )}

            {eventsError && (
              <p>{eventsError}</p>
            )}

            {!loadingEvents && !eventsError && events.length === 0 && (
              <p>Nenhum evento cadastrado ainda.</p>
            )}

            {!loadingEvents && !eventsError && events.length > 0 && (
              <div className="sales-events-grid">
                {events.map((event) => {
                  const active = selectedEvent?.id === event.id;

                  return (
                    <button
                      key={event.id}
                      type="button"
                      className={`sales-event-card ${active ? 'active' : ''}`}
                      onClick={() => setSelectedEvent(event)}
                      aria-pressed={active}
                    >
                      <div>
                        <strong>{event.name}</strong>

                        {active && (
                          <CheckCircle2 size={20} />
                        )}
                      </div>

                      <span>
                        {event.location || 'Local não informado'}
                      </span>

                      <small>
                        {event.start_date} até {event.end_date}
                      </small>

                      <small>
                        Status: {event.status}
                      </small>

                      {active && (
                        <strong>EVENTO SELECIONADO</strong>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {selectedEvent && (
              <div className="sales-selected-event">
                <h3>Evento selecionado</h3>

                <strong>{selectedEvent.name}</strong>

                <p>
                  Local: {selectedEvent.location || 'Não informado'}
                </p>

                <p>
                  Período: {selectedEvent.start_date} até {selectedEvent.end_date}
                </p>

                <p>
                  Status: {selectedEvent.status}
                </p>
              </div>
            )}
          </div>
        )}

        {!isEvent && (
          <div className="sales-coming">
            A estrutura do caixa será construída nesta área.
          </div>
        )}
      </section>
    </div>
  );
}
