
    
  

import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Sales from './Sales';
import Consignment from './Consignment';
import {
  Activity, ArrowDownToLine, ArrowLeftRight, Boxes, BriefcaseBusiness, ChartNoAxesCombined,
  Check, ChevronDown, CircleDollarSign, ClipboardList, Cloud, Factory, FileText, LayoutDashboard,
  LogOut, Menu, Package, Plus, Search, Settings as SettingsIcon, ShoppingBag, ShoppingCart,
  Sparkles, Truck, Users, Wallet, X, AlertTriangle, RefreshCw, PackagePlus, ScanBarcode, Tags
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from './supabase';
import Products from './Productos';
import Stock from './Stock';
import Recipes from './Recipes';
import Production from './Production';
import Purchases from './Purchases';
import Customers from './Customers';
import Suppliers from './Suppliers';
import Settings from './Settings';
import './style.css';

const money = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });

function App() {
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [page, setPage] = useState('sales');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [installPrompt, setInstallPrompt] = useState(null);

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  useEffect(() => {
    if (!toast) return;

    const id = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(id);
  }, [toast]);

  const notify = (message) => setToast(message);

  const signIn = async (e) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError('');

    const { error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) setAuthError(error.message);
    setAuthBusy(false);
  };

  const signUp = async () => {
    if (!email || !password) {
      setAuthError('Informe e-mail e senha.');
      return;
    }

    setAuthBusy(true);
    setAuthError('');

    const { error } = await supabase.auth.signUp({ email, password });

    setAuthError(error ? error.message : 'Cadastro solicitado. Confira seu e-mail para confirmar a conta.');
    setAuthBusy(false);


import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Sales from './Sales';
import {
  Activity, ArrowDownToLine, ArrowLeftRight, Boxes, BriefcaseBusiness, ChartNoAxesCombined,
  Check, ChevronDown, CircleDollarSign, ClipboardList, Cloud, Factory, FileText, LayoutDashboard,
  LogOut, Menu, Package, Plus, Search, Settings as SettingsIcon, ShoppingBag, ShoppingCart,
  Sparkles, Truck, Users, Wallet, X, AlertTriangle, RefreshCw, PackagePlus, ScanBarcode, Tags
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from './supabase';
import Products from './Productos';
import Stock from './Stock';
import Recipes from './Recipes';
import Production from './Production';
import Purchases from './Purchases';
import Customers from './Customers';
import Suppliers from './Suppliers';
import Settings from './Settings';
import './style.css';

const money = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });

