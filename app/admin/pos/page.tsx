'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Calculator,
  Calendar,
  CheckCircle2,
  CreditCard,
  Percent,
  ReceiptText,
  ShoppingCart,
  Wallet,
} from 'lucide-react';
import Shell from '@/components/Shell';
import HelpTip from '@/components/HelpTip';
import { api, post, money, today, currencySymbol } from '@/lib/api';

type Customer = {
  id: number;
  nombre: string;
  dni: string;
  moneda: string;
  lmc?: number;
  disponible: number;
  plazo_max: number;
  activo?: boolean | number;
};

type Product = {
  id: number;
  nombre: string;
  moneda?: string;
  precio_lista: number;
  permite_fin_mes: boolean | number;
  permite_cuotas: boolean | number;
  activo?: boolean | number;
};

type Quote = {
  customerName: string;
  currency: string;
  available: number;
  remainingAvailable: number;
  productName: string;
  unitPrice: number;
  quantity: number;
  amount: number;
  deudaCapitalizada?: number;
  date: string;
  daysToPayment: number;
  interest: number;
  total: number;
  firstPayment: number;
  firstDue: string;
  tasas?: {
    tipo: string;
    pactada: number;
    capitalizacion: number;
    teaPct: string;
    temPct: string;
    tedPct: string;
  };
  schedule: { n: number; due: string; capital: number; interes: number; total: number }[];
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

type Mode = 'endOfMonth' | 'installments';

const isAllowed = (value: boolean | number) => Boolean(value);

const displayDate = (value: string) => {
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString('es-PE');
};

const fieldCls =
  'mt-1.5 block h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:[color-scheme:dark]';

export default function POS() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [recent, setRecent] = useState<Sale[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [productId, setProductId] = useState('');
  const [date, setDate] = useState(today());
  const [quantity, setQuantity] = useState(1);
  const [mode, setMode] = useState<Mode>('endOfMonth');
  const [months, setMonths] = useState(3);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const selectedProduct = useMemo(
    () => products.find(product => String(product.id) === productId),
    [products, productId],
  );
  const selectedCustomer = useMemo(
    () => customers.find(customer => String(customer.id) === customerId),
    [customers, customerId],
  );
  const term = mode === 'endOfMonth' ? 1 : months;

  const canEndOfMonth = !selectedProduct || isAllowed(selectedProduct.permite_fin_mes);
  const canInstallments = Boolean(
    selectedProduct &&
      selectedCustomer &&
      Number(selectedCustomer.plazo_max) >= 2 &&
      isAllowed(selectedProduct.permite_cuotas),
  );

  const loadRecentAndCustomers = useCallback(async () => {
    const [allCustomers, nextSales] = await Promise.all([
      api<Customer[]>('/customers'),
      api<Sale[]>('/sales/recent?limit=8'),
    ]);
    setCustomers(allCustomers.filter(item => item.activo === undefined || Boolean(item.activo)));
    setRecent(nextSales);
  }, []);

  useEffect(() => {
    Promise.all([
      api<Customer[]>('/customers'),
      api<Product[]>('/products'),
      api<Sale[]>('/sales/recent?limit=8'),
    ])
      .then(([allCustomers, allProducts, nextSales]) => {
        const nextCustomers = allCustomers.filter(item => item.activo === undefined || Boolean(item.activo));
        const nextProducts = allProducts.filter(item => item.activo === undefined || Boolean(item.activo));
        setCustomers(nextCustomers);
        setProducts(nextProducts);
        setRecent(nextSales);
        setCustomerId(nextCustomers[0] ? String(nextCustomers[0].id) : '');
        const firstCurr = nextCustomers[0]?.moneda ?? 'PEN';
        const matchingProd = nextProducts.find(p => (p.moneda ?? 'PEN') === firstCurr) ?? nextProducts[0];
        setProductId(matchingProd ? String(matchingProd.id) : '');
        if (nextCustomers[0]) setMonths(Math.min(3, Math.max(2, Number(nextCustomers[0].plazo_max))));
        if (matchingProd && !isAllowed(matchingProd.permite_fin_mes) && isAllowed(matchingProd.permite_cuotas)) {
          setMode('installments');
        }
      })
      .catch(cause => setError((cause as Error).message));
  }, []);

  useEffect(() => {
    setQuote(null);
    if (!customerId || !productId || !date || !Number.isInteger(quantity) || quantity < 1 || term < 1) {
      setLoadingQuote(false);
      return;
    }
    let active = true;
    setLoadingQuote(true);
    const timer = window.setTimeout(async () => {
      try {
        const next = await post<Quote>('/sales/preview', {
          customerId: Number(customerId),
          productId: Number(productId),
          fechaCompra: date,
          cantidad: quantity,
          plazo: term,
        });
        if (active) {
          setQuote(next);
          setError('');
        }
      } catch (cause) {
        if (active) {
          setQuote(null);
          setError((cause as Error).message);
        }
      } finally {
        if (active) setLoadingQuote(false);
      }
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [customerId, productId, date, quantity, term]);

  function chooseProduct(value: string) {
    setProductId(value);
    const product = products.find(item => String(item.id) === value);
    if (product && !isAllowed(product.permite_fin_mes) && isAllowed(product.permite_cuotas)) {
      setMode('installments');
    } else if (product && isAllowed(product.permite_fin_mes) && !isAllowed(product.permite_cuotas)) {
      setMode('endOfMonth');
    }
  }

  function chooseCustomer(value: string) {
    setCustomerId(value);
    const customer = customers.find(item => String(item.id) === value);
    if (customer) {
      if (Number(customer.plazo_max) < 2) setMode('endOfMonth');
      setMonths(current => Math.min(Math.max(2, current), Math.max(2, Number(customer.plazo_max))));
      const matchingProd = products.find(p => (p.moneda ?? 'PEN') === customer.moneda);
      if (matchingProd && (selectedProduct?.moneda ?? 'PEN') !== customer.moneda) {
        chooseProduct(String(matchingProd.id));
      }
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setNotice('');
    if (!quote) {
      setError('Espera a que se calcule una vista previa válida antes de registrar.');
      return;
    }
    setBusy(true);
    try {
      const result = await post<{ saleId: number }>('/sales', {
        customerId: Number(customerId),
        productId: Number(productId),
        fechaCompra: date,
        cantidad: quantity,
        plazo: term,
      });
      setNotice(`Compra #${result.saleId} registrada para ${quote.customerName}.`);
      setQuantity(1);
      await loadRecentAndCustomers();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const quoteSym = currencySymbol(quote?.currency);
  const availAfterPct =
    quote && quote.available > 0
      ? Math.max(0, Math.min(100, Math.round((quote.amount / quote.available) * 100)))
      : 0;
  const monthPresets = [2, 3, 6, 12].filter(m => m <= Number(selectedCustomer?.plazo_max ?? 12));

  return (
    <Shell role="ADMIN" title="Punto de venta">
      {/* Uniform 1-line intro bar matching Admin Global */}
      <div className="mb-6 flex min-h-10 flex-wrap items-center justify-between gap-4">
        <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
          Asigna compras a crédito con vista previa del cronograma, saldo disponible y tasas derivadas a 7 decimales.
        </p>
        <span className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-cyan-200 bg-cyan-50/80 px-3.5 text-xs font-semibold text-cyan-800 dark:border-cyan-900/70 dark:bg-cyan-950/60 dark:text-cyan-300">
          <Calculator size={15} />
          Base comercial 30/360 · Método francés
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-300"
        >
          <AlertCircle size={16} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="mb-4 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300"
        >
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {(customers.length === 0 || products.length === 0) && (
        <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          Para registrar una venta necesitas al menos un{' '}
          <Link href="/admin/clientes" className="font-semibold text-cyan-800 underline underline-offset-2 dark:text-cyan-300">
            cliente activo
          </Link>{' '}
          y un{' '}
          <Link href="/admin/productos" className="font-semibold text-cyan-800 underline underline-offset-2 dark:text-cyan-300">
            producto en el catálogo
          </Link>
          .
        </div>
      )}

      {/* 2-Column POS Workspace */}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.25fr)]">
        {/* Left: Register Credit Sale Form */}
        <form onSubmit={submit} className="dashboard-card space-y-5">
          <div className="flex items-center gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-950/80 dark:text-cyan-300">
              <ShoppingCart size={19} />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Registrar compra</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Elige cliente, producto, fecha y modalidad de pago.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {/* Customer selector */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="sale-customer" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Cliente
                </label>
                {selectedCustomer && (
                  <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    Disp.: {currencySymbol(selectedCustomer.moneda)} {money(Number(selectedCustomer.disponible))} · Máx.{' '}
                    {selectedCustomer.plazo_max}m
                  </span>
                )}
              </div>
              <select
                id="sale-customer"
                value={customerId}
                onChange={event => chooseCustomer(event.target.value)}
                required
                disabled={!customers.length}
                className={fieldCls}
              >
                {customers.map(customer => (
                  <option key={customer.id} value={customer.id}>
                    {customer.nombre} · DNI {customer.dni} ({customer.moneda})
                  </option>
                ))}
              </select>
            </div>

            {/* Product selector */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="sale-product" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Producto (Precio de lista / crédito)
                </label>
                {selectedProduct && (
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Moneda {selectedProduct.moneda || 'PEN'}
                  </span>
                )}
              </div>
              <select
                id="sale-product"
                value={productId}
                onChange={event => chooseProduct(event.target.value)}
                required
                disabled={!products.length}
                className={fieldCls}
              >
                {products.map(product => (
                  <option key={product.id} value={product.id}>
                    {product.nombre} · {currencySymbol(product.moneda)} {money(Number(product.precio_lista))}
                  </option>
                ))}
              </select>
            </div>

            {/* Quantity + Purchase date */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="sale-qty" className="inline-flex items-center text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Cantidad
                  <HelpTip text="Unidades del producto. El total se calcula con el precio de lista." />
                </label>
                <input
                  id="sale-qty"
                  name="cantidad"
                  type="number"
                  min={1}
                  max={9999}
                  step={1}
                  value={quantity}
                  onChange={event => setQuantity(Math.max(1, Number(event.target.value) || 1))}
                  required
                  className={fieldCls}
                />
              </div>

              <div>
                <label htmlFor="sale-date" className="inline-flex items-center text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Fecha de compra
                  <HelpTip text="No puede ser posterior a hoy." />
                </label>
                <input
                  id="sale-date"
                  name="fechaCompra"
                  type="date"
                  max={today()}
                  value={date}
                  onChange={event => setDate(event.target.value)}
                  required
                  className={fieldCls}
                />
              </div>
            </div>

            {/* Payment Mode animated segmented switch (matches Admin Global) */}
            <fieldset>
              <legend className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                Forma de pago
              </legend>
              <div
                className="relative grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-100/95 p-1 dark:border-slate-700 dark:bg-slate-950"
                role="radiogroup"
                aria-label="Forma de pago"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-1 left-1 top-1 rounded-lg bg-white shadow-sm ring-1 ring-cyan-200/90 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] dark:bg-slate-800 dark:ring-cyan-800/70"
                  style={{
                    width: 'calc(50% - 4px)',
                    transform: mode === 'installments' ? 'translateX(100%)' : 'translateX(0)',
                  }}
                />
                <button
                  type="button"
                  role="radio"
                  aria-checked={mode === 'endOfMonth'}
                  disabled={!canEndOfMonth}
                  onClick={() => setMode('endOfMonth')}
                  className={`relative z-10 inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    mode === 'endOfMonth'
                      ? 'text-cyan-800 dark:text-cyan-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  } disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  <Calendar size={14} />
                  Fin de mes · 1 pago
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={mode === 'installments'}
                  disabled={!canInstallments}
                  onClick={() => setMode('installments')}
                  className={`relative z-10 inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    mode === 'installments'
                      ? 'text-cyan-800 dark:text-cyan-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  } disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  <CreditCard size={14} />
                  Cuotas mensuales
                </button>
              </div>
            </fieldset>

            {/* Installment months selector */}
            {mode === 'installments' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="sale-months" className="inline-flex items-center text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Número de meses
                    <HelpTip text="Máximo según el plazo acordado con el cliente." />
                  </label>
                  {monthPresets.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {monthPresets.map(preset => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setMonths(preset)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                            months === preset
                              ? 'bg-cyan-600 text-white shadow-sm'
                              : 'border border-slate-200 bg-white text-slate-600 hover:border-cyan-300 hover:text-cyan-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                          }`}
                        >
                          {preset}m
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <input
                  id="sale-months"
                  name="plazo"
                  type="number"
                  min={2}
                  max={selectedCustomer?.plazo_max ?? 60}
                  value={months}
                  onChange={event => setMonths(Math.max(2, Number(event.target.value) || 2))}
                  required
                  className={fieldCls}
                />
              </div>
            )}
          </div>

          <button
            type="submit"
            className="workspace-primary-button text-sm"
            disabled={busy || !quote || !customers.length || !products.length}
          >
            <ShoppingCart size={16} />
            <span>{busy ? 'Registrando compra…' : 'Confirmar compra'}</span>
          </button>
        </form>

        {/* Right: Financial Preview + Recent Sales */}
        <div className="space-y-5">
          {/* Card 1: Live Financial Quote Preview */}
          <section className="dashboard-card" aria-label="Vista previa de compra">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300">
                  <Calculator size={19} />
                </span>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">Vista previa financiera</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Cálculo exacto en base 30/360 antes de confirmar la venta.
                  </p>
                </div>
              </div>
              <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {term === 1 ? 'Pago único al corte' : `Francés vencido · ${term} cuotas`}
              </span>
            </div>

            {!quote ? (
              <div className="flex min-h-[190px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-8 text-center dark:border-slate-800 dark:bg-slate-950/40">
                <Calculator size={24} className="text-slate-400 dark:text-slate-500" />
                <p className="mt-2.5 text-sm font-semibold text-slate-700 dark:text-slate-300">
                  {loadingQuote ? 'Calculando simulación financiera…' : 'Completa los datos para ver la vista previa'}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Verifica moneda del cliente y producto, plazo y límite de crédito disponible.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Highlight amount & first due */}
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-cyan-200/80 bg-cyan-50/60 p-4 dark:border-cyan-900/70 dark:bg-cyan-950/40">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-cyan-800 dark:text-cyan-300">
                      {term === 1 ? 'Total a pagar a fin de mes' : `Cuota mensual fija (${term} meses)`}
                    </p>
                    <p className="mt-1 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                      {quoteSym} {money(term === 1 ? quote.total : quote.firstPayment)}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      Primer vencimiento: <strong>{displayDate(quote.firstDue)}</strong>
                    </p>
                  </div>
                  <div className="grid gap-1.5 text-right text-xs">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">Compra ({quote.quantity} × {quote.productName}): </span>
                      <strong className="text-slate-900 dark:text-white">{quoteSym} {money(quote.amount)}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">Interés estimado: </span>
                      <strong className="text-cyan-800 dark:text-cyan-300">{quoteSym} {money(quote.interest)}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">Total del crédito: </span>
                      <strong className="text-slate-900 dark:text-white">{quoteSym} {money(quote.total)}</strong>
                    </div>
                  </div>
                </div>

                {/* Metrics row */}
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {term === 1 ? 'Días hasta el pago' : 'Días de gracia total'}
                    </p>
                    <p className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                      {quote.daysToPayment} días
                    </p>
                  </div>

                  {term > 1 && quote.deudaCapitalizada !== undefined ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Deuda capitalizada (gracia)
                      </p>
                      <p className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                        {quoteSym} {money(quote.deudaCapitalizada)}
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Precio unitario (crédito)</p>
                      <p className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                        {quoteSym} {money(quote.unitPrice)}
                      </p>
                    </div>
                  )}

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Disponible después</p>
                    <p className="mt-1 text-base font-bold text-emerald-700 dark:text-emerald-400">
                      {quoteSym} {money(quote.remainingAvailable)}
                    </p>
                  </div>
                </div>

                {/* Credit line impact bar */}
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
                      <Wallet size={14} className="text-cyan-600 dark:text-cyan-400" />
                      Impacto sobre crédito disponible ({quoteSym} {money(quote.available)})
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{availAfterPct}% del disponible</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        availAfterPct > 85 ? 'bg-amber-500' : 'bg-gradient-to-r from-cyan-500 to-sky-500'
                      }`}
                      style={{ width: `${availAfterPct}%` }}
                    />
                  </div>
                </div>

                {/* 7-decimal derived interest rates */}
                {quote.tasas && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/70">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                        <Percent size={13} className="text-cyan-600 dark:text-cyan-400" />
                        Tasas pactadas ({quote.tasas.tipo} {quote.tasas.pactada}%
                        {quote.tasas.tipo === 'TNA' ? ` · cap. ${quote.tasas.capitalizacion}d` : ''})
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">Precisión 7 decimales</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="inline-flex rounded-lg bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-800 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700">
                        TEA {quote.tasas.teaPct}%
                      </span>
                      <span className="inline-flex rounded-lg bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-800 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700">
                        TEM {quote.tasas.temPct}%
                      </span>
                      <span className="inline-flex rounded-lg bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-800 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700">
                        TED {quote.tasas.tedPct}%
                      </span>
                    </div>
                  </div>
                )}

                {/* Mini projected schedule when multi-month */}
                {quote.schedule && quote.schedule.length > 1 && (
                  <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
                    <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                      Cronograma proyectado ({quote.schedule.length} cuotas)
                    </div>
                    <div className="max-h-44 overflow-y-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 bg-slate-50 text-[11px] text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                          <tr>
                            <th className="px-3 py-2">#</th>
                            <th className="px-3 py-2">Vence</th>
                            <th className="px-3 py-2 text-right">Capital</th>
                            <th className="px-3 py-2 text-right">Interés</th>
                            <th className="px-3 py-2 text-right">Cuota</th>
                          </tr>
                        </thead>
                        <tbody>
                          {quote.schedule.map(row => (
                            <tr key={row.n} className="border-t border-slate-100 dark:border-slate-800">
                              <td className="px-3 py-1.5 font-semibold text-slate-700 dark:text-slate-300">{row.n}</td>
                              <td className="px-3 py-1.5 text-slate-600 dark:text-slate-300">{displayDate(row.due)}</td>
                              <td className="px-3 py-1.5 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                {quoteSym} {money(row.capital)}
                              </td>
                              <td className="px-3 py-1.5 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                {quoteSym} {money(row.interes)}
                              </td>
                              <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                                {quoteSym} {money(row.total)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Card 2: Recent Credit Sales Table */}
          <section className="dashboard-card overflow-hidden p-0">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300">
                  <ReceiptText size={18} />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">Últimas compras</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Ventas a crédito registradas recientemente.
                  </p>
                </div>
              </div>
              <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {recent.length} recientes
              </span>
            </div>

            {recent.length === 0 ? (
              <div className="flex min-h-[180px] flex-col items-center justify-center px-6 py-8 text-center">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                  <ReceiptText size={20} />
                </span>
                <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">Aún no hay compras</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Las ventas confirmadas aparecerán aquí automáticamente.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Fecha</th>
                      <th className="px-3 py-3">Cliente</th>
                      <th className="px-3 py-3">Producto</th>
                      <th className="px-3 py-3 text-right">Monto</th>
                      <th className="px-4 py-3 text-right">Pago</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recent.map(sale => (
                      <tr key={sale.id} className="border-t border-slate-200 dark:border-slate-800">
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600 dark:text-slate-300">
                          {displayDate(sale.fechaCompra)}
                        </td>
                        <td className="px-3 py-3 font-semibold text-slate-900 dark:text-white">{sale.cliente}</td>
                        <td className="px-3 py-3 text-slate-600 dark:text-slate-300">
                          {sale.cantidad} × {sale.producto}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                          {currencySymbol(sale.moneda)} {money(Number(sale.monto))}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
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
      </div>
    </Shell>
  );
}
