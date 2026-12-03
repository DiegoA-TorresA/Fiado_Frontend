'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Store, User } from 'lucide-react';
import { post, setSession, withBase, Session } from '@/lib/api';
import Field, { btnCls, Msg } from '@/components/Field';
import AuthLayout from '@/components/AuthLayout';

type LoginMode = 'negocio' | 'cliente';

const destination = (session: Session) => session.role === 'SUPERADMIN'
  ? '/superadmin/comercios'
  : session.role === 'ADMIN'
    ? (session.tipoDocumento === 'DNI' ? '/negocio-personal' : '/comercio')
    : '/estado-cuenta';

export default function UnifiedLogin({ initialMode = 'negocio' }: { initialMode?: LoginMode }) {
  const [mode, setMode] = useState<LoginMode>(initialMode);
  const [errorNegocio, setErrorNegocio] = useState('');
  const [errorCliente, setErrorCliente] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const param = new URLSearchParams(window.location.search).get('modo');
    if (param === 'cliente' || param === 'negocio') {
      setMode(param);
    }
  }, []);

  function switchMode(next: LoginMode) {
    if (next === mode || busy) return;
    setMode(next);
    setErrorNegocio('');
    setErrorCliente('');
  }

  async function submitNegocio(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorNegocio('');
    setBusy(true);
    const form = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const session = await post<Session>('/auth/login', form);
      setSession(session);
      window.location.href = withBase(destination(session));
    } catch (e) {
      setErrorNegocio((e as Error).message);
      setBusy(false);
    }
  }

  async function submitCliente(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorCliente('');
    setBusy(true);
    const form = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const session = await post<Session>('/auth/customer-login', form);
      setSession(session);
      window.location.href = withBase('/estado-cuenta');
    } catch (e) {
      setErrorCliente((e as Error).message);
      setBusy(false);
    }
  }

  const isClient = mode === 'cliente';

  return (
    <AuthLayout
      title="Iniciar sesión"
      description={
        isClient
          ? 'Consulta el estado de tu crédito en tu negocio.'
          : 'Ingresa a tu cuenta de negocio o administrador.'
      }
      variant={isClient ? 'customer' : 'login'}
    >
      <div
        className="auth-mode-tabs"
        role="tablist"
        aria-label="Tipo de acceso"
        data-mode={mode}
      >
        <span className="auth-mode-indicator" aria-hidden="true" />
        <button
          type="button"
          role="tab"
          id="tab-negocio"
          aria-controls="panel-negocio"
          aria-selected={!isClient}
          className={`auth-mode-tab${!isClient ? ' auth-mode-tab-active' : ''}`}
          onClick={() => switchMode('negocio')}
        >
          <Store size={15} aria-hidden="true" />
          Negocio / Admin
        </button>
        <button
          type="button"
          role="tab"
          id="tab-cliente"
          aria-controls="panel-cliente"
          aria-selected={isClient}
          className={`auth-mode-tab${isClient ? ' auth-mode-tab-active' : ''}`}
          onClick={() => switchMode('cliente')}
        >
          <User size={15} aria-hidden="true" />
          Cliente
        </button>
      </div>

      <div className="auth-panels-stage">
        <div
          id="panel-negocio"
          role="tabpanel"
          aria-labelledby="tab-negocio"
          aria-hidden={isClient}
          className={`auth-panel auth-panel-left${!isClient ? ' is-active' : ''}`}
        >
          <form method="post" onSubmit={submitNegocio} autoComplete="on" className="auth-fields">
            <Field
              label="Correo electrónico"
              name="email"
              type="email"
              autoComplete="username"
              required={!isClient}
              help="Usa el correo de tu negocio o cuenta de administrador."
            />
            <Field
              label="Contraseña"
              name="password"
              type="password"
              autoComplete="current-password"
              required={!isClient}
              help="Escribe la contraseña de tu cuenta."
            />
            <Msg err={errorNegocio} />
            <button className={`${btnCls} w-full`} disabled={busy || isClient}>
              {busy && !isClient ? 'Ingresando…' : 'Ingresar'}
            </button>
            <p className="auth-footer">
              ¿Aún no tienes cuenta? <Link href="/registro" tabIndex={isClient ? -1 : undefined}>Registrarme</Link>
            </p>
          </form>
        </div>

        <div
          id="panel-cliente"
          role="tabpanel"
          aria-labelledby="tab-cliente"
          aria-hidden={!isClient}
          className={`auth-panel auth-panel-right${isClient ? ' is-active' : ''}`}
        >
          <form method="post" onSubmit={submitCliente} autoComplete="on" className="auth-fields">
            <Field
              label="Nombre o RUC/DNI del negocio"
              name="nombreNegocio"
              type="text"
              autoComplete="organization"
              maxLength={120}
              required={isClient}
              help="Escribe el nombre comercial o el RUC/DNI del negocio donde tienes el crédito."
            />
            <Field
              label="Tu DNI personal"
              name="dni"
              type="text"
              inputMode="numeric"
              minLength={8}
              maxLength={8}
              pattern="[0-9]{8}"
              required={isClient}
              onChange={event => {
                event.currentTarget.value = event.currentTarget.value.replace(/\D/g, '').slice(0, 8);
              }}
              help="DNI con el que el negocio registró tu crédito."
            />
            <Field
              label="Contraseña"
              name="password"
              type="password"
              autoComplete="current-password"
              required={isClient}
              help="Si todavía no configuraste tu clave, solicita al negocio el enlace de activación."
            />
            <Msg err={errorCliente} />
            <button className={`${btnCls} w-full`} disabled={busy || !isClient}>
              {busy && isClient ? 'Ingresando…' : 'Ingresar'}
            </button>
            <p className="auth-footer">
              ¿Primera vez como cliente? Solicita al negocio tu enlace de activación.
            </p>
          </form>
        </div>
      </div>
    </AuthLayout>
  );
}