function App() {
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [page, setPage] = useState('sales');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [installPrompt, setInstallPrompt] = useState(null);

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  useEffect(() => {
    if (!toast) return;

    const id = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(id);
  }, [toast]);

  const notify = (message) => setToast(message);

  const signIn = async (e) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError('');

    const { error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) setAuthError(error.message);
    setAuthBusy(false);
  };

  const signUp = async () => {
    if (!email || !password) {
      setAuthError('Informe e-mail e senha.');
      return;
    }

    setAuthBusy(true);
    setAuthError('');

    const { error } = await supabase.auth.signUp({ email, password });

    setAuthError(error ? error.message : 'Cadastro solicitado. Confira seu e-mail para confirmar a conta.');
    setAuthBusy(false);
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setPage('dashboard');
  };

  const install = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  if (!isSupabaseConfigured) return <SetupScreen />;

  if (!authReady) {
    return (
      <div className="loading-screen">
        <div className="brand-mark">B&L</div>
        <p>Preparando seu espaço...</p>
      </div>
    );
  }

  if (!session) {
    return (
      <LoginScreen
        email={email}
        setEmail={setEmail}
        password={password}
        setPassword={setPassword}
        signIn={signIn}
        signUp={signUp}
        busy={authBusy}
        error={authError}
      />
    );
  }

  const nav = [
    {
      label: 'Visão geral',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }
      ]
    },
    {
      label: 'Operação',
      items: [
        { id: 'products', label: 'Produtos', icon: Package },
        { id: 'stock', label: 'Estoque', icon: Boxes },
        { id: 'materials', label: 'Matérias-primas', icon: PackagePlus },
        { id: 'production', label: 'Produção', icon: Factory },
        { id: 'recipes', label: 'ITP', icon: ClipboardList },
        { id: 'purchases', label: 'Compras', icon: ShoppingCart },
        { id: 'attributes', label: 'Atributos', icon: Tags }
      ]
    },
    {
      label: 'Comercial',
      items: [
        { id: 'sales', label: 'Vendas', icon: ShoppingBag },
        { id: 'customers', label: 'Clientes', icon: Users },
        { id: 'suppliers', label: 'Fornecedores', icon: Truck },
        { id: 'consignment', label: 'Consignação', icon: BriefcaseBusiness }
      ]
    },
    {
      label: 'Gestão',
      items: [
        { id: 'finance', label: 'Financeiro', icon: Wallet },
        { id: 'reports', label: 'Relatórios', icon: ChartNoAxesCombined },
        { id: 'settings', label: 'Configurações', icon: SettingsIcon }
      ]
    }
  ];

  const current = nav.flatMap(g => g.items).find(i => i.id === page);

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">B&L</div>
          <div>
            <strong>B&L Studio</strong>
            <span>GESTÃO DA LOJA</span>
          </div>
          <button className="mobile-close" onClick={() => setSidebarOpen(false)}>
            <X size={18} />
          </button>
        </div>

        <div className="side-scroll">
          {nav.map(group => (
            <div className="nav-group" key={group.label}>
              <div className="nav-label">{group.label}</div>

              {group.items.map(item => (
                <button
                  key={item.id}
                  className={`nav-item ${page === item.id ? 'active' : ''}`}
                  onClick={() => {
                    setPage(item.id);
                    setSidebarOpen(false);
                  }}
                >
                  <item.icon size={18} />
                  <span>{item.label}</span>
                  {item.id === 'materials' && <span className="new-dot" />}
                </button>
              ))}
            </div>
          ))}
        </div>

        <div className="sidebar-bottom">
          <div className="cloud-status">
            <span className="status-dot" />
            <div>
              <b>Conectado à nuvem</b>
              <small>Supabase • sessão ativa</small>
            </div>
            <Cloud size={17} />
          </div>

          <button className="nav-item logout" onClick={signOut}>
            <LogOut size={18} />
            <span>Sair da conta</span>
          </button>
        </div>
      </aside>

      {sidebarOpen && <div className="scrim" onClick={() => setSidebarOpen(false)} />}

      <main className="main-area">
        <header className="topbar">
          <button className="menu-button" onClick={() => setSidebarOpen(true)}>
            <Menu />
          </button>

          <div className="crumb">
            B&L Studio <span>/</span> {current?.label || 'Dashboard'}
          </div>

          <div className="top-actions">
            {installPrompt && (
              <button className="install-button" onClick={install}>
                Instalar aplicativo
              </button>
            )}
            <div className="avatar">
              {(session.user.email || 'B').slice(0, 1).toUpperCase()}
            </div>
          </div>
        </header>

        <div className="page-content">
          {page === 'dashboard' ? (
            <Dashboard setPage={setPage} />
          ) : page === 'materials' ? (
            <Materials notify={notify} />
          ) : page === 'attributes' ? (
            <Attributes notify={notify} />
          ) : page === 'products' ? (
            <Products notify={notify} />
          ) : page === 'stock' ? (
            <Stock notify={notify} />
          ) : page === 'recipes' ? (
            <Recipes notify={notify} />
          ) : page === 'production' ? (
            <Production notify={notify} />
          ) : page === 'purchases' ? (
            <Purchases notify={notify} />
          ) : page === 'customers' ? (
            <Customers notify={notify} />
          ) : page === 'suppliers' ? (
            <Suppliers notify={notify} />
          ) : page === 'sales' ? (
            <Sales notify={notify} />
          ) : page === 'settings' ? (
            <Settings />
          ) : (
            <ModulePage page={page} />
          )}
        </div>
      </main>

      {toast && (
        <div className="toast">
          <Check size={17} />
          {toast}
        </div>
      )}
    </div>
  );
}

function SetupScreen() {
  return (
    <div className="center-screen">
      <div className="login-card">
        <div className="brand-mark big">B&L</div>
        <h1>Vamos conectar sua loja</h1>
        <p>O projeto precisa das credenciais públicas do Supabase para iniciar.</p>

        <div className="setup-note">
          <b>Passo necessário</b>
          <ol>
            <li>Abra o arquivo <code>.env.example</code>.</li>
            <li>Copie para um arquivo chamado <code>.env</code>.</li>
            <li>Confira a URL e cole sua chave publishable do Supabase.</li>
            <li>Reinicie o aplicativo.</li>
          </ol>
        </div>

        <p className="muted">
          Nunca coloque aqui a chave <code>service_role</code> ou qualquer chave secreta.
        </p>
      </div>
    </div>
  );
}

