'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, CheckCircle2, Database, Download, RefreshCw, Server, ShieldCheck, X } from 'lucide-react';
import { api, Session } from '@/lib/api';

export type MeInfo = {
  role: Session['role'];
  nombre?: string;
  email?: string;
  comercio?: string;
  giro?: string;
  ownerDni?: string | null;
  tipoDocumento?: 'DNI' | 'RUC';
  documento?: string;
  platformAdmin?: boolean;
};

export type ExportAccountRow = {
  id: number;
  nombre: string;
  comercio: string;
  tipo_documento: 'DNI' | 'RUC';
  documento: string;
  owner_dni?: string | null;
  giro: string;
  email: string;
  role: 'ADMIN' | 'CLIENTE';
  active: boolean | number;
  comercio_estado: string;
  clientes?: number;
  moneda?: string | null;
  lmc?: number | null;
};

type CsvScope = 'all' | 'stores' | 'clients';

export function getInitials(label: string) {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'FI';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function ModalFrame({
  title,
  subtitle,
  badge,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    const prevPaddingRight = document.body.style.paddingRight;
    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) document.body.style.paddingRight = `${scrollbarWidth}px`;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div
      className="superadmin-modal-backdrop"
      role="dialog"
      aria-modal="true"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="superadmin-modal">
        <div className="mb-4 flex items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{title}</h2>
              {badge}
            </div>
            {subtitle && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function AccountModal({
  session,
  me,
  onClose,
}: {
  session: Session;
  me: MeInfo | null;
  onClose: () => void;
}) {
  const displayName = session.role === 'SUPERADMIN'
    ? 'Administrador Global'
    : session.role === 'ADMIN'
      ? (me?.comercio || 'Comercio')
      : (me?.nombre || 'Cliente');

  const roleLabel = session.role === 'SUPERADMIN'
    ? 'SUPERADMIN'
    : session.role === 'ADMIN'
      ? (session.tipoDocumento === 'DNI' ? 'NEGOCIO DNI' : 'COMERCIO RUC')
      : 'CLIENTE';

  const permissions = session.role === 'SUPERADMIN'
    ? ['Alta y edición de comercios', 'Activar / suspender accesos', 'Modo prueba global', 'Estadísticas y exportación CSV']
    : session.role === 'ADMIN'
      ? ['Registro de clientes y líneas de crédito', 'Catálogo de productos PEN/USD', 'Ventas al fiado y cuotas francesas', 'Cobros y estados de cuenta']
      : ['Consulta de saldo y cuotas en tiempo real', 'Detalle de intereses y mora', 'Impresión y respaldo de estado de cuenta'];

  return (
    <ModalFrame
      title="Mi cuenta"
      subtitle="Información de identidad, documento registrado y alcance de tu sesión actual."
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex items-center gap-3">
            <span className="profile-avatar !h-12 !w-12 !text-base">{getInitials(displayName)}</span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-base font-bold text-slate-900 dark:text-white">{displayName}</p>
                <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">
                  {roleLabel}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{me?.email || 'Sesión autenticada'}</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Sesión activa
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-950/40">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Documento</p>
            <p className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-white">
              {me?.tipoDocumento || session.tipoDocumento || 'DNI'} {me?.documento || '—'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-950/40">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {session.role === 'SUPERADMIN' ? 'Alcance' : session.role === 'ADMIN' ? 'Rubro / Giro' : 'Negocio asociado'}
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
              {session.role === 'SUPERADMIN' ? 'Toda la red Fiado' : session.role === 'ADMIN' ? (me?.giro || 'Comercio') : (me?.comercio || '—')}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-950/40">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Seguridad</p>
            <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">JWT HS256 · 8h</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-950/40">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Modo de sesión</p>
            <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
              {session.platformAdmin ? 'Prueba global' : 'Acceso directo'}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/40">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
            <ShieldCheck size={15} className="text-cyan-600 dark:text-cyan-400" />
            <span>Permisos habilitados en esta cuenta</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {permissions.map(p => (
              <span
                key={p}
                className="rounded-lg bg-cyan-500/10 px-2.5 py-1 text-xs font-medium text-cyan-800 dark:text-cyan-300"
              >
                {p}
              </span>
            ))}
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cerrar
          </button>
        </div>
      </div>
    </ModalFrame>
  );
}

type HealthSnapshot = {
  ok: boolean;
  latencyMs: number;
  checkedAt: string;
  apiBase: string;
  summary?: {
    comerciosTotal: number;
    clientesTotal: number;
    productosTotal: number;
    ventasTotal: number;
    pagosTotal: number;
  };
};

export function SystemStatusModal({ onClose }: { onClose: () => void }) {
  const [snap, setSnap] = useState<HealthSnapshot | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState('');

  const runCheck = useCallback(async () => {
    setChecking(true);
    setError('');
    const t0 = performance.now();
    const apiBase = process.env.NEXT_PUBLIC_API || 'http://localhost:4000/api';
    try {
      const [health, stats] = await Promise.all([
        api<{ ok: boolean }>('/health'),
        api<{ summary: HealthSnapshot['summary'] }>('/platform/stats').catch(() => null),
      ]);
      const latencyMs = Math.max(1, Math.round(performance.now() - t0));
      setSnap({
        ok: Boolean(health?.ok),
        latencyMs,
        checkedAt: new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        apiBase,
        summary: stats?.summary,
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => { runCheck(); }, [runCheck]);

  const refreshAll = async () => {
    await runCheck();
    window.dispatchEvent(new CustomEvent('fiado:platform-updated'));
  };

  return (
    <ModalFrame
      title="Estado del sistema"
      subtitle="Diagnóstico en tiempo real de la API, base de datos PostgreSQL y registros activos."
      badge={
        snap?.ok ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Operativo
          </span>
        ) : null
      }
      onClose={onClose}
    >
      <div className="space-y-4">
        {error && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-300">
            {error}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Server size={14} className="text-cyan-600 dark:text-cyan-400" />
              <span>API Backend</span>
            </div>
            <p className="mt-1.5 text-base font-bold text-emerald-700 dark:text-emerald-400">
              {checking ? 'Verificando…' : snap?.ok ? 'Conectado' : 'Sin respuesta'}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {snap ? `Latencia: ${snap.latencyMs} ms` : '—'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Database size={14} className="text-cyan-600 dark:text-cyan-400" />
              <span>Base de datos</span>
            </div>
            <p className="mt-1.5 text-base font-bold text-slate-900 dark:text-white">PostgreSQL</p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {snap?.ok ? 'Consultas activas' : '—'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Activity size={14} className="text-cyan-600 dark:text-cyan-400" />
              <span>Última comprobación</span>
            </div>
            <p className="mt-1.5 font-mono text-base font-bold text-slate-900 dark:text-white">
              {snap?.checkedAt || '—'}
            </p>
            <p className="mt-0.5 truncate font-mono text-[10.5px] text-slate-500 dark:text-slate-400" title={snap?.apiBase}>
              {snap?.apiBase || '—'}
            </p>
          </div>
        </div>

        {snap?.summary && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
            <p className="mb-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200">Volumen actual en base de datos</p>
            <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-5">
              <div className="rounded-lg bg-white p-2.5 text-center dark:bg-slate-900">
                <p className="text-lg font-bold text-slate-900 dark:text-white">{snap.summary.comerciosTotal}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Comercios</p>
              </div>
              <div className="rounded-lg bg-white p-2.5 text-center dark:bg-slate-900">
                <p className="text-lg font-bold text-slate-900 dark:text-white">{snap.summary.clientesTotal}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Clientes</p>
              </div>
              <div className="rounded-lg bg-white p-2.5 text-center dark:bg-slate-900">
                <p className="text-lg font-bold text-slate-900 dark:text-white">{snap.summary.productosTotal}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Productos</p>
              </div>
              <div className="rounded-lg bg-white p-2.5 text-center dark:bg-slate-900">
                <p className="text-lg font-bold text-slate-900 dark:text-white">{snap.summary.ventasTotal}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Ventas</p>
              </div>
              <div className="rounded-lg bg-white p-2.5 text-center dark:bg-slate-900">
                <p className="text-lg font-bold text-slate-900 dark:text-white">{snap.summary.pagosTotal}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Pagos</p>
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            disabled={checking}
            onClick={refreshAll}
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-200 bg-cyan-50 px-3.5 py-2 text-sm font-semibold text-cyan-800 hover:bg-cyan-100 disabled:opacity-50 dark:border-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300"
          >
            <RefreshCw size={15} className={checking ? 'animate-spin' : ''} />
            <span>Actualizar datos</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cerrar
          </button>
        </div>
      </div>
    </ModalFrame>
  );
}

export function ExportCsvModal({ onClose }: { onClose: () => void }) {
  const [rows, setRows] = useState<ExportAccountRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [scope, setScope] = useState<CsvScope>('all');
  const [doneMsg, setDoneMsg] = useState('');

  useEffect(() => {
    let alive = true;
    api<ExportAccountRow[]>('/platform/accounts')
      .then(data => { if (alive) { setRows(data); setLoading(false); } })
      .catch(e => { if (alive) { setError((e as Error).message); setLoading(false); } });
    return () => { alive = false; };
  }, []);

  const storesOnly = useMemo(() => rows.filter(r => r.role === 'ADMIN'), [rows]);
  const clientsOnly = useMemo(() => rows.filter(r => r.role === 'CLIENTE'), [rows]);
  const selectedRows = scope === 'stores' ? storesOnly : scope === 'clients' ? clientsOnly : rows;
  const fileName = scope === 'stores' ? 'fiado_comercios.csv' : scope === 'clients' ? 'fiado_clientes.csv' : 'fiado_todas_cuentas.csv';

  function downloadCsv() {
    const esc = (v: unknown) => {
      const s = String(v ?? '');
      return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = ['Nombre', 'Rol', 'Comercio', 'Rubro', 'TipoDocumento', 'Documento', 'Correo', 'Estado', 'ClientesComercio', 'Moneda', 'LMC'];
    const lines = [
      header.join(','),
      ...selectedRows.map(r => [
        r.nombre,
        r.role === 'ADMIN' ? (r.tipo_documento === 'RUC' ? 'Comercio RUC' : 'Negocio DNI') : 'Cliente',
        r.comercio,
        r.giro,
        r.tipo_documento,
        r.documento,
        r.email,
        Boolean(r.active) && r.comercio_estado === 'ACTIVE' ? 'Activa' : 'Inactiva',
        r.role === 'ADMIN' ? (r.clientes ?? 0) : '',
        r.moneda ?? '',
        r.lmc ?? '',
      ].map(esc).join(',')),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setDoneMsg(`Se descargó ${fileName} (${selectedRows.length} registros) listo para abrir en Excel.`);
  }

  return (
    <ModalFrame
      title="Exportar reporte para Excel (CSV)"
      subtitle="Descarga directa en UTF-8 con BOM para conservar tildes y ñ en Microsoft Excel."
      badge={<span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">.CSV</span>}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {([
            ['all', `Todas las cuentas (${rows.length})`],
            ['stores', `Solo comercios (${storesOnly.length})`],
            ['clients', `Solo clientes (${clientsOnly.length})`],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => { setScope(key); setDoneMsg(''); }}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                scope === key
                  ? 'border-cyan-400 bg-cyan-50 text-cyan-800 dark:border-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/60 dark:text-red-300">{error}</p>}

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          {loading ? (
            <p className="p-4 text-xs text-slate-500">Cargando vista previa…</p>
          ) : (
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2">Nombre</th>
                  <th className="px-3 py-2">Tipo</th>
                  <th className="px-3 py-2">Documento</th>
                  <th className="px-3 py-2">Correo</th>
                  <th className="px-3 py-2">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {selectedRows.slice(0, 5).map(r => {
                  const active = Boolean(r.active) && r.comercio_estado === 'ACTIVE';
                  return (
                    <tr key={`${r.role}:${r.id}`}>
                      <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">{r.nombre}</td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                        {r.role === 'ADMIN' ? (r.tipo_documento === 'RUC' ? 'Comercio RUC' : 'Negocio DNI') : 'Cliente'}
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-700 dark:text-slate-300">{r.tipo_documento} {r.documento}</td>
                      <td className="px-3 py-2 text-slate-500 dark:text-slate-400">{r.email}</td>
                      <td className="px-3 py-2">
                        <span className={active ? 'font-semibold text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}>
                          {active ? 'Activa' : 'Inactiva'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {selectedRows.length === 0 && (
                  <tr><td colSpan={5} className="px-3 py-4 text-center text-slate-500">No hay registros en este filtro.</td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>

        {doneMsg && (
          <p role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300">
            <CheckCircle2 size={15} />
            <span>{doneMsg}</span>
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
            {fileName} · {selectedRows.length} fila{selectedRows.length === 1 ? '' : 's'}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cerrar
            </button>
            <button
              type="button"
              disabled={loading || selectedRows.length === 0}
              onClick={downloadCsv}
              className="workspace-primary-button !w-auto !min-h-10 px-4 text-sm"
            >
              <Download size={15} />
              <span>Descargar CSV</span>
            </button>
          </div>
        </div>
      </div>
    </ModalFrame>
  );
}

export function FinancialRulesModal({ onClose }: { onClose: () => void }) {
  return (
    <ModalFrame
      title="Parámetros financieros vigentes"
      subtitle="Reglas del motor de cálculo de intereses, cuotas y cobranza de Fiado."
      badge={<span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300">Año comercial 360 días</span>}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">LMC máximo</p>
            <p className="mt-1 text-base font-bold text-slate-900 dark:text-white">S/ 10,000</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Límite por cliente</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Tasa compensatoria</p>
            <p className="mt-1 text-base font-bold text-slate-900 dark:text-white">TEA / TNA</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Tope legal 114.13%</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Tasa moratoria</p>
            <p className="mt-1 text-base font-bold text-slate-900 dark:text-white">Hasta 15%</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Sobre saldo vencido</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Monedas y plazo</p>
            <p className="mt-1 text-base font-bold text-slate-900 dark:text-white">PEN / USD</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">1 a 60 cuotas</p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-200">Orden de imputación de pagos</span>
            <span className="text-slate-500 dark:text-slate-400">Método Francés · Capitalización diaria (1d), quincenal (15d) o mensual (30d)</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="rounded-lg bg-rose-500/15 px-3 py-1.5 text-rose-700 dark:text-rose-300">1. Interés moratorio</span>
            <span className="text-slate-400">→</span>
            <span className="rounded-lg bg-amber-500/15 px-3 py-1.5 text-amber-700 dark:text-amber-300">2. Interés compensatorio</span>
            <span className="text-slate-400">→</span>
            <span className="rounded-lg bg-emerald-500/15 px-3 py-1.5 text-emerald-700 dark:text-emerald-300">3. Capital</span>
          </div>
        </div>

        <div className="rounded-xl border border-cyan-200/80 bg-cyan-50/70 p-3.5 text-xs leading-relaxed text-cyan-950 dark:border-cyan-900/60 dark:bg-cyan-950/40 dark:text-cyan-200">
          <strong>Convención de tasas:</strong> conversión exacta a tasa efectiva diaria (TED) con año comercial de 360 días y redondeo de cuotas a 2 decimales. Las compras en 1 cuota usan precio al contado + interés devengado hasta la fecha de pago; en cuotas (2 a 60) se calcula anualidad vencida sobre el precio de lista.
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Entendido
          </button>
        </div>
      </div>
    </ModalFrame>
  );
}
