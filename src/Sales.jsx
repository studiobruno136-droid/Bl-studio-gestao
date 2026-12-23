
import React, { useEffect, useState, useRef } from 'react';
import { supabase } from './supabase';
import { BrowserMultiFormatReader } from '@zxing/browser';

import {
  Store, Package, Ticket, ShoppingCart, Sparkles,
  CheckCircle2, LockKeyhole, Clock, Wallet,
  CalendarPlus, CalendarDays, Search, ArrowLeft,
  MapPin, Plus, X, Pencil, Barcode, Trash2,
  Minus, CreditCard, Banknote, QrCode, AlertTriangle,
  Check, RefreshCw, Camera, CameraOff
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

const PAYMENT_METHODS = [
  { value: 'cash', label: 'Dinheiro', icon: Banknote },
  { value: 'pix', label: 'PIX', icon: QrCode },
  { value: 'debit_card', label: 'Cartão de débito', icon: CreditCard },
  { value: 'credit_card', label: 'Cartão de crédito', icon: CreditCard },
  { value: 'transfer', label: 'Transferência', icon: Wallet },
  { value: 'other', label: 'Outro', icon: Wallet }
];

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

function parseMoney(value) {
  if (typeof value === 'number') return value;
  return Number(String(value || '0').replace(',', '.')) || 0;
}

function getLocalDateString() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getVariantDescription(variant) {
  return [
    variant.sku,
    variant.finish,
    variant.size,
    variant.style
  ].filter(Boolean).join(' • ');
}

// Padroniza a leitura para comparar códigos com ou sem espaços/hífens.
function normalizeBarcode(value) {
  return String(value || '')
    .trim()
    .replace(/[\s-]/g, '')
    .toUpperCase();
}

// Alguns leitores retornam UPC-A como EAN-13 com um zero inicial.
function barcodesMatch(first, second) {
  const a = normalizeBarcode(first);
  const b = normalizeBarcode(second);

  if (!a || !b) return false;
  if (a === b) return true;

  if (a.length === 13 && a.startsWith('0') && a.slice(1) === b) {
    return true;
  }

  if (b.length === 13 && b.startsWith('0') && b.slice(1) === a) {
    return true;
  }

  return false;
}

export default function Sales() {
  // Ao entrar no módulo, abre sempre no PDV padrão.
  // O modo escolhido continua sendo salvo durante a sessão, mas não altera a tela inicial.
  const [mode, setMode] = useState('standard');
  const [modeChosen, setModeChosen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const [events, setEvents] = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [eventsError, setEventsError] = useState('');

  const [eventView, setEventView] = useState(() => mode === 'event' ? 'home' : 'pdv');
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

  // PDV
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [productError, setProductError] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [cart, setCart] = useState([]);

  // Clientes opcionais vinculados às vendas padrão para emissão de comprovantes.
  const [saleCustomers, setSaleCustomers] = useState([]);
  const [selectedSaleCustomer, setSelectedSaleCustomer] = useState(null);
  const [saleCustomerFormOpen, setSaleCustomerFormOpen] = useState(false);
  const [savingSaleCustomer, setSavingSaleCustomer] = useState(false);
  const [saleCustomerFormError, setSaleCustomerFormError] = useState('');
  const [saleCustomerForm, setSaleCustomerForm] = useState({ name: '', contact: '', document: '', email: '', address: '' });

  // Parceiros/lojistas do atacado.
  const [wholesalePartners, setWholesalePartners] = useState([]);
  const [loadingWholesalePartners, setLoadingWholesalePartners] = useState(false);
  const [selectedWholesalePartner, setSelectedWholesalePartner] = useState(null);
  const [wholesalePartnerFormOpen, setWholesalePartnerFormOpen] = useState(false);
  const [savingWholesalePartner, setSavingWholesalePartner] = useState(false);
  const [wholesalePartnerError, setWholesalePartnerError] = useState('');
  const [wholesalePartnerForm, setWholesalePartnerForm] = useState({
    name: '',
    store_name: '',
    whatsapp: '',
    city: '',
    state: '',
    address: ''
  });

  // Consignação exclusiva do atacado.
  const [wholesaleOperation, setWholesaleOperation] = useState('sale');
  const [consignmentOrders, setConsignmentOrders] = useState([]);
  const [consignmentSummary, setConsignmentSummary] = useState({ totalSales: 0, totalReceived: 0, outstanding: 0, totalAtPartner: 0, totalSold: 0 });
  const [consignmentPaymentHistory, setConsignmentPaymentHistory] = useState([]);
  const [loadingConsignments, setLoadingConsignments] = useState(false);
  const [consignmentError, setConsignmentError] = useState('');
  const [consignmentMessage, setConsignmentMessage] = useState('');
  const [consignmentAdjustments, setConsignmentAdjustments] = useState({});
  const [consignmentPaymentAmount, setConsignmentPaymentAmount] = useState('');
  const [consignmentPaymentMethod, setConsignmentPaymentMethod] = useState('pix');
  const [savingConsignment, setSavingConsignment] = useState(false);

  const [discount, setDiscount] = useState('0');
  const [discountReason, setDiscountReason] = useState('');

  const [payments, setPayments] = useState([
    { id: 1, method: 'cash', amount: '' }
  ]);

  const [paymentFeeSettings, setPaymentFeeSettings] = useState([]);
  const [paymentFeeSettingsError, setPaymentFeeSettingsError] = useState('');
  const [loadingPaymentFees, setLoadingPaymentFees] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadPaymentFeeSettings() {
      setLoadingPaymentFees(true);
      setPaymentFeeSettingsError('');
      try {
        const { data: userResult, error: userError } = await supabase.auth.getUser();
        if (userError) throw userError;
        if (!userResult?.user) throw new Error('Usuário não autenticado.');
        const { data, error } = await supabase
          .from('payment_fee_settings')
          .select('payment_channel, card_brand, payment_method, fee_rate, is_active')
          .eq('user_id', userResult.user.id)
          .eq('is_active', true);
        if (error) throw error;
        if (active) setPaymentFeeSettings(data || []);
      } catch (error) {
        console.error('Erro ao carregar taxas de pagamento:', error);
        if (active) setPaymentFeeSettingsError('Não foi possível carregar as taxas de pagamento. Confira as configurações no Financeiro.');
      } finally {
        if (active) setLoadingPaymentFees(false);
      }
    }
    loadPaymentFeeSettings();
    return () => { active = false; };
  }, []);

  const [savingSale, setSavingSale] = useState(false);
  const [saleMessage, setSaleMessage] = useState('');
  const [saleError, setSaleError] = useState('');
  const [lastSale, setLastSale] = useState(null);

  // Câmera
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraStatus, setCameraStatus] = useState(
    'Posicione o código dentro da imagem.'
  );

  const barcodeRef = useRef(null);
  const videoRef = useRef(null);
  const cameraControlsRef = useRef(null);
  const cameraReaderRef = useRef(null);
  const cameraLockRef = useRef(false);
  const cameraUnlockTimerRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem('bl_sales_mode', mode);
    } catch (error) {
      console.error('Não foi possível salvar o modo:', error);
    }
  }, [mode]);

  // Encerra a câmera ao sair da tela ou desmontar o componente.
  useEffect(() => {
    return () => {
      if (cameraUnlockTimerRef.current) {
        clearTimeout(cameraUnlockTimerRef.current);
        cameraUnlockTimerRef.current = null;
      }

      try {
        cameraControlsRef.current?.stop();
      } catch (error) {
        console.warn('Não foi possível encerrar a câmera:', error);
      }

      const stream = videoRef.current?.srcObject;
      stream?.getTracks?.().forEach(track => track.stop());
    };
  }, []);

  // Carrega eventos e atualiza seus status.
  useEffect(() => {
    if (mode !== 'event') return;

    let firstLoad = true;
    let active = true;

    async function loadEvents() {
      if (firstLoad) setLoadingEvents(true);

      const { data, error } = await supabase
        .from('sales_events')
        .select(EVENT_FIELDS)
        .order('start_date', { ascending: false });

      if (!active) return;

      if (error) {
        console.error(error);
        setEventsError('Não foi possível atualizar os eventos.');
      } else {
        const updatedEvents = data || [];
        setEvents(updatedEvents);

        setSelectedEvent(current => {
          if (!current) return current;
          return updatedEvents.find(item => item.id === current.id) || current;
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

  // Carrega sessões do evento.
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
        console.error(error);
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

  // Carrega produtos e variações para os três modos do PDV.
  useEffect(() => {
    if (mode === 'event' && eventView !== 'pdv') return;

    let active = true;

    async function loadProducts() {
      setLoadingProducts(true);
      setProductError('');

      const { data, error } = await supabase
        .from('product_variants')
        .select(`
          id,
          sku,
          barcode,
          size,
          finish,
          style,
          stock_quantity,
          retail_price,
          wholesale_price,
          unit_cost,
          itp_unit_cost,
          products!inner (
            id,
            name,
            code,
            stock_control_enabled
          )
        `)
        .order('sku', { ascending: true });

      if (!active) return;

      if (error) {
        console.error('Erro ao carregar produtos:', error);
        setProductError(
          'Não foi possível carregar os produtos. Verifique as permissões e a consulta ao cadastro.'
        );
      } else {
        const variantIds = (data || []).map(variant => variant.id);
        let imageByVariant = new Map();

        if (variantIds.length > 0) {
          const { data: imageRows, error: imageError } = await supabase
            .from('product_images')
            .select('variant_id, image_url, display_order')
            .in('variant_id', variantIds)
            .order('display_order', { ascending: true });

          if (imageError) {
            console.warn('Não foi possível carregar as miniaturas dos produtos:', imageError);
          } else {
            for (const image of imageRows || []) {
              if (image.image_url && !imageByVariant.has(image.variant_id)) {
                imageByVariant.set(image.variant_id, image.image_url);
              }
            }
          }
        }

        setProducts((data || []).map(variant => ({
          ...variant,
          image_url: imageByVariant.get(variant.id) || null
        })));
      }

      setLoadingProducts(false);
    }

    loadProducts();

    return () => {
      active = false;
    };
  }, [mode, eventView]);

  // Permite associar uma venda padrão a um cadastro para enviar o comprovante.
  useEffect(() => {
    if (mode !== 'standard') {
      setSaleCustomers([]);
      setSelectedSaleCustomer(null);
      return;
    }
    let active = true;
    async function loadSaleCustomers() {
      const { data, error } = await supabase
        .from('customers')
        .select('id, name, customer_type, whatsapp, phone, document, email, address')
        .order('name', { ascending: true });
      if (!active) return;
      if (error) {
        console.error('Erro ao carregar clientes para venda:', error);
        setSaleCustomers([]);
      } else {
        setSaleCustomers(data || []);
      }
    }
    loadSaleCustomers();
    return () => { active = false; };
  }, [mode]);

  // No atacado, consulta somente os cadastros empresariais do usuário logado.
  useEffect(() => {
    if (mode !== 'wholesale') {
      setWholesalePartners([]);
      setSelectedWholesalePartner(null);
      setWholesalePartnerError('');
      setWholesalePartnerFormOpen(false);
      return;
    }

    let active = true;

    async function loadWholesalePartners() {
      setLoadingWholesalePartners(true);
      setWholesalePartnerError('');

      const { data, error } = await supabase
        .from('customers')
        .select('id, name, customer_type, whatsapp, phone, city, state, address, notes')
        .eq('customer_type', 'business')
        .order('name', { ascending: true });

      if (!active) return;

      if (error) {
        console.error('Erro ao carregar lojistas:', error);
        setWholesalePartnerError('Não foi possível carregar os lojistas cadastrados.');
      } else {
        const partners = data || [];
        setWholesalePartners(partners);
        setSelectedWholesalePartner(current =>
          current ? partners.find(partner => partner.id === current.id) || null : null
        );
      }

      setLoadingWholesalePartners(false);
    }

    loadWholesalePartners();

    return () => {
      active = false;
    };
  }, [mode]);

  // Cadastro de evento.
  async function handleCreateEvent(event) {
    event.preventDefault();

    if (!eventForm.name.trim() || !eventForm.start_date || !eventForm.end_date) {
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
      console.error(error);
      setEventsError(error.message || 'Não foi possível cadastrar o evento.');
    } else {
      setEvents(current =>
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

  // Edição de evento.
  async function handleUpdateEvent(event) {
    event.preventDefault();

    if (!selectedEvent?.id) {
      setEventsError('Nenhum evento foi selecionado.');
      return;
    }

    if (!eventForm.name.trim() || !eventForm.start_date || !eventForm.end_date) {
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
      console.error(error);
      setEventsError(error.message || 'Não foi possível atualizar o evento.');
    } else {
      setEvents(current =>
        current.map(item => item.id === data.id ? data : item)
          .sort((a, b) => b.start_date.localeCompare(a.start_date))
      );
      setSelectedEvent(data);
      setEventView('detail');
    }

    setSavingEvent(false);
  }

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

  // Abertura de caixa.
  async function handleOpenRegister(event) {
    event.preventDefault();

    const amount = parseMoney(openingCash);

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
      .select(SESSION_FIELDS)
      .single();

    if (error) {
      console.error(error);
      setSessionError(
        error.code === '23505'
          ? 'Já existe um caixa aberto para este evento. Atualize a consulta.'
          : error.message || 'Não foi possível abrir o caixa.'
      );
    } else {
      setSessions(current => [data, ...current]);
      setOpeningCash('');
    }

    setOpeningLoading(false);
  }

  // Fechamento de caixa.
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
      console.error(error);
      setSessionError(error.message || 'Não foi possível fechar o caixa.');
    } else {
      setSessions(current =>
        current.map(item => item.id === data.id ? data : item)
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
    stopCamera();
    setSelectedEvent(null);
    setSessions([]);
    setSessionError('');
    setEventsError('');
    setEventView('list');
  }

  // Carrega remessas, itens, vendas, devoluções e pagamentos da loja.
  async function loadConsignmentsForPartner(customerId) {
    if (!customerId) {
      setConsignmentOrders([]);
      setConsignmentSummary({ totalSales: 0, totalReceived: 0, outstanding: 0, totalAtPartner: 0, totalSold: 0 });
      setConsignmentPaymentHistory([]);
      return;
    }

    const { data: shipments, error: shipmentError } = await supabase
      .from('consignment_shipments')
      .select('id, status, notes, shipment_date, created_at, stock_posted_at')
      .eq('customer_id', customerId)
      .order('shipment_date', { ascending: false });
    if (shipmentError) throw shipmentError;

    const shipmentIds = (shipments || []).map(row => row.id);
    let calculatedSales = 0;
    if (!shipmentIds.length) {
      setConsignmentOrders([]);
      setConsignmentSummary({ totalSales: 0, totalReceived: 0, outstanding: 0, totalAtPartner: 0, totalSold: 0 });
    } else {
      const { data: items, error: itemsError } = await supabase
        .from('consignment_items')
        .select('id, shipment_id, variant_id, quantity_sent, agreed_unit_price')
        .in('shipment_id', shipmentIds);
      if (itemsError) throw itemsError;

      const itemIds = (items || []).map(row => row.id);
      const [salesResult, returnsResult, variantsResult] = await Promise.all([
        itemIds.length
          ? supabase.from('consignment_sales').select('id, consignment_item_id, quantity_sold, unit_price_snapshot, sale_date, notes').in('consignment_item_id', itemIds)
          : Promise.resolve({ data: [], error: null }),
        itemIds.length
          ? supabase.from('consignment_returns').select('id, consignment_item_id, quantity_returned, return_date, notes').in('consignment_item_id', itemIds)
          : Promise.resolve({ data: [], error: null }),
        (items || []).length
          ? supabase.from('product_variants').select('id, sku, finish, size, style, products(name, code)').in('id', [...new Set(items.map(row => row.variant_id))])
          : Promise.resolve({ data: [], error: null })
      ]);
      if (salesResult.error) throw salesResult.error;
      if (returnsResult.error) throw returnsResult.error;
      if (variantsResult.error) throw variantsResult.error;

      const sales = salesResult.data || [];
      const returns = returnsResult.data || [];
      const variantsById = new Map((variantsResult.data || []).map(row => [row.id, row]));
      const normalizedShipments = (shipments || []).map(shipment => ({
        ...shipment,
        created_at: shipment.created_at || shipment.shipment_date,
        consignment_items: (items || []).filter(item => item.shipment_id === shipment.id).map(item => {
          const variant = variantsById.get(item.variant_id) || {};
          const itemSales = sales.filter(sale => sale.consignment_item_id === item.id);
          const itemReturns = returns.filter(entry => entry.consignment_item_id === item.id);
          return {
            ...item,
            quantity_delivered: Number(item.quantity_sent || 0),
            quantity_sold: itemSales.reduce((sum, row) => sum + Number(row.quantity_sold || 0), 0),
            quantity_returned: itemReturns.reduce((sum, row) => sum + Number(row.quantity_returned || 0), 0),
            unit_price_snapshot: Number(item.agreed_unit_price || 0),
            product_name_snapshot: variant.products?.name || variant.sku || 'Produto',
            variant_description_snapshot: getVariantDescription(variant) || 'Variação',
            sales_history: itemSales,
            returns_history: itemReturns
          };
        })
      }));
      setConsignmentOrders(normalizedShipments);

      calculatedSales = sales.reduce((sum, row) => sum + Number(row.quantity_sold || 0) * Number(row.unit_price_snapshot || 0), 0);
      const totalSold = normalizedShipments.reduce(
        (sum, shipment) => sum + (shipment.consignment_items || []).reduce(
          (itemSum, item) => itemSum + Number(item.quantity_sold || 0), 0
        ), 0
      );
      const totalAtPartner = normalizedShipments.reduce(
        (sum, shipment) => {
          // Rascunhos e remessas encerradas/canceladas não representam estoque
          // atualmente em posse da loja parceira.
          if (shipment.status !== 'open' || !shipment.stock_posted_at) return sum;
          return sum + (shipment.consignment_items || []).reduce(
            (itemSum, item) => itemSum + Math.max(
              0,
              Number(item.quantity_delivered || 0) -
              Number(item.quantity_sold || 0) -
              Number(item.quantity_returned || 0)
            ), 0
          );
        }, 0
      );
      setConsignmentSummary(current => ({ ...current, totalAtPartner, totalSold }));
    }

    const [paymentsResult, summaryResult] = await Promise.all([
      supabase.from('consignment_payments')
        .select('id, amount, payment_method, payment_date, notes, created_at')
        .eq('customer_id', customerId)
        .order('payment_date', { ascending: false }),
      supabase.from('consignment_partner_financial_summary')
        .select('total_sales, total_received, outstanding_balance')
        .eq('customer_id', customerId)
        .maybeSingle()
    ]);
    if (paymentsResult.error) throw paymentsResult.error;
    if (summaryResult.error) throw summaryResult.error;
    const paymentRows = paymentsResult.data || [];
    setConsignmentPaymentHistory(paymentRows);
    if (summaryResult.data) {
      setConsignmentSummary(current => ({
        ...current,
        totalSales: Number(summaryResult.data.total_sales || 0),
        totalReceived: Number(summaryResult.data.total_received || 0),
        outstanding: Number(summaryResult.data.outstanding_balance || 0)
      }));
    } else {
      const received = paymentRows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
      setConsignmentSummary(current => ({
        ...current,
        totalSales: calculatedSales,
        totalReceived: received,
        outstanding: Math.max(0, calculatedSales - received)
      }));
    }
  }

  useEffect(() => {
    if (mode !== 'wholesale' || !selectedWholesalePartner) {
      setConsignmentOrders([]);
      setConsignmentSummary({ totalSales: 0, totalReceived: 0, outstanding: 0, totalAtPartner: 0, totalSold: 0 });
      setConsignmentPaymentHistory([]);
      return;
    }
    let active = true;
    async function loadConsignments() {
      setLoadingConsignments(true);
      setConsignmentError('');
      try {
        await loadConsignmentsForPartner(selectedWholesalePartner.id);
      } catch (error) {
        console.error('Erro ao carregar consignações:', error);
        if (active) setConsignmentError(error.message || 'Não foi possível carregar as consignações desta loja.');
      } finally {
        if (active) setLoadingConsignments(false);
      }
    }
    loadConsignments();
    return () => { active = false; };
  }, [mode, selectedWholesalePartner]);

  function openPDV() {
    if (mode === 'event' && !openSession) {
      setSessionError('Abra o caixa antes de iniciar as vendas.');
      return;
    }

    setCart([]);
    setCheckoutOpen(false);
    setSaleCustomerFormOpen(false);
    setProductSearch('');
    setBarcodeInput('');
    setDiscount('0');
    setDiscountReason('');
    setPayments([{ id: Date.now(), method: 'cash', amount: '' }]);
    setSaleError('');
    setSaleMessage('');
    setLastSale(null);
    setEventView('pdv');
  }

  async function handleCreateWholesalePartner(event) {
    event.preventDefault();

    if (!wholesalePartnerForm.name.trim() || !wholesalePartnerForm.store_name.trim()) {
      setWholesalePartnerError('Informe o nome do responsável e o nome da loja.');
      return;
    }

    setSavingWholesalePartner(true);
    setWholesalePartnerError('');

    const notes = `Nome da loja: ${wholesalePartnerForm.store_name.trim()}`;
    const { data, error } = await supabase
      .from('customers')
      .insert({
        name: wholesalePartnerForm.name.trim(),
        customer_type: 'business',
        whatsapp: wholesalePartnerForm.whatsapp.trim() || null,
        city: wholesalePartnerForm.city.trim() || null,
        state: wholesalePartnerForm.state.trim().toUpperCase() || null,
        address: wholesalePartnerForm.address.trim() || null,
        notes
      })
      .select('id, name, customer_type, whatsapp, phone, city, state, address, notes')
      .single();

    if (error) {
      console.error('Erro ao cadastrar lojista:', error);
      setWholesalePartnerError(
        error.message || 'Não foi possível cadastrar o lojista. Verifique as permissões do cadastro.'
      );
    } else {
      setWholesalePartners(current =>
        [...current, data].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
      );
      setSelectedWholesalePartner(data);
      setWholesalePartnerForm({
        name: '', store_name: '', whatsapp: '', city: '', state: '', address: ''
      });
      setWholesalePartnerFormOpen(false);
      setWholesalePartnerError('');
    }

    setSavingWholesalePartner(false);
  }

  async function refreshPDVProducts() {
    const { data, error } = await supabase
      .from('product_variants')
      .select(`
        id, sku, barcode, size, finish, style,
        stock_quantity, retail_price, wholesale_price, unit_cost, itp_unit_cost,
        products!inner (id, name, code, stock_control_enabled)
      `)
      .order('sku', { ascending: true });
    if (!error && data) setProducts(data);
  }

  async function handleCreateConsignment() {
    if (mode !== 'wholesale' || !selectedWholesalePartner) {
      setConsignmentError('Selecione uma loja antes de registrar a entrega.');
      return;
    }
    if (!cart.length) {
      setConsignmentError('Selecione os quadros que serão entregues em consignação.');
      return;
    }
    if (cart.some(item => !Number.isInteger(Number(item.quantity)) || Number(item.quantity) <= 0 || Number(item.unit_price) <= 0)) {
      setConsignmentError('Confira as quantidades e os preços dos produtos.');
      return;
    }
    const insufficientStock = cart.find(item => Number(item.quantity) > Number(item.stock_quantity || 0));
    if (insufficientStock) {
      setConsignmentError(`Estoque insuficiente para ${insufficientStock.products?.name || insufficientStock.sku}. Disponível: ${Number(insufficientStock.stock_quantity || 0)}.`);
      return;
    }

    setSavingConsignment(true);
    setConsignmentError('');
    setConsignmentMessage('');
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      const userId = authData?.user?.id;
      if (!userId) throw new Error('Sua sessão expirou. Entre novamente no sistema.');

      const { data: currentVariants, error: stockError } = await supabase
        .from('product_variants')
        .select('id, stock_quantity')
        .in('id', cart.map(item => item.id));
      if (stockError) throw stockError;
      const stockByVariant = new Map((currentVariants || []).map(item => [item.id, Number(item.stock_quantity || 0)]));
      const nowInsufficient = cart.find(item => Number(item.quantity) > (stockByVariant.get(item.id) || 0));
      if (nowInsufficient) {
        throw new Error(`Estoque atualizado insuficiente para ${nowInsufficient.products?.name || nowInsufficient.sku}. Disponível agora: ${stockByVariant.get(nowInsufficient.id) || 0}.`);
      }

      const today = getLocalDateString();
      const { data: shipment, error: shipmentError } = await supabase
        .from('consignment_shipments')
        .insert({
          user_id: userId,
          customer_id: selectedWholesalePartner.id,
          status: 'draft',
          shipment_date: today,
          notes: `Entrega consignada para ${selectedWholesalePartner.name}`
        })
        .select('id')
        .single();
      if (shipmentError) throw shipmentError;

      const shipmentItems = cart.map(item => ({
        user_id: userId,
        shipment_id: shipment.id,
        variant_id: item.id,
        quantity_sent: Number(item.quantity),
        agreed_unit_price: Number(item.unit_price)
      }));
      const { error: itemsError } = await supabase.from('consignment_items').insert(shipmentItems);
      if (itemsError) throw itemsError;

      const { error: confirmError } = await supabase.rpc('confirm_consignment_shipment', {
        p_shipment_id: shipment.id
      });
      if (confirmError) throw confirmError;

      setCart([]);
      setConsignmentMessage('Entrega confirmada! Os produtos foram baixados do estoque e vinculados à loja. A entrega não foi contabilizada como venda.');
      await Promise.all([refreshPDVProducts(), loadConsignmentsForPartner(selectedWholesalePartner.id)]);
    } catch (error) {
      console.error('Erro ao registrar consignação:', error);
      setConsignmentError(error.message || 'Não foi possível registrar a entrega. Se o rascunho foi criado, confira a remessa antes de tentar novamente.');
    } finally {
      setSavingConsignment(false);
    }
  }

  async function handleRegisterConsignmentPayment() {
    const amount = parseMoney(consignmentPaymentAmount);
    if (amount <= 0) {
      setConsignmentError('Informe um valor maior que zero.');
      return;
    }
    if (amount > consignmentSummary.outstanding + 0.009) {
      setConsignmentError('O pagamento não pode ser maior que o saldo pendente da loja.');
      return;
    }
    setSavingConsignment(true);
    setConsignmentError('');
    setConsignmentMessage('');
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      const userId = authData?.user?.id;
      if (!userId) throw new Error('Sua sessão expirou. Entre novamente no sistema.');
      const { error } = await supabase.from('consignment_payments').insert({
        user_id: userId,
        customer_id: selectedWholesalePartner.id,
        amount,
        payment_method: consignmentPaymentMethod,
        payment_date: getLocalDateString(),
        notes: 'Pagamento referente às vendas de produtos em consignação'
      });
      if (error) throw error;
      setConsignmentMessage(`Pagamento de ${formatCurrency(amount)} registrado para ${selectedWholesalePartner.name}.`);
      setConsignmentPaymentAmount('');
      await loadConsignmentsForPartner(selectedWholesalePartner.id);
    } catch (error) {
      console.error('Erro ao registrar pagamento de consignação:', error);
      setConsignmentError(error.message || 'Não foi possível registrar o pagamento.');
    } finally {
      setSavingConsignment(false);
    }
  }

  async function handleConsignmentAdjustment(order, action) {
    if (savingConsignment) return;
    if (order.status !== 'open' || !order.stock_posted_at) {
      setConsignmentError('Somente remessas confirmadas e abertas podem receber baixas ou devoluções.');
      return;
    }
    const payload = (order.consignment_items || []).map(item => ({
      item,
      quantity: Math.max(0, Number(consignmentAdjustments[item.id]?.[action] || 0))
    })).filter(entry => entry.quantity > 0);
    if (!payload.length) {
      setConsignmentError('Informe pelo menos uma quantidade.');
      return;
    }
    for (const entry of payload) {
      const available = Number(entry.item.quantity_delivered || 0) - Number(entry.item.quantity_sold || 0) - Number(entry.item.quantity_returned || 0);
      if (!Number.isInteger(entry.quantity) || entry.quantity > available) {
        setConsignmentError(`A quantidade informada para ${entry.item.product_name_snapshot} é inválida. Disponível com a loja: ${available}.`);
        return;
      }
    }

    setSavingConsignment(true);
    setConsignmentError('');
    setConsignmentMessage('');
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      const userId = authData?.user?.id;
      if (!userId) throw new Error('Sua sessão expirou. Entre novamente no sistema.');
      const today = getLocalDateString();
      const rows = payload.map(entry => action === 'sold'
        ? { user_id: userId, consignment_item_id: entry.item.id, quantity_sold: entry.quantity, sale_date: today, notes: 'Venda informada pela loja parceira' }
        : { user_id: userId, consignment_item_id: entry.item.id, quantity_returned: entry.quantity, return_date: today, notes: 'Devolução recebida da loja parceira' }
      );
      const table = action === 'sold' ? 'consignment_sales' : 'consignment_returns';
      const { error } = await supabase.from(table).insert(rows);
      if (error) throw error;
      setConsignmentAdjustments({});
      setConsignmentMessage(action === 'sold'
        ? 'Venda da loja registrada. O valor foi lançado no saldo pendente do parceiro.'
        : 'Devolução registrada. O estoque disponível foi atualizado automaticamente.');
      await Promise.all([refreshPDVProducts(), loadConsignmentsForPartner(selectedWholesalePartner.id)]);
    } catch (error) {
      console.error('Erro ao atualizar consignação:', error);
      setConsignmentError(error.message || 'Não foi possível registrar a baixa.');
    } finally {
      setSavingConsignment(false);
    }
  }

  // Localiza o produto pelo código, tolerando UPC-A/EAN-13 com zero inicial.
  function findProductByBarcode(code) {
    return products.find(product =>
      barcodesMatch(product.barcode, code)
    );
  }

  // Adiciona produto ao carrinho.
  function addToCart(product, options = {}) {
    if (!product) return;

    const priceField = mode === 'wholesale' ? 'wholesale_price' : 'retail_price';
    const priceLabel = mode === 'wholesale' ? 'atacado' : 'varejo';
    const price = Number(product[priceField] || 0);

    if (price <= 0) {
      setSaleError(
        `O produto ${product.products?.name || product.sku} está sem preço de ${priceLabel} cadastrado. Cadastre o preço antes de vender.`
      );
      return;
    }

    setSaleError('');
    setSaleMessage('');

    setCart(current => {
      const existing = current.find(item => item.id === product.id);

      if (existing) {
        return current.map(item =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [
        ...current,
        {
          ...product,
          quantity: 1,
          unit_price: price
        }
      ];
    });

    setProductSearch('');
    setBarcodeInput('');

    if (options.preserveBarcode) {
      setBarcodeInput(options.barcode || product.barcode || '');
    } else {
      setBarcodeInput('');
    }

    if (!cameraOpen) {
      setTimeout(() => barcodeRef.current?.focus(), 50);
    }
  }

  function handleBarcodeSubmit(event) {
    event.preventDefault();

    const code = productSearch.trim() || barcodeInput.trim();
    if (!code) return;

    const found = findProductByBarcode(code);

    if (!found) {
      setSaleError(`Código de barras "${code}" não encontrado.`);
      setBarcodeInput('');
      setProductSearch('');
      barcodeRef.current?.focus();
      return;
    }

    addToCart(found);
  }

  // Leitura contínua pela câmera do celular ou computador.
  async function startCamera() {
    setCameraError('');
    setCameraStatus('Iniciando câmera...');

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Este navegador não disponibilizou acesso à câmera. Abra o site por HTTPS e permita o uso da câmera.'
      );
      return;
    }

    if (!products.length) {
      setCameraError('Aguarde o carregamento dos produtos antes de abrir a câmera.');
      return;
    }

    setCameraLoading(true);
    setCameraOpen(true);
    cameraLockRef.current = false;

    if (cameraUnlockTimerRef.current) {
      clearTimeout(cameraUnlockTimerRef.current);
      cameraUnlockTimerRef.current = null;
    }

    try {
      // Sem limitar formatos: permite que o ZXing reconheça diferentes tipos
      // de códigos de barras compatíveis com a biblioteca.
      const reader = new BrowserMultiFormatReader(undefined, 100);
      cameraReaderRef.current = reader;

      // Aguarda o modal montar o elemento <video>.
      await new Promise(resolve => setTimeout(resolve, 400));

      if (!videoRef.current) {
        throw new Error('Não foi possível iniciar a visualização da câmera.');
      }

      const constraints = {
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 }
        }
      };

      const controls = await reader.decodeFromConstraints(
        constraints,
        videoRef.current,
        (result, error) => {
          if (result && !cameraLockRef.current) {
            cameraLockRef.current = true;

            if (cameraUnlockTimerRef.current) {
              clearTimeout(cameraUnlockTimerRef.current);
              cameraUnlockTimerRef.current = null;
            }

            const code = result.getText().trim();
            const found = findProductByBarcode(code);

            if (found) {
              addToCart(found, {
                preserveBarcode: true,
                barcode: code
              });
              setSaleError('');
              setSaleMessage(
                `Produto adicionado: ${found.products?.name || found.sku}`
              );
              setCameraStatus(
                `✓ ${found.products?.name || found.sku} adicionado! Fechando câmera...`
              );
            } else {
              setBarcodeInput(code);
              setProductSearch(code);
              setSaleError(
                `O código "${code}" foi lido, mas não foi encontrado no cadastro dos produtos.`
              );
              setCameraStatus(
                `Código identificado: ${code}. Fechando câmera...`
              );
            }

            // Fecha a câmera assim que um código é lido. Mantém o bloqueio
            // ativo até recebermos os controles do leitor, evitando que a
            // câmera continue ligada caso a leitura aconteça durante a inicialização.
            stopCamera(false);
            return;
          }

          // A ausência de código em um quadro é normal. Quando o código
          // sai da imagem, libera a próxima leitura após alguns instantes.
          if (cameraLockRef.current && error) {
            if (cameraUnlockTimerRef.current) {
              clearTimeout(cameraUnlockTimerRef.current);
            }

            cameraUnlockTimerRef.current = setTimeout(() => {
              cameraLockRef.current = false;
              cameraUnlockTimerRef.current = null;
              setCameraStatus('Pronto! Aponte para o próximo código.');
            }, 700);
          }
        }
      );

      cameraControlsRef.current = controls;

      // Se o código foi identificado antes de o leitor devolver os controles,
      // encerra também esses controles assim que estiverem disponíveis.
      if (cameraLockRef.current) {
        try {
          controls.stop();
        } catch (stopError) {
          console.warn('Erro ao finalizar controles após a leitura:', stopError);
        }
        cameraControlsRef.current = null;
        const stream = videoRef.current?.srcObject;
        stream?.getTracks?.().forEach(track => track.stop());
        if (videoRef.current) videoRef.current.srcObject = null;
        setCameraOpen(false);
        setCameraLoading(false);
        cameraLockRef.current = false;
        return;
      }

      // Alguns dispositivos permitem solicitar foco contínuo.
      try {
        const videoTrack = videoRef.current?.srcObject
          ?.getVideoTracks?.()[0];

        if (videoTrack?.applyConstraints) {
          const capabilities = videoTrack.getCapabilities?.();

          if (capabilities?.focusMode?.includes('continuous')) {
            await videoTrack.applyConstraints({
              advanced: [{ focusMode: 'continuous' }]
            });
          }
        }
      } catch (focusError) {
        // O foco automático padrão continua funcionando quando esse recurso
        // não é oferecido pelo aparelho ou navegador.
        console.info('Foco contínuo não disponível:', focusError);
      }

      setCameraLoading(false);

      if (!cameraLockRef.current) {
        setCameraStatus('Câmera pronta! Aponte para o código de barras.');
      }
    } catch (error) {
      console.error('Erro ao iniciar câmera:', error);

      try {
        cameraControlsRef.current?.stop();
      } catch (stopError) {
        console.warn('Erro ao encerrar câmera após falha:', stopError);
      }

      cameraControlsRef.current = null;

      const stream = videoRef.current?.srcObject;
      stream?.getTracks?.().forEach(track => track.stop());

      setCameraLoading(false);
      setCameraOpen(false);
      cameraLockRef.current = false;

      setCameraError(
        error?.name === 'NotAllowedError'
          ? 'Acesso à câmera negado. Autorize a câmera nas permissões do navegador.'
          : error?.name === 'NotFoundError' ||
            error?.name === 'NotFoundException'
            ? 'Nenhuma câmera foi encontrada neste dispositivo.'
            : error?.name === 'NotReadableError'
              ? 'A câmera está sendo usada por outro aplicativo. Feche outros aplicativos que estejam usando a câmera e tente novamente.'
              : error?.message || 'Não foi possível iniciar a câmera.'
      );
    }
  }

  function stopCamera(resetLock = true) {
    if (cameraUnlockTimerRef.current) {
      clearTimeout(cameraUnlockTimerRef.current);
      cameraUnlockTimerRef.current = null;
    }

    try {
      cameraControlsRef.current?.stop();
    } catch (error) {
      console.warn('Erro ao encerrar câmera:', error);
    }

    cameraControlsRef.current = null;

    const stream = videoRef.current?.srcObject;
    stream?.getTracks?.().forEach(track => track.stop());

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setCameraOpen(false);
    setCameraLoading(false);

    if (resetLock) {
      cameraLockRef.current = false;
    }
  }

  function changeQuantity(id, amount) {
    setCart(current =>
      current.map(item =>
        item.id === id
          ? { ...item, quantity: Math.max(1, item.quantity + amount) }
          : item
      )
    );
  }

  function removeFromCart(id) {
    setCart(current => current.filter(item => item.id !== id));
  }

  const subtotal = cart.reduce(
    (sum, item) => sum + item.unit_price * item.quantity,
    0
  );

  const discountValue = Math.max(0, Math.min(parseMoney(discount), subtotal));
  const total = Math.max(0, subtotal - discountValue);

  function getPaymentFee(payment) {
    if (payment.method === 'payment_link') {
      return paymentFeeSettings.find(item =>
        item.payment_channel === 'payment_link' &&
        item.payment_method === 'payment_link'
      ) || null;
    }

    if (payment.method === 'debit_card' || payment.method === 'credit_card') {
      const matchingFees = paymentFeeSettings.filter(item =>
        item.payment_channel === 'infinite_tap' &&
        item.payment_method === payment.method
      );
      if (!matchingFees.length) return null;
      return matchingFees.reduce((highest, item) =>
        Number(item.fee_rate) > Number(highest.fee_rate) ? item : highest
      );
    }

    return null;
  }

  // Calcula quanto cada pagamento cobre da venda.
  // Dinheiro pode exceder o saldo e gerar troco.
  // Outros métodos não podem ultrapassar o saldo restante.
  const paymentCalculation = (() => {
    let remainingValue = total;
    let appliedTotal = 0;
    let cashChange = 0;
    let invalidPayment = '';

    const rows = payments.map(payment => {
      const received = Math.max(0, parseMoney(payment.amount));

      if (received <= 0) {
        return {
          ...payment,
          received,
          applied: 0,
          change: 0
        };
      }

      if (remainingValue <= 0.009) {
        invalidPayment = 'Há pagamentos adicionais depois de quitar o total da venda.';
        return {
          ...payment,
          received,
          applied: 0,
          change: 0
        };
      }

      if (payment.method === 'cash') {
        const applied = Math.min(received, remainingValue);
        const change = Math.max(0, received - applied);

        remainingValue = Math.max(0, remainingValue - applied);
        appliedTotal += applied;
        cashChange += change;

        return {
          ...payment,
          received,
          applied,
          change
        };
      }

      if (received > remainingValue + 0.009) {
        invalidPayment =
          'PIX, cartões e transferências não podem ultrapassar o valor que falta pagar.';
      }

      const applied = Math.min(received, remainingValue);

      remainingValue = Math.max(0, remainingValue - applied);
      appliedTotal += applied;

      return {
        ...payment,
        received,
        applied,
        change: 0
      };
    });

    return {
      rows,
      remaining: remainingValue,
      appliedTotal,
      change: cashChange,
      invalidPayment
    };
  })();

  const totalPaid = paymentCalculation.appliedTotal;
  const changeDue = paymentCalculation.change;
  const remaining = paymentCalculation.remaining;

  function updatePayment(id, field, value) {
    setPayments(current =>
      current.map(payment =>
        payment.id === id ? { ...payment, [field]: value } : payment
      )
    );
  }

  function addPayment() {
    if (paymentCalculation.remaining <= 0.009) {
      setSaleError('A venda já está totalmente paga.');
      return;
    }

    setSaleError('');

    setPayments(current => [
      ...current,
      {
        id: Date.now(),
        method: 'pix',
        amount: ''
      }
    ]);
  }

  function removePayment(id) {
    setPayments(current => {
      const next = current.filter(item => item.id !== id);
      return next.length
        ? next
        : [{ id: Date.now(), method: 'cash', amount: '' }];
    });
  }

  async function handleCreateSaleCustomer(event) {
    event.preventDefault();
    const name = saleCustomerForm.name.trim();
    const contact = saleCustomerForm.contact.trim();
    const document = saleCustomerForm.document.trim();
    if (!name || !contact || !document) {
      setSaleCustomerFormError('Preencha nome, contato e CPF para cadastrar o cliente.');
      return;
    }
    setSavingSaleCustomer(true);
    setSaleCustomerFormError('');
    try {
      const { data, error } = await supabase.from('customers').insert({
        name, customer_type: 'individual', document, phone: contact, whatsapp: contact,
        email: saleCustomerForm.email.trim() || null,
        address: saleCustomerForm.address.trim() || null
      }).select('id, name, customer_type, whatsapp, phone, document, email, address').single();
      if (error) throw error;
      setSaleCustomers(current => [...current, data].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')));
      setSelectedSaleCustomer(data);
      setSaleCustomerForm({ name: '', contact: '', document: '', email: '', address: '' });
      setSaleCustomerFormOpen(false);
    } catch (error) {
      console.error('Erro ao cadastrar cliente durante a cobrança:', error);
      setSaleCustomerFormError(error.message || 'Não foi possível cadastrar o cliente.');
    } finally { setSavingSaleCustomer(false); }
  }

  // Finaliza a venda.
  async function handleCompleteSale() {
    if (savingSale) return;
    if (saleCustomerFormOpen) {
      setSaleError('Salve ou cancele o cadastro rápido do cliente antes de finalizar a venda.');
      return;
    }

    if (mode === 'event' && (!selectedEvent || !openSession)) {
      setSaleError('É necessário ter um evento selecionado e um caixa aberto.');
      return;
    }

    if (mode === 'wholesale' && !selectedWholesalePartner) {
      setSaleError('Selecione ou cadastre o lojista antes de finalizar a venda.');
      return;
    }

    if (mode === 'wholesale' && wholesaleOperation === 'sale') {
      const wholesaleQuantity = cart.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
      if (wholesaleQuantity < 15) {
        setSaleError(`O pedido atacadista precisa ter pelo menos 15 quadros. Atualmente há ${wholesaleQuantity}.`);
        return;
      }
    }

    if (cart.length === 0) {
      setSaleError('Adicione pelo menos um produto ao carrinho.');
      return;
    }

    if (discountValue > 0 && !discountReason.trim()) {
      setSaleError('Informe o motivo do desconto.');
      return;
    }

    if (total <= 0) {
      setSaleError('O valor total da venda precisa ser maior que zero.');
      return;
    }

    if (payments.some(payment => parseMoney(payment.amount) <= 0)) {
      setSaleError('Todos os pagamentos precisam ter um valor maior que zero.');
      return;
    }

    if (paymentCalculation.invalidPayment) {
      setSaleError(paymentCalculation.invalidPayment);
      return;
    }

    if (payments.some(payment => ['debit_card', 'credit_card', 'payment_link'].includes(payment.method) && !getPaymentFee(payment))) {
      setSaleError('Não há uma taxa ativa cadastrada para uma das formas de pagamento selecionadas. Confira Financeiro → Taxas de pagamento.');
      return;
    }

    if (remaining > 0.009) {
      setSaleError(
        `Ainda falta receber ${formatCurrency(remaining)} para finalizar a venda.`
      );
      return;
    }

    setSavingSale(true);
    setSaleError('');
    setSaleMessage('');

    let saleId = null;

    try {
      // 1. Cria a venda como rascunho.
      const { data: sale, error: saleError } = await supabase
        .from('sales')
        .insert({
          sale_mode: mode,
          customer_id: mode === 'wholesale'
            ? selectedWholesalePartner.id
            : mode === 'standard'
              ? (selectedSaleCustomer?.id || null)
              : null,
          ...(mode === 'event' ? {
            event_id: selectedEvent.id,
            register_session_id: openSession.id
          } : {}),
          channel: 'in_person',
          status: 'draft',
          subtotal,
          discount: discountValue,
          total_amount: total,
          notes: [
            mode === 'wholesale' ? `Venda atacadista · ${selectedWholesalePartner.name}` : null,
            discountValue > 0 ? `Desconto: ${discountReason.trim()}` : null
          ].filter(Boolean).join(' | ') || null
        })
        .select('id, sale_number')
        .single();

      if (saleError) throw saleError;

      saleId = sale.id;

      // 2. Insere os itens com os dados e custos registrados no momento.
     const saleItems = cart.map(item => ({
  sale_id: saleId,
  variant_id: item.id,
  product_name_snapshot: item.products?.name || 'Produto',
  variant_description_snapshot: getVariantDescription(item),
  quantity: item.quantity,
  unit_price: item.unit_price,
  unit_cost_snapshot: Number(
    item.itp_unit_cost ?? item.unit_cost ?? 0
  )
}));
      const { error: itemsError } = await supabase
        .from('sale_items')
        .insert(saleItems);

      if (itemsError) throw itemsError;

      // 3. Registra somente o valor efetivamente aplicado à venda.
      const paymentRows = paymentCalculation.rows
        .filter(payment => payment.applied > 0)
        .map(payment => ({
          sale_id: saleId,
          payment_method: payment.method,
          amount: Number(payment.applied.toFixed(2)),
          card_brand: payment.method === 'payment_link' ? 'Link de pagamento' : null,
          payment_channel: payment.method === 'payment_link'
            ? 'payment_link'
            : (['debit_card', 'credit_card'].includes(payment.method) ? 'infinite_tap' : null),
          fee_rate: getPaymentFee(payment) ? Number(getPaymentFee(payment).fee_rate) : 0,
          fee_amount: Number((payment.applied * (getPaymentFee(payment) ? Number(getPaymentFee(payment).fee_rate) : 0) / 100).toFixed(2)),
          net_amount: Number((payment.applied - (payment.applied * (getPaymentFee(payment) ? Number(getPaymentFee(payment).fee_rate) : 0) / 100)).toFixed(2)),
          notes: payment.method === 'cash' && payment.change > 0
            ? `Recebido: ${formatCurrency(payment.received)}; Troco: ${formatCurrency(payment.change)}`
            : null
        }));

      const { error: paymentsError } = await supabase
        .from('sale_payments')
        .insert(paymentRows);

      if (paymentsError) throw paymentsError;

      // 4. Finaliza a venda. O gatilho existente movimenta o estoque.
      const { error: completeError } = await supabase
        .from('sales')
        .update({ status: 'completed' })
        .eq('id', saleId)
        .eq('status', 'draft');

      if (completeError) throw completeError;

      // 5. Consulta o estoque real atualizado pelo gatilho do banco.
      const soldVariantIds = [...new Set(cart.map(item => item.id))];

      const { data: updatedStock, error: stockError } = await supabase
        .from('product_variants')
        .select('id, stock_quantity')
        .in('id', soldVariantIds);

      if (stockError) {
        console.error('Não foi possível consultar o estoque atualizado:', stockError);
      }

      const stockById = new Map(
        (updatedStock || []).map(item => [
          item.id,
          Number(item.stock_quantity || 0)
        ])
      );

      const negativeItems = cart
        .map(item => ({
          id: item.id,
          name: item.products?.name || item.sku,
          sku: item.sku,
          quantity: item.quantity,
          newStock: stockById.has(item.id)
            ? stockById.get(item.id)
            : null
        }))
        .filter(item => item.newStock !== null && item.newStock < 0 && cart.find(cartItem => cartItem.id === item.id)?.products?.stock_control_enabled !== false);

      setLastSale({
        number: sale.sale_number,
        total,
        change: changeDue,
        negativeItems
      });

      setSaleMessage(
        negativeItems.length
          ? 'Venda finalizada e pagamento registrado. Atenção: existem produtos com estoque negativo.'
          : 'Venda finalizada com sucesso!'
      );

      setCart([]);
      setCheckoutOpen(false);
      setSaleCustomerFormOpen(false);
      setDiscount('0');
      setDiscountReason('');
      setPayments([{ id: Date.now(), method: 'cash', amount: '' }]);

      // Atualiza os produtos exibidos no PDV.
      const { data: updatedProducts, error: productsError } = await supabase
        .from('product_variants')
        .select(`
          id, sku, barcode, size, finish, style,
          stock_quantity, retail_price, wholesale_price, unit_cost, itp_unit_cost,
          products!inner (id, name, code, stock_control_enabled)
        `)
        .order('sku', { ascending: true });

      if (!productsError && updatedProducts) {
        setProducts(updatedProducts);
      }

    } catch (error) {
      console.error('Erro ao finalizar venda:', error);

      setSaleError(
        saleId
          ? `A venda não foi finalizada. O rascunho foi preservado para conferência. Detalhe: ${error.message}`
          : error.message || 'Não foi possível registrar a venda.'
      );
    }

    setSavingSale(false);
  }

  const filteredEvents = events.filter(event => {
    const matchesName = event.name
      .toLowerCase()
      .includes(searchName.trim().toLowerCase());

    const matchesDate = !searchDate ||
      (event.start_date <= searchDate && event.end_date >= searchDate);

    return matchesName && matchesDate;
  });

  const openSession = sessions.find(session => session.status === 'open');
  const isEvent = mode === 'event';
  const currentPriceField = mode === 'wholesale' ? 'wholesale_price' : 'retail_price';
  const currentPriceLabel = mode === 'wholesale' ? 'Atacado' : 'Varejo';
  const wholesaleCartQuantity = cart.reduce((sum, item) => sum + Number(item.quantity || 0), 0);

  const searchTerm = productSearch.trim().toLocaleLowerCase('pt-BR');
  const filteredProducts = searchTerm
    ? products.filter(product => [
        product.products?.name,
        product.products?.code,
        product.sku,
        product.barcode,
        product.finish,
        product.size
      ].some(value => String(value || '').toLocaleLowerCase('pt-BR').includes(searchTerm))).slice(0, 8)
    : [];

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
          <div className="sales-eyebrow">B&L STUDIO · PONTO DE VENDA</div>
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

        {!modeChosen ? (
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
                  stopCamera();
                  setMode(id);
                  setModeChosen(true);
                  setCheckoutOpen(false);
                  setSaleCustomerFormOpen(false);
                  setWholesaleOperation('sale');
                  setConsignmentOrders([]);
                  setConsignmentSummary({ totalSales: 0, totalReceived: 0, outstanding: 0, totalAtPartner: 0, totalSold: 0 });
                  setConsignmentPaymentHistory([]);
                  setConsignmentAdjustments({});
                  setConsignmentError('');
                  setConsignmentMessage('');

                  setCart([]);
                  setSaleError('');
                  setSaleMessage('');
                  setLastSale(null);
                  setProductSearch('');
                  setBarcodeInput('');
                  if (id === 'event') {
                    setEventView('home');
                    setSelectedEvent(null);
                  } else {
                    setEventView('pdv');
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
        ) : (
          <div className="sales-selected-mode">
            <div><strong>{MODES[mode].label}</strong><span>{MODES[mode].description}</span></div>
            <button type="button" className="sales-back-button" onClick={() => { stopCamera(); setModeChosen(false); setCheckoutOpen(false); setSaleCustomerFormOpen(false); setSaleError(''); }}><ArrowLeft size={17} /> Trocar modo</button>
          </div>
        )}
      </section>

      {modeChosen && <section className="sales-workspace">
        <div className="sales-workspace-icon">
          {isEvent ? <Ticket size={30} /> : <ShoppingCart size={30} />}
        </div>

        <h2>{MODES[mode].label}</h2>

        <p>
          {isEvent
            ? 'Gerencie seus eventos, caixas e vendas.'
            : mode === 'wholesale'
              ? 'Área de vendas para lojistas.'
              : 'Área de vendas para clientes.'}
        </p>

        {(isEvent || eventView === 'pdv') && (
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
                    <span>Pesquise e consulte seus eventos.</span>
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
                  <ArrowLeft size={17} /> Voltar
                </button>

                <h3>
                  {eventView === 'edit' ? <Pencil size={21} /> : <CalendarPlus size={21} />}
                  {eventView === 'edit' ? 'Editar Evento' : 'Novo Evento'}
                </h3>

                <p>
                  {eventView === 'edit'
                    ? 'Altere as informações do evento.'
                    : 'Informe os dados do evento.'}
                </p>

                {eventsError && <p className="sales-error">{eventsError}</p>}

                <form
                  className="sales-event-form"
                  onSubmit={eventView === 'edit' ? handleUpdateEvent : handleCreateEvent}
                >
                  <div className="sales-form-field">
                    <label htmlFor="eventName">Nome do evento *</label>
                    <input
                      id="eventName"
                      value={eventForm.name}
                      onChange={e => setEventForm({ ...eventForm, name: e.target.value })}
                      required
                    />
                  </div>

                  <div className="sales-form-field">
                    <label htmlFor="eventLocation">Local do evento</label>
                    <input
                      id="eventLocation"
                      value={eventForm.location}
                      onChange={e => setEventForm({ ...eventForm, location: e.target.value })}
                    />
                  </div>

                  <div className="sales-form-grid">
                    <div className="sales-form-field">
                      <label htmlFor="eventStart">Data inicial *</label>
                      <input
                        id="eventStart"
                        type="date"
                        value={eventForm.start_date}
                        onChange={e => setEventForm({ ...eventForm, start_date: e.target.value })}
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
                        onChange={e => setEventForm({ ...eventForm, end_date: e.target.value })}
                        required
                      />
                    </div>
                  </div>

                  <div className="sales-form-field">
                    <label htmlFor="eventStatus">Status do evento</label>
                    <select
                      id="eventStatus"
                      value={eventForm.status}
                      onChange={e => setEventForm({ ...eventForm, status: e.target.value })}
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
                      onChange={e => setEventForm({ ...eventForm, notes: e.target.value })}
                    />
                  </div>

                  <button type="submit" className="sales-primary-button" disabled={savingEvent}>
                    {eventView === 'edit' ? <Pencil size={18} /> : <CalendarPlus size={18} />}
                    {savingEvent ? 'Salvando...' : eventView === 'edit' ? 'Salvar alterações' : 'Cadastrar evento'}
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
                      <ArrowLeft size={17} /> Voltar
                    </button>
                    <h3><CalendarDays size={21} /> Eventos cadastrados</h3>
                    <p>Pesquise pelo nome ou pela data.</p>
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
                    <Plus size={18} /> Novo Evento
                  </button>
                </div>

                <div className="sales-event-toolbar">
                  <div className="sales-search-field">
                    <Search size={19} />
                    <input
                      value={searchName}
                      onChange={e => setSearchName(e.target.value)}
                      placeholder="Buscar evento pelo nome..."
                    />
                    {searchName && (
                      <button type="button" onClick={() => setSearchName('')}>
                        <X size={16} />
                      </button>
                    )}
                  </div>

                  <div className="sales-search-field sales-date-search">
                    <CalendarDays size={19} />
                    <input
                      type="date"
                      value={searchDate}
                      onChange={e => setSearchDate(e.target.value)}
                    />
                    {searchDate && (
                      <button type="button" onClick={() => setSearchDate('')}>
                        <X size={16} />
                      </button>
                    )}
                  </div>
                </div>

                {eventsError && <p className="sales-error">{eventsError}</p>}
                {loadingEvents && <p>Carregando eventos...</p>}

                {!loadingEvents && filteredEvents.length === 0 && (
                  <div className="sales-empty-state">
                    <CalendarDays size={32} />
                    <strong>Nenhum evento encontrado</strong>
                    <span>Experimente mudar sua busca.</span>
                  </div>
                )}

                {!loadingEvents && filteredEvents.length > 0 && (
                  <div className="sales-event-list-grid">
                    {filteredEvents.map(event => (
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

                        <span><MapPin size={15} /> {event.location || 'Local não informado'}</span>
                        <small>
                          <CalendarDays size={15} />
                          {formatDate(event.start_date)} até {formatDate(event.end_date)}
                        </small>
                        <small className="sales-open-event-link">Entrar no evento →</small>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {eventView === 'detail' && selectedEvent && (
              <div className="sales-event-panel">
                <button type="button" className="sales-back-button" onClick={backToEvents}>
                  <ArrowLeft size={17} /> Voltar para eventos
                </button>

                <div className="sales-event-detail-heading">
                  <div>
                    <h3>{selectedEvent.name}</h3>
                    <span className={`sales-status-pill ${selectedEvent.status}`}>
                      {EVENT_STATUS[selectedEvent.status] || selectedEvent.status}
                    </span>
                  </div>

                  <button type="button" className="sales-primary-button" onClick={startEditingEvent}>
                    <Pencil size={18} /> Editar evento
                  </button>
                </div>

                {eventsError && <p className="sales-error">{eventsError}</p>}

                <div className="sales-selected-event">
                  <p><MapPin size={17} /> Local: {selectedEvent.location || 'Não informado'}</p>
                  <p>
                    <CalendarDays size={17} />
                    Período: {formatDate(selectedEvent.start_date)} até {formatDate(selectedEvent.end_date)}
                  </p>
                  {selectedEvent.notes && <p>Observações: {selectedEvent.notes}</p>}
                </div>

                <div className="sales-register-area">
                  <h3><Wallet size={20} /> Caixa do evento</h3>

                  {sessionError && <p className="sales-error">{sessionError}</p>}
                  {loadingSessions && <p>Consultando sessões de caixa...</p>}

                  {!loadingSessions && openSession && (
                    <div className="sales-open-register">
                      <h4><CheckCircle2 size={20} /> CAIXA ABERTO</h4>
                      <p><Wallet size={17} /> Valor inicial: {formatCurrency(openSession.opening_cash)}</p>
                      <p><Clock size={17} /> Abertura: {formatDateTime(openSession.opened_at)}</p>
                      <p>Data da sessão: {formatDate(openSession.session_date)}</p>

                      <button
                        type="button"
                        className="sales-primary-button"
                        onClick={openPDV}
                      >
                        <ShoppingCart size={18} /> Abrir PDV / Registrar venda
                      </button>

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
                    <form className="sales-register-form" onSubmit={handleOpenRegister}>
                      <p>
                        {sessions.length === 0
                          ? 'Este evento ainda não possui caixa. Informe o dinheiro disponível para iniciar.'
                          : 'O último caixa foi fechado. Abra uma nova sessão para continuar.'}
                      </p>

                      <label htmlFor="openingCash">Dinheiro inicial do caixa (R$)</label>
                      <input
                        id="openingCash"
                        type="number"
                        min="0"
                        step="0.01"
                        value={openingCash}
                        onChange={e => setOpeningCash(e.target.value)}
                        placeholder="Ex.: 100,00"
                        required
                      />

                      <button type="submit" className="sales-primary-button" disabled={openingLoading}>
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
                    <p className="sales-history-empty">Nenhuma sessão de caixa registrada.</p>
                  )}

                  {!loadingSessions && sessions.map(session => (
                    <div className="sales-session-card" key={session.id}>
                      <div className="sales-session-heading">
                        <strong>{formatDate(session.session_date)}</strong>
                        <span className={`sales-status-pill ${session.status}`}>
                          {session.status === 'open' ? 'Aberto' : 'Fechado'}
                        </span>
                      </div>
                      <p><Wallet size={16} /> Valor inicial: {formatCurrency(session.opening_cash)}</p>
                      <p><Clock size={16} /> Abertura: {formatDateTime(session.opened_at)}</p>
                      {session.closed_at && (
                        <p><Clock size={16} /> Fechamento: {formatDateTime(session.closed_at)}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {eventView === 'pdv' && (
              <div className="sales-event-panel sales-pdv">
                {isEvent && (
                  <button
                    type="button"
                    className="sales-back-button"
                    onClick={() => {
                      stopCamera();
                      setSaleError('');
                      setSaleMessage('');
                      setEventView('detail');
                    }}
                  >
                    <ArrowLeft size={17} /> Voltar ao evento
                  </button>
                )}

                <div className="sales-pdv-heading">
                  <div>
                    <h3><ShoppingCart size={23} /> Ponto de venda</h3>
                    <p>{isEvent ? `${selectedEvent?.name} · Caixa aberto` : mode === 'wholesale' ? 'Venda para lojistas' : 'Venda direta · Sem cadastro de cliente'}</p>
                  </div>
                  {isEvent && <span className="sales-status-pill open">CAIXA ABERTO</span>}
                </div>

                {mode === 'wholesale' && (
                  <div className="sales-pdv-products" style={{ marginBottom: 18 }}>
                    <label htmlFor="wholesalePartner">Parceiro / lojista *</label>
                    {loadingWholesalePartners ? (
                      <p>Carregando lojistas cadastrados...</p>
                    ) : (
                      <select
                        id="wholesalePartner"
                        value={selectedWholesalePartner?.id || ''}
                        onChange={event => {
                          const partner = wholesalePartners.find(item => item.id === event.target.value) || null;
                          setSelectedWholesalePartner(partner);
                          setSaleError('');
                        }}
                      >
                        <option value="">Selecione um lojista...</option>
                        {wholesalePartners.map(partner => (
                          <option key={partner.id} value={partner.id}>
                            {partner.name}{partner.city ? ` · ${partner.city}` : ''}
                          </option>
                        ))}
                      </select>
                    )}
                    {selectedWholesalePartner && (
                      <small style={{ display: 'block', marginTop: 8 }}>
                        {selectedWholesalePartner.whatsapp || selectedWholesalePartner.phone || 'WhatsApp não informado'}
                        {selectedWholesalePartner.city ? ` · ${selectedWholesalePartner.city}` : ''}
                        {selectedWholesalePartner.notes ? ` · ${selectedWholesalePartner.notes}` : ''}
                      </small>
                    )}
                    {wholesalePartnerError && <p className="sales-error">{wholesalePartnerError}</p>}
                    <button
                      type="button"
                      className="sales-primary-button"
                      style={{ marginTop: 10 }}
                      onClick={() => {
                        setWholesalePartnerFormOpen(value => !value);
                        setWholesalePartnerError('');
                      }}
                    >
                      <Plus size={17} /> {wholesalePartnerFormOpen ? 'Fechar cadastro' : 'Cadastrar novo lojista'}
                    </button>

                    {wholesalePartnerFormOpen && (
                      <form className="sales-event-form" onSubmit={handleCreateWholesalePartner} style={{ marginTop: 14 }}>
                        <div className="sales-form-field">
                          <label htmlFor="wholesaleContactName">Nome completo do responsável *</label>
                          <input id="wholesaleContactName" value={wholesalePartnerForm.name} onChange={e => setWholesalePartnerForm(current => ({ ...current, name: e.target.value }))} required />
                        </div>
                        <div className="sales-form-field">
                          <label htmlFor="wholesaleStoreName">Nome da loja *</label>
                          <input id="wholesaleStoreName" value={wholesalePartnerForm.store_name} onChange={e => setWholesalePartnerForm(current => ({ ...current, store_name: e.target.value }))} required />
                        </div>
                        <div className="sales-form-field">
                          <label htmlFor="wholesaleWhatsapp">WhatsApp</label>
                          <input id="wholesaleWhatsapp" value={wholesalePartnerForm.whatsapp} onChange={e => setWholesalePartnerForm(current => ({ ...current, whatsapp: e.target.value }))} />
                        </div>
                        <div className="sales-form-grid">
                          <div className="sales-form-field">
                            <label htmlFor="wholesaleCity">Cidade</label>
                            <input id="wholesaleCity" value={wholesalePartnerForm.city} onChange={e => setWholesalePartnerForm(current => ({ ...current, city: e.target.value }))} />
                          </div>
                          <div className="sales-form-field">
                            <label htmlFor="wholesaleState">Estado (UF)</label>
                            <input id="wholesaleState" maxLength="2" value={wholesalePartnerForm.state} onChange={e => setWholesalePartnerForm(current => ({ ...current, state: e.target.value.toUpperCase() }))} />
                          </div>
                        </div>
                        <div className="sales-form-field">
                          <label htmlFor="wholesaleAddress">Endereço comercial</label>
                          <input id="wholesaleAddress" value={wholesalePartnerForm.address} onChange={e => setWholesalePartnerForm(current => ({ ...current, address: e.target.value }))} />
                        </div>
                        {wholesalePartnerError && <p className="sales-error">{wholesalePartnerError}</p>}
                        <button type="submit" className="sales-primary-button" disabled={savingWholesalePartner}>
                          <Check size={17} /> {savingWholesalePartner ? 'Salvando lojista...' : 'Salvar e selecionar lojista'}
                        </button>
                      </form>
                    )}
                  </div>
                )}

                {mode === 'wholesale' && selectedWholesalePartner && (
                  <div className="sales-pdv-products" style={{ marginBottom: 18 }}>
                    <div className="sales-section-title">
                      <h3>Operação com a loja</h3>
                    </div>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
                      <button type="button" className={wholesaleOperation === 'sale' ? 'sales-primary-button' : 'sales-primary-button'} onClick={() => { setWholesaleOperation('sale'); setCart([]); setConsignmentError(''); setConsignmentMessage(''); }}>
                        Venda atacadista
                      </button>
                      <button type="button" className={wholesaleOperation === 'consignment' ? 'sales-primary-button' : 'sales-primary-button'} onClick={() => { setWholesaleOperation('consignment'); setCart([]); setConsignmentError(''); setConsignmentMessage(''); }}>
                        <Package size={17} /> Consignação
                      </button>
                    </div>

                    {wholesaleOperation === 'consignment' && (
                      <>
                        <p className="sales-payment-help" style={{ marginTop: 12 }}>
                          Selecione os quadros específicos que serão entregues. Eles sairão do estoque disponível e ficarão vinculados a esta loja. A entrega não gera venda nem receita.
                        </p>
                        {consignmentError && <div className="sales-pdv-alert error"><AlertTriangle size={18} />{consignmentError}</div>}
                        {consignmentMessage && <div className="sales-pdv-alert success"><CheckCircle2 size={18} />{consignmentMessage}</div>}
                        <div style={{ marginTop: 16 }}>
                          <h4>Consignações da loja</h4>
                          {loadingConsignments ? <p>Carregando consignações...</p> : null}
                          {!loadingConsignments && consignmentOrders.length === 0 && <p className="sales-pdv-empty">Esta loja ainda não possui entregas consignadas.</p>}
                          <div className="sales-pdv-product sales-consignment-overview" style={{ display: 'block', marginTop: 12, padding: 14 }}>
                            <strong>Resumo rápido da loja</strong>
                            <div className="sales-consignment-metrics">
                              <div><span>Quadros com a loja</span><strong>{consignmentSummary.totalAtPartner}</strong></div>
                              <div><span>Quadros vendidos</span><strong>{consignmentSummary.totalSold}</strong></div>
                              <div><span>Valor vendido</span><strong>{formatCurrency(consignmentSummary.totalSales)}</strong></div>
                              <div><span>Valor recebido</span><strong>{formatCurrency(consignmentSummary.totalReceived)}</strong></div>
                              <div><span>Valor pendente</span><strong>{formatCurrency(consignmentSummary.outstanding)}</strong></div>
                            </div>
                            {consignmentSummary.outstanding > 0.009 && (
                              <>
                                <div className="sales-form-grid" style={{ marginTop: 12 }}>
                                  <div className="sales-form-field">
                                    <label>Valor recebido agora (R$)</label>
                                    <input type="number" min="0.01" max={consignmentSummary.outstanding} step="0.01" placeholder="Pode ser parcial" value={consignmentPaymentAmount} onChange={e => setConsignmentPaymentAmount(e.target.value)} />
                                  </div>
                                  <div className="sales-form-field">
                                    <label>Forma de pagamento</label>
                                    <select value={consignmentPaymentMethod} onChange={e => setConsignmentPaymentMethod(e.target.value)}>
                                      {PAYMENT_METHODS.map(method => <option key={method.value} value={method.value}>{method.label}</option>)}
                                    </select>
                                  </div>
                                </div>
                                <button type="button" className="sales-primary-button" style={{ marginTop: 10 }} disabled={savingConsignment} onClick={handleRegisterConsignmentPayment}>
                                  {savingConsignment ? 'Salvando...' : 'Registrar pagamento'}
                                </button>
                              </>
                            )}
                          </div>
                          {consignmentOrders.length > 0 && (
                            <details className="sales-consignment-details">
                              <summary>Ver entregas e movimentações ({consignmentOrders.length})</summary>
                              <div className="sales-consignment-details-content">
                          {consignmentOrders.map(order => {
                            const orderItems = order.consignment_items || [];
                            const remainingTotal = orderItems.reduce((sum, item) => sum + Number(item.quantity_delivered || 0) - Number(item.quantity_sold || 0) - Number(item.quantity_returned || 0), 0);
                            const orderTotal = orderItems.reduce((sum, item) => sum + (Number(item.quantity_delivered || 0) * Number(item.unit_price_snapshot || 0)), 0);
                            const soldTotal = orderItems.reduce((sum, item) => sum + (Number(item.quantity_sold || 0) * Number(item.unit_price_snapshot || 0)), 0);
                            return (
                              <div key={order.id} className="sales-pdv-product" style={{ display: 'block', marginTop: 12, padding: 14 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                                  <strong>Entrega de {formatDate(order.shipment_date)}</strong>
                                  <span className="sales-status-pill">{order.status === 'open' ? `${remainingTotal} quadro(s) com a loja` : order.status === 'closed' ? 'Encerrada' : order.status === 'cancelled' ? 'Cancelada' : 'Rascunho'}</span>
                                </div>
                                <small>Valor enviado: {formatCurrency(orderTotal)} · Vendido: {formatCurrency(soldTotal)}</small>
                                <div style={{ marginTop: 12, display: 'grid', gap: 10 }}>
                                  {orderItems.map(item => {
                                    const available = Number(item.quantity_delivered || 0) - Number(item.quantity_sold || 0) - Number(item.quantity_returned || 0);
                                    return (
                                      <div key={item.id} style={{ borderTop: '1px solid var(--sales-border)', paddingTop: 10 }}>
                                        <strong>{item.product_name_snapshot}</strong>
                                        <small style={{ display: 'block' }}>{item.variant_description_snapshot || 'Variação'} · Entregues: {item.quantity_delivered} · Vendidos: {item.quantity_sold} · Devolvidos: {item.quantity_returned} · Disponíveis com a loja: {available} · Preço combinado: {formatCurrency(item.unit_price_snapshot)}</small>
                                        {(item.sales_history?.length > 0 || item.returns_history?.length > 0) && (
                                          <div style={{ marginTop: 6, paddingLeft: 10, borderLeft: '2px solid var(--sales-border)' }}>
                                            {item.sales_history?.map(entry => (
                                              <small key={`sale-${entry.id}`} style={{ display: 'block' }}>Venda: {entry.quantity_sold} un. · {formatDate(entry.sale_date)}</small>
                                            ))}
                                            {item.returns_history?.map(entry => (
                                              <small key={`return-${entry.id}`} style={{ display: 'block' }}>Devolução: {entry.quantity_returned} un. · {formatDate(entry.return_date)}</small>
                                            ))}
                                          </div>
                                        )}
                                        {available > 0 && order.status === 'open' && (
                                          <div className="sales-form-grid" style={{ marginTop: 8 }}>
                                            <div className="sales-form-field">
                                              <label>Vendidos</label>
                                              <input type="number" min="0" max={available} step="1" value={consignmentAdjustments[item.id]?.sold || ''} onChange={e => setConsignmentAdjustments(current => ({ ...current, [item.id]: { ...(current[item.id] || {}), sold: e.target.value } }))} />
                                            </div>
                                            <div className="sales-form-field">
                                              <label>Devolvidos</label>
                                              <input type="number" min="0" max={available} step="1" value={consignmentAdjustments[item.id]?.returned || ''} onChange={e => setConsignmentAdjustments(current => ({ ...current, [item.id]: { ...(current[item.id] || {}), returned: e.target.value } }))} />
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                                {remainingTotal > 0 && order.status === 'open' && (
                                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                                    <button type="button" className="sales-primary-button" disabled={savingConsignment} onClick={() => handleConsignmentAdjustment(order, 'sold')}>
                                      {savingConsignment ? 'Salvando...' : 'Dar baixa nos vendidos'}
                                    </button>
                                    <button type="button" className="sales-primary-button" disabled={savingConsignment} onClick={() => handleConsignmentAdjustment(order, 'returned')}>
                                      Registrar devoluções
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                              </div>
                            </details>
                          )}
                          {consignmentPaymentHistory.length > 0 && (
                            <details className="sales-consignment-details">
                              <summary>Histórico de pagamentos ({consignmentPaymentHistory.length})</summary>
                              <div className="sales-consignment-details-content">
                                {consignmentPaymentHistory.map(payment => (
                                  <div key={payment.id} className="sales-pdv-product" style={{ marginTop: 8, padding: 10 }}>
                                    <strong>{formatCurrency(payment.amount)}</strong>
                                    <small style={{ display: 'block' }}>{formatDate(payment.payment_date)} · {PAYMENT_METHODS.find(method => method.value === payment.payment_method)?.label || payment.payment_method}{payment.notes ? ` · ${payment.notes}` : ''}</small>
                                  </div>
                                ))}
                              </div>
                            </details>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {saleError && (
                  <div className="sales-pdv-alert error">
                    <AlertTriangle size={19} />
                    {saleError}
                  </div>
                )}

                {saleMessage && (
                  <div className="sales-pdv-alert success">
                    <CheckCircle2 size={19} />
                    {saleMessage}
                  </div>
                )}

                {lastSale && (
                  <div className="sales-pdv-last-sale">
                    <strong>Venda nº {lastSale.number}</strong>
                    <span>Total: {formatCurrency(lastSale.total)}</span>
                    {lastSale.change > 0 && (
                      <span>Troco: {formatCurrency(lastSale.change)}</span>
                    )}
                    {lastSale.negativeItems.length > 0 && (
                      <div>
                        <strong><AlertTriangle size={17} /> Conferir estoque negativo</strong>
                        {lastSale.negativeItems.map(item => (
                          <p key={item.id}>
                            {item.name} ({item.sku}): estoque atual {item.newStock}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="sales-pdv-scanner">
                  <div className="sales-camera-actions">
                    {!cameraOpen ? (
                      <button
                        type="button"
                        className="sales-camera-icon-button"
                        onClick={startCamera}
                        disabled={loadingProducts || products.length === 0}
                        aria-label="Ler código de barras pela câmera"
                        title="Ler código de barras pela câmera"
                      >
                        <Barcode size={21} />
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="sales-camera-icon-button"
                        onClick={stopCamera}
                        aria-label="Fechar câmera"
                        title="Fechar câmera"
                      >
                        <CameraOff size={20} />
                      </button>
                    )}
                  </div>

                  {cameraError && (
                    <div className="sales-pdv-alert error">
                      <AlertTriangle size={18} />
                      {cameraError}
                    </div>
                  )}

               {cameraOpen && (
  <div
    style={{
      position: 'fixed',
      inset: 0,
      zIndex: 99999,
      background: 'rgba(5, 3, 10, 0.94)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '16px',
      overflowY: 'auto'
    }}
  >
    <div
      style={{
        width: '100%',
        maxWidth: '520px',
        background: '#1A1424',
        border: '1px solid #49365F',
        borderRadius: '18px',
        padding: '18px',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
        boxShadow: '0 15px 60px rgba(0,0,0,0.6)'
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px'
        }}
      >
        <div>
          <strong style={{ color: '#F4EAFF', fontSize: '17px' }}>
            Leitura de código de barras
          </strong>
          <p style={{ color: '#B5A5C8', fontSize: '13px', margin: '5px 0 0' }}>
            Posicione o código dentro da imagem.
          </p>
        </div>

        <button
          type="button"
          onClick={() => stopCamera()}
          aria-label="Fechar câmera"
          style={{
            background: '#352747',
            border: '1px solid #49365F',
            borderRadius: '10px',
            color: '#F4EAFF',
            padding: '10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <X size={21} />
        </button>
      </div>

      <div
        style={{
          width: '100%',
          background: '#050505',
          borderRadius: '12px',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '220px'
        }}
      >
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          style={{
            display: 'block',
            width: '100%',
            maxHeight: '55vh',
            objectFit: 'contain',
            background: '#050505'
          }}
        />
      </div>

      <div
        style={{
          background: '#110D19',
          border: '1px solid #352747',
          borderRadius: '10px',
          padding: '12px',
          color: '#B5A5C8',
          fontSize: '13px',
          textAlign: 'center'
        }}
      >
        {cameraLoading
          ? 'Iniciando câmera...'
          : cameraStatus}
      </div>

      <button
        type="button"
        className="sales-primary-button"
        onClick={() => stopCamera()}
        style={{
          width: '100%',
          justifyContent: 'center',
          minHeight: '46px'
        }}
      >
        <CameraOff size={18} />
        Encerrar leitura
      </button>
    </div>
  </div>
)}

                  <div className="sales-pdv-products">
                    <form onSubmit={handleBarcodeSubmit}>
                      <label htmlFor="productSearch">
                        <Search size={18} /> Buscar produto ou ler código de barras
                      </label>
                      <input
                        ref={barcodeRef}
                        id="productSearch"
                        aria-label="Buscar produto ou ler código de barras"
                        value={productSearch}
                        onChange={e => {
                          setProductSearch(e.target.value);
                          setBarcodeInput(e.target.value);
                        }}
                        placeholder="Nome, código, SKU ou passe o leitor..."
                        autoComplete="off"
                      />
                    </form>

                    {productError && <p className="sales-error">{productError}</p>}

                    {searchTerm && loadingProducts && (
                      <p className="sales-pdv-search-hint">Buscando produtos...</p>
                    )}

                    {searchTerm && !loadingProducts && filteredProducts.length === 0 && (
                      <p className="sales-pdv-search-hint">Nenhum produto encontrado para essa pesquisa.</p>
                    )}

                    {searchTerm && !loadingProducts && filteredProducts.length > 0 && (
                      <div className="sales-pdv-product-list" role="listbox" aria-label="Sugestões de produtos">
                        {filteredProducts.map(product => (
                          <div className="sales-pdv-product sales-pdv-product-suggestion" key={product.id}>
                            <button
                              type="button"
                              className="sales-pdv-product-select"
                              onClick={() => addToCart(product)}
                              disabled={Number(product[currentPriceField] || 0) <= 0}
                              title={Number(product[currentPriceField] || 0) <= 0 ? `Cadastre um preço de ${currentPriceLabel.toLowerCase()} para vender` : 'Selecionar produto'}
                            >
                              <span className="sales-pdv-product-thumb-wrap">
                                {product.image_url ? (
                                  <img
                                    className="sales-pdv-product-thumb"
                                    src={product.image_url}
                                    alt=""
                                    loading="lazy"
                                    onError={event => { event.currentTarget.style.visibility = 'hidden'; }}
                                  />
                                ) : (
                                  <span className="sales-pdv-product-thumb-placeholder" aria-hidden="true">📦</span>
                                )}
                              </span>
                              <span className="sales-pdv-product-info">
                                <strong>{product.products?.name || 'Produto'}</strong>
                                <span className="sales-pdv-product-variation">Acabamento: {product.finish || 'Não informado'}{product.size ? ` · ${product.size}` : ''}{product.style ? ` · ${product.style}` : ''}</span>
                                <span>Código: {product.sku || 'Não informado'}</span>
                                <small>{product.products?.stock_control_enabled === false ? 'Produção sob encomenda' : `Estoque: ${Number(product.stock_quantity || 0)}`}</small>
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => addToCart(product)}
                              disabled={Number(product[currentPriceField] || 0) <= 0}
                              aria-label={`Adicionar ${product.products?.name || 'produto'} ao carrinho`}
                              title="Adicionar ao carrinho"
                            >
                              <Plus size={18} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="sales-pdv-cart">
                  <h3><ShoppingCart size={20} /> Carrinho</h3>
                  {mode === 'wholesale' && (
                    <p className="sales-payment-help">
                      Pedido mínimo: 15 quadros · No carrinho: {wholesaleCartQuantity}
                    </p>
                  )}

                  {cart.length === 0 && (
                    <p className="sales-pdv-empty">
                      Nenhum produto adicionado. Use o leitor ou a busca manual.
                    </p>
                  )}

                  {cart.map(item => (
                    <div className="sales-pdv-cart-item" key={item.id}>
                      <div className="sales-pdv-cart-info">
                        <strong>{item.products?.name || 'Produto'}</strong>
                        <span>{getVariantDescription(item)}</span>
                        <small>{formatCurrency(item.unit_price)} cada</small>
                      </div>

                      <div className="sales-pdv-quantity">
                        <button type="button" onClick={() => changeQuantity(item.id, -1)}>
                          <Minus size={15} />
                        </button>
                        <strong>{item.quantity}</strong>
                        <button type="button" onClick={() => changeQuantity(item.id, 1)}>
                          <Plus size={15} />
                        </button>
                      </div>

                      <strong>{formatCurrency(item.unit_price * item.quantity)}</strong>

                      <button
                        type="button"
                        className="sales-pdv-remove"
                        onClick={() => removeFromCart(item.id)}
                        title="Remover produto"
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  ))}

                  <div className="sales-pdv-totals">
                    <div><span>Subtotal</span><strong>{formatCurrency(subtotal)}</strong></div>

                    <div className="sales-pdv-discount">
                      <label htmlFor="discount">Desconto (R$)</label>
                      <input
                        id="discount"
                        type="number"
                        min="0"
                        step="0.01"
                        max={subtotal}
                        value={discount}
                        onChange={e => setDiscount(e.target.value)}
                      />
                    </div>

                    {discountValue > 0 && (
                      <div className="sales-pdv-discount">
                        <label htmlFor="discountReason">Motivo do desconto *</label>
                        <input
                          id="discountReason"
                          value={discountReason}
                          onChange={e => setDiscountReason(e.target.value)}
                          placeholder="Ex.: promoção, negociação..."
                        />
                      </div>
                    )}

                    <div className="sales-pdv-grand-total">
                      <span>Total</span>
                      <strong>{formatCurrency(total)}</strong>
                    </div>
                  </div>
                  {!checkoutOpen && (mode !== 'wholesale' || wholesaleOperation === 'sale') && (
                    <button type="button" className="sales-pdv-finish" onClick={() => { setCheckoutOpen(true); setSaleError(''); }} disabled={cart.length === 0 || (mode === 'wholesale' && wholesaleCartQuantity < 15) || (mode === 'wholesale' && !selectedWholesalePartner)}>
                      <Wallet size={19} /> Cobrar · {formatCurrency(total)}
                    </button>
                  )}
                </div>

                {mode === 'wholesale' && wholesaleOperation === 'consignment' && (
                  <div className="sales-pdv-payments">
                    <p className="sales-payment-help">Confira os produtos e as quantidades selecionadas. Ao registrar a entrega, o estoque disponível será reduzido e os itens ficarão congelados no saldo consignado da loja.</p>
                    <button type="button" className="sales-pdv-finish" onClick={handleCreateConsignment} disabled={savingConsignment || !selectedWholesalePartner || cart.length === 0}>
                      {savingConsignment ? <><RefreshCw size={19} /> Registrando consignação...</> : <><Package size={19} /> Registrar entrega consignada · {wholesaleCartQuantity} quadro(s)</>}
                    </button>
                  </div>
                )}

                {checkoutOpen && (mode !== 'wholesale' || wholesaleOperation === 'sale') && (
                <div className="sales-pdv-payments sales-checkout-screen">
                  <button type="button" className="sales-back-button" onClick={() => { setCheckoutOpen(false); setSaleError(''); }}><ArrowLeft size={17} /> Voltar aos produtos</button>
                  <div className="sales-checkout-summary">
                    <div><span>Subtotal</span><strong>{formatCurrency(subtotal)}</strong></div>
                    <div><span>Desconto</span><strong>{formatCurrency(discountValue)}</strong></div>
                    <div className="sales-checkout-total"><span>Total a cobrar</span><strong>{formatCurrency(total)}</strong></div>
                  </div>
                  {mode === 'standard' && (
                    <div className="sales-checkout-customer">
                      <div className="sales-pdv-section-heading"><h3><Store size={20} /> Cliente</h3></div>
                      <label htmlFor="saleCustomer">Cliente cadastrado (opcional)</label>
                      <select id="saleCustomer" value={selectedSaleCustomer?.id || ''} onChange={event => setSelectedSaleCustomer(saleCustomers.find(customer => customer.id === event.target.value) || null)}>
                        <option value="">Venda sem cliente vinculado</option>
                        {saleCustomers.map(customer => <option key={customer.id} value={customer.id}>{customer.name}{customer.document ? ` · ${customer.document}` : ''}</option>)}
                      </select>
                      {!saleCustomerFormOpen ? (
                        <button type="button" className="sales-checkout-new-customer" onClick={() => { setSaleCustomerFormOpen(true); setSaleCustomerFormError(''); }}><Plus size={17} /> Cadastrar novo cliente</button>
                      ) : (
                        <form className="sales-checkout-customer-form" onSubmit={handleCreateSaleCustomer}>
                          <h4>Novo cliente</h4>
                          <label>Nome *</label><input value={saleCustomerForm.name} onChange={e => setSaleCustomerForm(current => ({ ...current, name: e.target.value }))} placeholder="Nome completo" required />
                          <label>Contato / telefone / WhatsApp *</label><input value={saleCustomerForm.contact} onChange={e => setSaleCustomerForm(current => ({ ...current, contact: e.target.value }))} placeholder="(00) 00000-0000" required />
                          <label>CPF *</label><input value={saleCustomerForm.document} onChange={e => setSaleCustomerForm(current => ({ ...current, document: e.target.value }))} placeholder="000.000.000-00" required />
                          <label>E-mail (opcional)</label><input type="email" value={saleCustomerForm.email} onChange={e => setSaleCustomerForm(current => ({ ...current, email: e.target.value }))} placeholder="cliente@email.com" />
                          <label>Endereço (opcional)</label><input value={saleCustomerForm.address} onChange={e => setSaleCustomerForm(current => ({ ...current, address: e.target.value }))} placeholder="Rua, número, bairro e cidade" />
                          {saleCustomerFormError && <p className="sales-error">{saleCustomerFormError}</p>}
                          <div className="sales-checkout-customer-actions">
                            <button type="button" onClick={() => { setSaleCustomerFormOpen(false); setSaleCustomerFormError(''); }}>Cancelar</button>
                            <button type="submit" disabled={savingSaleCustomer}>{savingSaleCustomer ? 'Salvando...' : 'Salvar e vincular cliente'}</button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}
                  <div className="sales-pdv-section-heading">
                    <h3><Wallet size={20} /> Formas de pagamento</h3>
                    <button
                      type="button"
                      onClick={addPayment}
                      disabled={remaining <= 0.009}
                    >
                      <Plus size={16} /> Adicionar forma
                    </button>
                  </div>

                  <p className="sales-payment-help">
                    Informe quanto recebeu em cada forma de pagamento. O sistema calcula o troco automaticamente para dinheiro.
                  </p>

                  {paymentFeeSettingsError && <p className="sales-error">{paymentFeeSettingsError}</p>}

                  {payments.map(payment => (
                    <div className="sales-pdv-payment-row" key={payment.id}>
                      <select
                        value={payment.method}
                        onChange={e => updatePayment(payment.id, 'method', e.target.value)}
                      >
                        {PAYMENT_METHODS.map(method => (
                          <option key={method.value} value={method.value}>
                            {method.label}
                          </option>
                        ))}
                        <option value="payment_link">Link de pagamento</option>
                      </select>

                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        placeholder="Valor recebido (R$)"
                        value={payment.amount}
                        onChange={e => updatePayment(payment.id, 'amount', e.target.value)}
                      />
                      {['debit_card', 'credit_card', 'payment_link'].includes(payment.method) && (
                        <small style={{ gridColumn: '1 / -1', display: 'block' }}>
                          {loadingPaymentFees
                            ? 'Carregando taxa...'
                            : getPaymentFee(payment)
                              ? `Taxa: ${Number(getPaymentFee(payment).fee_rate).toFixed(2).replace('.', ',')}% · Desconto estimado: ${formatCurrency((Math.max(0, parseMoney(payment.amount)) * Number(getPaymentFee(payment).fee_rate) / 100))}`
                              : 'Taxa não cadastrada para esta combinação.'}
                        </small>
                      )}

                      {payments.length > 1 && (
                        <button
                          type="button"
                          className="sales-pdv-remove"
                          onClick={() => removePayment(payment.id)}
                          title="Remover pagamento"
                        >
                          <Trash2 size={17} />
                        </button>
                      )}
                    </div>
                  ))}

                  {paymentCalculation.invalidPayment && (
                    <div className="sales-pdv-alert error">
                      <AlertTriangle size={18} />
                      {paymentCalculation.invalidPayment}
                    </div>
                  )}

                  <div className="sales-pdv-payment-summary">
                    <div>
                      <span>Total da venda</span>
                      <strong>{formatCurrency(total)}</strong>
                    </div>
                    <div>
                      <span>Total aplicado</span>
                      <strong>{formatCurrency(totalPaid)}</strong>
                    </div>
                    <div>
                      <span>Falta pagar</span>
                      <strong>{formatCurrency(remaining)}</strong>
                    </div>
                    {changeDue > 0 && (
                      <div>
                        <span>Troco</span>
                        <strong>{formatCurrency(changeDue)}</strong>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    className="sales-pdv-finish"
                    onClick={handleCompleteSale}
                    disabled={
                      savingSale ||
                      cart.length === 0 ||
                      (mode === 'wholesale' && wholesaleOperation === 'sale' && (!selectedWholesalePartner || wholesaleCartQuantity < 15)) ||
                      remaining > 0.009 ||
                      Boolean(paymentCalculation.invalidPayment) ||
                      payments.some(payment => parseMoney(payment.amount) <= 0)
                    }
                  >
                    {savingSale ? (
                      <><RefreshCw size={19} /> Finalizando venda...</>
                    ) : (
                      <><Check size={19} /> Confirmar venda · {formatCurrency(total)}</>
                    )}
                  </button>
                </div>
                )}
              </div>
            )}
          </div>
        )}

      </section>}
    </div>
  );
}