function LoginScreen({ email, setEmail, password, setPassword, signIn, signUp, busy, error }) {
  return (
    <div className="login-layout">
      <div className="login-art">
        <div className="cloud cloud-one" />
        <div className="cloud cloud-two" />

        <div className="login-brand">
          <div className="brand-mark big">B&L</div>
          <div>
            <h1>B&L Studio</h1>
            <p>Seu negócio, organizado em um só lugar.</p>
          </div>
        </div>

        <div className="login-tagline">
          CRIATIVIDADE <span>•</span> ORGANIZAÇÃO <span>•</span> CRESCIMENTO
        </div>
      </div>

      <div className="login-panel">
        <form className="login-form" onSubmit={signIn}>
          <div className="eyebrow">ÁREA ADMINISTRATIVA</div>
          <h2>Bem-vindo de volta</h2>
          <p>Entre para gerenciar sua loja.</p>

          <label>
            E-mail
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="seu@email.com"
              required
            />
          </label>

          <label>
            Senha
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Sua senha"
              required
            />
          </label>

          {error && <div className="auth-error">{error}</div>}

          <button className="primary-button full" disabled={busy}>
            {busy ? 'Aguarde...' : 'Entrar na minha loja'}
          </button>

          <button type="button" className="text-button" onClick={signUp} disabled={busy}>
            Ainda não tenho acesso · Criar conta
          </button>

          <div className="secure-note">
            <Cloud size={15} /> Acesso protegido pelo Supabase
          </div>
        </form>
      </div>
    </div>
  );
}

function Dashboard({ setPage }) {
  const [stats, setStats] = useState({
    products: '—',
    materials: '—',
    production: '—',
    sales: '—'
  });

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;

    (async () => {
      const tables = ['products', 'raw_materials', 'production_orders', 'sales'];

      const results = await Promise.all(
        tables.map(t => supabase.from(t).select('*', { count: 'exact', head: true }))
      );

      if (!live) return;

      const values = results.map(r => r.error ? '—' : String(r.count ?? 0));

      setStats({
        products: values[0],
        materials: values[1],
        production: values[2],
        sales: values[3]
      });

      setLoading(false);
    })();

    return () => {
      live = false;
    };
  }, []);

  const cards = [
    { label: 'Produtos cadastrados', value: stats.products, icon: Package, tint: 'purple', action: 'products' },
    { label: 'Matérias-primas', value: stats.materials, icon: Boxes, tint: 'blue', action: 'materials' },
    { label: 'Ordens de produção', value: stats.production, icon: Factory, tint: 'pink', action: 'production' },
    { label: 'Vendas registradas', value: stats.sales, icon: ShoppingBag, tint: 'gold', action: 'sales' }
  ];

  return (
    <>
      <div className="welcome-row">
        <div>
          <div className="eyebrow">PAINEL DE CONTROLE</div>
          <h1>Visão geral</h1>
          <p>Acompanhe a operação da B&L Studio.</p>
        </div>
        <div className="date-chip">
          <Activity size={16} /> Dados do seu banco
        </div>
      </div>

      <div className="stats-grid">
        {cards.map(c => (
          <button className="stat-card" key={c.label} onClick={() => setPage(c.action)}>
            <div className={`stat-icon ${c.tint}`}>
              <c.icon size={20} />
            </div>
            <div className="stat-label">{c.label}</div>
            <div className="stat-value">{loading ? '…' : c.value}</div>
            <div className="stat-foot">Ver módulo <span>↗</span></div>
          </button>
        ))}
      </div>

      <div className="dashboard-grid">
        <section className="panel quick-panel">
          <div className="panel-heading">
            <div>
              <h3>Acesso rápido</h3>
              <p>Atalhos para as tarefas do dia a dia</p>
            </div>
            <Sparkles size={19} />
          </div>

          <div className="quick-actions">
            <button onClick={() => setPage('materials')}>
              <PackagePlus />
              <span><b>Cadastrar matéria-prima</b><small>Organize seus insumos</small></span>
              <span className="arrow">↗</span>
            </button>

            <button onClick={() => setPage('products')}>
              <Package />
              <span><b>Cadastrar produto</b><small>Monte seu catálogo</small></span>
              <span className="arrow">↗</span>
            </button>

            <button onClick={() => setPage('production')}>
              <Factory />
              <span><b>Registrar produção</b><small>Acompanhe sua fabricação</small></span>
              <span className="arrow">↗</span>
            </button>

            <button onClick={() => setPage('sales')}>
              <ShoppingBag />
              <span><b>Registrar venda</b><small>Movimente seu comercial</small></span>
              <span className="arrow">↗</span>
            </button>
          </div>
        </section>

        <section className="panel cloud-panel">
          <div className="cloud-illustration">
            <Cloud size={48} />
            <Sparkles className="spark spark-a" />
            <Sparkles className="spark spark-b" />
          </div>

          <div className="eyebrow">SINCRONIZAÇÃO</div>
          <h3>Seu espaço na nuvem</h3>
          <p>
            Esta nova versão consulta seu projeto Supabase com a sessão autenticada.
            Os módulos serão habilitados progressivamente, respeitando as tabelas e regras já configuradas.
          </p>

          <div className="connected">
            <span className="status-dot" /> Conexão autenticada
          </div>
        </section>
      </div>

      <div className="footnote">
        <AlertTriangle size={15} />
        Os números mostram contagens das tabelas. Relatórios financeiros e indicadores detalhados
        serão ativados após a integração de cada módulo.
      </div>
    </>
  );
}

