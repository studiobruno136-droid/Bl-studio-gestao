
    
  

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

