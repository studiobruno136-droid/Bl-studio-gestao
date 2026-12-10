
    
  
import React, { useEffect, useMemo, useState } from 'react';
import { Building2, Check, Clock3, Edit3, Filter, Plus, RefreshCw, Search, UserRound, Users, XCircle } from 'lucide-react';
import { supabase } from './supabase';

const EMPTY_FORM = {
  name: '', customer_type: 'individual', document: '', phone: '', whatsapp: '', email: '',
  postal_code: '', address: '', number: '', complement: '', neighborhood: '', city: '', state: '',
  notes: '', wholesale_status: 'approved'
};

const STATUS_LABELS = {
  pending: 'Aguardando aprovação',
  approved: 'Aprovado',
  blocked: 'Bloqueado'
};

function StatusPill({ status }) {
  const cls = status === 'approved' ? 'ok' : status === 'blocked' ? 'low' : 'pending';
  const tone = status === 'approved'
    ? { background: '#203b31', color: '#8cdbb4' }
    : status === 'blocked'
      ? { background: '#4a292f', color: '#f0a6ad' }
      : { background: '#4a3423', color: '#f0bf82' };
  return <span className={`status-pill ${cls}`} style={tone}>{STATUS_LABELS[status] || 'Aguardando aprovação'}</span>;
}

export default function Customers({ notify = () => {} }) {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('customers')
      .select('id, name, customer_type, document, phone, whatsapp, email, postal_code, address, number, complement, neighborhood, city, state, notes, wholesale_status, created_at, updated_at')
      .order('name', { ascending: true });

    if (error) {
      notify('Não foi possível carregar os clientes: ' + error.message);
      setCustomers([]);
    } else {
      setCustomers(data || []);
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR');
    return customers.filter(customer => {
      const matchesSearch = !term || [
        customer.name, customer.document, customer.phone, customer.whatsapp,
        customer.email, customer.city, customer.state
      ].some(value => String(value || '').toLocaleLowerCase('pt-BR').includes(term));
      const matchesType = typeFilter === 'all' || customer.customer_type === typeFilter;
      const matchesStatus = statusFilter === 'all' || (customer.customer_type === 'business' && (customer.wholesale_status || 'approved') === statusFilter);
      return matchesSearch && matchesType && matchesStatus;
    });
  }, [customers, search, typeFilter, statusFilter]);

  const individuals = customers.filter(item => item.customer_type === 'individual').length;
  const businesses = customers.filter(item => item.customer_type === 'business').length;
  const pending = customers.filter(item => item.customer_type === 'business' && (item.wholesale_status || 'approved') === 'pending').length;

  const updateField = (field, value) => setForm(current => ({ ...current, [field]: value }));

  const openNew = (type = 'individual') => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, customer_type: type });
    setShowForm(true);
  };

  const openEdit = customer => {
    setEditing(customer);
    setForm({ ...EMPTY_FORM, ...customer, wholesale_status: customer.wholesale_status || 'approved' });
    setShowForm(true);
  };

  const save = async event => {
    event.preventDefault();
    const name = form.name.trim();
    if (!name) return notify(form.customer_type === 'business' ? 'Informe o nome da loja.' : 'Informe o nome do cliente.');
    if (form.customer_type === 'business' && !form.wholesale_status) return notify('Selecione a situação do lojista.');

    const payload = {
      name,
      customer_type: form.customer_type,
      document: form.document.trim() || null,

