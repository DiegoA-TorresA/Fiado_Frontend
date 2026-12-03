'use client';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  Mail,
  MapPin,
  MousePointerClick,
  Package,
  Percent,
  Phone,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Store as StoreIcon,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import Shell from '@/components/Shell';
import { api, post, getSession, setSession, withBase, BUSINESS_TYPES, Session } from '@/lib/api';
import Field, { inputCls } from '@/components/Field';
import HelpTip from '@/components/HelpTip';

type Account = {
  id: number;
  storeId: number;
  customerId: number | null;
  nombre: string;
  comercio: string;
  tipo_documento: 'DNI' | 'RUC';
  documento: string;
  owner_dni: string | null;
  owner_name: string | null;
  giro: string;
  contact_email: string | null;
  email: string;
  role: 'ADMIN' | 'CLIENTE';
  active: boolean | number;
  comercio_estado: 'ACTIVE' | 'DISABLED' | 'PENDING';
  accesoActivo: boolean;
  telefono: string | null;
  direccion: string | null;
  lmc: number | null;
  moneda: 'PEN' | 'USD' | null;
  dia_corte: number | null;
  dia_pago: number | null;
  tipo_tasa: 'TEA' | 'TNA' | null;
  capitalizacion: number | null;
  tasa: number | null;
  tipo_tasa_mora: 'TEA' | 'TNA' | null;
  tasa_mora: number | null;
  plazo_max: number | null;
  creditoUsado: number;
  disponible: number | null;
  clientes: number;
  productos: number;
  ventas: number;
  pagos: number;
};

type Store = {
  id: number;
  nombre_comercial: string;
  tipo_documento: 'DNI' | 'RUC';
  documento: string;
  status: 'ACTIVE' | 'DISABLED' | 'PENDING';
  email: string | null;
};

type ClientPerson = {
  dni: string;
  nombre: string;
  email: string;
  telefono: string | null;
  direccion: string | null;
  lines: Account[];
};

const personStatus = (person: ClientPerson) => {
  const activeN = person.lines.filter(l => Boolean(l.active) && l.comercio_estado === 'ACTIVE').length;
  if (activeN === person.lines.length) return { kind: 'active' as const, label: 'Activo', activeN };
  if (activeN === 0) return { kind: 'disabled' as const, label: 'Inactivo', activeN };
  return { kind: 'partial' as const, label: `Parcial (${activeN}/${person.lines.length})`, activeN };
};

const summarizeLinesByCurrency = (lines: Account[]) => {
  const map = new Map<'PEN' | 'USD', { lmc: number; disp: number }>();
  for (const l of lines) {
    const cur = (l.moneda || 'PEN') as 'PEN' | 'USD';
    const prev = map.get(cur) || { lmc: 0, disp: 0 };
    map.set(cur, { lmc: prev.lmc + Number(l.lmc || 0), disp: prev.disp + Number(l.disponible || 0) });
  }
  return Array.from(map.entries());
};

type DirectoryMode = 'comercios' | 'clientes';
type StatusFilter = 'todos' | 'pendientes' | 'activas' | 'desactivadas';
type DocTypeFilter = 'todos' | 'RUC' | 'DNI';
type CurrencyFilter = 'todas' | 'PEN' | 'USD';

