'use client';
import { Suspense, useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  CreditCard,
  Percent,
  Printer,
  ShieldCheck,
  Wallet,
  WalletCards,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import Shell from '@/components/Shell';
import HelpTip from '@/components/HelpTip';
import { api, post, getSession, money, today, currencySymbol, Session } from '@/lib/api';

type Row = {
  sale_id: number;
  n: number;
  due: string;
  delCiclo: boolean;
  fechaCompra: string;
  diasTranscurridos: number;
  diasGracia?: number;
  producto: string;
  cantidad: number;
  plazoTotal: number;
  montoVenta: number;
  montoCuota: number;
  diasMora: number;
  mora: number;
  pendInteres: number;
  pendCapital: number;
  totalExigible: number;
  imputado: { mora: number; interes: number; capital: number };
};

type Statement = {
  cliente: { nombre: string; moneda: string; lmc: number; disponible: number };
  tasas?: {
    tipo: string;
    pactada: number;
    capitalizacion: number;
    teaPct: string;
    temPct: string;
    tedPct: string;
    tipoMora: string;
    pactadaMora: number;
    teaMoraPct: string;
    tedMoraPct: string;
  };
  fechaEfectiva: string;
  fechaCorteReporte: string;
  fechaPagoCiclo: string;
  vistaPrevia: boolean;
  detalle: Row[];
  itemsMora: {
    concepto: string;
    saleId: number;
    cuota: number;
    producto: string;
    vencimiento: string;
    diasMora: number;
    base: number;
    mora: number;
    tasa: number;
    tipoTasa: string;
    tedMoraPct?: string;
  }[];
  totales: {
    mora: number;
    interes: number;
    capital: number;
    deudaExigible: number;
    interesFecha: number;
    moraFecha: number;
    totalFecha: number;
    pendienteFuturo: number;
    exigible: number;
  };
};

type Customer = { id: number; nombre: string; dni: string };

const COLUMNS: [string, string, 'left' | 'right'][] = [
  ['Compra / detalle', 'Producto, cantidad y número de cuota del cronograma.', 'left'],
  ['Monto', 'Monto original de esta cuota: capital más interés programado.', 'right'],
  ['Días', 'Días comerciales 30/360 entre la fecha de compra y la fecha de vencimiento pactada de esta cuota.', 'right'],
  ['Interés', 'Interés pendiente de esta cuota, según el cronograma calculado con la tasa pactada.', 'right'],
  ['Vence', 'Fecha de vencimiento pactada para esta cuota.', 'left'],
  ['Días mora', 'Días comerciales de atraso al día de la consulta.', 'right'],
  ['Mora', 'Interés moratorio calculado sobre la deuda vencida.', 'right'],
  ['A pagar', 'Saldo de la cuota más el interés moratorio calculado.', 'right'],
];

const formatDate = (value: string) => {
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString('es-PE');
};

const inputCls =
  'mt-1.5 block h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:[color-scheme:dark]';

function Cuenta({ admin }: { admin: boolean }) {
  const query = useSearchParams();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState(query.get('cliente') ?? '');
  const [date, setDate] = useState(today());
  const [payment, setPayment] = useState(0);
  const [data, setData] = useState<Statement | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!admin) return;
    api<Customer[]>('/customers')
      .then(items => {
        setCustomers(items);
        setCustomerId(current => current || (items[0] ? String(items[0].id) : ''));
      })
      .catch(cause => setError((cause as Error).message));
  }, [admin]);

  const load = useCallback(async () => {
    const id = admin ? customerId : 'me';
    if (!id) {
      setData(null);
      return;
    }
    try {
      const suffix = new URLSearchParams({ fecha: date });
      if (payment > 0) suffix.set('pago', String(payment));
      setData(await api<Statement>(`/statement/${id}?${suffix.toString()}`));
      setError('');
    } catch (cause) {
      setError((cause as Error).message);
    }
  }, [admin, customerId, date, payment]);

  useEffect(() => {
    load();
  }, [load]);

  const cycleTotal = Number(data?.totales.totalFecha ?? 0);
  const exactPayment = payment > 0 && Math.abs(payment - cycleTotal) < 0.005;

  async function confirmPayment() {
    if (!customerId || !exactPayment) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await post('/payments', { customerId: Number(customerId), fecha: date, monto: payment });
      setNotice('Pago registrado y aplicado a la deuda.');
      setPayment(0);
      await load();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const currency = currencySymbol(data?.cliente.moneda);
  const lmc = Number(data?.cliente.lmc ?? 0);
  const disponible = Number(data?.cliente.disponible ?? 0);
  const usado = Math.max(0, lmc - disponible);
  const usedPct = lmc > 0 ? Math.min(100, Math.round((usado / lmc) * 100)) : 0;
  const hasMora = Number(data?.totales.moraFecha ?? 0) > 0;

  return (
    <div className="space-y-5">
      {/* Uniform 1-line intro bar matching Admin Global */}
      <div className="print-hide mb-6 flex min-h-10 flex-wrap items-center justify-between gap-4">
        <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
          {admin
            ? 'Consulta estados de cuenta al corte, revisa intereses por mora y registra pagos completos del ciclo.'
            : 'Consulta tus compras al fiado, fechas de vencimiento, tasas pactadas y saldo disponible en base 30/360.'}
        </p>
        {data && (
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-cyan-300 hover:bg-cyan-50/70 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-cyan-700 dark:hover:bg-slate-800"
          >
            <Printer size={15} />
            Imprimir / Guardar PDF
          </button>
        )}
      </div>

      {/* Controls Bar */}
      <section className="dashboard-card print-hide">
        <div className="flex flex-wrap items-end gap-3.5">
          {admin && (
            <div className="min-w-[220px] flex-[1.3]">
              <label htmlFor="statement-customer" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Cliente
              </label>
              <select
                id="statement-customer"
                value={customerId}
                onChange={event => {
                  setCustomerId(event.target.value);
                  setPayment(0);
                }}
                disabled={!customers.length}
                className={inputCls}
              >
                {customers.map(customer => (
                  <option key={customer.id} value={customer.id}>
                    {customer.nombre} · DNI {customer.dni}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className={admin ? 'min-w-[180px] flex-1' : 'min-w-[220px] max-w-xs flex-1'}>
            <label htmlFor="statement-date" className="inline-flex items-center text-xs font-semibold text-slate-700 dark:text-slate-300">
              Fecha efectiva de pago
              <HelpTip text="Fecha a la que se calcula el saldo y la mora. No puede ser posterior a hoy." />
            </label>
            <input
              id="statement-date"
              type="date"
              max={today()}
              value={date}
              onChange={event => setDate(event.target.value)}
              className={inputCls}
            />
          </div>

          {admin ? (
            <>
              <div className="min-w-[180px] flex-1">
                <label htmlFor="statement-payment" className="inline-flex items-center text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Pago a registrar ({currency})
                  <HelpTip text="No se aceptan pagos parciales: el monto debe ser el total a pagar del ciclo. Se imputa primero a la mora, luego al interés y finalmente al capital." />
                </label>
                <input
                  id="statement-payment"
                  type="number"
                  min={0}
                  step="0.01"
                  value={payment}
                  onChange={event => setPayment(Math.max(0, Number(event.target.value)))}
                  className={inputCls}
                />
              </div>
              <button
                type="button"
                onClick={() => setPayment(cycleTotal)}
                disabled={cycleTotal <= 0}
                className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:border-cyan-300 hover:bg-cyan-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-cyan-700"
              >
                Usar total del ciclo
              </button>
              <button
                type="button"
                onClick={confirmPayment}
                disabled={busy || !exactPayment || !customerId}
                className="workspace-primary-button !w-auto !min-h-10 px-4 text-sm"
              >
                {busy ? 'Registrando…' : 'Registrar pago'}
              </button>
            </>
          ) : (
            <div className="ml-auto flex items-center gap-2 rounded-xl border border-cyan-200/80 bg-cyan-50/70 px-3.5 py-2.5 text-xs font-medium text-cyan-800 dark:border-cyan-900/70 dark:bg-cyan-950/50 dark:text-cyan-300">
              <ShieldCheck size={16} className="shrink-0" />
              <span>Portal de consulta · Solo lectura · Base comercial 30/360</span>
            </div>
          )}
        </div>

        {payment > 0 && admin && (
          <div
            className={`mt-3.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              exactPayment
                ? 'border-cyan-200 bg-cyan-50/80 text-cyan-900 dark:border-cyan-900/70 dark:bg-cyan-950/50 dark:text-cyan-200'
                : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200'
            }`}
          >
            {exactPayment
              ? 'Vista previa de imputación (1° mora, 2° interés, 3° capital); el pago solo se registra al pulsar «Registrar pago».'
              : `No se permiten pagos parciales. El pago de este ciclo debe ser exactamente ${currency} ${money(cycleTotal)}.`}
          </div>
        )}
      </section>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-300"
        >
          <AlertCircle size={16} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300"
        >
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {data && (
        <>
          {/* Account Hero + Credit Utilization Card */}
          <section className="dashboard-card flex flex-wrap items-center justify-between gap-5">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-cyan-50 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-cyan-800 ring-1 ring-cyan-200 dark:bg-cyan-950/70 dark:text-cyan-300 dark:ring-cyan-800">
                  Reporte de cuenta · Base 30/360
                </span>
                <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  Moneda {data.cliente.moneda}
                </span>
              </div>

              <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                {data.cliente.nombre}
              </h2>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar size={13} className="text-cyan-600 dark:text-cyan-400" />
                  Consultado al <strong className="text-slate-700 dark:text-slate-200">{formatDate(date)}</strong>
                </span>
                <span>
                  Corte: <strong className="text-slate-700 dark:text-slate-200">{formatDate(data.fechaCorteReporte)}</strong>
                </span>
                <span>
                  Pago pactado: <strong className="text-slate-700 dark:text-slate-200">{formatDate(data.fechaPagoCiclo)}</strong>
                </span>
              </div>

              {/* 7-decimal rates pills */}
              {data.tasas && (
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                  <span className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                    <strong className="text-slate-800 dark:text-slate-100">
                      Compensatoria ({data.tasas.tipo} {data.tasas.pactada}%
                      {data.tasas.tipo === 'TNA' ? ` cap. ${data.tasas.capitalizacion}d` : ''}):
                    </strong>
                    <span className="font-mono">TEA {data.tasas.teaPct}%</span>
                    <span>·</span>
                    <span className="font-mono">TEM {data.tasas.temPct}%</span>
                    <span>·</span>
                    <span className="font-mono">TED {data.tasas.tedPct}%</span>
                  </span>
                  <span className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-rose-200/70 bg-rose-50/50 px-2.5 py-1 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                    <strong>
                      Moratoria ({data.tasas.tipoMora} {data.tasas.pactadaMora}%):
                    </strong>
                    <span className="font-mono">TEA {data.tasas.teaMoraPct}%</span>
                    <span>·</span>
                    <span className="font-mono">TEDm {data.tasas.tedMoraPct}%</span>
                  </span>
                </div>
              )}
            </div>

            {/* Credit Line Gauge Box */}
            <div className="w-full min-w-[260px] rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/70 sm:w-auto">
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Línea disponible
                </span>
                <strong className="text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {currency} {money(disponible)}
                </strong>
              </div>
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all ${
                    usedPct > 85 ? 'bg-amber-500' : 'bg-gradient-to-r from-cyan-500 to-sky-500'
                  }`}
                  style={{ width: `${usedPct}%` }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>
                  Usado: <strong className="text-slate-700 dark:text-slate-200">{currency} {money(usado)}</strong> ({usedPct}%)
                </span>
                <span>
                  LMC: <strong className="text-slate-700 dark:text-slate-200">{currency} {money(lmc)}</strong>
                </span>
              </div>
            </div>
          </section>

          {/* 4 KPI Summary Cards (Admin Global branding) */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Totales del estado de cuenta">
            <div className="dashboard-card flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Interés del ciclo
                </p>
                <p className="mt-1.5 truncate text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {currency} {money(Number(data.totales.interesFecha))}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Interés compensatorio pendiente</p>
              </div>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-950/80 dark:text-cyan-300">
                <Percent size={20} />
              </span>
            </div>

            <div className="dashboard-card flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Interés moratorio
                </p>
                <p
                  className={`mt-1.5 truncate text-2xl font-bold tabular-nums ${
                    hasMora ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {currency} {money(Number(data.totales.moraFecha))}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {hasMora ? `${data.itemsMora.length} ítem(s) con atraso` : 'Sin atrasos a la fecha'}
                </p>
              </div>
              <span
                className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                  hasMora
                    ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/80 dark:text-rose-400'
                    : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-400'
                }`}
              >
                <AlertTriangle size={20} />
              </span>
            </div>

            <div className="dashboard-card flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Deuda exigible
                </p>
                <p className="mt-1.5 truncate text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {currency} {money(Number(data.totales.deudaExigible))}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Capital e interés del ciclo</p>
              </div>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300">
                <Wallet size={20} />
              </span>
            </div>

            <div className="dashboard-card flex items-start justify-between gap-3 !border-cyan-300 !bg-cyan-50/60 dark:!border-cyan-800/80 dark:!bg-cyan-950/40">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-cyan-800 dark:text-cyan-300">
                  Total a pagar ({formatDate(data.fechaPagoCiclo)})
                </p>
                <p className="mt-1.5 truncate text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {currency} {money(Number(data.totales.totalFecha))}
                </p>
                <p className="mt-1 text-xs text-cyan-800/80 dark:text-cyan-300/80">Pago completo requerido</p>
              </div>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/90 text-cyan-700 shadow-sm dark:bg-cyan-900/60 dark:text-cyan-200">
                <CreditCard size={20} />
              </span>
            </div>
          </section>

          {/* Table 1: Compras y cuotas */}
          <section className="dashboard-card overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-950/80 dark:text-cyan-300">
                  <WalletCards size={19} />
                </span>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">Compras y cuotas</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    El interés corresponde al cronograma acordado; la mora se calcula a la fecha consultada.
                  </p>
                </div>
              </div>
              <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {data.detalle.length} {data.detalle.length === 1 ? 'ítem' : 'ítems'}
              </span>
            </div>

            {data.detalle.length === 0 ? (
              <div className="flex min-h-[200px] flex-col items-center justify-center px-6 py-10 text-center">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                  <WalletCards size={22} />
                </span>
                <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">Sin compras pendientes</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Esta cuenta no tiene cuotas ni consumos pendientes por pagar.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[940px] text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                    <tr>
                      {COLUMNS.map(([label, help, align]) => (
                        <th
                          key={label}
                          className={`whitespace-nowrap px-4 py-3 ${align === 'right' ? 'text-right' : 'text-left'}`}
                        >
                          <span className="inline-flex items-center">
                            {label}
                            <HelpTip text={help} />
                          </span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.detalle.map(row => (
                      <tr key={`${row.sale_id}-${row.n}`} className="border-t border-slate-200 dark:border-slate-800">
                        <td className="px-4 py-3">
                          <span className="block font-semibold text-slate-900 dark:text-white">
                            {formatDate(row.fechaCompra)} · {row.cantidad} × {row.producto}
                          </span>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span>
                              Compra #{row.sale_id} ·{' '}
                              {row.plazoTotal === 1 ? 'Pago único' : `Cuota ${row.n} de ${row.plazoTotal}`}
                            </span>
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                row.delCiclo
                                  ? 'bg-cyan-50 text-cyan-800 dark:bg-cyan-950/70 dark:text-cyan-300'
                                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                            >
                              {row.delCiclo ? 'En este ciclo' : 'Cuota futura'}
                            </span>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                          {currency} {money(Number(row.montoCuota))}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                          {row.diasTranscurridos}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                          {currency} {money(Number(row.pendInteres))}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600 dark:text-slate-300">
                          {formatDate(row.due)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                          {row.diasMora > 0 ? (
                            <span className="inline-flex rounded-full bg-rose-50 px-2 py-0.5 font-semibold text-rose-700 dark:bg-rose-950/80 dark:text-rose-300">
                              {row.diasMora}
                            </span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500">0</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                          {row.mora > 0 ? (
                            <span className="font-semibold text-rose-600 dark:text-rose-400">
                              {currency} {money(Number(row.mora))}
                            </span>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400">{currency} 0.00</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums text-slate-900 dark:text-white">
                          {currency} {money(Number(row.totalExigible))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Table 2: Intereses por mora (separate required item) */}
          {data.itemsMora.length > 0 && (
            <section className="dashboard-card overflow-hidden !border-rose-200/90 p-0 dark:!border-rose-900/60">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rose-200/70 bg-rose-50/40 px-5 py-4 dark:border-rose-900/50 dark:bg-rose-950/20">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-950/90 dark:text-rose-300">
                    <AlertTriangle size={19} />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">Intereses por mora</h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Ítem separado: interés moratorio sobre lo que debió pagarse en cada vencimiento, por los días de atraso.
                    </p>
                  </div>
                </div>
                <span className="inline-flex rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-semibold text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                  {data.itemsMora.length} vencido(s)
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Concepto</th>
                      <th className="px-4 py-3">Vencimiento</th>
                      <th className="px-4 py-3 text-right">Días mora</th>
                      <th className="px-4 py-3 text-right">Base</th>
                      <th className="px-4 py-3">Tasa moratoria</th>
                      <th className="px-4 py-3 text-right">Interés por mora</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.itemsMora.map(item => (
                      <tr key={`m-${item.saleId}-${item.cuota}`} className="border-t border-slate-200 dark:border-slate-800">
                        <td className="px-4 py-3">
                          <span className="block font-semibold text-slate-900 dark:text-white">{item.concepto}</span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            Compra #{item.saleId} · {item.producto} · cuota {item.cuota}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600 dark:text-slate-300">
                          {formatDate(item.vencimiento)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                          <span className="inline-flex rounded-full bg-rose-50 px-2.5 py-0.5 font-semibold text-rose-700 dark:bg-rose-950/80 dark:text-rose-300">
                            {item.diasMora} días
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                          {currency} {money(Number(item.base))}
                        </td>
                        <td className="px-4 py-3">
                          <span className="block font-medium text-slate-800 dark:text-slate-200">
                            {item.tipoTasa} {item.tasa}%
                          </span>
                          {item.tedMoraPct && (
                            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              TEDm {item.tedMoraPct}%
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums text-rose-600 dark:text-rose-400">
                          {currency} {money(Number(item.mora))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {Number(data.totales.pendienteFuturo) > 0 && (
            <p className="text-right text-xs text-slate-500 dark:text-slate-400">
              Saldo pendiente de cuotas futuras:{' '}
              <strong className="text-slate-700 dark:text-slate-200">
                {currency} {money(Number(data.totales.pendienteFuturo))}
              </strong>
              . No está incluido en el total exigible de este ciclo.
            </p>
          )}
        </>
      )}
    </div>
  );
}

export default function EstadoCuenta() {
  const [role, setRole] = useState<Session['role'] | null>(null);
  useEffect(() => {
    const session = getSession();
    setRole(session ? session.role : 'CLIENTE');
  }, []);
  if (!role) return null;
  const pageTitle = role === 'ADMIN' ? 'Cobros y reportes de corte' : 'Mi estado de cuenta';
  return (
    <Shell role={role} title={pageTitle}>
      <Suspense>
        <Cuenta admin={role === 'ADMIN'} />
      </Suspense>
    </Shell>
  );
}
