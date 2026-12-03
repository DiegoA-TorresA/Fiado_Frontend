'use client';
import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  ExternalLink,
  KeyRound,
  Receipt,
} from 'lucide-react';
import Shell from '@/components/Shell';
import { api, getSession, setSession, withBase, Session } from '@/lib/api';

type ActivityStats = {
  fechaReferencia: string;
  overdueItems: Array<{
    installmentId: number;
    saleId: number;
    cuota: number;
    dueDate: string;
    diasAtraso: number;
    saldoCapital: number;
    saldoInteres: number;
    cliente: string;
    dni: string;
    moneda: 'PEN' | 'USD';
    comercio: string;
    storeId: number;
  }>;
  pendingAccessClients: Array<{
    id: number;
    nombre: string;
    dni: string;
    moneda: 'PEN' | 'USD';
    lmc: number;
    comercio: string;
    storeId: number;
  }>;
  recentSales: Array<{
    id: number;
    fechaCompra: string;
    cantidad: number;
    monto: number;
    plazo: number;
    cliente: string;
    moneda: 'PEN' | 'USD';
    comercio: string;
    producto: string;
  }>;
};

const fmtMoney = (value: number, moneda: 'PEN' | 'USD') => {
  const prefix = moneda === 'USD' ? 'USD ' : 'S/ ';
  return `${prefix}${Number(value || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export default function SuperadminActividad() {
  const [data, setData] = useState<ActivityStats | null>(null);
  const [error, setError] = useState('');
  const [busyStore, setBusyStore] = useState<number | null>(null);

  const load = useCallback(() => {
    api<ActivityStats>('/platform/stats')
      .then(res => { setData(res); setError(''); })
      .catch(e => setError((e as Error).message));
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const onUpdated = () => load();
    window.addEventListener('fiado:platform-updated', onUpdated);
    return () => window.removeEventListener('fiado:platform-updated', onUpdated);
  }, [load]);

  async function openStorePanel(storeId: number) {
    setError('');
    setBusyStore(storeId);
    try {
      const session = await api<Session>(`/platform/stores/${storeId}/assume`, { method: 'POST' });
      const globalSession = getSession();
      if (!globalSession || globalSession.role !== 'SUPERADMIN') throw new Error('Sesión global no disponible.');
      localStorage.setItem('superadmin-session', JSON.stringify(globalSession));
      setSession(session);
      window.location.href = withBase(session.tipoDocumento === 'DNI' ? '/negocio-personal' : '/comercio');
    } catch (e) {
      setError((e as Error).message);
      setBusyStore(null);
    }
  }

  return (
    <Shell role="SUPERADMIN" title="Actividad y alertas">
      <div className="mb-6 flex min-h-10 flex-wrap items-center justify-between gap-4">
        <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
          Seguimiento en vivo de cuotas vencidas, accesos pendientes y últimas ventas al fiado.
        </p>
      </div>

      {error && (
        <p role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-300">
          {error}
        </p>
      )}

      {!data && !error ? (
        <div className="dashboard-card text-sm text-slate-500 dark:text-slate-400">Cargando actividad reciente…</div>
      ) : data ? (
        <div className="space-y-6">
          {/* Resumen rápido */}
          <section className="grid gap-4 sm:grid-cols-3">
            <div className="dashboard-card flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Cuotas con mora</p>
                <p className={`mt-1.5 text-3xl font-bold ${data.overdueItems.length > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {data.overdueItems.length}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Vencidas al {data.fechaReferencia}</p>
              </div>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/80 dark:text-rose-400">
                <AlertTriangle size={20} />
              </span>
            </div>

            <div className="dashboard-card flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Claves por activar</p>
                <p className="mt-1.5 text-3xl font-bold text-amber-600 dark:text-amber-400">{data.pendingAccessClients.length}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Clientes sin contraseña creada</p>
              </div>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/80 dark:text-amber-400">
                <KeyRound size={20} />
              </span>
            </div>

            <div className="dashboard-card flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Ventas recientes</p>
                <p className="mt-1.5 text-3xl font-bold text-slate-900 dark:text-white">{data.recentSales.length}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Últimos registros de crédito</p>
              </div>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-950/80 dark:text-cyan-300">
                <Receipt size={20} />
              </span>
            </div>
          </section>

          {/* Cuotas vencidas */}
          <section className="dashboard-card overflow-hidden p-0">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/80 dark:text-rose-400">
                  <AlertTriangle size={18} />
                </span>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">Cuotas vencidas con mora ({data.overdueItems.length})</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Cuotas pendientes cuya fecha de pago ya pasó.</p>
                </div>
              </div>
            </div>

            {data.overdueItems.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">No existen cuotas vencidas en la plataforma.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Cliente</th>
                      <th className="px-4 py-3">Comercio</th>
                      <th className="px-4 py-3">Vencimiento</th>
                      <th className="px-4 py-3">Atraso</th>
                      <th className="px-4 py-3 text-right">Saldo (Cap. + Int.)</th>
                      <th className="px-4 py-3 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {data.overdueItems.map(item => (
                      <tr key={item.installmentId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
                        <td className="px-4 py-3">
                          <span className="block font-semibold text-slate-900 dark:text-white">{item.cliente}</span>
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">DNI {item.dni} · Cuota #{item.cuota}</span>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-200">{item.comercio}</td>
                        <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-300">{item.dueDate}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 font-semibold text-rose-600 dark:text-rose-400">
                            <Clock size={12} />
                            {item.diasAtraso} día{item.diasAtraso === 1 ? '' : 's'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-slate-900 dark:text-white">
                          {fmtMoney(Number(item.saldoCapital) + Number(item.saldoInteres), item.moneda)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            disabled={busyStore === item.storeId}
                            onClick={() => openStorePanel(item.storeId)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 disabled:opacity-50 dark:border-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300"
                          >
                            <span>Abrir comercio</span>
                            <ExternalLink size={12} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Clientes sin clave + Últimas ventas */}
          <section className="grid gap-5 lg:grid-cols-5">
            <div className="dashboard-card overflow-hidden p-0 lg:col-span-2">
              <div className="border-b border-slate-200 p-4 dark:border-slate-800">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Pendientes de activar clave ({data.pendingAccessClients.length})</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Clientes activos que todavía no configuran su contraseña.</p>
              </div>
              {data.pendingAccessClients.length === 0 ? (
                <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">Todos los clientes ya activaron su portal.</p>
              ) : (
                <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                  {data.pendingAccessClients.map(c => (
                    <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900 dark:text-white">{c.nombre}</p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {c.comercio} · DNI {c.dni} · LMC {fmtMoney(c.lmc, c.moneda)}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                        Por activar
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="dashboard-card overflow-hidden p-0 lg:col-span-3">
              <div className="border-b border-slate-200 p-4 dark:border-slate-800">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Últimas ventas registradas</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Movimientos recientes de venta al fiado en todos los negocios.</p>
              </div>
              {data.recentSales.length === 0 ? (
                <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">Aún no se registran ventas en la plataforma.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[540px] text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-3">Fecha</th>
                        <th className="px-4 py-3">Comercio / Cliente</th>
                        <th className="px-4 py-3">Producto</th>
                        <th className="px-4 py-3">Plazo</th>
                        <th className="px-4 py-3 text-right">Monto</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {data.recentSales.map(sale => (
                        <tr key={sale.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
                          <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-300">{sale.fechaCompra}</td>
                          <td className="px-4 py-3">
                            <span className="block font-semibold text-slate-900 dark:text-white">{sale.comercio}</span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">{sale.cliente}</span>
                          </td>
                          <td className="px-4 py-3 text-slate-700 dark:text-slate-200">
                            {sale.producto} {sale.cantidad > 1 ? `×${sale.cantidad}` : ''}
                          </td>
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                            {sale.plazo === 1 ? 'Fin de mes' : `${sale.plazo} cuotas`}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-slate-900 dark:text-white">
                            {fmtMoney(sale.monto, sale.moneda)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        </div>
      ) : null}
    </Shell>
  );
}