function Materials({ notify }) {
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [showMovement, setShowMovement] = useState(null);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    name: '',
    category: 'general',
    unit: 'unit',
    minimum_stock: '0',
    package_quantity: '',
    package_price: '',
    notes: ''
  });

  const [movement, setMovement] = useState({
    movement_type: 'entry',
    quantity: '',
    unit_cost: '',
    description: ''
  });

  const load = async () => {
    setLoading(true);

    const { data, error } = await supabase
      .from('raw_materials')
      .select('*')
      .order('name');

    if (error) notify('Não foi possível carregar matérias-primas: ' + error.message);

    setMaterials(data || []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(
    () => materials.filter(m =>
      `${m.name} ${m.category} ${m.unit}`.toLowerCase().includes(search.toLowerCase())
    ),
    [materials, search]
  );

  const setF = (k, v) => setForm(old => ({ ...old, [k]: v }));

  const saveMaterial = async (e) => {
    e.preventDefault();
    setBusy(true);

    const { data: userData } = await supabase.auth.getUser();

    const payload = {
      user_id: userData.user.id,
      name: form.name.trim(),
      category: form.category,
      unit: form.unit,
      minimum_stock: Number(form.minimum_stock || 0),
      package_quantity: form.package_quantity === '' ? null : Number(form.package_quantity),
      package_price: form.package_price === '' ? null : Number(form.package_price),
      notes: form.notes || null
    };

    const { error } = await supabase.from('raw_materials').insert(payload);

    setBusy(false);

    if (error) {
      notify('Erro ao cadastrar: ' + error.message);
      return;
    }

    setShowForm(false);

    setForm({
      name: '',
      category: 'general',
      unit: 'unit',
      minimum_stock: '0',
      package_quantity: '',
      package_price: '',
      notes: ''
    });

    notify('Matéria-prima cadastrada! O estoque inicial começa em zero.');
    load();
  };

  const saveMovement = async (e) => {
    e.preventDefault();
    setBusy(true);

    const { data: userData } = await supabase.auth.getUser();
    const q = Number(movement.quantity);
    const positiveTypes = ['entry', 'return', 'consumption'];

    if (!Number.isFinite(q) || q === 0 || (positiveTypes.includes(movement.movement_type) && q < 0)) {
      notify('Informe uma quantidade válida.');
      setBusy(false);
      return;
    }

    const payload = {
      user_id: userData.user.id,
      raw_material_id: showMovement.id,
      movement_type: movement.movement_type,
      quantity: q,
      unit_cost: movement.unit_cost === '' ? null : Number(movement.unit_cost),
      description: movement.description || null
    };

    const { error } = await supabase.from('raw_material_movements').insert(payload);

    setBusy(false);

    if (error) {
      notify('Movimentação não realizada: ' + error.message);
      return;
    }

    setShowMovement(null);

    setMovement({
      movement_type: 'entry',
      quantity: '',
      unit_cost: '',
      description: ''
    });

    notify('Movimentação registrada e estoque atualizado.');
    load();
  };

  const lowCount = materials.filter(
    m => Number(m.stock_quantity) <= Number(m.minimum_stock)
  ).length;

  return (
    <>
      <div className="welcome-row">
        <div>
          <div className="eyebrow">CONTROLE DE INSUMOS</div>
          <h1>Matérias-primas</h1>
          <p>Gerencie materiais, custos de embalagem e movimentações.</p>
        </div>

        <button className="primary-button" onClick={() => setShowForm(true)}>
          <Plus size={17} /> Nova matéria-prima
        </button>
      </div>

      <div className="mini-stats">
        <div><span>Materiais cadastrados</span><b>{materials.length}</b></div>
        <div>
          <span>Estoque baixo / zerado</span>
          <b className={lowCount ? 'warning-text' : ''}>{lowCount}</b>
        </div>
        <div>
          <span>Valor unitário calculável</span>
          <b>{materials.filter(m => m.package_price != null && m.package_quantity > 0).length}</b>
        </div>
      </div>

      <div className="panel table-panel">
        <div className="table-toolbar">
          <div>
            <h3>Lista de materiais</h3>
            <p>O saldo é atualizado pelas movimentações registradas.</p>
          </div>

          <div className="search-box">
            <Search size={16} />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar material..."
            />
            <button onClick={load} title="Atualizar">
              <RefreshCw size={15} />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="empty-state">Carregando matérias-primas...</div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon"><Boxes size={26} /></div>
            <b>{search ? 'Nenhum material encontrado' : 'Nenhuma matéria-prima cadastrada'}</b>
            <p>
              {search
                ? 'Tente outro termo.'
                : 'Cadastre o primeiro material para começar os testes de estoque.'}
            </p>
            {!search && (
              <button className="primary-button" onClick={() => setShowForm(true)}>
                <Plus size={16} /> Cadastrar primeiro material
              </button>
            )}
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Material</th>
                  <th>Categoria</th>
                  <th>Saldo</th>
                  <th>Estoque mínimo</th>
                  <th>Custo unitário</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>

              <tbody>
                {filtered.map(m => {
                  const low = Number(m.stock_quantity) <= Number(m.minimum_stock);
                  const cost = m.package_price != null && m.package_quantity > 0
                    ? Number(m.package_price) / Number(m.package_quantity)
                    : null;

                  return (
                    <tr key={m.id}>
                      <td>
                        <b>{m.name}</b>
                        <small>{m.unit === 'unit' ? 'Unidade' : m.unit}</small>
                      </td>
                      <td>{m.category}</td>
                      <td className="numeric">{num(m.stock_quantity)} {m.unit}</td>
                      <td className="numeric">{num(m.minimum_stock)} {m.unit}</td>
                      <td className="numeric">{cost === null ? '—' : money(cost)}</td>
                      <td>
                        <span className={`status-pill ${low ? 'low' : 'ok'}`}>
                          {low ? 'Estoque baixo' : 'Disponível'}
                        </span>
                      </td>
                      <td>
                        <button className="small-action" onClick={() => setShowMovement(m)}>
                          <ArrowLeftRight size={15} /> Movimentar
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showForm && (
        <Modal title="Cadastrar matéria-prima" close={() => setShowForm(false)}>
          <form onSubmit={saveMaterial} className="modal-form">
            <div className="field-grid">
              <label className="span-2">
                Nome do material
                <input
                  required
                  value={form.name}
                  onChange={e => setF('name', e.target.value)}
                  placeholder="Ex.: MDF A4, papel fotográfico"
                />
              </label>

              <label>
                Categoria
                <select value={form.category} onChange={e => setF('category', e.target.value)}>
                  <option value="general">Geral</option>
                  <option value="paper">Papel</option>
                  <option value="vinyl">Vinil</option>
                  <option value="wood">MDF / Madeira</option>
                  <option value="packaging">Embalagem</option>
                  <option value="other">Outro</option>
                </select>
              </label>

              <label>
                Unidade
                <select value={form.unit} onChange={e => setF('unit', e.target.value)}>
                  <option value="unit">Unidade</option>
                  <option value="sheet">Folha</option>
                  <option value="piece">Peça</option>
                  <option value="meter">Metro</option>
                  <option value="gram">Grama</option>
                  <option value="ml">Mililitro</option>
                </select>
              </label>

              <label>
                Estoque mínimo
                <input
                  type="number"
                  min="0"
                  step="0.001"
                  value={form.minimum_stock}
                  onChange={e => setF('minimum_stock', e.target.value)}
                />
              </label>

              <label>
                Quantidade por pacote
                <input
                  type="number"
                  min="0.001"
                  step="0.001"
                  value={form.package_quantity}
                  onChange={e => setF('package_quantity', e.target.value)}
                  placeholder="Opcional"
                />
              </label>

              <label>
                Preço do pacote (R$)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.package_price}
                  onChange={e => setF('package_price', e.target.value)}
                  placeholder="Opcional"
                />
              </label>

              <label className="span-2">
                Observações
                <textarea
                  value={form.notes}
                  onChange={e => setF('notes', e.target.value)}
                  rows="2"
                />
              </label>
            </div>

            <div className="form-hint">
              O cadastro começa com saldo zero. Para adicionar estoque, registre uma movimentação
              de entrada. Se informar preço e quantidade do pacote, o custo unitário será calculado automaticamente.
            </div>

            <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={() => setShowForm(false)}>
                Cancelar
              </button>
              <button className="primary-button" disabled={busy}>
                {busy ? 'Salvando...' : 'Salvar material'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {showMovement && (
        <Modal title={`Movimentar: ${showMovement.name}`} close={() => setShowMovement(null)}>
          <form onSubmit={saveMovement} className="modal-form">
            <div className="current-stock">
              Saldo atual <b>{num(showMovement.stock_quantity)} {showMovement.unit}</b>
            </div>

            <label>
              Tipo de movimentação
              <select
                value={movement.movement_type}
                onChange={e => setMovement(o => ({ ...o, movement_type: e.target.value }))}
              >
                <option value="entry">Entrada de compra</option>
                <option value="adjustment">Ajuste de estoque (+ ou -)</option>
                <option value="return">Devolução ao estoque</option>
                <option value="consumption">Consumo manual</option>
              </select>
            </label>

            <label>
              Quantidade
              <input
                type="number"
                step="0.001"
                required
                value={movement.quantity}
                onChange={e => setMovement(o => ({ ...o, quantity: e.target.value }))}
                placeholder={movement.movement_type === 'adjustment' ? 'Use negativo para retirar' : 'Quantidade positiva'}
              />
            </label>

            <label>
              Custo unitário (R$)
              <input
                type="number"
                min="0"
                step="0.000001"
                value={movement.unit_cost}
                onChange={e => setMovement(o => ({ ...o, unit_cost: e.target.value }))}
                placeholder="Opcional"
              />
            </label>

            <label>
              Descrição
              <input
                value={movement.description}
                onChange={e => setMovement(o => ({ ...o, description: e.target.value }))}
                placeholder="Ex.: Compra de um pacote"
              />
            </label>

            <div className="form-hint">
              A movimentação é registrada no histórico e o banco atualiza o saldo automaticamente.
              O estoque pode ficar negativo, então acompanhe os saldos para evitar falta de materiais.
            </div>

            <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={() => setShowMovement(null)}>
                Cancelar
              </button>
              <button className="primary-button" disabled={busy}>
                {busy ? 'Registrando...' : 'Registrar movimentação'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

function Attributes({ notify }) {
  const [attributes, setAttributes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [showAttributeForm, setShowAttributeForm] = useState(false);
  const [editingAttribute, setEditingAttribute] = useState(null);
  const [attributeName, setAttributeName] = useState('');
  const [optionNames, setOptionNames] = useState({});
  const [optionBusy, setOptionBusy] = useState(null);

  const load = async () => {
    setLoading(true);

    const { data, error } = await supabase
      .from('attributes')
      .select('id, name, is_active, created_at, attribute_options(id, name, is_active, created_at)')
      .order('name');

    if (error) {
      notify('Não foi possível carregar os atributos: ' + error.message);
      setAttributes([]);
    } else {
      setAttributes((data || []).map(item => ({
        ...item,
        attribute_options: [...(item.attribute_options || [])].sort(
          (a, b) => a.name.localeCompare(b.name, 'pt-BR')
        )
      })));
    }

    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(
    () => attributes.filter(item =>
      item.name.toLowerCase().includes(search.toLowerCase()) ||
      item.attribute_options.some(option => option.name.toLowerCase().includes(search.toLowerCase()))
    ),
    [attributes, search]
  );

  const activeAttributes = attributes.filter(item => item.is_active).length;

  const activeOptions = attributes.reduce(
    (total, item) => total + item.attribute_options.filter(option => option.is_active).length,
    0
  );

  const openNewAttribute = () => {
    setEditingAttribute(null);
    setAttributeName('');
    setShowAttributeForm(true);
  };

  const openEditAttribute = (attribute) => {
    setEditingAttribute(attribute);
    setAttributeName(attribute.name);
    setShowAttributeForm(true);
  };

  const saveAttribute = async (e) => {
    e.preventDefault();

    const name = attributeName.trim();

    if (!name) return notify('Informe o nome do atributo.');

    setBusy(true);

    let result;

    if (editingAttribute) {
      result = await supabase
        .from('attributes')
        .update({ name })
        .eq('id', editingAttribute.id);
    } else {
      result = await supabase.from('attributes').insert({ name });
    }

    setBusy(false);

    if (result.error) {
      notify('Não foi possível salvar o atributo: ' + result.error.message);
      return;
    }

    setShowAttributeForm(false);
    setEditingAttribute(null);
    setAttributeName('');

    notify(editingAttribute ? 'Atributo atualizado!' : 'Atributo cadastrado!');
    load();
  };

  const addOption = async (attribute) => {
    const name = (optionNames[attribute.id] || '').trim();

    if (!name) {
      notify('Digite o nome da opção.');
      return;
    }

    setOptionBusy(attribute.id);

    const { error } = await supabase.from('attribute_options').insert({
      attribute_id: attribute.id,
      name
    });

    setOptionBusy(null);

    if (error) {
      notify('Não foi possível adicionar a opção: ' + error.message);
      return;
    }

    setOptionNames(old => ({ ...old, [attribute.id]: '' }));
    notify('Opção adicionada!');
    load();
  };

  const toggleActive = async (table, item, description) => {
    const nextValue = !item.is_active;
    const action = nextValue ? 'reativar' : 'arquivar';

    if (!window.confirm(`Deseja realmente ${action} ${description}?`)) return;

    const { error } = await supabase
      .from(table)
      .update({ is_active: nextValue })
      .eq('id', item.id);

    if (error) {
      notify('Não foi possível alterar o status: ' + error.message);
      return;
    }

    notify(nextValue ? 'Item reativado!' : 'Item arquivado!');
    load();
  };

  return (
    <>
      <div className="welcome-row">
        <div>
          <div className="eyebrow">CATÁLOGO INTELIGENTE</div>
          <h1>Atributos</h1>
          <p>Cadastre características reutilizáveis para seus produtos e variações.</p>
        </div>

        <button className="primary-button" onClick={openNewAttribute}>
          <Plus size={17} /> Novo atributo
        </button>
      </div>

      <div className="mini-stats">
        <div><span>Atributos ativos</span><b>{activeAttributes}</b></div>
        <div><span>Opções cadastradas e ativas</span><b>{activeOptions}</b></div>
        <div><span>Total de atributos</span><b>{attributes.length}</b></div>
      </div>

      <div className="panel table-panel">
        <div className="table-toolbar">
          <div>
            <h3>Biblioteca de atributos</h3>
            <p>As opções ficam disponíveis para reutilização nos produtos.</p>
          </div>

          <div className="search-box">
            <Search size={16} />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar atributo ou opção..."
            />
            <button onClick={load} title="Atualizar">
              <RefreshCw size={15} />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="empty-state">Carregando atributos...</div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon"><Tags size={26} /></div>
            <b>{search ? 'Nenhum resultado encontrado' : 'Nenhum atributo cadastrado'}</b>
            <p>
              {search
                ? 'Tente pesquisar por outro nome.'
                : 'Comece criando atributos como Cor, Tamanho, Material ou Acabamento.'}
            </p>
            {!search && (
              <button className="primary-button" onClick={openNewAttribute}>
                <Plus size={16} /> Criar primeiro atributo
              </button>
            )}
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 16, padding: 18 }}>
            {filtered.map(attribute => (
              <section
                key={attribute.id}
                style={{
                  border: '1px solid var(--border, rgba(255,255,255,.10))',
                  borderRadius: 14,
                  padding: 16,
                  opacity: attribute.is_active ? 1 : .65
                }}
              >
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div className="stat-icon purple"><Tags size={19} /></div>
                    <div>
                      <strong style={{ fontSize: 16 }}>{attribute.name}</strong>
                      <div style={{ fontSize: 12, opacity: .7, marginTop: 3 }}>
                        {attribute.attribute_options.filter(option => option.is_active).length} opções ativas
                        {!attribute.is_active && ' · Arquivado'}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      className="small-action"
                      onClick={() => openEditAttribute(attribute)}
                      disabled={!attribute.is_active}
                    >
                      <FileText size={14} /> Editar nome
                    </button>

                    <button
                      className="small-action"
                      onClick={() => toggleActive('attributes', attribute, `o atributo "${attribute.name}"`)}
                    >
                      {attribute.is_active ? 'Arquivar' : 'Reativar'}
                    </button>
                  </div>
                </div>

                <div style={{
                  marginTop: 16,
                  paddingTop: 14,
                  borderTop: '1px solid var(--border, rgba(255,255,255,.10))'
                }}>
                  <div style={{
                    fontSize: 12,
                    fontWeight: 700,
                    letterSpacing: '.04em',
                    opacity: .7,
                    marginBottom: 10
                  }}>
                    OPÇÕES DESTE ATRIBUTO
                  </div>

                  {attribute.attribute_options.length === 0 ? (
                    <div style={{ fontSize: 13, opacity: .65, marginBottom: 12 }}>
                      Nenhuma opção cadastrada ainda.
                    </div>
                  ) : (
                    <div style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 8,
                      marginBottom: 14
                    }}>
                      {attribute.attribute_options.map(option => (
                        <div
                          key={option.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '7px 10px',
                            borderRadius: 9,
                            border: '1px solid var(--border, rgba(255,255,255,.12))',
                            fontSize: 13,
                            opacity: option.is_active ? 1 : .5
                          }}
                        >
                          <span>{option.name}</span>
                          {!option.is_active && <span style={{ fontSize: 10 }}>Arquivada</span>}

                          <button
                            type="button"
                            title={option.is_active ? 'Arquivar opção' : 'Reativar opção'}
                            onClick={() => toggleActive('attribute_options', option, `a opção "${option.name}"`)}
                            style={{
                              background: 'transparent',
                              border: 0,
                              color: 'inherit',
                              cursor: 'pointer',
                              padding: 0,
                              fontSize: 12
                            }}
                          >
                            {option.is_active ? '×' : '↻'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {attribute.is_active && (
                    <form
                      onSubmit={e => {
                        e.preventDefault();
                        addOption(attribute);
                      }}
                      style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
                    >
                      <input
                        value={optionNames[attribute.id] || ''}
                        onChange={e => setOptionNames(old => ({
                          ...old,
                          [attribute.id]: e.target.value
                        }))}
                        placeholder="Nova opção (ex.: Preto)"
                        aria-label={`Nova opção para ${attribute.name}`}
                        style={{ flex: '1 1 190px', minWidth: 0 }}
                      />

                      <button className="secondary-button" disabled={optionBusy === attribute.id}>
                        <Plus size={15} />
                        {optionBusy === attribute.id ? 'Adicionando...' : 'Adicionar opção'}
                      </button>
                    </form>
                  )}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {showAttributeForm && (
        <Modal
          title={editingAttribute ? 'Editar atributo' : 'Novo atributo'}
          close={() => {
            setShowAttributeForm(false);
            setEditingAttribute(null);
          }}
        >
          <form onSubmit={saveAttribute} className="modal-form">
            <label>
              Nome do atributo
              <input
                required
                autoFocus
                value={attributeName}
                onChange={e => setAttributeName(e.target.value)}
                placeholder="Ex.: Cor, Tamanho, Material, Acabamento"
              />
            </label>

            <div className="form-hint">
              O atributo poderá ser reutilizado em diferentes produtos. As opções, como Preto,
              Branco e Azul, serão cadastradas logo abaixo dele.
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setShowAttributeForm(false)}
              >
                Cancelar
              </button>

              <button className="primary-button" disabled={busy}>
                {busy ? 'Salvando...' : 'Salvar atributo'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

function Modal({ title, close, children }) {
  return (
    <div
      className="modal-backdrop"
      onMouseDown={e => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="modal">
        <div className="modal-header">
          <h3>{title}</h3>
          <button onClick={close}><X size={19} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ModulePage({ page }) {
  const modules = {
    products: ['Produtos', 'Cadastro de produtos, categorias, variações, códigos e imagens.'],
    stock: ['Estoque', 'Consulta de saldos e histórico de movimentações dos produtos acabados.'],
    production: ['Produção', 'Ordens, itens produzidos, prazos e integração com fichas técnicas.'],
    purchases: ['Compras', 'Registro de compras de materiais e produtos para revenda.'],
    sales: ['Vendas', 'Pedidos, itens, pagamentos e baixa de estoque.'],
    customers: ['Clientes', 'Cadastro e histórico de clientes.'],
    suppliers: ['Fornecedores', 'Cadastro e histórico de fornecedores.'],
    consignment: ['Consignação', 'Remessas para lojas parceiras, vendas informadas, devoluções e acertos.'],
    finance: ['Financeiro', 'Receitas, despesas, contas a receber e a pagar.'],
    reports: ['Relatórios', 'Indicadores de vendas, produção, estoque e resultados.'],
    settings: ['Configurações', 'Preferências da loja, códigos e parâmetros do sistema.']
  };

  const [title, description] = modules[page] || ['Módulo', ''];

  return (
    <>
      <div className="welcome-row">
        <div>
          <div className="eyebrow">B&L STUDIO · GESTÃO</div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
      </div>

      <div className="panel coming-panel">
        <div className="coming-icon"><ClipboardList size={30} /></div>
        <span className="eyebrow">PRÓXIMA ETAPA DE INTEGRAÇÃO</span>
        <h2>Vamos construir este módulo</h2>
        <p>
          A estrutura do aplicativo já está preparada. Este módulo será conectado às tabelas
          existentes no Supabase na próxima etapa, sem criar outro banco ou alterar seus dados.
        </p>

        <div className="coming-list">
          <span><Check size={16} /> Login e sessão Supabase ativos</span>
          <span><Check size={16} /> Navegação e layout responsivos</span>
          <span><Check size={16} /> Banco existente preservado</span>
        </div>
      </div>
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
