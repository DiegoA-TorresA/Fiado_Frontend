'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Calendar,
  Check,
  ChevronRight,
  Copy,
  CreditCard,
  KeyRound,
  Mail,
  MapPin,
  MousePointerClick,
  Percent,
  Phone,
  Plus,
  Search,
  User as UserIcon,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import Shell from '@/components/Shell';
import Field, { Msg } from '@/components/Field';
import { api, post, money, withBase, currencySymbol } from '@/lib/api';

type Customer = {
  id: number;
  nombre: string;
  dni: string;
  telefono: string | null;
  direccion: string | null;
  email: string | null;
  activo: boolean | number;
  capitalizacion: number;
  tipo_tasa_mora: 'TEA' | 'TNA';
  lmc: number;
  creditoUsado: number;
  disponible: number;
  dia_corte: number;
  dia_pago: number;
  tipo_tasa: 'TEA' | 'TNA';
  tasa: number;
  tasa_mora: number;
  moneda: string;
  plazo_max: number;
  accesoActivo: boolean;
};

type Invite = { name: string; url: string };
type CurrencyFilter = 'todas' | 'PEN' | 'USD';
type StatusFilter = 'todos' | 'activos' | 'baja';

const formatCurrency = (amount: number, currency = 'PEN') =>
  `${currencySymbol(currency)} ${money(Number(amount) || 0)}`;

const capLabel = (days: number) =>
  days === 30 ? 'mensual (30d)' : days === 15 ? 'quincenal (15d)' : 'diaria (1d)';

