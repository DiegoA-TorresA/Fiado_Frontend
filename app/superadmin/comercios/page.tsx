'use client';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Ban, CheckCircle2, Plus, Search, Store as StoreIcon, Users, X } from 'lucide-react';
import Shell from '@/components/Shell';
import { api, post, getSession, setSession, withBase, BUSINESS_TYPES, Session } from '@/lib/api';
import Field, { inputCls } from '@/components/Field';
import HelpTip from '@/components/HelpTip';

type Account = {
  id: number;
  storeId: number;
  nombre: string;
  comercio: string;
  tipo_documento: 'DNI' | 'RUC';
  documento: string;
  owner_dni: string | null;
  giro: string;
  email: string;
  role: 'ADMIN' | 'CLIENTE';
  active: boolean | number;
  comercio_estado: 'ACTIVE' | 'DISABLED' | 'PENDING';
  clientes: number;
};

type Store = {
  id: number;
  nombre_comercial: string;
  tipo_documento: 'DNI' | 'RUC';
  documento: string;
  status: 'ACTIVE' | 'DISABLED' | 'PENDING';
  email: string | null;
};

type ViewTab = 'todos' | 'comercios' | 'clientes';
type StatusFilter = 'todos' | 'activas' | 'desactivadas';

const normalizeTab = (value: string | null): ViewTab =>
  value === 'comercios' || value === 'clientes' ? value : 'todos';

function SuperadminContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = normalizeTab(searchParams.get('vista'));

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [newDocType, setNewDocType] = useState<'RUC' | 'DNI'>('RUC');
  const [showCreate, setShowCreate] = useState(false);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos');
  const [giroFilter, setGiroFilter] = useState('todos');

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
    if (!showCreate) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowCreate(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showCreate]);

  function selectTab(tab: ViewTab) {
    router.replace(tab === 'todos' ? '/superadmin/comercios' : `/superadmin/comercios?vista=${tab}`);
  }

  async function createStore(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(''); setNotice(''); setBusy('create-store');
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form)) as Record<string, string>;
    try {
      const created = await post<{ id: number; nombre: string }>('/platform/stores', values);
      form.reset();
      setNewDocType('RUC');
      setShowCreate(false);
      await load();
      setNotice(`Tienda «${created.nombre}» dada de alta correctamente.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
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
  const clientAccounts = useMemo(() => accounts.filter(a => a.role === 'CLIENTE'), [accounts]);
  const rucCount = useMemo(() => adminAccounts.filter(a => a.tipo_documento === 'RUC').length, [adminAccounts]);
  const dniCount = adminAccounts.length - rucCount;
  const activeCount = useMemo(
    () => accounts.filter(a => Boolean(a.active) && a.comercio_estado === 'ACTIVE').length,
    [accounts]
  );
  const disabledCount = accounts.length - activeCount;

  const availableGiros = useMemo(
    () => Array.from(new Set(accounts.map(a => a.giro).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [accounts]
  );

  const filteredAccounts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return accounts.filter(account => {
      if (activeTab === 'comercios' && account.role !== 'ADMIN') return false;
      if (activeTab === 'clientes' && account.role !== 'CLIENTE') return false;
      const isAct = Boolean(account.active) && account.comercio_estado === 'ACTIVE';
      if (statusFilter === 'activas' && !isAct) return false;
      if (statusFilter === 'desactivadas' && isAct) return false;
      if (giroFilter !== 'todos' && account.giro !== giroFilter) return false;
      if (!q) return true;
      return [account.nombre, account.comercio, account.giro, account.documento, account.owner_dni || '', account.email]
        .some(field => field.toLowerCase().includes(q));
    });
  }, [accounts, activeTab, statusFilter, giroFilter, query]);

  const hasFilters = Boolean(query.trim()) || statusFilter !== 'todos' || giroFilter !== 'todos';

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-300">
          Panel del administrador global. Administra las tiendas y clientes registrados, actualiza documentos, controla accesos y abre cualquier negocio en modo de prueba.
        </p>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="workspace-primary-button !w-auto !min-h-10 px-4 text-sm"
        >
          <Plus size={16} />
          <span>Dar de alta tienda</span>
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
            <p className="mt-1.5 text-3xl font-bold text-slate-900 dark:text-white">{clientAccounts.length}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Cuentas de consulta</p>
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

        <div className="dashboard-card flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Desactivadas / inactivas</p>
            <p className="mt-1.5 text-3xl font-bold text-amber-600 dark:text-amber-400">{disabledCount}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Acceso restringido</p>
          </div>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/80 dark:text-amber-400">
            <Ban size={20} />
          </span>
        </div>
      </section>

      {/* Main directory card */}
      <section className="dashboard-card overflow-hidden p-0">
        {/* Tabs + filters toolbar */}
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
          <div className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-950" role="tablist" aria-label="Filtrar por tipo de cuenta">
            {([
              ['todos', `Todas (${accounts.length})`],
              ['comercios', `Comercios (${adminAccounts.length})`],
              ['clientes', `Clientes (${clientAccounts.length})`],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeTab === key}
                onClick={() => selectTab(key)}
                className={activeTab === key
                  ? 'rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'rounded-lg px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-1 flex-wrap items-center gap-2 lg:justify-end">
            <div className="relative min-w-[220px] flex-1 lg:max-w-xs">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Buscar negocio, RUC, DNI o email…"
                aria-label="Buscar cuentas"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-200 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-cyan-900"
              />
            </div>

            <select
              aria-label="Filtrar por giro"
              value={giroFilter}
              onChange={e => setGiroFilter(e.target.value)}
              className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="todos">Todos los rubros</option>
              {availableGiros.map(g => <option key={g} value={g}>{g}</option>)}
            </select>

            <select
              aria-label="Filtrar por estado"
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as StatusFilter)}
              className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="todos">Todos los estados</option>
              <option value="activas">Solo activas</option>
              <option value="desactivadas">Solo desactivadas</option>
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={() => { setQuery(''); setStatusFilter('todos'); setGiroFilter('todos'); }}
                className="h-9 rounded-lg border border-slate-300 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Limpiar
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-xs text-slate-500 dark:border-slate-800/80 dark:bg-slate-950/40 dark:text-slate-400">
          <span>Mostrando <strong className="text-slate-700 dark:text-slate-200">{filteredAccounts.length}</strong> de {accounts.length} cuentas</span>
          <span className="hidden sm:inline">Los cambios en el documento se guardan al pulsar «Guardar».</span>
        </div>

        {accounts.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500">Todavía no hay cuentas registradas. Usa «+ Dar de alta tienda» para crear la primera.</p>
        ) : filteredAccounts.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500">No hay cuentas que coincidan con los filtros seleccionados.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Cuenta</th>
                  <th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3">Clientes</th>
                  <th className="px-4 py-3">Documento</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredAccounts.map(account => {
                  const active = Boolean(account.active) && account.comercio_estado === 'ACTIVE';
                  return (
                    <AccountRow
                      key={`${account.role}:${account.id}`}
                      account={account}
                      active={active}
                      busy={busy}
                      onToggle={() => toggle(account)}
                      onDelete={() => removeAccount(account)}
                      onSaveDocument={(type, number) => saveDocument(account, type, number)}
                      onAssume={() => assumeStore(account)}
                    />
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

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

      {/* Modal: Dar de alta una nueva tienda */}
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
                <h2 id="modal-alta-tienda-titulo" className="text-lg font-bold text-slate-900 dark:text-white">Dar de alta una nueva tienda</h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Registra un comercio (RUC) o negocio personal (DNI) con sus credenciales de acceso.</p>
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
                label="Correo de acceso (Admin)"
                name="email"
                type="email"
                maxLength={120}
                required
                help="Correo con el que el administrador de la tienda iniciará sesión."
              />

              <div className="sm:col-span-2">
                <Field
                  label="Contraseña inicial"
                  name="password"
                  type="password"
                  minLength={8}
                  maxLength={72}
                  required
                  help="Mínimo 8 caracteres para el primer acceso del administrador de la tienda."
                />
              </div>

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
                  {busy === 'create-store' ? 'Creando tienda…' : 'Registrar tienda'}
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
    <Shell role="SUPERADMIN" title="Usuarios y negocios">
      <Suspense fallback={<div className="dashboard-card text-sm text-slate-500">Cargando panel global…</div>}>
        <SuperadminContent />
      </Suspense>
    </Shell>
  );
}

function AccountRow({ account, active, busy, onToggle, onDelete, onSaveDocument, onAssume }: {
  account: Account;
  active: boolean;
  busy: string | null;
  onToggle: () => void;
  onDelete: () => void;
  onSaveDocument: (type: 'DNI' | 'RUC', number: string) => void;
  onAssume: () => void;
}) {
  const [type, setType] = useState<'DNI' | 'RUC'>(account.tipo_documento);
  const [number, setNumber] = useState(account.documento);

  useEffect(() => {
    setType(account.tipo_documento);
    setNumber(account.documento);
  }, [account.tipo_documento, account.documento]);

  const accountBusy = busy === `account:${account.id}`;
  const docBusy = busy === `document:${account.storeId}`;
  const docChanged = type !== account.tipo_documento || number !== account.documento;

  const typeBadge = account.role === 'ADMIN'
    ? account.tipo_documento === 'RUC'
      ? { label: 'Comercio RUC', cls: 'bg-cyan-50 text-cyan-800 ring-cyan-200 dark:bg-cyan-950/70 dark:text-cyan-300 dark:ring-cyan-800/70' }
      : { label: 'Negocio DNI', cls: 'bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-950/70 dark:text-sky-300 dark:ring-sky-800/70' }
    : { label: 'Cliente', cls: 'bg-violet-50 text-violet-800 ring-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:ring-violet-800/70' };

  return (
    <tr className="border-t border-slate-200 align-middle hover:bg-slate-50/70 dark:border-slate-800 dark:hover:bg-slate-800/35">
      <td className="px-4 py-3.5">
        <strong className="block font-semibold text-slate-900 dark:text-white">{account.nombre}</strong>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          {account.role === 'ADMIN' ? account.giro : `${account.comercio} · ${account.giro}`}
        </p>
      </td>

      <td className="whitespace-nowrap px-4 py-3.5">
        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${typeBadge.cls}`}>
          {typeBadge.label}
        </span>
      </td>

      <td className="whitespace-nowrap px-4 py-3.5">
        {account.role === 'ADMIN' ? (
          <span className={Number(account.clientes) > 0
            ? 'inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
            : 'text-xs text-slate-400 dark:text-slate-500'}
          >
            {Number(account.clientes)} {Number(account.clientes) === 1 ? 'cliente' : 'clientes'}
          </span>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        )}
      </td>

      <td className="px-4 py-3.5">
        {account.role === 'ADMIN' ? (
          <div>
            <div className="flex items-center gap-1.5">
              <select
                aria-label={`Tipo documento ${account.nombre}`}
                value={type}
                onChange={event => {
                  const next = event.target.value as 'DNI' | 'RUC';
                  setType(next);
                  setNumber('');
                }}
                className="h-9 w-[72px] shrink-0 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="RUC">RUC</option>
                <option value="DNI">DNI</option>
              </select>
              <input
                aria-label={`Número documento ${account.nombre}`}
                value={number}
                maxLength={type === 'RUC' ? 11 : 8}
                onChange={event => setNumber(event.target.value.replace(/\D/g, '').slice(0, type === 'RUC' ? 11 : 8))}
                className="h-9 w-[124px] shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs tracking-wide text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              <button
                aria-label={`Guardar documento ${account.nombre}`}
                disabled={docBusy || !docChanged}
                onClick={() => onSaveDocument(type, number)}
                className="h-9 shrink-0 rounded-lg border border-slate-300 px-2.5 text-xs font-medium text-slate-700 hover:border-cyan-400 hover:bg-cyan-50 hover:text-cyan-800 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:border-cyan-700 dark:hover:bg-slate-700"
              >
                Guardar
              </button>
            </div>
            {account.tipo_documento === 'RUC' && account.owner_dni && (
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Titular DNI {account.owner_dni}</p>
            )}
          </div>
        ) : (
          <span className="whitespace-nowrap font-mono text-xs text-slate-700 dark:text-slate-300">
            {account.tipo_documento} {account.documento}
          </span>
        )}
      </td>

      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">{account.email}</td>

      <td className="whitespace-nowrap px-4 py-3.5">
        <span className={active ? 'status-pill status-active' : 'status-pill status-disabled'}>
          <span className={active ? 'h-1.5 w-1.5 rounded-full bg-emerald-500' : 'h-1.5 w-1.5 rounded-full bg-slate-400'} />
          {active ? 'Activa' : 'Desactivada'}
        </span>
      </td>

      <td className="whitespace-nowrap px-4 py-3.5 text-right">
        <div className="inline-flex items-center gap-1.5">
          {account.role === 'ADMIN' && (
            <button
              disabled={!active || busy === `assume:${account.storeId}`}
              onClick={onAssume}
              title={!active ? 'Activa la cuenta antes de abrir el panel' : undefined}
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-40 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
            >
              Probar panel
            </button>
          )}
          <button
            disabled={accountBusy}
            onClick={onToggle}
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-40 dark:border-slate-700 dark:text-indigo-300 dark:hover:bg-slate-800"
          >
            {active ? 'Desactivar' : 'Activar'}
          </button>
          <button
            disabled={accountBusy}
            onClick={onDelete}
            className="rounded-lg border border-red-200/80 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/50"
          >
            Eliminar
          </button>
        </div>
      </td>
    </tr>
  );
}