const fmtMoney = (value: number | null | undefined, moneda: string | null | undefined) => {
  const num = Number(value ?? 0);
  const prefix = moneda === 'USD' ? 'USD ' : 'S/ ';
  return `${prefix}${num.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const capLabel = (days: number | null) =>
  days === 30 ? 'mensual (30d)' : days === 15 ? 'quincenal (15d)' : 'diaria (1d)';

function SuperadminContent() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [newDocType, setNewDocType] = useState<'RUC' | 'DNI'>('RUC');

  // Left table mode switch (Comercios <-> Clientes) + selected profile for right panel
  const [mode, setMode] = useState<DirectoryMode>('comercios');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  // Independent filters for Comercios
  const [storeQuery, setStoreQuery] = useState('');
  const [storeDocFilter, setStoreDocFilter] = useState<DocTypeFilter>('todos');
  const [storeGiroFilter, setStoreGiroFilter] = useState('todos');
  const [storeStatusFilter, setStoreStatusFilter] = useState<StatusFilter>('todos');

  // Independent filters for Clientes
  const [clientQuery, setClientQuery] = useState('');
  const [clientStoreFilter, setClientStoreFilter] = useState('todos');
  const [clientCurrencyFilter, setClientCurrencyFilter] = useState<CurrencyFilter>('todas');
  const [clientStatusFilter, setClientStatusFilter] = useState<StatusFilter>('todos');

  const load = useCallback(async () => {
    const [nextAccounts, nextStores] = await Promise.all([
      api<Account[]>('/platform/accounts'),
      api<Store[]>('/platform/stores'),
    ]);
    setAccounts(nextAccounts);
    setStores(nextStores);
  }, []);

  useEffect(() => { load().catch(e => setError((e as Error).message)); }, [load]);

  useEffect(() => {
    const onRefresh = () => { load().catch(() => {}); };
    window.addEventListener('fiado:platform-updated', onRefresh);
    return () => window.removeEventListener('fiado:platform-updated', onRefresh);
  }, [load]);

  useEffect(() => {
    if (!showCreate) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowCreate(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showCreate]);

  async function createStore(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(''); setNotice(''); setBusy('create-store');
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form)) as Record<string, string>;
    try {
      const created = await post<{ id: number; userId: number; nombre: string }>('/platform/stores', values);
      form.reset();
      setNewDocType('RUC');
      setShowCreate(false);
      await load();
      window.dispatchEvent(new CustomEvent('fiado:platform-updated'));
      setMode('comercios');
      if (created.userId) setSelectedKey(`ADMIN:${created.userId}`);
      setNotice(`Tienda «${created.nombre}» registrada y activada correctamente.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function approveStore(account: Account) {
    setError(''); setNotice(''); setBusy(`review:${account.storeId}`);
    try {
      await api(`/platform/stores/${account.storeId}/approve`, { method: 'POST' });
      await load();
      window.dispatchEvent(new CustomEvent('fiado:platform-updated'));
      setNotice(`Comercio «${account.nombre}» aprobado. Ya puede iniciar sesión con su RUC o correo.`);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(null); }
  }

  async function denyStore(account: Account) {
    if (!window.confirm(`¿Denegar y eliminar la solicitud de registro de «${account.nombre}» (${account.tipo_documento} ${account.documento})?`)) return;
    setError(''); setNotice(''); setBusy(`review:${account.storeId}`);
    try {
      await api(`/platform/stores/${account.storeId}/deny`, { method: 'POST' });
      if (selectedKey === `ADMIN:${account.id}`) setSelectedKey(null);
      await load();
      window.dispatchEvent(new CustomEvent('fiado:platform-updated'));
      setNotice(`Solicitud de «${account.nombre}» denegada.`);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(null); }
  }

  async function toggle(account: Account) {
    const active = !Boolean(account.active);
    setError(''); setNotice(''); setBusy(`account:${account.id}`);
    try {
      await api(`/platform/accounts/${account.id}`, { method: 'PATCH', body: JSON.stringify({ active }) });
      await load();
      setNotice(`${account.nombre}: cuenta ${active ? 'activada' : 'desactivada'}.`);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(null); }
  }

  async function removeAccount(account: Account) {
    if (!window.confirm(`¿Eliminar la cuenta de ${account.nombre}? Si tiene movimientos financieros, tendrás que desactivarla.`)) return;
    setError(''); setNotice(''); setBusy(`account:${account.id}`);
    try {
      await api(`/platform/accounts/${account.id}`, { method: 'DELETE' });
      if (selectedKey === `${account.role}:${account.id}`) setSelectedKey(null);
      await load();
      setNotice(`Se eliminó la cuenta de ${account.nombre}.`);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(null); }
  }

  async function saveDocument(account: Account, tipoDocumento: 'DNI' | 'RUC', documento: string) {
    setError(''); setNotice(''); setBusy(`document:${account.storeId}`);
    try {
      await api(`/platform/stores/${account.storeId}`, {
        method: 'PATCH', body: JSON.stringify({ tipoDocumento, documento }),
      });
      await load();
      setNotice(`Se actualizó el documento de ${account.nombre}.`);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(null); }
  }

  async function removeOrphan(store: Store) {
    if (!window.confirm('Este registro no tiene una cuenta de acceso. ¿Eliminarlo para que el usuario pueda registrarse de nuevo?')) return;
    setError(''); setNotice(''); setBusy(`orphan:${store.id}`);
    try {
      await api(`/platform/stores/${store.id}`, { method: 'DELETE' });
      await load();
      setNotice(`Se eliminó el registro incompleto de ${store.nombre_comercial}.`);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(null); }
  }

  async function assumeStore(account: Account) {
    setError(''); setNotice(''); setBusy(`assume:${account.storeId}`);
    try {
      const session = await api<Session>(`/platform/stores/${account.storeId}/assume`, { method: 'POST' });
      const globalSession = getSession();
      if (!globalSession || globalSession.role !== 'SUPERADMIN') throw new Error('La sesión de administrador global ya no está disponible.');
      localStorage.setItem('superadmin-session', JSON.stringify(globalSession));
      setSession(session);
      window.location.href = withBase(session.tipoDocumento === 'DNI' ? '/negocio-personal' : '/comercio');
    } catch (e) { setError((e as Error).message); setBusy(null); }
  }

  const orphanStores = stores.filter(store => !store.email);
  const adminAccounts = useMemo(() => accounts.filter(a => a.role === 'ADMIN'), [accounts]);
  const pendingStores = useMemo(
    () => adminAccounts.filter(a => a.comercio_estado === 'PENDING'),
    [adminAccounts]
  );
  const clientAccounts = useMemo(() => accounts.filter(a => a.role === 'CLIENTE'), [accounts]);
  const rucCount = useMemo(() => adminAccounts.filter(a => a.tipo_documento === 'RUC').length, [adminAccounts]);
  const dniCount = adminAccounts.length - rucCount;
  const activeCount = useMemo(
    () => accounts.filter(a => Boolean(a.active) && a.comercio_estado === 'ACTIVE').length,
    [accounts]
  );
  const disabledOnlyCount = useMemo(
    () => accounts.filter(a => a.comercio_estado !== 'PENDING' && (!Boolean(a.active) || a.comercio_estado === 'DISABLED')).length,
    [accounts]
  );

  const availableGiros = useMemo(
    () => Array.from(new Set(adminAccounts.map(a => a.giro).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [adminAccounts]
  );

  const availableStoresForClients = useMemo(
    () => Array.from(new Set(clientAccounts.map(a => a.comercio).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [clientAccounts]
  );

  const filteredStores = useMemo(() => {
    const q = storeQuery.trim().toLowerCase();
    return adminAccounts.filter(account => {
      const isPending = account.comercio_estado === 'PENDING';
      const isAct = Boolean(account.active) && account.comercio_estado === 'ACTIVE';
      if (storeDocFilter !== 'todos' && account.tipo_documento !== storeDocFilter) return false;
      if (storeGiroFilter !== 'todos' && account.giro !== storeGiroFilter) return false;
      if (storeStatusFilter === 'pendientes' && !isPending) return false;
      if (storeStatusFilter === 'activas' && !isAct) return false;
      if (storeStatusFilter === 'desactivadas' && (isAct || isPending)) return false;
      if (!q) return true;
      return [account.nombre, account.giro, account.documento, account.owner_dni || '', account.owner_name || '', account.email]
        .some(field => field.toLowerCase().includes(q));
    });
  }, [adminAccounts, storeQuery, storeDocFilter, storeGiroFilter, storeStatusFilter]);

  const uniqueClients = useMemo<ClientPerson[]>(() => {
    const byDni = new Map<string, ClientPerson>();
    for (const acc of clientAccounts) {
      const dni = acc.documento;
      const existing = byDni.get(dni);
      if (!existing) {
        byDni.set(dni, {
          dni,
          nombre: acc.nombre,
          email: acc.email,
          telefono: acc.telefono,
          direccion: acc.direccion,
          lines: [acc],
        });
      } else {
        existing.lines.push(acc);
        if (!existing.telefono && acc.telefono) existing.telefono = acc.telefono;
        if (!existing.direccion && acc.direccion) existing.direccion = acc.direccion;
        if (existing.email.endsWith('@cliente.local') && !acc.email.endsWith('@cliente.local')) existing.email = acc.email;
      }
    }
    return Array.from(byDni.values())
      .map(p => ({ ...p, lines: [...p.lines].sort((a, b) => a.comercio.localeCompare(b.comercio)) }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
  }, [clientAccounts]);

  const filteredClients = useMemo(() => {
    const q = clientQuery.trim().toLowerCase();
    return uniqueClients.filter(person => {
      const st = personStatus(person);
      if (clientStoreFilter !== 'todos' && !person.lines.some(l => l.comercio === clientStoreFilter)) return false;
      if (clientCurrencyFilter !== 'todas' && !person.lines.some(l => (l.moneda || 'PEN') === clientCurrencyFilter)) return false;
      if (clientStatusFilter === 'activas' && st.activeN === 0) return false;
      if (clientStatusFilter === 'desactivadas' && st.activeN === person.lines.length) return false;
      if (!q) return true;
      const fields = [
        person.nombre,
        person.dni,
        person.email,
        person.telefono || '',
        ...person.lines.flatMap(l => [l.comercio, l.email]),
      ];
      return fields.some(field => field.toLowerCase().includes(q));
    });
  }, [uniqueClients, clientQuery, clientStoreFilter, clientCurrencyFilter, clientStatusFilter]);

  const hasStoreFilters = Boolean(storeQuery.trim()) || storeDocFilter !== 'todos' || storeGiroFilter !== 'todos' || storeStatusFilter !== 'todos';
  const hasClientFilters = Boolean(clientQuery.trim()) || clientStoreFilter !== 'todos' || clientCurrencyFilter !== 'todas' || clientStatusFilter !== 'todos';

  const selectedStoreAccount = useMemo(
    () => (selectedKey?.startsWith('ADMIN:') ? accounts.find(a => `ADMIN:${a.id}` === selectedKey) || null : null),
    [accounts, selectedKey]
  );

  const selectedClientPerson = useMemo(
    () => (selectedKey?.startsWith('PERSON:') ? uniqueClients.find(p => `PERSON:${p.dni}` === selectedKey) || null : null),
    [uniqueClients, selectedKey]
  );

  function selectProfile(key: string) {
    setSelectedKey(key);
    if (key.startsWith('ADMIN:')) setMode('comercios');
    else if (key.startsWith('PERSON:')) setMode('clientes');
  }

  const isStoresMode = mode === 'comercios';

  return (
    <>
      <div className="mb-6 flex min-h-10 flex-wrap items-center justify-between gap-4">
        <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
          Gestiona comercios y clientes de la plataforma y consulta el detalle de cada perfil.
        </p>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="workspace-primary-button !w-auto !min-h-10 px-4 text-sm"
        >
          <Plus size={16} />
          <span>Añadir nueva tienda</span>
        </button>
      </div>

      {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-300">{error}</p>}
      {notice && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300">{notice}</p>}

      {/* 4 KPI cards */}
      <section className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Resumen de la plataforma">
        <div className="dashboard-card flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Comercios registrados</p>
            <p className="mt-1.5 text-3xl font-bold text-slate-900 dark:text-white">{adminAccounts.length}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{rucCount} con RUC · {dniCount} con DNI</p>
          </div>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-950/80 dark:text-cyan-300">
            <StoreIcon size={20} />
          </span>
        </div>

        <div className="dashboard-card flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Clientes con crédito</p>
            <p className="mt-1.5 text-3xl font-bold text-slate-900 dark:text-white">{uniqueClients.length}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {clientAccounts.length} {clientAccounts.length === 1 ? 'línea de crédito' : 'líneas de crédito'}
            </p>
          </div>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300">
            <Users size={20} />
          </span>
        </div>

        <div className="dashboard-card flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Cuentas activas</p>
            <p className="mt-1.5 text-3xl font-bold text-emerald-700 dark:text-emerald-400">{activeCount}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">de {accounts.length} totales</p>
          </div>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-400">
            <CheckCircle2 size={20} />
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            setMode('comercios');
            setStoreStatusFilter(pendingStores.length > 0 ? 'pendientes' : 'desactivadas');
            if (pendingStores[0]) setSelectedKey(`ADMIN:${pendingStores[0].id}`);
          }}
          className="dashboard-card flex items-start justify-between gap-3 text-left transition hover:border-amber-300 dark:hover:border-amber-700"
        >
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Solicitudes pendientes</p>
            <p className="mt-1.5 text-3xl font-bold text-amber-600 dark:text-amber-400">{pendingStores.length}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {pendingStores.length > 0 ? 'Haz clic para revisar' : `${disabledOnlyCount} cuentas inactivas`}
            </p>
          </div>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/80 dark:text-amber-400">
            <Clock size={20} />
          </span>
        </button>
      </section>

      {/* Banner de solicitudes pendientes de aprobación */}
      {pendingStores.length > 0 && (
        <section
          aria-label="Solicitudes de comercios pendientes"
          className="mb-6 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 dark:border-amber-900/60 dark:bg-amber-950/35"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300">
                <Clock size={16} />
              </span>
              <div>
                <h2 className="text-sm font-bold text-amber-950 dark:text-amber-200">
                  {pendingStores.length} solicitud{pendingStores.length === 1 ? '' : 'es'} de comercio por aprobar
                </h2>
                <p className="text-xs text-amber-800/80 dark:text-amber-300/80">
                  Verifica los datos del negocio antes de habilitar su acceso.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {pendingStores.map(req => {
              const reviewBusy = busy === `review:${req.storeId}`;
              return (
                <div
                  key={`pending:${req.storeId}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200/80 bg-white px-4 py-3 dark:border-amber-900/50 dark:bg-slate-900"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => selectProfile(`ADMIN:${req.id}`)}
                        className="text-sm font-bold text-slate-900 hover:text-cyan-700 hover:underline dark:text-white dark:hover:text-cyan-300"
                      >
                        {req.nombre}
                      </button>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {req.giro}
                      </span>
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {req.tipo_documento} {req.documento}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {[
                        req.owner_name ? `Titular: ${req.owner_name}` : null,
                        req.telefono ? `Tel: ${req.telefono}` : null,
                        req.direccion || null,
                        req.email,
                      ].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => selectProfile(`ADMIN:${req.id}`)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      Revisar
                    </button>
                    <button
                      type="button"
                      disabled={reviewBusy}
                      onClick={() => approveStore(req)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      <Check size={14} />
                      <span>Aprobar</span>
                    </button>
                    <button
                      type="button"
                      disabled={reviewBusy}
                      onClick={() => denyStore(req)}
                      className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-300"
                    >
                      Denegar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* 2-COLUMN MASTER-DETAIL SPLIT LAYOUT                                 */}
      {/* =================================================================== */}
      <div className="superadmin-split-grid">
        {/* LEFT COLUMN: Directory table with animated Comercios / Clientes toggle */}
        <section className="dashboard-card overflow-hidden p-0" aria-label="Directorio de perfiles">
          {/* Top Bar: Animated Mode Switch + Count */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
            <div
              className="superadmin-mode-switch"
              role="tablist"
              aria-label="Cambiar entre comercios y clientes"
              data-mode={mode}
            >
              <span className="superadmin-mode-thumb" aria-hidden="true" />
              <button
                type="button"
                role="tab"
                id="switch-comercios"
                aria-selected={isStoresMode}
                onClick={() => setMode('comercios')}
                className={`superadmin-mode-btn${isStoresMode ? ' superadmin-mode-btn-active' : ''}`}
              >
                <StoreIcon size={14} aria-hidden="true" />
                <span>Comercios ({adminAccounts.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                id="switch-clientes"
                aria-selected={!isStoresMode}
                onClick={() => setMode('clientes')}
                className={`superadmin-mode-btn${!isStoresMode ? ' superadmin-mode-btn-active' : ''}`}
              >
                <Users size={14} aria-hidden="true" />
                <span>Clientes ({uniqueClients.length})</span>
              </button>
            </div>

            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isStoresMode ? (
                <>Mostrando <strong className="text-slate-800 dark:text-slate-100">{filteredStores.length}</strong> de {adminAccounts.length}</>
              ) : (
                <>Mostrando <strong className="text-slate-800 dark:text-slate-100">{filteredClients.length}</strong> de {uniqueClients.length}</>
              )}
            </span>
          </div>

          {/* Search + Independent Filters Toolbar */}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800/80 dark:bg-slate-950/40">
            {isStoresMode ? (
              <>
                <div className="relative min-w-[200px] flex-1">
                  <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={storeQuery}
                    onChange={e => setStoreQuery(e.target.value)}
                    placeholder="Buscar comercio, RUC, DNI o email…"
                    aria-label="Buscar comercios"
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:ring-cyan-900"
                  />
                </div>
                <select
                  aria-label="Filtrar comercios por tipo de documento"
                  value={storeDocFilter}
                  onChange={e => setStoreDocFilter(e.target.value as DocTypeFilter)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="todos">RUC y DNI</option>
                  <option value="RUC">Solo RUC</option>
                  <option value="DNI">Solo DNI</option>
                </select>
                <select
                  aria-label="Filtrar comercios por rubro"
                  value={storeGiroFilter}
                  onChange={e => setStoreGiroFilter(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="todos">Todos los rubros</option>
                  {availableGiros.map(g => <option key={g} value={g}>{g}</option>)}
                </select>
                <select
                  aria-label="Filtrar comercios por estado"
                  value={storeStatusFilter}
                  onChange={e => setStoreStatusFilter(e.target.value as StatusFilter)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="todos">Estados</option>
                  <option value="pendientes">Pendientes ({pendingStores.length})</option>
                  <option value="activas">Activos</option>
                  <option value="desactivadas">Inactivos</option>
                </select>
                {hasStoreFilters && (
                  <button
                    type="button"
                    onClick={() => { setStoreQuery(''); setStoreDocFilter('todos'); setStoreGiroFilter('todos'); setStoreStatusFilter('todos'); }}
                    className="h-9 rounded-lg border border-slate-300 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Limpiar
                  </button>
                )}
              </>
            ) : (
              <>
                <div className="relative min-w-[200px] flex-1">
                  <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={clientQuery}
                    onChange={e => setClientQuery(e.target.value)}
                    placeholder="Buscar cliente, DNI, comercio o email…"
                    aria-label="Buscar clientes"
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:ring-cyan-900"
                  />
                </div>
                <select
                  aria-label="Filtrar clientes por comercio"
                  value={clientStoreFilter}
                  onChange={e => setClientStoreFilter(e.target.value)}
                  className="h-9 max-w-[190px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="todos">Todos los comercios</option>
                  {availableStoresForClients.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <select
                  aria-label="Filtrar clientes por moneda"
                  value={clientCurrencyFilter}
                  onChange={e => setClientCurrencyFilter(e.target.value as CurrencyFilter)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="todas">PEN y USD</option>
                  <option value="PEN">PEN</option>
                  <option value="USD">USD</option>
                </select>
                <select
                  aria-label="Filtrar clientes por estado"
                  value={clientStatusFilter}
                  onChange={e => setClientStatusFilter(e.target.value as StatusFilter)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="todos">Estados</option>
                  <option value="activas">Activos</option>
                  <option value="desactivadas">Inactivos</option>
                </select>
                {hasClientFilters && (
                  <button
                    type="button"
                    onClick={() => { setClientQuery(''); setClientStoreFilter('todos'); setClientCurrencyFilter('todas'); setClientStatusFilter('todos'); }}
                    className="h-9 rounded-lg border border-slate-300 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Limpiar
                  </button>
                )}
              </>
            )}
          </div>

          {/* Directory Table Body */}
          {isStoresMode ? (
            adminAccounts.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">Todavía no hay comercios registrados. Las solicitudes enviadas desde /registro aparecerán aquí.</p>
            ) : filteredStores.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">No hay comercios que coincidan con los filtros seleccionados.</p>
            ) : (
              <div className="max-h-[680px] overflow-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3 text-center">Comercio</th>
                      <th className="px-3 py-3 text-center">Rubro</th>
                      <th className="px-3 py-3 text-center">DNI</th>
                      <th className="px-3 py-3 text-center">RUC</th>
                      <th className="px-3 py-3 text-center">Clientes</th>
                      <th className="px-3 py-3 text-center">Estado</th>
                      <th className="w-8 px-2.5 py-3" />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStores.map(account => {
                      const key = `ADMIN:${account.id}`;
                      const isPending = account.comercio_estado === 'PENDING';
                      const active = Boolean(account.active) && account.comercio_estado === 'ACTIVE';
                      const isSelected = selectedKey === key;
                      const dniValue = account.tipo_documento === 'DNI' ? account.documento : account.owner_dni;
                      const rucValue = account.tipo_documento === 'RUC' ? account.documento : null;
                      const clientTotal = Number(account.clientes);
                      return (
                        <tr
                          key={key}
                          onClick={() => setSelectedKey(key)}
                          className={`cursor-pointer border-t border-slate-200 align-middle transition-colors dark:border-slate-800 ${
                            isSelected
                              ? 'bg-cyan-50/85 dark:bg-cyan-950/45'
                              : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className={`px-4 py-3 ${isSelected ? 'border-l-[3px] border-l-cyan-600 pl-[13px] dark:border-l-cyan-400' : ''}`}>
                            <button
                              type="button"
                              onClick={e => { e.stopPropagation(); setSelectedKey(key); }}
                              className="block text-left font-semibold text-slate-900 hover:text-cyan-700 dark:text-white dark:hover:text-cyan-300"
                            >
                              {account.nombre}
                            </button>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-600 dark:text-slate-300">
                            {account.giro}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                            {dniValue || <span className="text-slate-400 dark:text-slate-500">—</span>}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                            {rucValue || <span className="text-slate-400 dark:text-slate-500">—</span>}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-center">
                            <span
                              className={clientTotal > 0
                                ? 'inline-flex min-w-[2rem] items-center justify-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'inline-flex min-w-[2rem] items-center justify-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium tabular-nums text-slate-500 dark:bg-slate-800/80 dark:text-slate-400'}
                            >
                              {clientTotal}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-center">
                            {isPending ? (
                              <span className="status-pill bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                                Pendiente
                              </span>
                            ) : (
                              <span className={active ? 'status-pill status-active' : 'status-pill status-disabled'}>
                                <span className={active ? 'h-1.5 w-1.5 rounded-full bg-emerald-500' : 'h-1.5 w-1.5 rounded-full bg-slate-400'} />
                                {active ? 'Activo' : 'Inactivo'}
                              </span>
                            )}
                          </td>
                          <td className="px-2.5 py-3 text-right text-slate-400">
                            <ChevronRight size={16} className={isSelected ? 'text-cyan-600 dark:text-cyan-400' : ''} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : uniqueClients.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">Todavía no hay clientes con crédito registrados.</p>
          ) : filteredClients.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No hay clientes que coincidan con los filtros seleccionados.</p>
          ) : (
            <div className="max-h-[680px] overflow-auto">
              <table className="w-full min-w-[580px] text-left text-sm">
                <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 text-center">Cliente</th>
                    <th className="px-3 py-3 text-center">Comercios</th>
                    <th className="px-3 py-3 text-center">Líneas / Crédito</th>
                    <th className="px-3 py-3 text-center">Estado</th>
                    <th className="w-8 px-3 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {filteredClients.map(person => {
                    const key = `PERSON:${person.dni}`;
                    const st = personStatus(person);
                    const curSummary = summarizeLinesByCurrency(person.lines);
                    const isSelected = selectedKey === key;
                    const storeCount = person.lines.length;
                    const storeNames = person.lines.map(l => l.comercio).join(', ');
                    return (
                      <tr
                        key={key}
                        onClick={() => setSelectedKey(key)}
                        className={`cursor-pointer border-t border-slate-200 align-middle transition-colors dark:border-slate-800 ${
                          isSelected
                            ? 'bg-cyan-50/85 dark:bg-cyan-950/45'
                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className={`px-4 py-3 ${isSelected ? 'border-l-[3px] border-l-cyan-600 pl-[13px] dark:border-l-cyan-400' : ''}`}>
                          <button
                            type="button"
                            onClick={e => { e.stopPropagation(); setSelectedKey(key); }}
                            className="block text-left font-semibold text-slate-900 hover:text-cyan-700 dark:text-white dark:hover:text-cyan-300"
                          >
                            {person.nombre}
                          </button>
                          <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                            DNI {person.dni} · {person.email}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <span className="inline-flex rounded-full bg-violet-50 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700 ring-1 ring-violet-200/80 dark:bg-violet-950/70 dark:text-violet-300 dark:ring-violet-800/70">
                            {storeCount} {storeCount === 1 ? 'comercio' : 'comercios'}
                          </span>
                          <span
                            title={storeNames}
                            className="mt-1 block max-w-[180px] truncate text-xs text-slate-600 dark:text-slate-300"
                          >
                            {storeNames}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          {curSummary.length === 1 ? (
                            <>
                              <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
                                {fmtMoney(curSummary[0][1].lmc, curSummary[0][0])}
                              </span>
                              <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                                Disp. {fmtMoney(curSummary[0][1].disp, curSummary[0][0])}
                              </span>
                            </>
                          ) : (
                            curSummary.map(([moneda, vals]) => (
                              <span key={moneda} className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
                                {fmtMoney(vals.lmc, moneda)}
                              </span>
                            ))
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-center">
                          {st.kind === 'partial' ? (
                            <span className="status-pill bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                              {st.label}
                            </span>
                          ) : (
                            <span className={st.kind === 'active' ? 'status-pill status-active' : 'status-pill status-disabled'}>
                              <span className={st.kind === 'active' ? 'h-1.5 w-1.5 rounded-full bg-emerald-500' : 'h-1.5 w-1.5 rounded-full bg-slate-400'} />
                              {st.label}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right text-slate-400">
                          <ChevronRight size={16} className={isSelected ? 'text-cyan-600 dark:text-cyan-400' : ''} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* RIGHT COLUMN: Sticky Profile Detail Card (or empty prompt "Seleccione un perfil") */}
        <section
          className="dashboard-card sticky top-20 overflow-hidden p-0"
          aria-label="Detalles del perfil seleccionado"
        >
          {!selectedStoreAccount && !selectedClientPerson ? (
            <div className="flex min-h-[460px] flex-col items-center justify-center px-8 py-12 text-center">
              <span className="grid h-16 w-16 place-items-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                <MousePointerClick size={30} />
              </span>
              <h2 className="mt-5 text-lg font-bold text-slate-900 dark:text-white">
                Seleccione un perfil
              </h2>
              <p className="mt-2 max-w-xs text-sm leading-6 text-slate-500 dark:text-slate-400">
                Haz clic en cualquier comercio o cliente del directorio de la izquierda para visualizar su información completa, editar su documento o administrar sus líneas de crédito.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 dark:border-slate-700 dark:bg-slate-800/70">
                  <StoreIcon size={12} className="text-cyan-600 dark:text-cyan-400" />
                  {adminAccounts.length} comercios
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 dark:border-slate-700 dark:bg-slate-800/70">
                  <Users size={12} className="text-violet-600 dark:text-violet-400" />
                  {uniqueClients.length} clientes
                </span>
              </div>
            </div>
          ) : selectedStoreAccount ? (
            <ProfileDetailPanel
              key={`ADMIN:${selectedStoreAccount.id}`}
              account={selectedStoreAccount}
              allAccounts={accounts}
              busy={busy}
              onClear={() => setSelectedKey(null)}
              onSelectProfile={selectProfile}
              onSaveDocument={(type, number) => saveDocument(selectedStoreAccount, type, number)}
              onToggle={() => toggle(selectedStoreAccount)}
              onDelete={() => removeAccount(selectedStoreAccount)}
              onAssume={() => assumeStore(selectedStoreAccount)}
              onApprove={() => approveStore(selectedStoreAccount)}
              onDeny={() => denyStore(selectedStoreAccount)}
            />
          ) : selectedClientPerson ? (
            <ClientPersonDetailPanel
              key={`PERSON:${selectedClientPerson.dni}`}
              person={selectedClientPerson}
              allAccounts={accounts}
              busy={busy}
              onClear={() => setSelectedKey(null)}
              onSelectProfile={selectProfile}
              onToggleLine={toggle}
              onDeleteLine={removeAccount}
            />
          ) : null}
        </section>
      </div>

      {orphanStores.length > 0 && (
        <section className="dashboard-card mt-6">
          <h2 className="font-semibold">Registros sin cuenta de acceso</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Son registros anteriores que no tienen correo y contraseña. Elimínalos para que la persona pueda registrarse correctamente.</p>
          <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
            {orphanStores.map(store => (
              <li key={store.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                <span className="font-medium">{store.nombre_comercial}</span>
                <span>{store.tipo_documento} {store.documento}</span>
                <span className="text-slate-500">{store.status}</span>
                <button
                  disabled={busy === `orphan:${store.id}`}
                  onClick={() => removeOrphan(store)}
                  className="ml-auto rounded-lg border border-red-300 px-3 py-1.5 text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:text-red-300"
                >
                  Eliminar registro
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Modal: Añadir nueva tienda (alta directa por SUPERADMIN) */}
      {showCreate && (
        <div
          className="superadmin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-alta-tienda-titulo"
          onClick={e => { if (e.target === e.currentTarget) setShowCreate(false); }}
        >
          <div className="superadmin-modal">
            <div className="mb-4 flex items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <h2 id="modal-alta-tienda-titulo" className="text-lg font-bold text-slate-900 dark:text-white">Añadir nueva tienda</h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Da de alta un comercio (RUC) o negocio personal (DNI) activo de inmediato con sus credenciales de acceso.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                aria-label="Cerrar ventana"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={createStore} className="grid gap-4 sm:grid-cols-2">
              <div className="text-sm">
                <label htmlFor="sa-tipo-doc">Tipo de documento</label>
                <HelpTip text="RUC (11 dígitos) para comercio formal o DNI (8 dígitos) para persona natural con negocio." />
                <select
                  id="sa-tipo-doc"
                  name="tipoDocumento"
                  value={newDocType}
                  onChange={e => setNewDocType(e.target.value as 'RUC' | 'DNI')}
                  className={inputCls}
                >
                  <option value="RUC">RUC (Comercio)</option>
                  <option value="DNI">DNI (Negocio personal)</option>
                </select>
              </div>

              <Field
                label={newDocType}
                name="documento"
                type="text"
                inputMode="numeric"
                minLength={newDocType === 'RUC' ? 11 : 8}
                maxLength={newDocType === 'RUC' ? 11 : 8}
                pattern={newDocType === 'RUC' ? '[0-9]{11}' : '[0-9]{8}'}
                required
                onChange={e => { e.currentTarget.value = e.currentTarget.value.replace(/\D/g, '').slice(0, newDocType === 'RUC' ? 11 : 8); }}
                help={newDocType === 'RUC' ? 'Número de RUC de 11 dígitos del negocio.' : 'Número de DNI de 8 dígitos del titular.'}
              />

              {newDocType === 'RUC' && (
                <Field
                  label="DNI del titular"
                  name="dniPersonal"
                  type="text"
                  inputMode="numeric"
                  minLength={8}
                  maxLength={8}
                  pattern="[0-9]{8}"
                  required
                  onChange={e => { e.currentTarget.value = e.currentTarget.value.replace(/\D/g, '').slice(0, 8); }}
                  help="DNI de 8 dígitos del representante o dueño del negocio."
                />
              )}

              <Field
                label="Nombre del titular (opcional)"
                name="nombreTitular"
                maxLength={120}
                help="Nombre completo del dueño o representante legal del negocio."
              />

              <Field
                label="Nombre comercial"
                name="nombre"
                maxLength={120}
                required
                help="Nombre con el que se identifica la tienda en la plataforma."
              />

              <div className="text-sm">
                <label htmlFor="sa-giro">Giro del negocio</label>
                <HelpTip text="Rubro comercial del establecimiento (bodega, frutería, carnicería, peluquería, spa, etc.)." />
                <select id="sa-giro" name="giro" required defaultValue="Bodega" className={inputCls}>
                  {BUSINESS_TYPES.map(g => <option key={g} value={g}>{g}</option>)}
                </select>
              </div>

              <Field
                label="Teléfono (opcional)"
                name="telefono"
                type="text"
                maxLength={20}
                help="Número de contacto del comercio."
              />

              <Field
                label="Dirección (opcional)"
                name="direccion"
                type="text"
                maxLength={160}
                help="Ubicación física del local."
              />

              <Field
                label="Correo de acceso (Admin)"
                name="email"
                type="email"
                maxLength={120}
                required
                help="Correo con el que el administrador de la tienda iniciará sesión."
              />

              <Field
                label="Contraseña inicial"
                name="password"
                type="password"
                minLength={8}
                maxLength={72}
                required
                help="Mínimo 8 caracteres para el primer acceso del administrador de la tienda."
              />

              <div className="mt-2 flex items-center justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  disabled={busy === 'create-store'}
                  className="workspace-primary-button !w-auto !min-h-10 px-5 text-sm"
                >
                  {busy === 'create-store' ? 'Registrando tienda…' : 'Registrar tienda'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

export default function Usuarios() {
  return (
    <Shell role="SUPERADMIN" title="Panel General">
      <Suspense fallback={<div className="dashboard-card text-sm text-slate-500">Cargando panel global…</div>}>
        <SuperadminContent />
      </Suspense>
    </Shell>
  );
}

function ProfileDetailPanel({ account, allAccounts, busy, onClear, onSelectProfile, onSaveDocument, onToggle, onDelete, onAssume, onApprove, onDeny }: {
  account: Account;
  allAccounts: Account[];
  busy: string | null;
  onClear: () => void;
  onSelectProfile: (key: string) => void;
  onSaveDocument: (type: 'DNI' | 'RUC', number: string) => void;
  onToggle: () => void;
  onDelete: () => void;
  onAssume: () => void;
  onApprove: () => void;
  onDeny: () => void;
}) {
  const isStore = account.role === 'ADMIN';
  const isPending = isStore && account.comercio_estado === 'PENDING';
  const active = Boolean(account.active) && account.comercio_estado === 'ACTIVE';
  const accountBusy = busy === `account:${account.id}`;
  const reviewBusy = busy === `review:${account.storeId}`;
  const docBusy = busy === `document:${account.storeId}`;

  // Per-type draft preservation so switching DNI -> RUC -> DNI restores original DNI!
  const initialDrafts = useCallback((): Record<'DNI' | 'RUC', string> => ({
    DNI: account.tipo_documento === 'DNI' ? account.documento : (account.owner_dni || ''),
    RUC: account.tipo_documento === 'RUC' ? account.documento : '',
  }), [account.tipo_documento, account.documento, account.owner_dni]);

  const [docType, setDocType] = useState<'DNI' | 'RUC'>(account.tipo_documento);
  const [drafts, setDrafts] = useState<Record<'DNI' | 'RUC', string>>(initialDrafts);

  useEffect(() => {
    setDocType(account.tipo_documento);
    setDrafts(initialDrafts());
  }, [account.tipo_documento, initialDrafts]);

  const docNumber = drafts[docType];
  const docChanged = docType !== account.tipo_documento || docNumber !== account.documento;

  const storeClients = useMemo(
    () => (isStore ? allAccounts.filter(a => a.role === 'CLIENTE' && a.storeId === account.storeId) : []),
    [isStore, allAccounts, account.storeId]
  );

  const parentStore = useMemo(
    () => (!isStore ? allAccounts.find(a => a.role === 'ADMIN' && a.storeId === account.storeId) || null : null),
    [isStore, allAccounts, account.storeId]
  );

  const lmcNum = Number(account.lmc || 0);
  const usedNum = Number(account.creditoUsado || 0);
  const usedPct = lmcNum > 0 ? Math.min(100, Math.round((usedNum / lmcNum) * 100)) : 0;

  return (
    <div className="superadmin-detail-fade flex flex-col">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        <div className="flex items-start gap-3">
          <span className={isStore
            ? 'grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-cyan-50 text-cyan-700 dark:bg-cyan-950/80 dark:text-cyan-300'
            : 'grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-violet-50 text-violet-700 dark:bg-violet-950/80 dark:text-violet-300'}
          >
            {isStore ? <Building2 size={21} /> : <UserIcon size={21} />}
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-slate-900 dark:text-white">{account.nombre}</h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className={isStore
                ? 'inline-flex rounded-full bg-cyan-50 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-800 ring-1 ring-cyan-200 dark:bg-cyan-950/70 dark:text-cyan-300 dark:ring-cyan-800'
                : 'inline-flex rounded-full bg-violet-50 px-2.5 py-0.5 text-[11px] font-semibold text-violet-800 ring-1 ring-violet-200 dark:bg-violet-950/70 dark:text-violet-300 dark:ring-violet-800'}
              >
                {isStore ? (account.tipo_documento === 'RUC' ? 'Comercio RUC' : 'Negocio DNI') : 'Cliente'}
              </span>
              <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {account.giro}
              </span>
              {isPending ? (
                <span className="status-pill !py-0.5 !text-[11px] bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  Pendiente de aprobación
                </span>
              ) : (
                <span className={active ? 'status-pill status-active !py-0.5 !text-[11px]' : 'status-pill status-disabled !py-0.5 !text-[11px]'}>
                  <span className={active ? 'h-1.5 w-1.5 rounded-full bg-emerald-500' : 'h-1.5 w-1.5 rounded-full bg-slate-400'} />
                  {active ? 'Activo' : 'Inactivo'}
                </span>
              )}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClear}
          aria-label="Cerrar detalle del perfil"
          title="Quitar selección"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <X size={16} />
        </button>
      </div>

      {/* Body */}
      <div className="max-h-[590px] space-y-4 overflow-y-auto px-5 py-4">
        {isStore ? (
          <>
            {/* Documento editable con preservación DNI <-> RUC */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Información del negocio
              </h3>

              <div className="mb-3.5 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                <label className="mb-1.5 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Documento del comercio (editable)
                </label>
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label={`Tipo documento ${account.nombre}`}
                    value={docType}
                    onChange={event => setDocType(event.target.value as 'DNI' | 'RUC')}
                    className="h-9 w-[76px] shrink-0 rounded-lg border border-slate-300 bg-white px-2 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="RUC">RUC</option>
                    <option value="DNI">DNI</option>
                  </select>
                  <input
                    aria-label={`Número documento ${account.nombre}`}
                    value={docNumber}
                    maxLength={docType === 'RUC' ? 11 : 8}
                    placeholder={docType === 'RUC' ? '11 dígitos' : '8 dígitos'}
                    onChange={event => {
                      const cleaned = event.target.value.replace(/\D/g, '').slice(0, docType === 'RUC' ? 11 : 8);
                      setDrafts(prev => ({ ...prev, [docType]: cleaned }));
                    }}
                    className="h-9 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs tracking-wide text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                  <button
                    aria-label={`Guardar documento ${account.nombre}`}
                    disabled={docBusy || !docChanged}
                    onClick={() => onSaveDocument(docType, docNumber)}
                    className="h-9 shrink-0 rounded-lg border border-cyan-300 bg-cyan-50 px-3 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 disabled:opacity-40 dark:border-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300"
                  >
                    Guardar
                  </button>
                </div>
                {account.tipo_documento === 'RUC' && account.owner_dni && (
                  <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Titular DNI <span className="font-mono">{account.owner_dni}</span>
                  </p>
                )}
              </div>

              <dl className="grid gap-2 text-xs">
                {account.owner_name && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400"><UserIcon size={13} /> Titular</dt>
                    <dd className="truncate font-medium text-slate-900 dark:text-white">{account.owner_name}</dd>
                  </div>
                )}
                {account.telefono && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400"><Phone size={13} /> Teléfono</dt>
                    <dd className="font-mono text-slate-900 dark:text-white">{account.telefono}</dd>
                  </div>
                )}
                {account.direccion && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400"><MapPin size={13} /> Dirección</dt>
                    <dd className="truncate text-right text-slate-900 dark:text-white">{account.direccion}</dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400"><Mail size={13} /> Correo de acceso</dt>
                  <dd className="truncate font-medium text-slate-900 dark:text-white">{account.email}</dd>
                </div>
                {account.contact_email && account.contact_email !== account.email && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Correo de contacto</dt>
                    <dd className="truncate text-slate-800 dark:text-slate-200">{account.contact_email}</dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Rubro / Giro</dt>
                  <dd className="font-medium text-slate-900 dark:text-white">{account.giro}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Identificador</dt>
                  <dd className="font-mono text-slate-600 dark:text-slate-400">Tienda #{account.storeId} · Usuario #{account.id}</dd>
                </div>
              </dl>
            </div>

            {/* Actividad */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <p className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400"><Users size={13} /> Clientes</p>
                <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{Number(account.clientes)}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <p className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400"><Package size={13} /> Productos</p>
                <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{Number(account.productos)}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <p className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400"><ShoppingBag size={13} /> Ventas fiadas</p>
                <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{Number(account.ventas)}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <p className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400"><Receipt size={13} /> Pagos cobrados</p>
                <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{Number(account.pagos)}</p>
              </div>
            </div>

            {/* Clientes del comercio */}
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Clientes registrados ({storeClients.length})
              </h3>
              {storeClients.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-3.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  Este comercio aún no tiene clientes con línea de crédito registrada.
                </p>
              ) : (
                <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {storeClients.map(c => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => onSelectProfile(`PERSON:${c.documento}`)}
                        className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">{c.nombre}</p>
                          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">DNI {c.documento} · {c.email}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">{fmtMoney(c.lmc, c.moneda)}</p>
                          <p className="text-[11px] text-cyan-700 dark:text-cyan-400">Ver perfil →</p>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        ) : (
          <>
            {/* Datos personales del cliente */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Datos del cliente
              </h3>
              <dl className="grid gap-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">DNI</dt>
                  <dd className="font-mono font-semibold text-slate-900 dark:text-white">{account.documento}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400"><Mail size={13} /> Correo</dt>
                  <dd className="truncate font-medium text-slate-900 dark:text-white">{account.email}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400"><Phone size={13} /> Teléfono</dt>
                  <dd className="text-slate-800 dark:text-slate-200">{account.telefono || 'No registrado'}</dd>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400"><MapPin size={13} /> Dirección</dt>
                  <dd className="text-right text-slate-800 dark:text-slate-200">{account.direccion || 'No registrada'}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Acceso al portal</dt>
                  <dd className={account.accesoActivo ? 'font-semibold text-emerald-700 dark:text-emerald-400' : 'font-medium text-amber-600 dark:text-amber-400'}>
                    {account.accesoActivo ? 'Contraseña activada' : 'Pendiente de activar'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Comercio asociado</dt>
                  <dd>
                    {parentStore ? (
                      <button
                        type="button"
                        onClick={() => onSelectProfile(`ADMIN:${parentStore.id}`)}
                        className="font-semibold text-cyan-700 underline-offset-2 hover:underline dark:text-cyan-400"
                      >
                        {account.comercio} →
                      </button>
                    ) : (
                      <span className="font-medium text-slate-900 dark:text-white">{account.comercio}</span>
                    )}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Línea de crédito */}
            <div className="rounded-xl border border-cyan-200/80 bg-cyan-50/50 p-4 dark:border-cyan-900/60 dark:bg-cyan-950/30">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-800 dark:text-cyan-300">
                  <CreditCard size={14} /> Línea de crédito ({account.moneda || 'PEN'})
                </h3>
                <span className="text-xs font-semibold text-cyan-800 dark:text-cyan-300">{usedPct}% usada</span>
              </div>
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-cyan-100 dark:bg-slate-800">
                <div className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-sky-500" style={{ width: `${usedPct}%` }} />
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-white/80 p-2 dark:bg-slate-900/70">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">LMC</p>
                  <p className="mt-0.5 text-xs font-bold text-slate-900 dark:text-white">{fmtMoney(account.lmc, account.moneda)}</p>
                </div>
                <div className="rounded-lg bg-white/80 p-2 dark:bg-slate-900/70">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Usado</p>
                  <p className="mt-0.5 text-xs font-bold text-slate-900 dark:text-white">{fmtMoney(account.creditoUsado, account.moneda)}</p>
                </div>
                <div className="rounded-lg bg-white/80 p-2 dark:bg-slate-900/70">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Disponible</p>
                  <p className="mt-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">{fmtMoney(account.disponible, account.moneda)}</p>
                </div>
              </div>
            </div>

            {/* Condiciones financieras */}
            <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Condiciones financieras
              </h3>
              <dl className="grid gap-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400"><Calendar size={13} /> Corte / Pago pactado</dt>
                  <dd className="font-medium text-slate-900 dark:text-white">Día {account.dia_corte} / Día {account.dia_pago}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400"><Percent size={13} /> Tasa compensatoria</dt>
                  <dd className="font-medium text-slate-900 dark:text-white">
                    {account.tipo_tasa} {Number(account.tasa || 0)}%
                    {account.tipo_tasa === 'TNA' ? ` · cap. ${capLabel(account.capitalizacion)}` : ''}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Tasa moratoria</dt>
                  <dd className="font-medium text-slate-900 dark:text-white">{account.tipo_tasa_mora || 'TEA'} {Number(account.tasa_mora || 0)}%</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Plazo máximo</dt>
                  <dd className="font-medium text-slate-900 dark:text-white">{account.plazo_max} meses</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Historial</dt>
                  <dd className="font-medium text-slate-900 dark:text-white">
                    {Number(account.ventas)} {Number(account.ventas) === 1 ? 'compra' : 'compras'} · {Number(account.pagos)} {Number(account.pagos) === 1 ? 'pago' : 'pagos'}
                  </dd>
                </div>
              </dl>
            </div>
          </>
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-950/50">
        {isPending ? (
          <>
            <button
              type="button"
              disabled={reviewBusy}
              onClick={onDeny}
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-40 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
            >
              Denegar solicitud
            </button>
            <button
              type="button"
              disabled={reviewBusy}
              onClick={onApprove}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
            >
              <Check size={14} />
              <span>{reviewBusy ? 'Procesando…' : 'Aprobar comercio'}</span>
            </button>
          </>
        ) : (
          <>
            {isStore && (
              <button
                disabled={!active || busy === `assume:${account.storeId}`}
                onClick={onAssume}
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-40 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300"
              >
                Probar panel
              </button>
            )}
            <button
              disabled={accountBusy}
              onClick={onToggle}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-indigo-300 dark:hover:bg-slate-800"
            >
              {active ? 'Desactivar' : 'Activar'}
            </button>
            <button
              disabled={accountBusy}
              onClick={onDelete}
              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-40 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
            >
              Eliminar
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function ClientPersonDetailPanel({
  person,
  allAccounts,
  busy,
  onClear,
  onSelectProfile,
  onToggleLine,
  onDeleteLine,
}: {
  person: ClientPerson;
  allAccounts: Account[];
  busy: string | null;
  onClear: () => void;
  onSelectProfile: (key: string) => void;
  onToggleLine: (line: Account) => void;
  onDeleteLine: (line: Account) => void;
}) {
  const st = personStatus(person);

  return (
    <div className="superadmin-detail-fade flex flex-col">
      {/* Header único de la persona */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        <div className="flex items-start gap-3 min-w-0">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-violet-50 text-violet-700 dark:bg-violet-950/80 dark:text-violet-300">
            <UserIcon size={21} />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-slate-900 dark:text-white">{person.nombre}</h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex rounded-full bg-violet-50 px-2.5 py-0.5 text-[11px] font-semibold text-violet-800 ring-1 ring-violet-200 dark:bg-violet-950/70 dark:text-violet-300 dark:ring-violet-800">
                {person.lines.length} {person.lines.length === 1 ? 'comercio' : 'comercios'}
              </span>
              <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                DNI {person.dni}
              </span>
              {st.kind === 'partial' ? (
                <span className="status-pill !py-0.5 !text-[11px] bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  {st.label}
                </span>
              ) : (
                <span className={st.kind === 'active' ? 'status-pill status-active !py-0.5 !text-[11px]' : 'status-pill status-disabled !py-0.5 !text-[11px]'}>
                  <span className={st.kind === 'active' ? 'h-1.5 w-1.5 rounded-full bg-emerald-500' : 'h-1.5 w-1.5 rounded-full bg-slate-400'} />
                  {st.label}
                </span>
              )}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClear}
          aria-label="Cerrar detalle del cliente"
          title="Quitar selección"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <X size={16} />
        </button>
      </div>

      {/* Body */}
      <div className="max-h-[620px] space-y-4 overflow-y-auto px-5 py-4">
        {/* Datos personales (una sola vez) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Datos personales
          </h3>
          <dl className="grid gap-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400"><Mail size={13} /> Correo</dt>
              <dd className="truncate font-medium text-slate-900 dark:text-white">{person.email}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400"><Phone size={13} /> Teléfono</dt>
              <dd className="text-slate-800 dark:text-slate-200">{person.telefono || 'No registrado'}</dd>
            </div>
            <div className="flex items-start justify-between gap-2">
              <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400"><MapPin size={13} /> Dirección</dt>
              <dd className="text-right text-slate-800 dark:text-slate-200">{person.direccion || 'No registrada'}</dd>
            </div>
          </dl>
        </div>

        {/* Líneas de crédito por comercio */}
        <div className="space-y-3">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <CreditCard size={14} className="text-cyan-600 dark:text-cyan-400" />
            <span>Líneas de crédito por comercio ({person.lines.length})</span>
          </h3>

          {person.lines.map(line => {
            const lineActive = Boolean(line.active) && line.comercio_estado === 'ACTIVE';
            const lineBusy = busy === `account:${line.id}`;
            const parentStore = allAccounts.find(a => a.role === 'ADMIN' && a.storeId === line.storeId) || null;
            const lmcNum = Number(line.lmc || 0);
            const usedNum = Number(line.creditoUsado || 0);
            const usedPct = lmcNum > 0 ? Math.min(100, Math.round((usedNum / lmcNum) * 100)) : 0;

            return (
              <div
                key={`line:${line.id}`}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/40"
              >
                {/* Encabezado de la línea */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    {parentStore ? (
                      <button
                        type="button"
                        onClick={() => onSelectProfile(`ADMIN:${parentStore.id}`)}
                        className="text-left text-sm font-bold text-slate-900 hover:text-cyan-700 hover:underline dark:text-white dark:hover:text-cyan-300"
                      >
                        {line.comercio} →
                      </button>
                    ) : (
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{line.comercio}</p>
                    )}
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {line.accesoActivo ? 'Portal activado' : 'Clave pendiente'} · {Number(line.ventas)} {Number(line.ventas) === 1 ? 'compra' : 'compras'} · {Number(line.pagos)} {Number(line.pagos) === 1 ? 'pago' : 'pagos'}
                    </p>
                  </div>
                  <span className={lineActive ? 'status-pill status-active !py-0.5 !text-[11px]' : 'status-pill status-disabled !py-0.5 !text-[11px]'}>
                    <span className={lineActive ? 'h-1.5 w-1.5 rounded-full bg-emerald-500' : 'h-1.5 w-1.5 rounded-full bg-slate-400'} />
                    {lineActive ? 'Activa' : 'Inactiva'}
                  </span>
                </div>

                {/* Barra y montos LMC */}
                <div className="mt-3 rounded-lg border border-cyan-200/70 bg-cyan-50/40 p-3 dark:border-cyan-900/50 dark:bg-cyan-950/25">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-cyan-800 dark:text-cyan-300">
                    <span>Línea en {line.moneda || 'PEN'}</span>
                    <span>{usedPct}% usada</span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-cyan-100 dark:bg-slate-800">
                    <div className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-sky-500" style={{ width: `${usedPct}%` }} />
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-md bg-white/85 p-1.5 dark:bg-slate-900/80">
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">LMC</p>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{fmtMoney(line.lmc, line.moneda)}</p>
                    </div>
                    <div className="rounded-md bg-white/85 p-1.5 dark:bg-slate-900/80">
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Usado</p>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{fmtMoney(line.creditoUsado, line.moneda)}</p>
                    </div>
                    <div className="rounded-md bg-white/85 p-1.5 dark:bg-slate-900/80">
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Disponible</p>
                      <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">{fmtMoney(line.disponible, line.moneda)}</p>
                    </div>
                  </div>
                </div>

                {/* Condiciones pactadas */}
                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11.5px]">
                  <div className="flex items-center justify-between gap-1">
                    <dt className="flex items-center gap-1 text-slate-500 dark:text-slate-400"><Percent size={12} /> Tasa</dt>
                    <dd className="font-semibold text-slate-800 dark:text-slate-200">
                      {line.tipo_tasa} {Number(line.tasa || 0)}%
                      {line.tipo_tasa === 'TNA' ? ` (${capLabel(line.capitalizacion)})` : ''}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <dt className="text-slate-500 dark:text-slate-400">Mora</dt>
                    <dd className="font-semibold text-slate-800 dark:text-slate-200">
                      {line.tipo_tasa_mora || 'TEA'} {Number(line.tasa_mora || 0)}%
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <dt className="flex items-center gap-1 text-slate-500 dark:text-slate-400"><Calendar size={12} /> Corte/Pago</dt>
                    <dd className="font-medium text-slate-800 dark:text-slate-200">Día {line.dia_corte} / {line.dia_pago}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <dt className="text-slate-500 dark:text-slate-400">Plazo máx.</dt>
                    <dd className="font-medium text-slate-800 dark:text-slate-200">{line.plazo_max} meses</dd>
                  </div>
                </dl>

                {/* Acciones individuales de esa línea */}
                <div className="mt-3 flex items-center justify-end gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={lineBusy}
                    onClick={() => onToggleLine(line)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-indigo-300 dark:hover:bg-slate-800"
                  >
                    {lineActive ? 'Desactivar' : 'Activar'}
                  </button>
                  <button
                    type="button"
                    disabled={lineBusy}
                    onClick={() => onDeleteLine(line)}
                    className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11.5px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-40 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