export default function Clientes() {
  const [list, setList] = useState<Customer[]>([]);
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState('');
  const [invite, setInvite] = useState<Invite | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState<CurrencyFilter>('todas');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos');

  const load = useCallback(async () => {
    try {
      setList(await api<Customer[]>('/customers'));
      setErr('');
    } catch (error) {
      setErr((error as Error).message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!showCreate) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowCreate(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showCreate]);

  function showInvite(token: string, name: string) {
    setInvite({ name, url: `${window.location.origin}${withBase('/activar/')}?token=${encodeURIComponent(token)}` });
    setCopied(false);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErr(''); setNotice(''); setInvite(null); setBusy(true);
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    if (Number(values.diaPago) < Number(values.diaCorte)) {
      setErr('El día de pago debe ser igual o posterior al día de corte.');
      setBusy(false);
      return;
    }
    try {
      const result = await post<{ id: number; setupToken: string }>('/customers', values);
      const name = String(values.nombre);
      showInvite(result.setupToken, name);
      setNotice(`${name} fue registrado. Comparte el enlace para que cree su contraseña.`);
      form.reset();
      setShowCreate(false);
      await load();
      if (result.id) setSelectedId(result.id);
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function resetAccess(customer: Customer) {
    setErr(''); setNotice(''); setInvite(null); setBusy(true);
    try {
      const result = await post<{ setupToken: string }>(`/customers/${customer.id}/reset-token`, {});
      showInvite(result.setupToken, customer.nombre);
      setNotice(customer.accesoActivo
        ? `Se generó un enlace nuevo para que ${customer.nombre} actualice su contraseña.`
        : `Comparte el enlace con ${customer.nombre} para que cree su contraseña.`);
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function setActive(customer: Customer, activo: boolean) {
    setErr(''); setNotice(''); setBusy(true);
    try {
      await api(`/customers/${customer.id}/estado`, { method: 'PATCH', body: JSON.stringify({ activo }) });
      setNotice(activo ? `${customer.nombre} fue reactivado.` : `${customer.nombre} fue dado de baja: se conserva su historial.`);
      await load();
    } catch (error) { setErr((error as Error).message); } finally { setBusy(false); }
  }

  async function removeCustomer(customer: Customer) {
    if (!window.confirm(`¿Eliminar a ${customer.nombre}? Solo se puede eliminar si no tiene compras ni pagos registrados.`)) return;
    setErr(''); setNotice(''); setBusy(true);
    try {
      await api(`/customers/${customer.id}`, { method: 'DELETE' });
      if (selectedId === customer.id) setSelectedId(null);
      setNotice(`${customer.nombre} fue eliminado de tu lista.`);
      await load();
    } catch (error) { setErr((error as Error).message); } finally { setBusy(false); }
  }

  async function copyInvite() {
    if (!invite) return;
    try {
      await navigator.clipboard.writeText(invite.url);
      setCopied(true);
      setErr('');
    } catch {
      setErr('No se pudo copiar automáticamente. Selecciona y copia el enlace manualmente.');
    }
  }

  const activeCustomers = useMemo(() => list.filter(c => Boolean(c.activo)), [list]);
  const activeAccess = useMemo(() => list.filter(c => c.accesoActivo).length, [list]);

  const usedSummary = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of list) map[c.moneda] = (map[c.moneda] ?? 0) + Number(c.creditoUsado || 0);
    const entries = Object.entries(map)
      .filter(([, v]) => v > 0)
      .sort(([a], [b]) => (a === 'PEN' ? -1 : b === 'PEN' ? 1 : a.localeCompare(b)));
    if (!entries.length) return { primary: 'S/ 0.00', extra: '' };
    const [first, ...rest] = entries;
    return {
      primary: formatCurrency(first[1], first[0]),
      extra: rest.map(([cur, amt]) => formatCurrency(amt, cur)).join(' · '),
    };
  }, [list]);

  const availSummary = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of activeCustomers) map[c.moneda] = (map[c.moneda] ?? 0) + Number(c.disponible || 0);
    const entries = Object.entries(map).sort(([a], [b]) => (a === 'PEN' ? -1 : b === 'PEN' ? 1 : a.localeCompare(b)));
    if (!entries.length) return { primary: 'S/ 0.00', extra: '' };
    const [first, ...rest] = entries;
    return {
      primary: formatCurrency(first[1], first[0]),
      extra: rest.map(([cur, amt]) => formatCurrency(amt, cur)).join(' · '),
    };
  }, [activeCustomers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list.filter(c => {
      if (currencyFilter !== 'todas' && c.moneda !== currencyFilter) return false;
      if (statusFilter === 'activos' && !Boolean(c.activo)) return false;
      if (statusFilter === 'baja' && Boolean(c.activo)) return false;
      if (!q) return true;
      return [c.nombre, c.dni, c.email || '', c.telefono || ''].some(v => v.toLowerCase().includes(q));
    });
  }, [list, query, currencyFilter, statusFilter]);

  const hasFilters = Boolean(query.trim()) || currencyFilter !== 'todas' || statusFilter !== 'todos';
  const selected = useMemo(() => (selectedId ? list.find(c => c.id === selectedId) || null : null), [list, selectedId]);

  const lmcNum = Number(selected?.lmc || 0);
  const usedNum = Number(selected?.creditoUsado || 0);
  const usedPct = lmcNum > 0 ? Math.min(100, Math.round((usedNum / lmcNum) * 100)) : 0;

  return (
    <Shell role="ADMIN" title="Gestión de clientes">
      {/* Uniform 1-line intro bar */}
      <div className="mb-6 flex min-h-10 flex-wrap items-center justify-between gap-4">
        <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
          Administra los clientes de tu negocio, configura sus líneas de crédito y gestiona sus enlaces de acceso.
        </p>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="workspace-primary-button !w-auto !min-h-10 px-4 text-sm"
        >
          <Plus size={16} />
          <span>Añadir nuevo cliente</span>
        </button>
      </div>

      {/* 4 KPI cards */}
      <section className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Resumen de clientes">
        <div className="dashboard-card flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Clientes registrados</p>
            <p className="mt-1.5 text-3xl font-bold text-slate-900 dark:text-white">{list.length}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{activeCustomers.length} activos · {list.length - activeCustomers.length} de baja</p>
          </div>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-950/80 dark:text-cyan-300">
            <Users size={20} />
          </span>
        </div>

        <div className="dashboard-card flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Accesos activados</p>
            <p className="mt-1.5 text-3xl font-bold text-slate-900 dark:text-white">{activeAccess}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">de {list.length} cuentas totales</p>
          </div>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300">
            <KeyRound size={20} />
          </span>
        </div>

        <div className="dashboard-card flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Crédito utilizado</p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{usedSummary.primary}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {usedSummary.extra ? `+ ${usedSummary.extra} · Capital pendiente` : 'Capital financiado pendiente'}
            </p>
          </div>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/80 dark:text-amber-400">
            <CreditCard size={20} />
          </span>
        </div>

        <div className="dashboard-card flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Crédito disponible</p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">{availSummary.primary}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {availSummary.extra ? `+ ${availSummary.extra} · Cupo activo` : 'Cupo disponible activo'}
            </p>
          </div>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-400">
            <Wallet size={20} />
          </span>
        </div>
      </section>

      <div className="mb-4"><Msg err={err} ok={notice} /></div>

      {/* Invite Banner */}
      {invite && (
        <section
          aria-label="Enlace de acceso del cliente"
          className="mb-6 flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-cyan-200 bg-cyan-50/80 p-4 dark:border-cyan-900/70 dark:bg-cyan-950/40"
        >
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Enlace de activación para {invite.name}</h2>
            <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">
              Personal, de un solo uso y vigente por 48 horas. Luego podrá ingresar con el nombre o RUC/DNI de tu negocio, su DNI y la contraseña que cree.
            </p>
            <code className="mt-2 block break-all rounded-lg border border-cyan-200/80 bg-white px-3 py-2 font-mono text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
              {invite.url}
            </code>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={copyInvite} className="workspace-secondary-button">
              {copied ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />}
              <span>{copied ? 'Copiado' : 'Copiar enlace'}</span>
            </button>
            <a
              className="workspace-secondary-button"
              href={`https://wa.me/?text=${encodeURIComponent(`Hola ${invite.name}, crea tu contraseña para consultar tu crédito aquí: ${invite.url}`)}`}
              target="_blank"
              rel="noreferrer"
            >
              WhatsApp
            </a>
            <button
              type="button"
              onClick={() => setInvite(null)}
              aria-label="Ocultar enlace"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/60 hover:text-slate-700 dark:hover:bg-slate-800"
            >
              <X size={16} />
            </button>
          </div>
        </section>
      )}

      {/* 2-Column Master-Detail Split Layout */}
      <div className="superadmin-split-grid">
        {/* LEFT: Customers Table */}
        <section className="dashboard-card overflow-hidden p-0" aria-label="Directorio de clientes">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-4 dark:border-slate-800">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Users size={16} className="text-cyan-600 dark:text-cyan-400" />
              <span>Mis clientes ({list.length})</span>
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Mostrando <strong className="text-slate-800 dark:text-slate-100">{filtered.length}</strong> de {list.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800/80 dark:bg-slate-950/40">
            <div className="relative min-w-[200px] flex-1">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Buscar por nombre, DNI, correo o teléfono…"
                aria-label="Buscar clientes"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:ring-cyan-900"
              />
            </div>
            <select
              aria-label="Filtrar por moneda"
              value={currencyFilter}
              onChange={e => setCurrencyFilter(e.target.value as CurrencyFilter)}
              className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="todas">PEN y USD</option>
              <option value="PEN">PEN</option>
              <option value="USD">USD</option>
            </select>
            <select
              aria-label="Filtrar por estado"
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as StatusFilter)}
              className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="todos">Estados</option>
              <option value="activos">Activos</option>
              <option value="baja">De baja</option>
            </select>
            {hasFilters && (
              <button
                type="button"
                onClick={() => { setQuery(''); setCurrencyFilter('todas'); setStatusFilter('todos'); }}
                className="h-9 rounded-lg border border-slate-300 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Limpiar
              </button>
            )}
          </div>

          {list.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Aún no registras clientes</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Usa «+ Añadir nuevo cliente» para configurar la primera línea de crédito.</p>
            </div>
          ) : filtered.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No hay clientes que coincidan con los filtros seleccionados.</p>
          ) : (
            <div className="max-h-[640px] overflow-auto">
              <table className="w-full min-w-[660px] text-left text-sm">
                <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Cliente</th>
                    <th className="px-3 py-3">DNI</th>
                    <th className="px-3 py-3">Línea / Disp.</th>
                    <th className="px-3 py-3 text-center">Corte / Pago</th>
                    <th className="px-3 py-3 text-center">Portal</th>
                    <th className="px-3 py-3">Estado</th>
                    <th className="w-8 px-2.5 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(c => {
                    const isSelected = selectedId === c.id;
                    const isActive = Boolean(c.activo);
                    return (
                      <tr
                        key={c.id}
                        onClick={() => setSelectedId(c.id)}
                        className={`cursor-pointer border-t border-slate-200 align-middle transition-colors dark:border-slate-800 ${
                          isSelected
                            ? 'bg-cyan-50/85 dark:bg-cyan-950/45'
                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className={`px-4 py-3 ${isSelected ? 'border-l-[3px] border-l-cyan-600 pl-[13px] dark:border-l-cyan-400' : ''}`}>
                          <button
                            type="button"
                            onClick={e => { e.stopPropagation(); setSelectedId(c.id); }}
                            className="block text-left font-semibold text-slate-900 hover:text-cyan-700 dark:text-white dark:hover:text-cyan-300"
                          >
                            {c.nombre}
                          </button>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                          {c.dni}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {formatCurrency(c.lmc, c.moneda)}
                          </span>
                          <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                            Disp. {formatCurrency(c.disponible, c.moneda)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-center font-mono text-xs text-slate-600 dark:text-slate-300">
                          {c.dia_corte} / {c.dia_pago}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-center">
                          <span className={c.accesoActivo
                            ? 'inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'}
                          >
                            {c.accesoActivo ? 'Activo' : 'Pendiente'}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <span className={isActive ? 'status-pill status-active' : 'status-pill status-disabled'}>
                            <span className={isActive ? 'h-1.5 w-1.5 rounded-full bg-emerald-500' : 'h-1.5 w-1.5 rounded-full bg-slate-400'} />
                            {isActive ? 'Activo' : 'De baja'}
                          </span>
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
          )}
        </section>

        {/* RIGHT: Sticky Client Detail Panel */}
        <section className="dashboard-card sticky top-20 overflow-hidden p-0" aria-label="Detalles del cliente seleccionado">
          {!selected ? (
            <div className="flex min-h-[440px] flex-col items-center justify-center px-8 py-12 text-center">
              <span className="grid h-16 w-16 place-items-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                <MousePointerClick size={30} />
              </span>
              <h2 className="mt-5 text-lg font-bold text-slate-900 dark:text-white">Seleccione un perfil</h2>
              <p className="mt-2 max-w-xs text-sm leading-6 text-slate-500 dark:text-slate-400">
                Haz clic en cualquier cliente de la izquierda para ver su línea de crédito, condiciones de tasas, enlace de acceso y estado de cuenta.
              </p>
            </div>
          ) : (
            <div key={selected.id} className="superadmin-detail-fade flex flex-col">
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                <div className="flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-cyan-50 text-cyan-700 dark:bg-cyan-950/80 dark:text-cyan-300">
                    <UserIcon size={21} />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-bold text-slate-900 dark:text-white">{selected.nombre}</h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        DNI {selected.dni}
                      </span>
                      <span className={Boolean(selected.activo) ? 'status-pill status-active !py-0.5 !text-[11px]' : 'status-pill status-disabled !py-0.5 !text-[11px]'}>
                        <span className={Boolean(selected.activo) ? 'h-1.5 w-1.5 rounded-full bg-emerald-500' : 'h-1.5 w-1.5 rounded-full bg-slate-400'} />
                        {Boolean(selected.activo) ? 'Activo' : 'De baja'}
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  aria-label="Cerrar detalle"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="space-y-4 px-5 py-4">
                {/* Credit utilization bar */}
                <div className="rounded-xl border border-cyan-200/80 bg-cyan-50/50 p-4 dark:border-cyan-900/60 dark:bg-cyan-950/30">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-800 dark:text-cyan-300">
                      <CreditCard size={14} /> Línea de crédito ({selected.moneda})
                    </h3>
                    <span className="text-xs font-semibold text-cyan-800 dark:text-cyan-300">{usedPct}% usada</span>
                  </div>
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-cyan-100 dark:bg-slate-800">
                    <div className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-sky-500" style={{ width: `${usedPct}%` }} />
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-white/80 p-2 dark:bg-slate-900/70">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">LMC</p>
                      <p className="mt-0.5 text-xs font-bold text-slate-900 dark:text-white">{formatCurrency(selected.lmc, selected.moneda)}</p>
                    </div>
                    <div className="rounded-lg bg-white/80 p-2 dark:bg-slate-900/70">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Usado</p>
                      <p className="mt-0.5 text-xs font-bold text-slate-900 dark:text-white">{formatCurrency(selected.creditoUsado, selected.moneda)}</p>
                    </div>
                    <div className="rounded-lg bg-white/80 p-2 dark:bg-slate-900/70">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Disponible</p>
                      <p className="mt-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">{formatCurrency(selected.disponible, selected.moneda)}</p>
                    </div>
                  </div>
                </div>

                {/* Personal data */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
                  <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Datos de contacto</h3>
                  <dl className="grid gap-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400"><Mail size={13} /> Correo</dt>
                      <dd className="truncate font-medium text-slate-900 dark:text-white">{selected.email || 'No registrado'}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400"><Phone size={13} /> Teléfono</dt>
                      <dd className="text-slate-800 dark:text-slate-200">{selected.telefono || 'No registrado'}</dd>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400"><MapPin size={13} /> Dirección</dt>
                      <dd className="text-right text-slate-800 dark:text-slate-200">{selected.direccion || 'No registrada'}</dd>
                    </div>
                  </dl>
                </div>

                {/* Credit conditions */}
                <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                  <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Condiciones pactadas</h3>
                  <dl className="grid gap-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400"><Calendar size={13} /> Corte / Pago</dt>
                      <dd className="font-medium text-slate-900 dark:text-white">Día {selected.dia_corte} / Día {selected.dia_pago}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400"><Percent size={13} /> Tasa compensatoria</dt>
                      <dd className="font-medium text-slate-900 dark:text-white">
                        {selected.tipo_tasa} {Number(selected.tasa)}%{selected.tipo_tasa === 'TNA' ? ` · cap. ${capLabel(selected.capitalizacion)}` : ''}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-slate-500 dark:text-slate-400">Tasa moratoria</dt>
                      <dd className="font-medium text-slate-900 dark:text-white">{selected.tipo_tasa_mora} {Number(selected.tasa_mora)}%</dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-slate-500 dark:text-slate-400">Plazo máximo</dt>
                      <dd className="font-medium text-slate-900 dark:text-white">{selected.plazo_max} meses</dd>
                    </div>
                  </dl>
                </div>

                <Link
                  href={`/estado-cuenta?cliente=${selected.id}`}
                  className="flex w-full items-center justify-between rounded-xl border border-cyan-200 bg-cyan-50/70 px-4 py-2.5 text-xs font-semibold text-cyan-800 transition hover:bg-cyan-100 dark:border-cyan-800/70 dark:bg-cyan-950/40 dark:text-cyan-300"
                >
                  <span>Ver estado de cuenta y cobros</span>
                  <ArrowUpRight size={15} />
                </Link>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                <button
                  type="button"
                  disabled={busy || !Boolean(selected.activo)}
                  onClick={() => resetAccess(selected)}
                  className="rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 disabled:opacity-40 dark:border-cyan-800/70 dark:bg-cyan-950/60 dark:text-cyan-300"
                >
                  {selected.accesoActivo ? 'Restablecer clave' : 'Crear acceso'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setActive(selected, !Boolean(selected.activo))}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-indigo-300 dark:hover:bg-slate-800"
                >
                  {Boolean(selected.activo) ? 'Dar de baja' : 'Reactivar'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => removeCustomer(selected)}
                  className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-40 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
                >
                  Eliminar
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Modal: Añadir nuevo cliente */}
      {showCreate && (
        <div
          className="superadmin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-nuevo-cliente-titulo"
          onClick={e => { if (e.target === e.currentTarget) setShowCreate(false); }}
        >
          <div className="superadmin-modal">
            <div className="mb-4 flex items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <h2 id="modal-nuevo-cliente-titulo" className="text-lg font-bold text-slate-900 dark:text-white">Añadir nuevo cliente</h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Registra los datos generales y condiciones crediticias del cliente. Al guardar se genera su enlace de activación.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                aria-label="Cerrar ventana"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
              <Field label="Nombre completo" name="nombre" required maxLength={120} autoComplete="name" help="Nombre y apellidos de la persona." />
              <Field label="DNI" name="dni" type="text" inputMode="numeric" autoComplete="off" minLength={8} maxLength={8} pattern="[0-9]{8}" required
                onChange={event => { event.currentTarget.value = event.currentTarget.value.replace(/\D/g, '').slice(0, 8); }}
                help="DNI de 8 dígitos; también se usa para iniciar sesión." />
              <Field label="Teléfono (opcional)" name="telefono" type="tel" maxLength={15} help="Celular para coordinar cobros o enviar el enlace de acceso." />
              <Field label="Correo (opcional)" name="email" type="email" maxLength={120} help="Correo de contacto del cliente." />
              <div className="sm:col-span-2">
                <Field label="Dirección (opcional)" name="direccion" maxLength={160} help="Dirección de la vivienda dentro de la zona de influencia." />
              </div>
              <Field label="Línea de crédito (LMC)" name="lmc" type="number" step="0.01" min="0.01" max="10000" required help="Monto máximo de deuda permitido en la moneda del crédito (hasta 10,000.00)." />
              <Field label="Moneda" name="moneda" options={['PEN', 'USD']} help="Moneda de la línea y de los créditos." />
              <Field label="Día de corte" name="diaCorte" type="number" min="1" max="30" step="1" defaultValue="20" required help="Último día del ciclo de compras." />
              <Field label="Día de pago" name="diaPago" type="number" min="1" max="30" step="1" defaultValue="26" required help="Debe ser igual o posterior al corte." />
              <Field label="Tipo de tasa" name="tipoTasa" options={['TEA', 'TNA']} help="Tasa efectiva o nominal anual." />
              <Field label="Tasa pactada (%)" name="tasa" type="number" step="0.0001" min="0.0001" max="114.13" required help="Tope legal BCRP (Ley 31143): 114.13% anual. Los cálculos derivan tasas a 7+ decimales." />
              <Field label="Capitalización (si es TNA)" name="capitalizacion" options={['1', '15', '30']} defaultValue="1" help="Días por periodo de capitalización: 1 = diaria, 15 = quincenal, 30 = mensual (m = 360 / días)." />
              <Field label="Plazo máximo (meses)" name="plazoMax" type="number" min="1" max="60" step="1" defaultValue="12" required help="Máximo de cuotas mensuales que puede elegir." />
              <Field label="Tipo de tasa moratoria" name="tipoTasaMora" options={['TEA', 'TNA']} help="La tasa moratoria puede pactarse como efectiva o nominal anual." />
              <Field label="Tasa moratoria anual (%)" name="tasaMora" type="number" step="0.0001" min="0" max="15" defaultValue="0" required help="Se aplica solo por los días de atraso; máximo 15% anual." />

              <div className="mt-2 flex items-center justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button disabled={busy} className="workspace-primary-button !w-auto !min-h-10 px-5 text-sm">
                  {busy ? 'Guardando…' : 'Guardar cliente y crear acceso'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Shell>
  );
}
