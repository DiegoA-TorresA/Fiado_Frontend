'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ChevronRight, Store } from 'lucide-react';
import { post, setSession, withBase, Session } from '@/lib/api';
import Field, { btnCls, Msg } from '@/components/Field';
import AuthLayout from '@/components/AuthLayout';

type StoreChoice = {
  storeId: number;
  nombre: string;
  giro: string;
};

type LoginResponse =
  | Session
  | { selectStore: true; stores: StoreChoice[] };

const destination = (session: Session) => session.role === 'SUPERADMIN'
  ? '/superadmin/comercios'
  : session.role === 'ADMIN'
    ? (session.tipoDocumento === 'DNI' ? '/negocio-personal' : '/comercio')
    : '/estado-cuenta';

export default function UnifiedLogin() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});
  const [storeChoices, setStoreChoices] = useState<StoreChoice[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function authenticate(storeId?: number) {
    setError('');
    if (!storeId) {
      const errs: { identifier?: string; password?: string } = {};
      const cleanId = identifier.trim();
      if (!cleanId) {
        errs.identifier = 'Este campo es obligatorio.';
      } else if (!/^\d{8}$/.test(cleanId) && !/^\d{11}$/.test(cleanId) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanId)) {
        errs.identifier = 'Ingresa un correo válido, RUC (11) o DNI (8).';
      }
      if (!password) errs.password = 'Este campo es obligatorio.';
      if (errs.identifier || errs.password) {
        setFieldErrors(errs);
        return;
      }
      setFieldErrors({});
    }

    setBusy(true);
    try {
      const cleanId = identifier.trim();
      const payload = storeId
        ? { identifier: cleanId, email: cleanId, password, storeId }
        : { identifier: cleanId, email: cleanId, password };
      const res = await post<LoginResponse>('/auth/login', payload);
      if ('selectStore' in res && res.selectStore) {
        setStoreChoices(res.stores);
        setBusy(false);
        return;
      }
      setSession(res as Session);
      window.location.href = withBase(destination(res as Session));
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    authenticate();
  }

  return (
    <AuthLayout
      title={storeChoices ? 'Elige tu negocio' : 'Iniciar sesión'}
      description={
        storeChoices
          ? 'Tu cuenta tiene crédito en más de un negocio. Selecciona cuál deseas consultar.'
          : 'Ingresa con tu correo, RUC o DNI para acceder a tu panel.'
      }
      variant={storeChoices ? 'customer' : 'login'}
    >
      {storeChoices ? (
        <div className="auth-fields">
          <div className="grid gap-2.5">
            {storeChoices.map(store => (
              <button
                key={store.storeId}
                type="button"
                disabled={busy}
                onClick={() => authenticate(store.storeId)}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-slate-800 hover:border-cyan-400 hover:bg-cyan-50/70 disabled:opacity-50"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-cyan-50 text-cyan-700">
                    <Store size={18} />
                  </span>
                  <span className="min-w-0">
                    <strong className="block truncate text-sm font-bold text-slate-900">{store.nombre}</strong>
                    <small className="block text-xs text-slate-500">{store.giro}</small>
                  </span>
                </span>
                <ChevronRight size={16} className="shrink-0 text-slate-400" />
              </button>
            ))}
          </div>
          <Msg err={error} />
          <p className="auth-footer">
            <button
              type="button"
              onClick={() => { setStoreChoices(null); setError(''); }}
              className="inline-flex items-center gap-1.5 font-semibold text-sky-700 hover:underline"
            >
              <ArrowLeft size={14} />
              <span>Usar otra cuenta</span>
            </button>
          </p>
        </div>
      ) : (
        <form method="post" onSubmit={handleSubmit} noValidate autoComplete="on" className="auth-fields">
          <Field
            label="Correo, RUC o DNI"
            name="identifier"
            type="text"
            autoComplete="username"
            placeholder="correo@ejemplo.pe, RUC (11) o DNI (8)"
            value={identifier}
            error={fieldErrors.identifier}
            reserveError
            onChange={e => {
              setIdentifier(e.target.value);
              setFieldErrors(prev => (prev.identifier ? { ...prev, identifier: undefined } : prev));
            }}
            maxLength={120}
            help="Admin entra con correo; comercios con RUC (11 dígitos) o correo; clientes con DNI (8 dígitos) o correo."
          />
          <Field
            label="Contraseña"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            error={fieldErrors.password}
            reserveError
            onChange={e => {
              setPassword(e.target.value);
              setFieldErrors(prev => (prev.password ? { ...prev, password: undefined } : prev));
            }}
            help="Escribe la contraseña de tu cuenta. Si eres cliente nuevo, pídele el enlace de activación a tu negocio."
          />
          <Msg err={error} />
          <button className={`${btnCls} w-full`} disabled={busy}>
            {busy ? 'Ingresando…' : 'Ingresar'}
          </button>
          <p className="auth-footer">
            ¿Tienes un negocio y aún no tienes cuenta? <Link href="/registro">Registrarme</Link>
          </p>
        </form>
      )}
    </AuthLayout>
  );
}
