
import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Sales from './Sales';
import SalesHistory from './SalesHistory';
import Consignment from './Consignment';
import Finance from './Finance';
import {
  Activity, ArrowDownToLine, ArrowLeftRight, Boxes, BriefcaseBusiness, ChartNoAxesCombined,
  Check, ChevronDown, CircleDollarSign, ClipboardList, Cloud, Factory, FileText, LayoutDashboard,
  LogOut, Menu, Package, Plus, Search, Settings as SettingsIcon, ShoppingBag, ShoppingCart,
  Sparkles, Truck, Users, Wallet, X, AlertTriangle, RefreshCw, PackagePlus, ScanBarcode, Tags
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from './supabase';
import MFAChallenge from './MFAChallenge';
import Products from './Productos';
import Materials from './Materials';
import Stock from './Stock';
import Recipes from './Recipes';
import Production from './Production';
import Purchases from './Purchases';
import Customers from './Customers';
import Reports from './Reports';
import Suppliers from './Suppliers';
import Settings from './Settings';
import ShippingPackages from './ShippingPackages';
import Orders from './Orders';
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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem('bl-gestao-sidebar-collapsed') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem('bl-gestao-sidebar-collapsed', String(sidebarCollapsed));
    } catch {
      // A navegação continua funcionando mesmo se o armazenamento local estiver indisponível.
    }
  }, [sidebarCollapsed]);
  const [toast, setToast] = useState('');
  const [installPrompt, setInstallPrompt] = useState(null);
  const [mfaGate, setMfaGate] = useState({ checking: true, required: false, factor: null, error: '' });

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
    let active = true;
    if (!session) {
      setMfaGate({ checking: false, required: false, factor: null, error: '' });
      return () => { active = false; };
    }
    setMfaGate(previous => ({ ...previous, checking: true, error: '' }));
    (async () => {
      try {
        const [{ data: factorsData, error: factorsError }, { data: aalData, error: aalError }] = await Promise.all([
          supabase.auth.mfa.listFactors(),
          supabase.auth.mfa.getAuthenticatorAssuranceLevel()
        ]);
        if (factorsError) throw factorsError;
        if (aalError) throw aalError;
        const verified = (factorsData?.totp || []).filter(factor => factor.status === 'verified');
        const required = verified.length > 0 && aalData?.currentLevel !== 'aal2';
        if (active) setMfaGate({ checking: false, required, factor: required ? verified[0] : null, error: '' });
      } catch (error) {
        if (active) setMfaGate({ checking: false, required: false, factor: null, error: error.message || 'Não foi possível validar a segurança da sessão.' });
      }
    })();
    return () => { active = false; };
  }, [session]);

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

  if (mfaGate.checking) {
    return <div className="loading-screen"><div className="brand-mark">B&L</div><p>Verificando a segurança da sua sessão...</p></div>;
  }
  if (mfaGate.error) {
    return <div className="mfa-gate-screen"><div className="mfa-gate-card"><div className="mfa-gate-logo">B&L</div><h1>Não foi possível validar a sessão</h1><p>{mfaGate.error}</p><button type="button" onClick={() => setSession(current => current ? { ...current } : current)}>Tentar novamente</button><button type="button" className="mfa-gate-signout" onClick={signOut}>Sair da conta</button></div></div>;
  }
  if (mfaGate.required && mfaGate.factor) {
    return <MFAChallenge factor={mfaGate.factor} onVerified={() => setMfaGate({ checking: false, required: false, factor: null, error: '' })} onSignOut={signOut} />;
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
        { id: 'attributes', label: 'Atributos', icon: Tags },
        { id: 'shipping-packages', label: 'Embalagens', icon: PackagePlus }
      ]
    },
    {
      label: 'Comercial',
      items: [
        { id: 'sales', label: 'Vendas', icon: ShoppingBag },
        { id: 'site-orders', label: 'Pedidos do site', icon: ClipboardList },
        { id: 'sales-history', label: 'Histórico de vendas', icon: FileText },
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
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''} ${sidebarCollapsed ? 'collapsed' : ''}`}>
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
                  title={sidebarCollapsed ? item.label : undefined}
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

      <main className={`main-area ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
        <header className="topbar">
          <button
            className="menu-button"
            aria-label={sidebarCollapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
            title={sidebarCollapsed ? 'Expandir menu' : 'Recolher menu'}
            onClick={() => {
              if (window.matchMedia('(max-width: 700px)').matches) {
                setSidebarOpen(true);
              } else {
                setSidebarCollapsed(value => !value);
              }
            }}
          >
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
          ) : page === 'site-orders' ? (
            <Orders notify={notify} />
          ) : page === 'sales' ? (
            <Sales notify={notify} />
          ) : page === 'sales-history' ? (
            <SalesHistory />
          ) : page === 'consignment' ? (
            <Consignment notify={notify} />
      ) : page === 'finance' ? (
  <Finance notify={notify} />
) : page === 'reports' ? (
  <Reports />
) : page === 'shipping-packages' ? (
  <ShippingPackages notify={notify} />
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
  const [investment, setInvestment] = useState({
    products: 0,
    materials: 0,
    total: 0,
    materialsWithoutCost: 0
  });
  const [loading, setLoading] = useState(true);
  const [investmentError, setInvestmentError] = useState('');

  const loadStats = async () => {
    setLoading(true);
    setInvestmentError('');

    const [productCount, materialCount, productionCount, salesCount, variantsResult, materialsResult] = await Promise.all([
      supabase.from('products').select('*', { count: 'exact', head: true }),
      supabase.from('raw_materials').select('*', { count: 'exact', head: true }),
      supabase.from('production_orders').select('*', { count: 'exact', head: true }),
      supabase.from('sales').select('*', { count: 'exact', head: true }),
      supabase.from('product_variants').select('stock_quantity, unit_cost, itp_unit_cost, products!inner(stock_control_enabled)'),
      supabase.from('raw_materials').select('stock_quantity, package_quantity, package_price')
    ]);

    const countResults = [productCount, materialCount, productionCount, salesCount];
    setStats({
      products: productCount.error ? '—' : String(productCount.count ?? 0),
      materials: materialCount.error ? '—' : String(materialCount.count ?? 0),
      production: productionCount.error ? '—' : String(productionCount.count ?? 0),
      sales: salesCount.error ? '—' : String(salesCount.count ?? 0)
    });

    if (variantsResult.error || materialsResult.error) {
      setInvestmentError(
        variantsResult.error?.message || materialsResult.error?.message ||
        'Não foi possível calcular o investimento em estoque.'
      );
      setInvestment({ products: 0, materials: 0, total: 0, materialsWithoutCost: 0 });
    } else {
      const productValue = (variantsResult.data || []).filter(variant => variant.products?.stock_control_enabled !== false).reduce((sum, variant) => {
        const stock = Math.max(0, Number(variant.stock_quantity || 0));
        const unitCost = Math.max(0, Number(variant.itp_unit_cost || variant.unit_cost || 0));
        return sum + stock * unitCost;
      }, 0);

      let materialsValue = 0;
      let materialsWithoutCost = 0;
      (materialsResult.data || []).forEach(material => {
        const stock = Math.max(0, Number(material.stock_quantity || 0));
        if (stock <= 0) return;
        const packageQuantity = Number(material.package_quantity || 0);
        const packagePrice = Number(material.package_price || 0);
        if (packageQuantity > 0 && packagePrice > 0) {
          materialsValue += stock * (packagePrice / packageQuantity);
        } else {
          materialsWithoutCost += 1;
        }
      });

      setInvestment({
        products: productValue,
        materials: materialsValue,
        total: productValue + materialsValue,
        materialsWithoutCost
      });
    }

    if (countResults.some(result => result.error)) {
      console.warn('Algumas contagens do Dashboard não puderam ser carregadas.', countResults);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadStats();

    const channel = supabase
      .channel('dashboard-stock-investment')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'product_variants' }, loadStats)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'raw_materials' }, loadStats)
      .subscribe();

    const refreshOnFocus = () => {
      if (document.visibilityState === 'visible') loadStats();
    };
    window.addEventListener('focus', refreshOnFocus);
    document.addEventListener('visibilitychange', refreshOnFocus);

    return () => {
      supabase.removeChannel(channel);
      window.removeEventListener('focus', refreshOnFocus);
      document.removeEventListener('visibilitychange', refreshOnFocus);
    };
  }, []);

  const money = value => Number(value || 0).toLocaleString('pt-BR', {
    style: 'currency', currency: 'BRL'
  });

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
        <button className="date-chip dashboard-refresh" onClick={loadStats} disabled={loading}>
          <RefreshCw size={16} className={loading ? 'spin' : ''} />
          {loading ? 'Atualizando dados...' : 'Atualizar dados'}
        </button>
      </div>

      <div className="investment-section">
        <div className="investment-heading">
          <div>
            <div className="eyebrow">PATRIMÔNIO EM ESTOQUE</div>
            <h2>Quanto a B&L tem investido?</h2>
            <p>Valores calculados pelo custo cadastrado, não pelo preço de venda.</p>
          </div>
          <div className="investment-live"><span className="status-dot" /> Atualização automática</div>
        </div>

        <div className="investment-grid">
          <button className="investment-card" onClick={() => setPage('stock')}>
            <div className="investment-card-top">
              <span className="investment-icon purple"><Package size={19} /></span>
              <span className="investment-link">Ver estoque ↗</span>
            </div>
            <span className="investment-label">Produtos prontos</span>
            <strong>{loading ? 'Calculando…' : money(investment.products)}</strong>
            <small>Quantidade disponível × custo unitário</small>
          </button>

          <button className="investment-card" onClick={() => setPage('materials')}>
            <div className="investment-card-top">
              <span className="investment-icon blue"><Boxes size={19} /></span>
              <span className="investment-link">Ver materiais ↗</span>
            </div>
            <span className="investment-label">Matérias-primas</span>
            <strong>{loading ? 'Calculando…' : money(investment.materials)}</strong>
            <small>Saldo disponível × custo por unidade</small>
          </button>

          <div className="investment-card investment-total">
            <div className="investment-card-top">
              <span className="investment-icon total"><CircleDollarSign size={19} /></span>
              <span className="investment-link">Total em estoque</span>
            </div>
            <span className="investment-label">Investimento total</span>
            <strong>{loading ? 'Calculando…' : money(investment.total)}</strong>
            <small>Produtos prontos + matérias-primas</small>
          </div>
        </div>

        {investmentError ? (
          <div className="investment-note warning"><AlertTriangle size={15} /> Não foi possível atualizar os valores: {investmentError}</div>
        ) : investment.materialsWithoutCost > 0 ? (
          <div className="investment-note warning">
            <AlertTriangle size={15} />
            {investment.materialsWithoutCost} matéria(s)-prima(s) com saldo positivo estão sem custo de compra completo. O total pode ficar abaixo do investimento real; complete preço e quantidade da embalagem no cadastro.
          </div>
        ) : (
          <div className="investment-note">
            <Check size={15} />
            O cálculo considera somente quantidades positivas em estoque e evita contar saldo negativo como patrimônio.
          </div>
        )}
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
        Os valores de investimento usam os custos cadastrados nos produtos e matérias-primas. Estoque sem custo informado pode não entrar no total.
      </div>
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
