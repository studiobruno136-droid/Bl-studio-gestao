
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';

import {
  Store,
  Package,
  Ticket,
  ShoppingCart,
  Sparkles,
  CheckCircle2,
  LockKeyhole,
  Clock,
  Wallet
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

function formatCurrency(value) {
  return Number(value || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });
}

function formatDateTime(value) {
  if (!value) return 'Não informado';

  return new Date(value).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short'
  });
}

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

  const [openSession, setOpenSession] = useState(null);
  const [closedSession, setClosedSession] = useState(null);
  const [allowNewSession, setAllowNewSession] = useState(false);

  const [loadingSession, setLoadingSession] = useState(false);
  const [sessionError, setSessionError] = useState('');

  const [openingCash, setOpeningCash] = useState('');
  const [openingLoading, setOpeningLoading] = useState(false);
  const [closingLoading, setClosingLoading] = useState(false);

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

  useEffect(() => {
    if (!selectedEvent?.id || mode !== 'event') {
      setOpenSession(null);
      setClosedSession(null);
      setAllowNewSession(false);
      return;
    }

    async function loadSession() {
      setLoadingSession(true);
      setSessionError('');
      setOpenSession(null);
      setClosedSession(null);
      setAllowNewSession(false);

      const { data, error } = await supabase
        .from('sales_register_sessions')
        .select(
          'id, event_id, session_date, opened_at, closed_at, opening_cash, closing_cash_counted, status'
        )
        .eq('event_id', selectedEvent.id)
        .order('opened_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) {
        console.error('Erro ao consultar caixa:', error);
        setSessionError('Não foi possível consultar o caixa deste evento.');
      } else if (data?.status === 'open') {
        setOpenSession(data);
      } else if (data?.status === 'closed') {
        setClosedSession(data);
      }

      setLoadingSession(false);
    }

    loadSession();
  }, [selectedEvent?.id, mode]);

  async function handleOpenRegister(event) {
    event.preventDefault();

    const amount = Number(openingCash.replace(',', '.'));

    if (!selectedEvent) {
      setSessionError('Selecione um evento primeiro.');
      return;
    }

    if (openingCash.trim() === '' || !Number.isFinite(amount) || amount < 0) {
      setSessionError('Informe um valor inicial válido para o caixa.');
      return;
    }

    setOpeningLoading(true);
    setSessionError('');

    const { data, error } = await supabase
      .from('sales_register_sessions')
      .insert({
        event_id: selectedEvent.id,
        opening_cash: amount
      })
      .select(
        'id, event_id, session_date, opened_at, closed_at, opening_cash, closing_cash_counted, status'
      )
      .single();

    if (error) {
      console.error('Erro ao abrir caixa:', error);

      if (error.code === '23505') {
        setSessionError(
          'Já existe um caixa aberto para este evento. Atualize a consulta.'
        );
      } else {
        setSessionError(
          error.message || 'Não foi possível abrir o caixa.'
        );
      }
    } else {
      setOpenSession(data);
      setClosedSession(null);
      setAllowNewSession(false);
      setOpeningCash('');
    }

    setOpeningLoading(false);
  }

  async function handleCloseRegister() {
    if (!openSession?.id || closingLoading) return;

    const confirmed = window.confirm(
      'Deseja realmente confirmar o fechamento deste caixa?'
    );

    if (!confirmed) return;

    setClosingLoading(true);
    setSessionError('');

    const { data, error } = await supabase
      .from('sales_register_sessions')
      .update({
        status: 'closed'
      })
      .eq('id', openSession.id)
      .eq('status', 'open')
      .select(
        'id, event_id, session_date, opened_at, closed_at, opening_cash, closing_cash_counted, status'
      )
      .single();

    if (error) {
      console.error('Erro ao fechar caixa:', error);
      setSessionError(
        error.message || 'Não foi possível fechar o caixa.'
      );
    } else {
      setOpenSession(null);
      setClosedSession(data);
      setAllowNewSession(false);
    }

    setClosingLoading(false);
  }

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

            {loadingEvents && <p>Carregando eventos...</p>}

            {eventsError && <p>{eventsError}</p>}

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
                        {active && <CheckCircle2 size={20} />}
                      </div>

                      <span>
                        {event.location || 'Local não informado'}
                      </span>

                      <small>
                        {event.start_date} até {event.end_date}
                      </small>

                      <small>Status: {event.status}</small>

                      {active && <strong>EVENTO SELECIONADO</strong>}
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

                <p>Status: {selectedEvent.status}</p>
              </div>
            )}

            {selectedEvent && (
              <div className="sales-register-area">
                <h3>
                  <Wallet size={20} />
                  Caixa do evento
                </h3>

                {loadingSession && (
                  <p>Verificando se existe um caixa aberto...</p>
                )}

                {sessionError && (
                  <p className="sales-error">{sessionError}</p>
                )}

                {!loadingSession && !openSession && !closedSession && (
                  <form onSubmit={handleOpenRegister}>
                    <p>
                      Não existe um caixa aberto para este evento.
                      Informe o dinheiro disponível no início do dia.
                    </p>

                    <label htmlFor="openingCash">
                      Dinheiro inicial do caixa (R$)
                    </label>

                    <input
                      id="openingCash"
                      type="number"
                      min="0"
                      step="0.01"
                      value={openingCash}
                      onChange={(event) => setOpeningCash(event.target.value)}
                      placeholder="Ex.: 100,00"
                      required
                    />

                    <button
                      type="submit"
                      disabled={openingLoading}
                    >
                      <LockKeyhole size={18} />
                      {openingLoading ? 'Abrindo caixa...' : 'Abrir caixa'}
                    </button>
                  </form>
                )}

                {!loadingSession && openSession && (
                  <div className="sales-open-register">
                    <h4>
                      <CheckCircle2 size={20} />
                      CAIXA ABERTO
                    </h4>

                    <p>
                      <Wallet size={17} />
                      Valor inicial: {formatCurrency(openSession.opening_cash)}
                    </p>

                    <p>
                      <Clock size={17} />
                      Abertura: {formatDateTime(openSession.opened_at)}
                    </p>

                    <p>
                      Data da sessão: {openSession.session_date}
                    </p>

                    <small>
                      O caixa está vinculado ao evento selecionado.
                    </small>

                    <button
                      type="button"
                      onClick={handleCloseRegister}
                      disabled={closingLoading}
                    >
                      <LockKeyhole size={18} />
                      {closingLoading
                        ? 'Fechando caixa...'
                        : 'Confirmar fechamento'}
                    </button>
                  </div>
                )}

                {!loadingSession && closedSession && (
                  <div className="sales-open-register">
                    <h4>
                      <LockKeyhole size={20} />
                      CAIXA FECHADO
                    </h4>

                    <p>
                      <Wallet size={17} />
                      Valor inicial: {formatCurrency(closedSession.opening_cash)}
                    </p>

                    <p>
                      <Clock size={17} />
                      Abertura: {formatDateTime(closedSession.opened_at)}
                    </p>

                    <p>
                      <Clock size={17} />
                      Fechamento: {formatDateTime(closedSession.closed_at)}
                    </p>

                    <p>
                      Data da sessão: {closedSession.session_date}
                    </p>

                    <small>
                      Esta sessão foi encerrada e não pode ser reaberta.
                    </small>

                    {!allowNewSession && (
                      <button
                        type="button"
                        onClick={() => {
                          setAllowNewSession(true);
                          setSessionError('');
                        }}
                      >
                        <LockKeyhole size={18} />
                        Abrir novo caixa
                      </button>
                    )}
                  </div>
                )}

                {!loadingSession && closedSession && allowNewSession && (
                  <form onSubmit={handleOpenRegister}>
                    <p>
                      Informe o dinheiro disponível no início da nova sessão.
                    </p>

                    <label htmlFor="openingCash">
                      Dinheiro inicial do caixa (R$)
                    </label>

                    <input
                      id="openingCash"
                      type="number"
                      min="0"
                      step="0.01"
                      value={openingCash}
                      onChange={(event) => setOpeningCash(event.target.value)}
                      placeholder="Ex.: 100,00"
                      required
                    />

                    <button
                      type="submit"
                      disabled={openingLoading}
                    >
                      <LockKeyhole size={18} />
                      {openingLoading ? 'Abrindo caixa...' : 'Abrir novo caixa'}
                    </button>
                  </form>
                )}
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
