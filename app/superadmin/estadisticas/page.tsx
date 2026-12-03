'use client';
import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Coins,
  ShoppingBag,
  Store as StoreIcon,
  TrendingUp,
  Users,
} from 'lucide-react';
import Shell from '@/components/Shell';
import { api } from '@/lib/api';

type PlatformStats = {
  fechaReferencia: string;
  summary: {
    comerciosTotal: number;
    comerciosActivos: number;
    comerciosDesactivados: number;
    comerciosRuc: number;
    comerciosDni: number;
    clientesTotal: number;
    clientesActivos: number;
    clientesConAcceso: number;
    clientesSinClave: number;
    productosTotal: number;
    ventasTotal: number;
    pagosTotal: number;
  };
  portfolio: Array<{
    moneda: 'PEN' | 'USD';
    clientes: number;
    lmcTotal: number;
    capitalPendiente: number;
    interesPendiente: number;
    cuotasPendientes: number;
    cuotasVencidas: number;
    montoVencido: number;
    totalVentas: number;
    totalPagado: number;
  }>;
  byGiro: Array<{
    giro: string;
    comercios: number;
    clientes: number;
    ventas: number;
  }>;
  topStores: Array<{
    id: number;
    nombre: string;
    giro: string;
    tipoDocumento: 'DNI' | 'RUC';
    documento: string;
    status: string;
    clientes: number;
    productos: number;
    ventas: number;
    pagos: number;
  }>;
};

