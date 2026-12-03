'use client';
import Link from 'next/link';
import { flushSync } from 'react-dom';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  Bell,
  Check,
  ChevronDown,
  Copy,
  Download,
  LogOut,
  Moon,
  Printer,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import { api, getSession, logout, withBase, Session } from '@/lib/api';
import { applyThemeWithTransition, readTheme, ThemeMode } from '@/lib/theme';
import BrandLogo from './BrandLogo';
import {
  AccountModal,
  ExportCsvModal,
  FinancialRulesModal,
  getInitials,
  MeInfo,
  SystemStatusModal,
} from './HeaderModals';

type LinkItem = readonly [string, string];
type NotificationItem = {
  id: string;
  severity: 'danger' | 'warning' | 'info' | 'success';
  title: string;
  detail: string;
  href: string;
};
type NotificationsResponse = {
  unreadCount: number;
  items: NotificationItem[];
};
type ActiveModal = null | 'account' | 'system' | 'export' | 'rules';

const superadminNav: LinkItem[] = [
  ['/superadmin/comercios', 'Panel general'],
  ['/superadmin/estadisticas', 'Estadísticas'],
  ['/superadmin/actividad', 'Actividad'],
];
const rucNav: LinkItem[] = [
  ['/comercio', 'Inicio'],
  ['/admin/clientes', 'Clientes'],
  ['/admin/productos', 'Productos'],
  ['/admin/pos', 'Ventas'],
  ['/estado-cuenta', 'Cobros'],
];
const dniNav: LinkItem[] = [
  ['/negocio-personal', 'Inicio'],
  ['/admin/clientes', 'Personas fiadas'],
  ['/admin/productos', 'Productos'],
  ['/admin/pos', 'Registrar venta'],
  ['/estado-cuenta', 'Cobros'],
];
const clientNav: LinkItem[] = [['/estado-cuenta', 'Mi estado de cuenta']];

const home = (session: Session) => session.role === 'SUPERADMIN'
  ? '/superadmin/comercios'
  : session.role === 'ADMIN' ? session.tipoDocumento === 'DNI' ? '/negocio-personal' : '/comercio' : '/estado-cuenta';

function returnToGlobalAdmin() {
  const saved = localStorage.getItem('superadmin-session');
  if (!saved) { localStorage.removeItem('superadmin-session'); logout(); return; }
  localStorage.setItem('session', saved);
  localStorage.removeItem('superadmin-session');
  window.location.href = withBase('/superadmin/comercios');
}

