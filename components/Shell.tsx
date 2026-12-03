'use client';
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { LogOut, ShieldCheck, Store, User } from 'lucide-react';
import { api, getSession, logout, withBase, Session } from '@/lib/api';
import BrandLogo from './BrandLogo';

type LinkItem = readonly [string, string, string?];
type Me = {
  role: Session['role'];
  email?: string;
  comercio?: string;
  giro?: string;
};

const superadminNav: LinkItem[] = [
  ['/superadmin/comercios', 'Resumen global', 'todos'],
  ['/superadmin/comercios?vista=comercios', 'Comercios', 'comercios'],
  ['/superadmin/comercios?vista=clientes', 'Clientes', 'clientes'],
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
  ['/admin/productos', 'Productos y servicios'],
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
  const searchParams = useSearchParams();
  const currentVista = searchParams.get('vista') || 'todos';
  const nav = session.role === 'SUPERADMIN' ? superadminNav
    : session.role === 'ADMIN' ? session.tipoDocumento === 'DNI' ? dniNav : rucNav : clientNav;

  const isActive = (href: string, vistaKey?: string) => {
    const cleanPath = pathname.replace(/\/+$/, '') || '/';
    const baseHref = href.split('?')[0].replace(/\/+$/, '') || '/';
    if (session.role === 'SUPERADMIN' && vistaKey) {
      return cleanPath.endsWith('/superadmin/comercios') && currentVista === vistaKey;
    }
    return cleanPath === baseHref || cleanPath.endsWith(baseHref);
  };

  return (
    <nav className="app-nav" aria-label="Navegación principal">
      {nav.map(([href, label, vistaKey]) => (
        <Link
          key={href}
          href={href}
          className={isActive(href, vistaKey) ? 'nav-link nav-link-active' : 'nav-link'}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

export default function Shell({ role, title, children }: { role: Session['role']; title: string; children: React.ReactNode }) {
  const router = useRouter();
  const [session, setSessionState] = useState<Session | null>(null);
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    const current = getSession();
    if (!current) router.replace('/login');
    else if (current.role !== role) router.replace(home(current));
    else setSessionState(current);
  }, [role, router]);

  useEffect(() => {
    if (!session) return;
    let alive = true;
    api<Me>('/me')
      .then(data => { if (alive) setMe(data); })
      .catch(() => {});
    return () => { alive = false; };
  }, [session]);

  if (!session) return null;

  const endSession = () => {
    localStorage.removeItem('superadmin-session');
    logout();
  };

  const roleBadge = session.role === 'SUPERADMIN'
    ? { label: 'Admin Global', icon: <ShieldCheck size={13} />, cls: 'header-role-pill header-role-superadmin' }
    : session.role === 'ADMIN'
      ? { label: me?.comercio || (session.tipoDocumento === 'DNI' ? 'Negocio personal' : 'Comercio'), icon: <Store size={13} />, cls: 'header-role-pill header-role-admin' }
      : { label: me?.comercio ? `Cliente · ${me.comercio}` : 'Cliente', icon: <User size={13} />, cls: 'header-role-pill header-role-client' };

  return (
    <div className="min-h-screen">
      <header className="app-header">
        <div className="app-header-inner">
          <div className="flex items-center gap-3">
            <Link href={home(session)} className="app-brand">
              <BrandLogo size={34} className="brand-mini-svg" />
              <span>Fiado</span>
            </Link>
            <span className={roleBadge.cls}>
              {roleBadge.icon}
              <span className="max-w-[180px] truncate">{roleBadge.label}</span>
            </span>
          </div>

          <Suspense fallback={<nav className="app-nav" />}>
            <HeaderNav session={session} />
          </Suspense>

          <div className="app-header-user">
            {me?.email && (
              <span className="header-user-chip" title={me.email}>
                <User size={14} className="shrink-0 text-cyan-600 dark:text-cyan-400" />
                <span className="max-w-[200px] truncate">{me.email}</span>
              </span>
            )}
            <button onClick={endSession} className="logout-link">
              <LogOut size={15} />
              <span>Cerrar sesión</span>
            </button>
          </div>
        </div>
      </header>
      <main className="app-main">
        {session.platformAdmin && <div role="status" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          <span><strong>Modo de prueba global.</strong> Estás usando el panel de este negocio; los cambios se guardan en sus datos.</span>
          <button onClick={returnToGlobalAdmin} className="font-semibold underline underline-offset-2">Volver a gestión global</button>
        </div>}
        <h1 className="page-title">{title}</h1>
        {children}
      </main>
    </div>
  );
}
