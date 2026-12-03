'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  CreditCard,
  Package,
  Plus,
  ReceiptText,
  ShoppingCart,
  Store,
  Users,
  Wallet,
} from 'lucide-react';
import Shell from '@/components/Shell';
import { api, money, currencySymbol } from '@/lib/api';

type Profile = {
  email: string;
  comercio: string;
  giro: string;
  tipoDocumento: 'DNI' | 'RUC';
  documento: string;
  ownerDni: string | null;
};

type Customer = {
  id: number;
  nombre: string;
  moneda: string;
  lmc: number;
  creditoUsado: number;
  disponible: number;
  activo: boolean | number;
  accesoActivo: boolean;
};

type Product = {
  id: number;
  nombre: string;
  moneda?: string;
  activo: boolean | number;
};

type Sale = {
  id: number;
  fechaCompra: string;
  cantidad: number;
  monto: number;
  plazo: number;
  cliente: string;
  producto: string;
  moneda: string;
};

const displayDate = (value: string) => {
  const d = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString('es-PE');
};

export default function StoreDashboard({ variant }: { variant: 'RUC' | 'DNI' }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [recent, setRecent] = useState<Sale[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api<Profile>('/me'),
      api<Customer[]>('/customers'),
      api<Product[]>('/products'),
      api<Sale[]>('/sales/recent?limit=6'),
    ])
      .then(([p, c, pr, s]) => {
        setProfile(p);
        setCustomers(c);
        setProducts(pr);
        setRecent(s);
      })
      .catch(e => setError((e as Error).message));
  }, []);

  const activeCustomers = useMemo(() => customers.filter(c => Boolean(c.activo)), [customers]);
  const activeAccessCount = useMemo(() => customers.filter(c => c.accesoActivo).length, [customers]);
  const activeProducts = useMemo(() => products.filter(p => Boolean(p.activo)), [products]);

  const usedSummary = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of customers) {
      const cur = c.moneda || 'PEN';
      map[cur] = (map[cur] || 0) + Number(c.creditoUsado || 0);
    }
    const entries = Object.entries(map)
      .filter(([, v]) => v > 0)
      .sort(([a], [b]) => (a === 'PEN' ? -1 : b === 'PEN' ? 1 : a.localeCompare(b)));
    if (!entries.length) return { primary: 'S/ 0.00', extra: '' };
    const [first, ...rest] = entries;
    return {
      primary: `${currencySymbol(first[0])} ${money(first[1])}`,
      extra: rest.map(([cur, v]) => `${currencySymbol(cur)} ${money(v)}`).join(' · '),
    };
  }, [customers]);

  const availSummary = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of activeCustomers) {
      const cur = c.moneda || 'PEN';
      map[cur] = (map[cur] || 0) + Number(c.disponible || 0);
    }
    const entries = Object.entries(map).sort(([a], [b]) => (a === 'PEN' ? -1 : b === 'PEN' ? 1 : a.localeCompare(b)));
    if (!entries.length) return { primary: 'S/ 0.00', extra: '' };
    const [first, ...rest] = entries;
    return {
      primary: `${currencySymbol(first[0])} ${money(first[1])}`,
      extra: rest.map(([cur, v]) => `${currencySymbol(cur)} ${money(v)}`).join(' · '),
    };
  }, [activeCustomers]);

  const isPersonal = variant === 'DNI';
  const pageTitle = isPersonal ? 'Panel de mi negocio' : 'Panel de tu comercio';

  const quickActions = [
    {
      href: '/admin/clientes',
      title: isPersonal ? 'Personas fiadas' : 'Gestión de clientes',
      desc: 'Registra clientes, líneas de crédito, tasas y enlaces de acceso.',
      badge: `${activeCustomers.length} ${activeCustomers.length === 1 ? 'activo' : 'activos'}`,
      icon: Users,
      tint: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/80 dark:text-cyan-300',
    },
    {
      href: '/admin/productos',
      title: 'Catálogo de productos',
      desc: 'Administra precios al contado, precios de lista y modalidades.',
      badge: `${activeProducts.length} a la venta`,
      icon: Package,
      tint: 'bg-sky-50 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300',
    },
    {
      href: '/admin/pos',
      title: 'Punto de venta',
      desc: 'Asigna compras a crédito con vista previa de tasas a 7 decimales.',
      badge: 'Base 30/360',
      icon: ShoppingCart,
      tint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300',
    },
    {
      href: '/estado-cuenta',
      title: 'Cobros y reportes de corte',
      desc: 'Consulta estados de cuenta, intereses por mora y registra pagos.',
      badge: 'Sin pagos parciales',
      icon: CreditCard,
      tint: 'bg-violet-50 text-violet-700 dark:bg-violet-950/80 dark:text-violet-300',
    },
  ];

  return (
    <Shell role="ADMIN" title={pageTitle}>
      {/* Uniform 1-line intro bar matching Admin Global */}
      <div className="mb-6 flex min-h-10 flex-wrap items-center justify-between gap-4">
        <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
          {profile
            ? `${profile.comercio} · ${profile.giro} · ${profile.tipoDocumento} ${profile.documento}${profile.ownerDni ? ` (Titular DNI ${profile.ownerDni})` : ''}`
            : 'Resumen operativo de clientes, catálogo, ventas a crédito y cobros de tu negocio.'}
        </p>
        <Link
          href="/admin/pos"
          className="workspace-primary-button !w-auto !min-h-10 px-4 text-sm"
        >
          <Plus size={16} />
          <span>Registrar venta</span>
        </Link>
      </div>

      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-300">
          {error}
        </p>
      )}

      {/* 4 KPI cards (identical visual language to Admin Global) */}
      <section className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Resumen del negocio">
        <div className="dashboard-card flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {isPersonal ? 'Personas fiadas' : 'Clientes activos'}
            </p>
            <p className="mt-1.5 text-3xl font-bold text-slate-900 dark:text-white">{activeCustomers.length}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {activeAccessCount} con portal activo · {customers.length} totales
            </p>
          </div>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-950/80 dark:text-cyan-300">
            <Users size={20} />
          </span>
        </div>

        <div className="dashboard-card flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Catálogo activo</p>
            <p className="mt-1.5 text-3xl font-bold text-slate-900 dark:text-white">{activeProducts.length}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">de {products.length} productos registrados</p>
          </div>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300">
            <Package size={20} />
          </span>
        </div>

        <div className="dashboard-card flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Crédito en calle</p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{usedSummary.primary}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {usedSummary.extra ? `+ ${usedSummary.extra} · Capital vigente` : 'Capital financiado vigente'}
            </p>
          </div>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/80 dark:text-amber-400">
            <Wallet size={20} />
          </span>
        </div>

        <div className="dashboard-card flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Línea disponible</p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">{availSummary.primary}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {availSummary.extra ? `+ ${availSummary.extra} · Cupo activo` : 'Cupo disponible de clientes activos'}
            </p>
          </div>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-400">
            <CheckCircle2 size={20} />
          </span>
        </div>
      </section>

      {/* 2-Column Content: Quick Actions + Recent Credit Sales */}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        {/* Left: Quick navigation cards + Store Identity card */}
        <div className="space-y-5">
          <section className="grid gap-4 sm:grid-cols-2" aria-label="Módulos del comercio">
            {quickActions.map(item => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="dashboard-card group flex flex-col justify-between gap-4 transition hover:-translate-y-0.5 hover:border-cyan-300 dark:hover:border-cyan-800"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${item.tint}`}>
                      <Icon size={20} />
                    </span>
                    <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {item.badge}
                    </span>
                  </div>
                  <div>
                    <h2 className="flex items-center justify-between text-base font-bold text-slate-900 group-hover:text-cyan-700 dark:text-white dark:group-hover:text-cyan-300">
                      <span>{item.title}</span>
                      <ArrowUpRight size={16} className="text-slate-400 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-cyan-600 dark:group-hover:text-cyan-400" />
                    </h2>
                    <p className="mt-1.5 text-xs leading-5 text-slate-500 dark:text-slate-400">{item.desc}</p>
                  </div>
                </Link>
              );
            })}
          </section>

          {/* Identity Strip */}
          {profile && (
            <section className="dashboard-card flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-cyan-50 text-cyan-700 dark:bg-cyan-950/80 dark:text-cyan-300">
                  {isPersonal ? <Store size={20} /> : <Building2 size={20} />}
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{profile.comercio}</h3>
                    <span className="inline-flex rounded-full bg-cyan-50 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-800 ring-1 ring-cyan-200 dark:bg-cyan-950/70 dark:text-cyan-300 dark:ring-cyan-800">
                      {isPersonal ? 'Negocio DNI' : 'Comercio RUC'}
                    </span>
                    <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {profile.giro}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {profile.tipoDocumento} <span className="font-mono">{profile.documento}</span> · {profile.email}
                  </p>
                </div>
              </div>
              <span className="status-pill status-active">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Comercio activo
              </span>
            </section>
          )}
        </div>

        {/* Right: Recent Credit Sales */}
        <section className="dashboard-card overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-950/80 dark:text-cyan-300">
                <ReceiptText size={18} />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Últimas compras al fiado</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Actividad reciente de tu punto de venta.</p>
              </div>
            </div>
            <Link href="/admin/pos" className="text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-400">
              Ir al POS →
            </Link>
          </div>

          {recent.length === 0 ? (
            <div className="flex min-h-[260px] flex-col items-center justify-center px-6 py-10 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                <ReceiptText size={22} />
              </span>
              <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">Aún no hay ventas registradas</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Registra la primera venta a crédito desde el Punto de Venta.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Cliente / Producto</th>
                    <th className="px-3 py-3">Fecha</th>
                    <th className="px-3 py-3 text-right">Monto</th>
                    <th className="px-4 py-3 text-right">Plazo</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map(sale => (
                    <tr key={sale.id} className="border-t border-slate-200 dark:border-slate-800">
                      <td className="px-4 py-3">
                        <span className="block font-semibold text-slate-900 dark:text-white">{sale.cliente}</span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">{sale.cantidad} × {sale.producto}</span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-slate-600 dark:text-slate-300">{displayDate(sale.fechaCompra)}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-slate-900 dark:text-white">
                        {currencySymbol(sale.moneda)} {money(Number(sale.monto))}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {sale.plazo === 1 ? 'Fin de mes' : `${sale.plazo} cuotas`}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </Shell>
  );
}
