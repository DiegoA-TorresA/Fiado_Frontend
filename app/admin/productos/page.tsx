'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Coins, ImagePlus, Package, Plus, Search, Tag, X } from 'lucide-react';
import Shell from '@/components/Shell';
import Field, { Msg } from '@/components/Field';
import { api, post, money, currencySymbol } from '@/lib/api';

type Product = {
  id: number;
  nombre: string;
  descripcion: string | null;
  marca: string | null;
  proveedor: string | null;
  unidad_medida: string;
  moneda?: 'PEN' | 'USD';
  activo: boolean | number;
  imagen_url: string | null;
  precio_contado: number;
  precio_lista: number;
  permite_fin_mes: boolean | number;
  permite_cuotas: boolean | number;
};

type CurrencyFilter = 'todas' | 'PEN' | 'USD';
type StatusFilter = 'todos' | 'activos' | 'baja';

const UNIDADES = ['unidad', 'kg', 'g', 'litro', 'ml', 'paquete', 'caja', 'docena', 'servicio'];

export default function Productos() {
  const [list, setList] = useState<Product[]>([]);
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [showCreate, setShowCreate] = useState(false);

  const [query, setQuery] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState<CurrencyFilter>('todas');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos');

  const load = useCallback(async () => {
    try { setList(await api<Product[]>('/products')); setErr(''); }
    catch (error) { setErr((error as Error).message); }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!showCreate) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowCreate(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showCreate]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErr(''); setNotice(''); setBusy(true);
    const form = event.currentTarget;
    const values = new FormData(form);
    const contado = Number(values.get('precioContado'));
    const lista = Number(values.get('precioLista'));
    if (lista < contado) { setErr('El precio de lista no puede ser menor que el precio al contado.'); setBusy(false); return; }
    if (values.get('finMes') !== 'on' && values.get('cuotas') !== 'on') { setErr('Activa al menos una modalidad de pago.'); setBusy(false); return; }
    try {
      await post('/products', {
        nombre: values.get('nombre'), imagenUrl: values.get('imagenUrl') || null,
        descripcion: values.get('descripcion') || null, marca: values.get('marca') || null,
        proveedor: values.get('proveedor') || null, unidadMedida: values.get('unidadMedida'),
        moneda: values.get('moneda') || 'PEN',
        precioContado: contado, precioLista: lista,
        finMes: values.get('finMes') === 'on', cuotas: values.get('cuotas') === 'on',
      });
      form.reset();
      setShowCreate(false);
      setNotice('Producto agregado al catálogo.');
      await load();
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function setActive(product: Product, activo: boolean) {
    setErr(''); setNotice('');
    try {
      await api(`/products/${product.id}/estado`, { method: 'PATCH', body: JSON.stringify({ activo }) });
      setNotice(activo ? `${product.nombre} vuelve a estar a la venta.` : `${product.nombre} se dio de baja; ya no aparece en el punto de venta.`);
      await load();
    } catch (error) { setErr((error as Error).message); }
  }

  async function remove(product: Product) {
    if (!window.confirm(`¿Eliminar «${product.nombre}»? Solo se puede eliminar si no tiene ventas registradas.`)) return;
    setErr(''); setNotice('');
    try {
      await api(`/products/${product.id}`, { method: 'DELETE' });
      setNotice(`${product.nombre} se eliminó del catálogo.`);
      await load();
    } catch (error) { setErr((error as Error).message); }
  }

  const activeCount = useMemo(() => list.filter(p => Boolean(p.activo)).length, [list]);
  const penCount = useMemo(() => list.filter(p => (p.moneda || 'PEN') === 'PEN').length, [list]);
  const usdCount = list.length - penCount;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list.filter(p => {
      if (currencyFilter !== 'todas' && (p.moneda || 'PEN') !== currencyFilter) return false;
      if (statusFilter === 'activos' && !Boolean(p.activo)) return false;
      if (statusFilter === 'baja' && Boolean(p.activo)) return false;
      if (!q) return true;
      return [p.nombre, p.marca || '', p.proveedor || '', p.descripcion || ''].some(v => v.toLowerCase().includes(q));
    });
  }, [list, query, currencyFilter, statusFilter]);

  const hasFilters = Boolean(query.trim()) || currencyFilter !== 'todas' || statusFilter !== 'todos';

  return (
    <Shell role="ADMIN" title="Catálogo de productos">
      {/* Uniform 1-line intro bar */}
      <div className="mb-6 flex min-h-10 flex-wrap items-center justify-between gap-4">
        <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
          Administra los productos y servicios de tu tienda con precio al contado, precio de lista y modalidades de pago.
        </p>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="workspace-primary-button !w-auto !min-h-10 px-4 text-sm"
        >
          <Plus size={16} />
          <span>Añadir nuevo producto</span>
        </button>
      </div>

      {/* 4 KPI cards */}
      <section className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Resumen de catálogo">
        <div className="dashboard-card flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Total en catálogo</p>
            <p className="mt-1.5 text-3xl font-bold text-slate-900 dark:text-white">{list.length}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Productos y servicios</p>
          </div>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-950/80 dark:text-cyan-300">
            <Package size={20} />
          </span>
        </div>

        <div className="dashboard-card flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">A la venta</p>
            <p className="mt-1.5 text-3xl font-bold text-emerald-700 dark:text-emerald-400">{activeCount}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{list.length - activeCount} dados de baja</p>
          </div>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-400">
            <CheckCircle2 size={20} />
          </span>
        </div>

        <div className="dashboard-card flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">En soles (PEN)</p>
            <p className="mt-1.5 text-3xl font-bold text-slate-900 dark:text-white">{penCount}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Moneda nacional</p>
          </div>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300">
            <Tag size={20} />
          </span>
        </div>

        <div className="dashboard-card flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">En dólares (USD)</p>
            <p className="mt-1.5 text-3xl font-bold text-slate-900 dark:text-white">{usdCount}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Moneda extranjera</p>
          </div>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-50 text-violet-700 dark:bg-violet-950/80 dark:text-violet-300">
            <Coins size={20} />
          </span>
        </div>
      </section>

      <div className="mb-4"><Msg err={err} ok={notice} /></div>

      {/* Catalog Card with Search + Filters */}
      <section className="dashboard-card overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative min-w-[220px] flex-1 max-w-sm">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Buscar producto, marca o proveedor…"
                aria-label="Buscar productos"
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
              <option value="PEN">Solo PEN</option>
              <option value="USD">Solo USD</option>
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
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Mostrando <strong className="text-slate-800 dark:text-slate-100">{filtered.length}</strong> de {list.length}
          </span>
        </div>

        <div className="p-5">
          {list.length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center text-center">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                <ImagePlus size={26} />
              </span>
              <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">Tu catálogo está vacío</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Usa «+ Añadir nuevo producto» para agregar tu primer bien o servicio.</p>
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">No hay productos que coincidan con los filtros seleccionados.</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filtered.map(product => {
                const sym = currencySymbol(product.moneda);
                const isActive = Boolean(product.activo);
                return (
                  <article
                    key={product.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:border-cyan-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-cyan-800"
                  >
                    <div className="relative">
                      {product.imagen_url
                        ? <img src={product.imagen_url} alt={product.nombre} loading="lazy" className="h-36 w-full object-cover" />
                        : <div className="grid h-36 w-full place-items-center bg-gradient-to-br from-cyan-50 to-sky-100 text-cyan-600 dark:from-cyan-950/60 dark:to-slate-800 dark:text-cyan-400" aria-label="Sin imagen"><ImagePlus size={28} /></div>}
                      <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
                        <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-slate-700 shadow-sm backdrop-blur dark:bg-slate-900/90 dark:text-slate-200">
                          {product.moneda ?? 'PEN'}
                        </span>
                        <span className={isActive ? 'status-pill status-active !py-0.5 !text-[10px] shadow-sm' : 'status-pill status-disabled !py-0.5 !text-[10px] shadow-sm'}>
                          <span className={isActive ? 'h-1.5 w-1.5 rounded-full bg-emerald-500' : 'h-1.5 w-1.5 rounded-full bg-slate-400'} />
                          {isActive ? 'Activo' : 'De baja'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col gap-3 p-4">
                      <div>
                        <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white" title={product.nombre}>{product.nombre}</h3>
                        {(product.marca || product.descripcion) && (
                          <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                            {[product.marca, product.descripcion].filter(Boolean).join(' · ')}
                          </p>
                        )}
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          Por {product.unidad_medida}{product.proveedor ? ` · ${product.proveedor}` : ''}
                        </p>
                      </div>

                      <div className="mt-auto grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-2.5 dark:bg-slate-950/60">
                        <div>
                          <span className="block text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Contado</span>
                          <strong className="text-xs font-bold text-slate-800 dark:text-slate-200">{sym} {money(Number(product.precio_contado))}</strong>
                        </div>
                        <div className="border-l border-slate-200 pl-2.5 dark:border-slate-800">
                          <span className="block text-[10px] uppercase tracking-wider text-cyan-700 dark:text-cyan-400">Crédito</span>
                          <strong className="text-xs font-bold text-cyan-800 dark:text-cyan-300">{sym} {money(Number(product.precio_lista))}</strong>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {Boolean(product.permite_fin_mes) && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">Fin de mes</span>
                        )}
                        {Boolean(product.permite_cuotas) && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">Cuotas</span>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => setActive(product, !isActive)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-slate-700 dark:text-indigo-300 dark:hover:bg-slate-800"
                        >
                          {isActive ? 'Dar de baja' : 'Reactivar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(product)}
                          title="Solo se puede eliminar si no tiene ventas"
                          className="rounded-lg border border-red-200/80 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/50"
                        >
                          Eliminar
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Modal: Añadir nuevo producto */}
      {showCreate && (
        <div
          className="superadmin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-nuevo-producto-titulo"
          onClick={e => { if (e.target === e.currentTarget) setShowCreate(false); }}
        >
          <div className="superadmin-modal">
            <div className="mb-4 flex items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <h2 id="modal-nuevo-producto-titulo" className="text-lg font-bold text-slate-900 dark:text-white">Añadir nuevo producto</h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">El precio de lista (crédito) debe ser igual o mayor al precio al contado.</p>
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
              <div className="sm:col-span-2">
                <Field label="Nombre del producto o servicio" name="nombre" required maxLength={120} help="Nombre que aparecerá en el punto de venta." />
              </div>
              <div className="sm:col-span-2">
                <Field label="Descripción (opcional)" name="descripcion" maxLength={255} help="Presentación o detalle, por ejemplo: botella de 1 L." />
              </div>
              <Field label="Marca (opcional)" name="marca" maxLength={80} help="Marca comercial del producto." />
              <Field label="Proveedor (opcional)" name="proveedor" maxLength={120} help="Quién te abastece este producto o servicio." />
              <Field label="Unidad de medida" name="unidadMedida" options={UNIDADES} defaultValue="unidad" help="Cómo se vende: por unidad, kilo, litro, paquete o como servicio." />
              <Field label="Moneda" name="moneda" options={['PEN', 'USD']} defaultValue="PEN" help="Moneda de los precios; debe coincidir con la moneda del crédito del cliente." />
              <div className="sm:col-span-2">
                <Field label="Imagen (URL opcional)" name="imagenUrl" type="url" maxLength={255} placeholder="https://…" help="Pega un enlace público a una imagen del producto." />
              </div>
              <Field label="Precio al contado (P.V.C.)" name="precioContado" type="number" step="0.01" min="0.01" required help="Precio cuando se paga al contado (en la moneda elegida)." />
              <Field label="Precio de lista / crédito (P.V.L.)" name="precioLista" type="number" step="0.01" min="0.01" required help="Precio usado para las ventas a crédito; debe ser mayor o igual al contado." />

              <fieldset className="sm:col-span-2 grid gap-2 sm:grid-cols-2">
                <legend className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">Modalidades aceptadas</legend>
                <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200">
                  <input type="checkbox" name="finMes" defaultChecked className="accent-cyan-600" />
                  Fin de mes, en un pago
                </label>
                <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200">
                  <input type="checkbox" name="cuotas" defaultChecked className="accent-cyan-600" />
                  Pago en cuotas mensuales
                </label>
              </fieldset>

              <div className="mt-2 flex items-center justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button disabled={busy} className="workspace-primary-button !w-auto !min-h-10 px-5 text-sm">
                  {busy ? 'Guardando…' : 'Agregar producto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Shell>
  );
}