const fmtMoney = (value: number, moneda: 'PEN' | 'USD') => {
  const prefix = moneda === 'USD' ? 'USD ' : 'S/ ';
  return `${prefix}${Number(value || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export default function SuperadminEstadisticas() {
  const [data, setData] = useState<PlatformStats | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api<PlatformStats>('/platform/stats')
      .then(res => { setData(res); setError(''); })
      .catch(e => setError((e as Error).message));
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const onUpdated = () => load();
    window.addEventListener('fiado:platform-updated', onUpdated);
    return () => window.removeEventListener('fiado:platform-updated', onUpdated);
  }, [load]);

  const s = data?.summary;
  const activationPct = s && s.clientesTotal > 0 ? Math.round((s.clientesConAcceso / s.clientesTotal) * 100) : 0;
  const totalOverdue = (data?.portfolio || []).reduce((acc, p) => acc + Number(p.cuotasVencidas || 0), 0);
  const totalPendingInst = (data?.portfolio || []).reduce((acc, p) => acc + Number(p.cuotasPendientes || 0), 0);
  const maxGiroCount = Math.max(1, ...(data?.byGiro || []).map(g => Number(g.comercios || 0)));

  return (
    <Shell role="SUPERADMIN" title="Estadísticas globales">
      <div className="mb-6 flex min-h-10 flex-wrap items-center justify-between gap-4">
        <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
          Métricas financieras y operativas de la red Fiado al corte <strong className="text-slate-800 dark:text-slate-100">{data?.fechaReferencia || '—'}</strong>.
        </p>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-500/15 px-3 py-1 text-xs font-semibold text-cyan-800 dark:text-cyan-300">
          <Coins size={14} />
          Cartera PEN + USD
        </span>
      </div>

      {error && (
        <p role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-300">
          {error}
        </p>
      )}

      {!data && !error ? (
        <div className="dashboard-card text-sm text-slate-500 dark:text-slate-400">Cargando estadísticas de la plataforma…</div>
      ) : s ? (
        <div className="space-y-6">
          {/* KPIs principales */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="dashboard-card flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Comercios activos</p>
                <p className="mt-1.5 text-3xl font-bold text-slate-900 dark:text-white">{s.comerciosActivos}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{s.comerciosRuc} RUC · {s.comerciosDni} DNI ({s.comerciosTotal} totales)</p>
              </div>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-950/80 dark:text-cyan-300">
                <StoreIcon size={20} />
              </span>
            </div>

            <div className="dashboard-card flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Clientes y activación</p>
                <p className="mt-1.5 text-3xl font-bold text-slate-900 dark:text-white">{s.clientesTotal}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{s.clientesConAcceso} con clave ({activationPct}%) · {s.clientesSinClave} pendientes</p>
              </div>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300">
                <Users size={20} />
              </span>
            </div>

            <div className="dashboard-card flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Operaciones registradas</p>
                <p className="mt-1.5 text-3xl font-bold text-slate-900 dark:text-white">{s.ventasTotal}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{s.productosTotal} productos · {s.pagosTotal} pagos</p>
              </div>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300">
                <ShoppingBag size={20} />
              </span>
            </div>

            <div className="dashboard-card flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Cuotas en mora</p>
                <p className={`mt-1.5 text-3xl font-bold ${totalOverdue > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {totalOverdue}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">de {totalPendingInst} cuotas pendientes</p>
              </div>
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                totalOverdue > 0
                  ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/80 dark:text-rose-400'
                  : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/80 dark:text-emerald-400'
              }`}>
                {totalOverdue > 0 ? <AlertTriangle size={20} /> : <CheckCircle2 size={20} />}
              </span>
            </div>
          </section>

          {/* Cartera por moneda */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <TrendingUp size={18} className="text-cyan-600 dark:text-cyan-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Cartera financiera por moneda</h2>
            </div>

            {data.portfolio.length === 0 ? (
              <div className="dashboard-card text-sm text-slate-500 dark:text-slate-400">
                Aún no hay líneas de crédito asignadas a clientes.
              </div>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {data.portfolio.map(p => {
                  const usedPct = p.lmcTotal > 0 ? Math.min(100, Math.round((p.capitalPendiente / p.lmcTotal) * 100)) : 0;
                  return (
                    <div key={p.moneda} className="dashboard-card space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <span className="inline-flex rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-xs font-bold text-cyan-800 dark:text-cyan-300">
                            {p.moneda === 'USD' ? 'Dólares (USD)' : 'Soles (PEN)'}
                          </span>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {p.clientes} cliente{p.clientes === 1 ? '' : 's'} con línea en {p.moneda}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">Capital pendiente</p>
                          <p className="text-xl font-extrabold text-slate-900 dark:text-white">{fmtMoney(p.capitalPendiente, p.moneda)}</p>
                        </div>
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="text-slate-500 dark:text-slate-400">Utilización sobre LMC total ({fmtMoney(p.lmcTotal, p.moneda)})</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">{usedPct}%</span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all"
                            style={{ width: `${usedPct}%` }}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                        <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-950/60">
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">Ventas totales</p>
                          <p className="mt-0.5 font-bold text-slate-900 dark:text-white">{fmtMoney(p.totalVentas, p.moneda)}</p>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-950/60">
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">Interés pendiente</p>
                          <p className="mt-0.5 font-bold text-slate-900 dark:text-white">{fmtMoney(p.interesPendiente, p.moneda)}</p>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-950/60">
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">Total cobrado</p>
                          <p className="mt-0.5 font-bold text-emerald-700 dark:text-emerald-400">{fmtMoney(p.totalPagado, p.moneda)}</p>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-950/60">
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">Monto vencido</p>
                          <p className={`mt-0.5 font-bold ${p.cuotasVencidas > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-700 dark:text-slate-300'}`}>
                            {fmtMoney(p.montoVencido, p.moneda)}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Distribución por rubro + Ranking de comercios */}
          <section className="grid gap-5 lg:grid-cols-5">
            <div className="dashboard-card lg:col-span-2">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BarChart3 size={18} className="text-cyan-600 dark:text-cyan-400" />
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">Comercios por rubro</h2>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400">{data.byGiro.length} rubros</span>
              </div>

              <div className="space-y-3">
                {data.byGiro.map(item => {
                  const pct = Math.max(10, Math.round((Number(item.comercios) / maxGiroCount) * 100));
                  return (
                    <div key={item.giro} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{item.giro}</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {item.comercios} tienda{item.comercios === 1 ? '' : 's'} · {item.clientes} cliente{item.clientes === 1 ? '' : 's'} · {item.ventas} venta{item.ventas === 1 ? '' : 's'}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-sky-500" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="dashboard-card overflow-hidden p-0 lg:col-span-3">
              <div className="border-b border-slate-200 p-4 dark:border-slate-800">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Ranking de comercios</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Ordenados por volumen de clientes con crédito y ventas registradas.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[540px] text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Comercio</th>
                      <th className="px-4 py-3">Documento</th>
                      <th className="px-4 py-3 text-right">Clientes</th>
                      <th className="px-4 py-3 text-right">Productos</th>
                      <th className="px-4 py-3 text-right">Ventas</th>
                      <th className="px-4 py-3 text-right">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {data.topStores.map(st => (
                      <tr key={st.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
                        <td className="px-4 py-3">
                          <span className="block font-semibold text-slate-900 dark:text-white">{st.nombre}</span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">{st.giro}</span>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-300">
                          {st.tipoDocumento} {st.documento}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-900 dark:text-white">{st.clientes}</td>
                        <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300">{st.productos}</td>
                        <td className="px-4 py-3 text-right font-semibold text-cyan-700 dark:text-cyan-300">{st.ventas}</td>
                        <td className="px-4 py-3 text-right">
                          <span className={`status-pill ${
                            st.status === 'ACTIVE'
                              ? 'status-active'
                              : st.status === 'PENDING'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                                : 'status-disabled'
                          }`}>
                            {st.status === 'ACTIVE' ? 'Activa' : st.status === 'PENDING' ? 'Pendiente' : 'Inactiva'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>
      ) : null}
    </Shell>
  );
}
