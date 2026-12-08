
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
  Wallet,
  CalendarPlus,
  CalendarDays,
  Search,
  ArrowLeft,
  MapPin,
  Plus,
  X,
  Pencil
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

const EVENT_STATUS = {
  planned: 'Planejado',
  active: 'Ativo',
  completed: 'Concluído',
  cancelled: 'Cancelado'
};

function formatCurrency(value) {
  return Number(value || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });
}

function formatDate(value) {
  if (!value) return 'Não informado';

  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

function formatDateTime(value) {
  if (!value) return 'Não informado';

  return new Date(value).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short'
  });
}

const SESSION_FIELDS =
  'id, event_id, session_date, opened_at, closed_at, opening_cash, closing_cash_counted, status';

const EVENT_FIELDS =
  'id, name, location, start_date, end_date, status, notes';

const EMPTY_EVENT_FORM = {
  name: '',
  location: '',
  start_date: '',
  end_date: '',
  status: 'planned',
  notes: ''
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

  const [eventView, setEventView] = useState('home');
  const [selectedEvent, setSelectedEvent] = useState(null);

  const [searchName, setSearchName] = useState('');
  const [searchDate, setSearchDate] = useState('');

  const [eventForm, setEventForm] = useState(EMPTY_EVENT_FORM);
  const [savingEvent, setSavingEvent] = useState(false);

  const [sessions, setSessions] = useState([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [sessionError, setSessionError] = useState('');

  const [openingCash, setOpeningCash] = useState('');
  const [openingLoading, setOpeningLoading] = useState(false);
  const [closingLoading, setClosingLoading] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem('bl_sales_mode', mode);
    } catch (error) {
      console.error('Não foi possível salvar o modo de venda:', error);
    }
  }, [mode]);

  // Carrega e atualiza automaticamente os eventos cadastrados.
  useEffect(() => {
    if (mode !== 'event') return;

    let firstLoad = true;
    let active = true;

    async function loadEvents() {
      if (firstLoad) {
        setLoadingEvents(true);
      }

      const { data, error } = await supabase
        .from('sales_events')
        .select(EVENT_FIELDS)
        .order('start_date', { ascending: false });

      if (!active) return;

      if (error) {
        console.error('Erro ao carregar eventos:', error);
        setEventsError('Não foi possível atualizar os eventos.');
      } else {
        const updatedEvents = data || [];

        setEvents(updatedEvents);
        setEventsError('');

        setSelectedEvent((current) => {
          if (!current) return current;

          return updatedEvents.find(
            (item) => item.id === current.id
          ) || current;
        });
      }

      if (firstLoad) {
        firstLoad = false;
        setLoadingEvents(false);
      }
    }

    loadEvents();

    const interval = setInterval(loadEvents, 60000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [mode]);

  // Carrega todas as sessões do evento selecionado.
  useEffect(() => {
    if (!selectedEvent?.id || mode !== 'event') {
      setSessions([]);
      return;
    }

    let active = true;

    async function loadSessions() {
      setLoadingSessions(true);
      setSessionError('');

      const { data, error } = await supabase
        .from('sales_register_sessions')
        .select(SESSION_FIELDS)
        .eq('event_id', selectedEvent.id)
        .order('opened_at', { ascending: false });

      if (!active) return;

      if (error) {
        console.error('Erro ao carregar sessões:', error);
        setSessionError('Não foi possível consultar o histórico de caixas.');
      } else {
        setSessions(data || []);
      }

      setLoadingSessions(false);
    }

    loadSessions();

    return () => {
      active = false;
    };
  }, [selectedEvent?.id, mode]);

  // Cadastra um novo evento.
  async function handleCreateEvent(event) {
    event.preventDefault();

    if (
      !eventForm.name.trim() ||
      !eventForm.start_date ||
      !eventForm.end_date
    ) {
      setEventsError('Preencha o nome e as datas do evento.');
      return;
    }

    if (eventForm.end_date < eventForm.start_date) {
      setEventsError('A data final não pode ser anterior à inicial.');
      return;
    }

    setSavingEvent(true);
    setEventsError('');

    const { data, error } = await supabase
      .from('sales_events')
      .insert({
        name: eventForm.name.trim(),
        location: eventForm.location.trim() || null,
        start_date: eventForm.start_date,
        end_date: eventForm.end_date,
        status: eventForm.status,
        notes: eventForm.notes.trim() || null
      })
      .select(EVENT_FIELDS)
      .single();

    if (error) {
      console.error('Erro ao cadastrar evento:', error);
      setEventsError(error.message || 'Não foi possível cadastrar o evento.');
    } else {
      setEvents((current) =>
        [data, ...current].sort((a, b) =>
          b.start_date.localeCompare(a.start_date)
        )
      );

      setEventForm(EMPTY_EVENT_FORM);
      setSelectedEvent(data);
      setEventView('detail');
    }

    setSavingEvent(false);
  }

  // Atualiza as informações de um evento existente.
  async function handleUpdateEvent(event) {
    event.preventDefault();

    if (!selectedEvent?.id) {
      setEventsError('Nenhum evento foi selecionado.');
      return;
    }

    if (
      !eventForm.name.trim() ||
      !eventForm.start_date ||
      !eventForm.end_date
    ) {
      setEventsError('Preencha o nome e as datas do evento.');
      return;
    }

    if (eventForm.end_date < eventForm.start_date) {
      setEventsError('A data final não pode ser anterior à inicial.');
      return;
    }

    setSavingEvent(true);
    setEventsError('');

    const { data, error } = await supabase
      .from('sales_events')
      .update({
        name: eventForm.name.trim(),
        location: eventForm.location.trim() || null,
        start_date: eventForm.start_date,
        end_date: eventForm.end_date,
        status: eventForm.status,
        notes: eventForm.notes.trim() || null
      })
      .eq('id', selectedEvent.id)
      .select(EVENT_FIELDS)
      .single();

    if (error) {
      console.error('Erro ao atualizar evento:', error);
      setEventsError(error.message || 'Não foi possível atualizar o evento.');
    } else {
      setEvents((current) =>
        current
          .map((item) => item.id === data.id ? data : item)
          .sort((a, b) => b.start_date.localeCompare(a.start_date))
      );

      setSelectedEvent(data);
      setEventView('detail');
    }

    setSavingEvent(false);
  }

  // Prepara o formulário com os dados do evento selecionado.
  function startEditingEvent() {
    if (!selectedEvent) return;

    setEventForm({
      name: selectedEvent.name || '',
      location: selectedEvent.location || '',
      start_date: selectedEvent.start_date || '',
      end_date: selectedEvent.end_date || '',
      status: selectedEvent.status || 'planned',
      notes: selectedEvent.notes || ''
    });

    setEventsError('');
    setEventView('edit');
  }

  async function handleOpenRegister(event) {
    event.preventDefault();

    const amount = Number(openingCash.replace(',', '.'));

    if (!selectedEvent) {
      setSessionError('Selecione um evento primeiro.');
      return;
    }

    if (
      openingCash.trim() === '' ||
      !Number.isFinite(amount) ||
      amount < 0
    ) {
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
      .select(SESSION_FIELDS)
      .single();

    if (error) {
      console.error('Erro ao abrir caixa:', error);

      if (error.code === '23505') {
        setSessionError(
          'Já existe um caixa aberto para este evento. Atualize a consulta.'
        );
      } else {
        setSessionError(error.message || 'Não foi possível abrir o caixa.');
      }
    } else {
      setSessions((current) => [data, ...current]);
      setOpeningCash('');
    }

    setOpeningLoading(false);
  }

  async function handleCloseRegister(session) {
    if (!session?.id || closingLoading) return;

    const confirmed = window.confirm(
      'Deseja realmente confirmar o fechamento deste caixa?'
    );

    if (!confirmed) return;

    setClosingLoading(true);
    setSessionError('');

    const { data, error } = await supabase
      .from('sales_register_sessions')
      .update({ status: 'closed' })
      .eq('id', session.id)
      .eq('status', 'open')
      .select(SESSION_FIELDS)
      .single();

    if (error) {
      console.error('Erro ao fechar caixa:', error);
      setSessionError(error.message || 'Não foi possível fechar o caixa.');
    } else {
      setSessions((current) =>
        current.map((item) => item.id === data.id ? data : item)
      );
    }

    setClosingLoading(false);
  }

  function openEvent(event) {
    setSelectedEvent(event);
    setSessionError('');
    setEventsError('');
    setEventView('detail');
  }

  function backToEvents() {
    setSelectedEvent(null);
    setSessions([]);
    setSessionError('');
    setEventsError('');
    setEventView('list');
  }

  const filteredEvents = events.filter((event) => {
    const matchesName = event.name
      .toLowerCase()
      .includes(searchName.trim().toLowerCase());

    const matchesDate = !searchDate ||
      (
        event.start_date <= searchDate &&
        event.end_date >= searchDate
      );

    return matchesName && matchesDate;
  });

  const openSession = sessions.find((session) => session.status === 'open');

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
                onClick={() => {
                  setMode(id);

                  if (id === 'event') {
                    setEventView('home');
                    setSelectedEvent(null);
                  }
                }}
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
            ? 'Gerencie seus eventos e caixas da B&L Studio.'
            : mode === 'wholesale'
              ? 'Área de vendas para lojistas, com as condições comerciais do atacado.'
              : 'Área de vendas para clientes, com os preços e promoções do varejo.'}
        </p>

        {isEvent && (
          <div className="sales-events-list">

            {eventView === 'home' && (
              <div className="sales-event-home">
                <h3>Gerenciamento de eventos</h3>
                <p>Cadastre um novo evento ou consulte os eventos já registrados.</p>

                <div className="sales-event-home-grid">
                  <button
                    type="button"
                    className="sales-event-action-card"
                    onClick={() => {
                      setEventForm(EMPTY_EVENT_FORM);
                      setEventsError('');
                      setEventView('create');
                    }}
                  >
                    <CalendarPlus size={30} />
                    <strong>Novo Evento</strong>
                    <span>Cadastre um evento na B&L Studio.</span>
                    <small><Plus size={15} /> Cadastrar evento</small>
                  </button>

                  <button
                    type="button"
                    className="sales-event-action-card"
                    onClick={() => {
                      setEventsError('');
                      setEventView('list');
                    }}
                  >
                    <CalendarDays size={30} />
                    <strong>Eventos cadastrados</strong>
                    <span>Pesquise, consulte e entre nos seus eventos.</span>
                    <small>Consultar eventos</small>
                  </button>
                </div>
              </div>
            )}

            {(eventView === 'create' || eventView === 'edit') && (
              <div className="sales-event-panel">
                <button
                  type="button"
                  className="sales-back-button"
                  onClick={() => {
                    setEventsError('');
                    setEventView(eventView === 'edit' ? 'detail' : 'home');
                  }}
                >
                  <ArrowLeft size={17} />
                  Voltar
                </button>

                <h3>
                  {eventView === 'edit'
                    ? <Pencil size={21} />
                    : <CalendarPlus size={21} />}
                  {eventView === 'edit' ? 'Editar Evento' : 'Novo Evento'}
                </h3>

                <p>
                  {eventView === 'edit'
                    ? 'Altere as informações do evento.'
                    : 'Informe os dados do evento que deseja cadastrar.'}
                </p>

                {eventsError && (
                  <p className="sales-error">{eventsError}</p>
                )}

                <form
                  className="sales-event-form"
                  onSubmit={
                    eventView === 'edit'
                      ? handleUpdateEvent
                      : handleCreateEvent
                  }
                >
                  <div className="sales-form-field">
                    <label htmlFor="eventName">Nome do evento *</label>
                    <input
                      id="eventName"
                      value={eventForm.name}
                      onChange={(e) => setEventForm({
                        ...eventForm,
                        name: e.target.value
                      })}
                      placeholder="Ex.: Expogames 2027"
                      required
                    />
                  </div>

                  <div className="sales-form-field">
                    <label htmlFor="eventLocation">Local do evento</label>
                    <input
                      id="eventLocation"
                      value={eventForm.location}
                      onChange={(e) => setEventForm({
                        ...eventForm,
                        location: e.target.value
                      })}
                      placeholder="Ex.: Mogi Mirim - SP"
                    />
                  </div>

                  <div className="sales-form-grid">
                    <div className="sales-form-field">
                      <label htmlFor="eventStart">Data inicial *</label>
                      <input
                        id="eventStart"
                        type="date"
                        value={eventForm.start_date}
                        onChange={(e) => setEventForm({
                          ...eventForm,
                          start_date: e.target.value
                        })}
                        required
                      />
                    </div>

                    <div className="sales-form-field">
                      <label htmlFor="eventEnd">Data final *</label>
                      <input
                        id="eventEnd"
                        type="date"
                        min={eventForm.start_date || undefined}
                        value={eventForm.end_date}
                        onChange={(e) => setEventForm({
                          ...eventForm,
                          end_date: e.target.value
                        })}
                        required
                      />
                    </div>
                  </div>

                  <div className="sales-form-field">
                    <label htmlFor="eventStatus">Status do evento</label>
                    <select
                      id="eventStatus"
                      value={eventForm.status}
                      onChange={(e) => setEventForm({
                        ...eventForm,
                        status: e.target.value
                      })}
                    >
                      <option value="planned">Planejado</option>
                      <option value="active">Ativo</option>
                      <option value="completed">Concluído</option>
                      <option value="cancelled">Cancelado</option>
                    </select>
                  </div>

                  <div className="sales-form-field">
                    <label htmlFor="eventNotes">Observações</label>
                    <textarea
                      id="eventNotes"
                      rows="3"
                      value={eventForm.notes}
                      onChange={(e) => setEventForm({
                        ...eventForm,
                        notes: e.target.value
                      })}
                      placeholder="Informações adicionais sobre o evento..."
                    />
                  </div>

                  <button
                    type="submit"
                    className="sales-primary-button"
                    disabled={savingEvent}
                  >
                    {eventView === 'edit'
                      ? <Pencil size={18} />
                      : <CalendarPlus size={18} />}

                    {savingEvent
                      ? 'Salvando...'
                      : eventView === 'edit'
                        ? 'Salvar alterações'
                        : 'Cadastrar evento'}
                  </button>
                </form>
              </div>
            )}

            {eventView === 'list' && (
              <div className="sales-event-panel">
                <div className="sales-panel-heading">
                  <div>
                    <button
                      type="button"
                      className="sales-back-button"
                      onClick={() => setEventView('home')}
                    >
                      <ArrowLeft size={17} />
                      Voltar
                    </button>

                    <h3><CalendarDays size={21} /> Eventos cadastrados</h3>
                    <p>Pesquise pelo nome ou encontre eventos por data.</p>
                  </div>

                  <button
                    type="button"
                    className="sales-primary-button"
                    onClick={() => {
                      setEventForm(EMPTY_EVENT_FORM);
                      setEventsError('');
                      setEventView('create');
                    }}
                  >
                    <Plus size={18} />
                    Novo Evento
                  </button>
                </div>

                <div className="sales-event-toolbar">
                  <div className="sales-search-field">
                    <Search size={19} />
                    <input
                      value={searchName}
                      onChange={(e) => setSearchName(e.target.value)}
                      placeholder="Buscar evento pelo nome..."
                    />
                    {searchName && (
                      <button
                        type="button"
                        onClick={() => setSearchName('')}
                        aria-label="Limpar busca"
                      >
                        <X size={16} />
                      </button>
                    )}
                  </div>

                  <div className="sales-search-field sales-date-search">
                    <CalendarDays size={19} />
                    <input
                      type="date"
                      value={searchDate}
                      onChange={(e) => setSearchDate(e.target.value)}
                      aria-label="Buscar pela data do evento"
                    />
                    {searchDate && (
                      <button
                        type="button"
                        onClick={() => setSearchDate('')}
                        aria-label="Limpar data"
                      >
                        <X size={16} />
                      </button>
                    )}
                  </div>
                </div>

                {eventsError && (
                  <p className="sales-error">{eventsError}</p>
                )}

                {loadingEvents && <p>Carregando eventos...</p>}

                {!loadingEvents && filteredEvents.length === 0 && (
                  <div className="sales-empty-state">
                    <CalendarDays size={32} />
                    <strong>Nenhum evento encontrado</strong>
                    <span>Experimente mudar sua busca ou cadastrar um novo evento.</span>
                  </div>
                )}

                {!loadingEvents && filteredEvents.length > 0 && (
                  <div className="sales-event-list-grid">
                    {filteredEvents.map((event) => (
                      <button
                        key={event.id}
                        type="button"
                        className="sales-event-list-card"
                        onClick={() => openEvent(event)}
                      >
                        <div className="sales-event-card-heading">
                          <strong>{event.name}</strong>
                          <span className={`sales-status-pill ${event.status}`}>
                            {EVENT_STATUS[event.status] || event.status}
                          </span>
                        </div>

                        <span>
                          <MapPin size={15} />
                          {event.location || 'Local não informado'}
                        </span>

                        <small>
                          <CalendarDays size={15} />
                          {formatDate(event.start_date)} até {formatDate(event.end_date)}
                        </small>

                        <small className="sales-open-event-link">
                          Entrar no evento →
                        </small>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {eventView === 'detail' && selectedEvent && (
              <div className="sales-event-panel">
                <button
                  type="button"
                  className="sales-back-button"
                  onClick={backToEvents}
                >
                  <ArrowLeft size={17} />
                  Voltar para eventos
                </button>

                <div className="sales-event-detail-heading">
                  <div>
                    <h3>{selectedEvent.name}</h3>
                    <span className={`sales-status-pill ${selectedEvent.status}`}>
                      {EVENT_STATUS[selectedEvent.status] || selectedEvent.status}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="sales-primary-button"
                    onClick={startEditingEvent}
                  >
                    <Pencil size={18} />
                    Editar evento
                  </button>
                </div>

                {eventsError && (
                  <p className="sales-error">{eventsError}</p>
                )}

                <div className="sales-selected-event">
                  <p>
                    <MapPin size={17} />
                    Local: {selectedEvent.location || 'Não informado'}
                  </p>

                  <p>
                    <CalendarDays size={17} />
                    Período: {formatDate(selectedEvent.start_date)} até {formatDate(selectedEvent.end_date)}
                  </p>

                  {selectedEvent.notes && (
                    <p>Observações: {selectedEvent.notes}</p>
                  )}
                </div>

                <div className="sales-register-area">
                  <h3><Wallet size={20} /> Caixa do evento</h3>

                  {sessionError && (
                    <p className="sales-error">{sessionError}</p>
                  )}

                  {loadingSessions && (
                    <p>Consultando sessões de caixa...</p>
                  )}

                  {!loadingSessions && openSession && (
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
                        Data da sessão: {formatDate(openSession.session_date)}
                      </p>

                      <small>
                        Este caixa já está aberto. Ao continuar, você permanece na mesma sessão.
                      </small>

                      <button
                        type="button"
                        onClick={() => handleCloseRegister(openSession)}
                        disabled={closingLoading}
                      >
                        <LockKeyhole size={18} />
                        {closingLoading ? 'Fechando caixa...' : 'Confirmar fechamento'}
                      </button>
                    </div>
                  )}

                  {!loadingSessions && !openSession && (
                    <form
                      className="sales-register-form"
                      onSubmit={handleOpenRegister}
                    >
                      <p>
                        {sessions.length === 0
                          ? 'Este evento ainda não possui caixa. Informe o dinheiro disponível para iniciar.'
                          : 'O último caixa foi fechado. Para continuar o evento, abra uma nova sessão e informe o dinheiro inicial.'}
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
                        onChange={(e) => setOpeningCash(e.target.value)}
                        placeholder="Ex.: 100,00"
                        required
                      />

                      <button
                        type="submit"
                        className="sales-primary-button"
                        disabled={openingLoading}
                      >
                        <LockKeyhole size={18} />
                        {openingLoading ? 'Abrindo caixa...' : 'Abrir novo caixa'}
                      </button>
                    </form>
                  )}
                </div>

                <div className="sales-session-history">
                  <h3><Clock size={20} /> Histórico de caixas</h3>

                  {loadingSessions && <p>Carregando histórico...</p>}

                  {!loadingSessions && sessions.length === 0 && (
                    <p className="sales-history-empty">
                      Nenhuma sessão de caixa registrada neste evento.
                    </p>
                  )}

                  {!loadingSessions && sessions.map((session) => (
                    <div
                      className="sales-session-card"
                      key={session.id}
                    >
                      <div className="sales-session-heading">
                        <strong>
                          {formatDate(session.session_date)}
                        </strong>

                        <span className={`sales-status-pill ${session.status}`}>
                          {session.status === 'open' ? 'Aberto' : 'Fechado'}
                        </span>
                      </div>

                      <p>
                        <Wallet size={16} />
                        Valor inicial: {formatCurrency(session.opening_cash)}
                      </p>

                      <p>
                        <Clock size={16} />
                        Abertura: {formatDateTime(session.opened_at)}
                      </p>

                      {session.closed_at && (
                        <p>
                          <Clock size={16} />
                          Fechamento: {formatDateTime(session.closed_at)}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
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