function HeaderNav({ session }: { session: Session }) {
  const pathname = usePathname() || '';
  const nav = session.role === 'SUPERADMIN'
    ? superadminNav
    : session.role === 'ADMIN'
      ? (session.tipoDocumento === 'DNI' ? dniNav : rucNav)
      : clientNav;

  const isActive = (href: string) => {
    const cleanPath = pathname.replace(/\/+$/, '') || '/';
    const baseHref = href.replace(/\/+$/, '') || '/';
    return cleanPath === baseHref || cleanPath.endsWith(baseHref);
  };

  return (
    <nav className="app-nav" aria-label="Navegación principal">
      {nav.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          className={isActive(href) ? 'nav-link nav-link-active' : 'nav-link'}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

const severityStyle = (sev: NotificationItem['severity']) => {
  if (sev === 'danger') return { bg: 'bg-rose-500/10 hover:bg-rose-500/15', dot: 'bg-rose-500' };
  if (sev === 'warning') return { bg: 'bg-amber-500/10 hover:bg-amber-500/15', dot: 'bg-amber-500' };
  if (sev === 'info') return { bg: 'bg-sky-500/10 hover:bg-sky-500/15', dot: 'bg-sky-500' };
  return { bg: 'bg-emerald-500/10 hover:bg-emerald-500/15', dot: 'bg-emerald-500' };
};

export default function Shell({
  role,
  title,
  action,
  children,
}: {
  role: Session['role'];
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [session, setSessionState] = useState<Session | null>(null);
  const [me, setMe] = useState<MeInfo | null>(null);
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [notifications, setNotifications] = useState<NotificationsResponse>({ unreadCount: 0, items: [] });
  const [dismissedSig, setDismissedSig] = useState('');
  const [openMenu, setOpenMenu] = useState<null | 'bell' | 'profile'>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [toast, setToast] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const controlsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTheme(readTheme());
    try {
      setDismissedSig(localStorage.getItem('fiado-notif-read') || '');
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const current = getSession();
    if (!current) router.replace('/login');
    else if (current.role !== role) router.replace(home(current));
    else setSessionState(current);
  }, [role, router]);

  const loadHeaderData = useCallback(() => {
    if (!session) return;
    api<MeInfo>('/me').then(setMe).catch(() => {});
    api<NotificationsResponse>('/notifications').then(setNotifications).catch(() => {});
  }, [session]);

  useEffect(() => {
    loadHeaderData();
  }, [loadHeaderData]);

  useEffect(() => {
    const onUpdated = () => loadHeaderData();
    window.addEventListener('fiado:platform-updated', onUpdated);
    return () => window.removeEventListener('fiado:platform-updated', onUpdated);
  }, [loadHeaderData]);

  useEffect(() => {
    if (!openMenu) return;
    const onClickOutside = (e: MouseEvent) => {
      if (controlsRef.current && !controlsRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpenMenu(null); };
    document.addEventListener('mousedown', onClickOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

  if (!session) return null;

  const endSession = () => {
    localStorage.removeItem('superadmin-session');
    logout();
  };

  const changeTheme = (next: ThemeMode, event: React.MouseEvent<HTMLButtonElement>) => {
    applyThemeWithTransition(next, event.currentTarget, () => {
      flushSync(() => setTheme(next));
    });
  };

  const notifSignature = notifications.items.map(i => i.id).join('|');
  const badgeCount = notifSignature && notifSignature === dismissedSig ? 0 : notifications.unreadCount;

  const markNotificationsRead = () => {
    setDismissedSig(notifSignature);
    try { localStorage.setItem('fiado-notif-read', notifSignature); } catch { /* ignore */ }
    setOpenMenu(null);
  };

  const displayName = session.role === 'SUPERADMIN'
    ? 'Admin Global'
    : session.role === 'ADMIN'
      ? (me?.comercio || (session.tipoDocumento === 'DNI' ? 'Negocio personal' : 'Comercio'))
      : (me?.nombre || 'Cliente');

  const docSummary = `${me?.tipoDocumento || session.tipoDocumento || 'DNI'} ${me?.documento || ''}`.trim();

  const copyClientPortalLink = async () => {
    const url = `${window.location.origin}${withBase('/login')}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setToast(`Enlace de acceso para clientes copiado: ${url}`);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      setToast(`Enlace del portal: ${url}`);
    }
    setOpenMenu(null);
  };

  return (
    <div className="min-h-screen">
      <header className="app-header">
        <div className="app-header-inner">
          {/* Izquierda: Logo + divisor + Menú horizontal */}
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <Link href={home(session)} className="app-brand shrink-0">
              <BrandLogo size={36} className="brand-mini-svg" />
              <span>Fiado</span>
            </Link>

            <span className="header-divider" aria-hidden="true" />

            <Suspense fallback={<nav className="app-nav" />}>
              <HeaderNav session={session} />
            </Suspense>
          </div>

          {/* Derecha: Doble botón Claro/Oscuro + Campana + Perfil estilo GitHub */}
          <div ref={controlsRef} className="flex shrink-0 items-center gap-3.5">
            {/* Doble botón Modo Claro / Oscuro */}
            <div className="theme-switch" data-theme={theme} role="group" aria-label="Tema de apariencia">
              <span className="theme-switch-pill" aria-hidden="true" />
              <button
                type="button"
                onClick={e => changeTheme('light', e)}
                aria-pressed={theme === 'light'}
                title="Modo claro"
                className={`theme-opt${theme === 'light' ? ' theme-opt-active' : ''}`}
              >
                <Sun size={17} />
              </button>
              <button
                type="button"
                onClick={e => changeTheme('dark', e)}
                aria-pressed={theme === 'dark'}
                title="Modo oscuro"
                className={`theme-opt${theme === 'dark' ? ' theme-opt-active' : ''}`}
              >
                <Moon size={17} />
              </button>
            </div>

            {/* Campana de notificaciones */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setOpenMenu(prev => (prev === 'bell' ? null : 'bell'))}
                aria-label="Notificaciones"
                aria-expanded={openMenu === 'bell'}
                title="Notificaciones"
                className="header-icon-btn"
              >
                <Bell size={18} />
                {badgeCount > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10.5px] font-bold text-white shadow-sm">
                    {badgeCount}
                  </span>
                )}
              </button>

              {openMenu === 'bell' && (
                <div className="header-popover w-80 p-3.5 text-xs" role="menu">
                  <div className="mb-2.5 flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-700/80">
                    <strong className="text-sm font-semibold text-slate-900 dark:text-slate-100">Notificaciones</strong>
                    {badgeCount > 0 && (
                      <button
                        type="button"
                        onClick={markNotificationsRead}
                        className="text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-400"
                      >
                        Marcar leídas
                      </button>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    {notifications.items.length === 0 ? (
                      <p className="py-3 text-center text-slate-500 dark:text-slate-400">No hay novedades por ahora.</p>
                    ) : (
                      notifications.items.map(item => {
                        const st = severityStyle(item.severity);
                        return (
                          <Link
                            key={item.id}
                            href={item.href}
                            onClick={() => setOpenMenu(null)}
                            className={`flex items-start gap-2.5 rounded-lg p-2.5 transition ${st.bg}`}
                          >
                            <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${st.dot}`} />
                            <div className="min-w-0">
                              <p className="text-[13px] font-semibold leading-snug text-slate-900 dark:text-slate-100">{item.title}</p>
                              <p className="mt-0.5 text-[11.5px] text-slate-600 dark:text-slate-400">{item.detail}</p>
                            </div>
                          </Link>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Botón de Perfil estilo GitHub */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setOpenMenu(prev => (prev === 'profile' ? null : 'profile'))}
                aria-label="Menú de perfil"
                aria-expanded={openMenu === 'profile'}
                title={displayName}
                className="profile-trigger"
              >
                <span className="profile-avatar">{getInitials(displayName)}</span>
                <ChevronDown size={16} className="text-slate-500 dark:text-slate-400" />
              </button>

              {openMenu === 'profile' && (
                <div className="header-popover w-72 p-2 text-xs" role="menu">
                  {/* Cabecera de identidad */}
                  <div className="px-2.5 py-2">
                    <div className="flex items-center gap-2.5">
                      <span className="profile-avatar !h-9 !w-9 !text-xs shrink-0">{getInitials(displayName)}</span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">{displayName}</p>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">{me?.email || '—'}</p>
                      </div>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between rounded-lg bg-cyan-500/10 px-2.5 py-1.5 text-[11px] font-medium text-cyan-800 dark:text-cyan-300">
                      <span className="font-mono">{docSummary}</span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        Sesión activa
                      </span>
                    </div>
                  </div>

                  <div className="my-1.5 h-px bg-slate-200 dark:bg-[#30363d]" />

                  {/* Opciones exclusivas del perfil */}
                  <button
                    type="button"
                    onClick={() => { setOpenMenu(null); setActiveModal('account'); }}
                    className="profile-menu-item"
                  >
                    <User size={15} className="text-slate-500 dark:text-slate-400" />
                    <span>Mi cuenta</span>
                  </button>

                  {session.role === 'SUPERADMIN' && (
                    <>
                      <button
                        type="button"
                        onClick={() => { setOpenMenu(null); setActiveModal('system'); }}
                        className="profile-menu-item justify-between"
                      >
                        <span className="flex items-center gap-2.5">
                          <Activity size={15} className="text-slate-500 dark:text-slate-400" />
                          <span>Estado del sistema</span>
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          Online
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => { setOpenMenu(null); setActiveModal('export'); }}
                        className="profile-menu-item"
                      >
                        <Download size={15} className="text-slate-500 dark:text-slate-400" />
                        <span>Exportar reporte (CSV)</span>
                      </button>
                    </>
                  )}

                  {session.role === 'ADMIN' && (
                    <button type="button" onClick={copyClientPortalLink} className="profile-menu-item">
                      {copiedLink ? <Check size={15} className="text-emerald-500" /> : <Copy size={15} className="text-slate-500 dark:text-slate-400" />}
                      <span>Copiar acceso para clientes</span>
                    </button>
                  )}

                  {session.role === 'CLIENTE' && (
                    <button
                      type="button"
                      onClick={() => { setOpenMenu(null); window.print(); }}
                      className="profile-menu-item"
                    >
                      <Printer size={15} className="text-slate-500 dark:text-slate-400" />
                      <span>Imprimir / Guardar PDF</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => { setOpenMenu(null); setActiveModal('rules'); }}
                    className="profile-menu-item"
                  >
                    <ShieldCheck size={15} className="text-slate-500 dark:text-slate-400" />
                    <span>Parámetros financieros</span>
                  </button>

                  <div className="my-1.5 h-px bg-slate-200 dark:bg-[#30363d]" />

                  {/* Cerrar sesión estilo GitHub Danger */}
                  <button type="button" onClick={endSession} className="gh-danger-item">
                    <LogOut size={15} />
                    <span>Cerrar sesión</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="app-main">
        {session.platformAdmin && (
          <div role="status" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
            <span><strong>Modo de prueba global.</strong> Estás usando el panel de este negocio; los cambios se guardan en sus datos.</span>
            <button onClick={returnToGlobalAdmin} className="font-semibold underline underline-offset-2">Volver a gestión global</button>
          </div>
        )}

        {toast && (
          <div role="status" className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300">
            <span>{toast}</span>
            <button type="button" onClick={() => setToast('')} className="text-xs font-semibold underline">Cerrar</button>
          </div>
        )}

        {action ? (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h1 className="page-title !mb-0">{title}</h1>
            {action}
          </div>
        ) : (
          <h1 className="page-title">{title}</h1>
        )}
        {children}
      </main>

      {activeModal === 'account' && (
        <AccountModal session={session} me={me} onClose={() => setActiveModal(null)} />
      )}
      {activeModal === 'system' && (
        <SystemStatusModal onClose={() => setActiveModal(null)} />
      )}
      {activeModal === 'export' && (
        <ExportCsvModal onClose={() => setActiveModal(null)} />
      )}
      {activeModal === 'rules' && (
        <FinancialRulesModal onClose={() => setActiveModal(null)} />
      )}
    </div>
  );
}
