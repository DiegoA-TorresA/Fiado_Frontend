'use client';
import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Clock } from 'lucide-react';
import { post, BUSINESS_TYPES } from '@/lib/api';
import Field, { btnCls, Msg, inputCls } from '@/components/Field';
import AuthLayout from '@/components/AuthLayout';

const businessTypes = BUSINESS_TYPES;

type PendingSubmission = {
  nombre: string;
  tipoDocumento: 'RUC' | 'DNI';
  documento: string;
  email: string;
};

type FieldKey =
  | 'documento'
  | 'dniPersonal'
  | 'giro'
  | 'nombre'
  | 'nombreTitular'
  | 'direccion'
  | 'telefono'
  | 'email'
  | 'password'
  | 'confirmarPassword';

export default function Registro() {
  const [ruc, setRuc] = useState('');
  const [dniPersonal, setDniPersonal] = useState('');
  const [dniEditedManually, setDniEditedManually] = useState(false);
  const [giro, setGiro] = useState('');
  const [nombre, setNombre] = useState('');
  const [nombreTitular, setNombreTitular] = useState('');
  const [direccion, setDireccion] = useState('');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmarPassword, setConfirmarPassword] = useState('');

  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [submitted, setSubmitted] = useState<PendingSubmission | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function clearFieldError(key: FieldKey) {
    setFieldErrors(prev => (prev[key] ? { ...prev, [key]: undefined } : prev));
  }

  function handleRucChange(raw: string) {
    const clean = raw.replace(/\D/g, '').slice(0, 11);
    setRuc(clean);
    clearFieldError('documento');
    if (!dniEditedManually && clean.startsWith('10') && clean.length >= 10) {
      setDniPersonal(clean.slice(2, 10));
      clearFieldError('dniPersonal');
    }
  }

  function validate(): Partial<Record<FieldKey, string>> {
    const errs: Partial<Record<FieldKey, string>> = {};
    // RUC es opcional (para comercios informales solo con DNI); si se escribe, debe tener 11 dígitos
    if (ruc.trim() && !/^\d{11}$/.test(ruc)) errs.documento = 'El RUC debe tener 11 dígitos.';

    if (!dniPersonal.trim()) errs.dniPersonal = 'Este campo es obligatorio.';
    else if (!/^\d{8}$/.test(dniPersonal)) errs.dniPersonal = 'El DNI debe tener 8 dígitos.';

    if (!giro) errs.giro = 'Selecciona un rubro.';
    if (!nombre.trim()) errs.nombre = 'Este campo es obligatorio.';
    if (!nombreTitular.trim()) errs.nombreTitular = 'Este campo es obligatorio.';
    if (!direccion.trim()) errs.direccion = 'Este campo es obligatorio.';

    if (!telefono.trim()) errs.telefono = 'Este campo es obligatorio.';
    else if (!/^[0-9+\-() ]{6,20}$/.test(telefono.trim())) errs.telefono = 'Ingresa un teléfono válido.';

    if (!email.trim()) errs.email = 'Este campo es obligatorio.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errs.email = 'Ingresa un correo válido.';

    if (!password) errs.password = 'Este campo es obligatorio.';
    else if (password.length < 8) errs.password = 'Mínimo 8 caracteres.';

    if (!confirmarPassword) errs.confirmarPassword = 'Este campo es obligatorio.';
    else if (password !== confirmarPassword) errs.confirmarPassword = 'Las contraseñas no coinciden.';

    return errs;
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const errs = validate();
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }
    setFieldErrors({});
    setBusy(true);
    const hasRuc = Boolean(ruc.trim());
    const tipoDocumento: 'RUC' | 'DNI' = hasRuc ? 'RUC' : 'DNI';
    const documento = hasRuc ? ruc : dniPersonal;
    try {
      const res = await post<{ nombre: string; documento: string; email: string }>('/auth/register-store', {
        tipoDocumento,
        documento,
        ...(hasRuc ? { dniPersonal } : {}),
        giro,
        nombre: nombre.trim(),
        nombreTitular: nombreTitular.trim(),
        direccion: direccion.trim(),
        telefono: telefono.trim(),
        email: email.trim(),
        password,
      });
      setSubmitted({
        nombre: res.nombre || nombre.trim(),
        tipoDocumento,
        documento: res.documento || documento,
        email: res.email || email.trim(),
      });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title={submitted ? 'Solicitud enviada' : 'Solicitar registro de negocio'}
      description={
        submitted
          ? 'Tu comercio fue registrado y quedó pendiente de aprobación.'
          : 'Completa los datos de tu negocio. Si aún no tienes RUC, déjalo en blanco.'
      }
      variant="register"
      wide
    >
      {submitted ? (
        <div className="space-y-5">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-5 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 size={26} />
            </span>
            <h2 className="mt-3 text-base font-bold text-slate-900">{submitted.nombre}</h2>
            <p className="mt-1 font-mono text-xs text-slate-600">{submitted.tipoDocumento} {submitted.documento} · {submitted.email}</p>
            <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
              <Clock size={13} />
              Pendiente de aprobación
            </span>
          </div>

          <p className="text-center text-sm leading-6 text-slate-600">
            Un administrador de <strong>Fiado</strong> revisará los datos de tu comercio y activará tu cuenta. Una vez aprobada, podrás ingresar con {submitted.tipoDocumento === 'RUC' ? <>tu <strong>RUC</strong> o </> : null}tu <strong>correo electrónico</strong>.
          </p>

          <Link
            href="/login"
            className="workspace-primary-button flex w-full items-center justify-center rounded-xl text-sm font-semibold"
          >
            Ir a iniciar sesión
          </Link>
        </div>
      ) : (
        <form method="post" onSubmit={submit} noValidate autoComplete="on" className="auth-fields auth-register-form">
          {/* Fila 1 (3 columnas): RUC (opcional) · DNI titular · Rubro */}
          <div className="grid gap-x-3.5 gap-y-1 sm:grid-cols-3">
            <Field
              label="RUC del negocio (opcional)"
              name="documento"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="11 dígitos (si cuentas con RUC)"
              maxLength={11}
              value={ruc}
              error={fieldErrors.documento}
              reserveError
              onChange={event => handleRucChange(event.target.value)}
              help="Opcional si aún operas solo con tu DNI. Si ingresas un RUC 10, tu DNI se autocompleta."
            />
            <Field
              label="DNI del titular"
              name="dniPersonal"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="8 dígitos"
              maxLength={8}
              value={dniPersonal}
              error={fieldErrors.dniPersonal}
              reserveError
              onChange={event => {
                setDniEditedManually(true);
                setDniPersonal(event.target.value.replace(/\D/g, '').slice(0, 8));
                clearFieldError('dniPersonal');
              }}
              help="DNI del dueño o representante. Con RUC 10 se completa automáticamente."
            />
            <div className="auth-select-field text-sm">
              <label htmlFor="giro">Rubro / Giro</label>
              <select
                id="giro"
                name="giro"
                value={giro}
                aria-invalid={Boolean(fieldErrors.giro)}
                onChange={e => { setGiro(e.target.value); clearFieldError('giro'); }}
                className={`${inputCls}${fieldErrors.giro ? ' field-input-invalid' : ''}`}
              >
                <option value="" disabled>Selecciona un rubro</option>
                {businessTypes.map(type => <option key={type} value={type}>{type}</option>)}
              </select>
              <p className="field-error-slot" role={fieldErrors.giro ? 'alert' : undefined}>
                {fieldErrors.giro || '\u00A0'}
              </p>
            </div>
          </div>

          {/* Fila 2 (2 columnas): Nombre comercial · Nombre del titular */}
          <div className="grid gap-x-3.5 gap-y-1 sm:grid-cols-2">
            <Field
              label="Nombre comercial"
              name="nombre"
              maxLength={120}
              placeholder="Ej. Bodega Don Pepe"
              value={nombre}
              error={fieldErrors.nombre}
              reserveError
              onChange={e => { setNombre(e.target.value); clearFieldError('nombre'); }}
              help="Nombre con el que tus clientes identifican tu negocio."
            />
            <Field
              label="Nombre del titular"
              name="nombreTitular"
              maxLength={120}
              placeholder="Ej. José Pérez Salas"
              value={nombreTitular}
              error={fieldErrors.nombreTitular}
              reserveError
              onChange={e => { setNombreTitular(e.target.value); clearFieldError('nombreTitular'); }}
              help="Nombre completo del responsable legal o dueño del negocio."
            />
          </div>

          {/* Fila 3 (2 columnas): Dirección · Teléfono */}
          <div className="grid gap-x-3.5 gap-y-1 sm:grid-cols-2">
            <Field
              label="Dirección / Distrito"
              name="direccion"
              maxLength={160}
              placeholder="Ej. Av. Los Próceres 245, Surco"
              value={direccion}
              error={fieldErrors.direccion}
              reserveError
              onChange={e => { setDireccion(e.target.value); clearFieldError('direccion'); }}
              help="Ubicación del local comercial."
            />
            <Field
              label="Teléfono / WhatsApp"
              name="telefono"
              type="tel"
              maxLength={20}
              placeholder="Ej. 987 654 321"
              value={telefono}
              error={fieldErrors.telefono}
              reserveError
              onChange={e => { setTelefono(e.target.value); clearFieldError('telefono'); }}
              help="Número de contacto para validación de la solicitud y soporte."
            />
          </div>

          {/* Fila 4 (3 columnas): Correo · Contraseña · Confirmar */}
          <div className="grid gap-x-3.5 gap-y-1 sm:grid-cols-3">
            <Field
              label="Correo electrónico"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="contacto@tunegocio.pe"
              value={email}
              error={fieldErrors.email}
              reserveError
              onChange={e => { setEmail(e.target.value); clearFieldError('email'); }}
              help="Con este correo (o con tu RUC) iniciarás sesión cuando se apruebe tu cuenta."
            />
            <Field
              label="Contraseña"
              name="password"
              type="password"
              autoComplete="new-password"
              placeholder="Mín. 8 caracteres"
              value={password}
              error={fieldErrors.password}
              reserveError
              onChange={e => { setPassword(e.target.value); clearFieldError('password'); }}
              help="Usa al menos 8 caracteres."
            />
            <Field
              label="Confirmar contraseña"
              name="confirmarPassword"
              type="password"
              autoComplete="new-password"
              placeholder="Repite tu contraseña"
              value={confirmarPassword}
              error={fieldErrors.confirmarPassword}
              reserveError
              onChange={e => { setConfirmarPassword(e.target.value); clearFieldError('confirmarPassword'); }}
              help="Vuelve a escribir tu contraseña."
            />
          </div>

          <Msg err={error} />

          <div className="auth-register-footer">
            <p className="auth-footer !m-0 !text-left">
              ¿Ya tienes una cuenta? <Link href="/login">Iniciar sesión</Link>
            </p>
            <button className={`${btnCls} auth-register-submit`} disabled={busy}>
              {busy ? 'Enviando solicitud…' : 'Enviar solicitud de registro'}
            </button>
          </div>
        </form>
      )}
    </AuthLayout>
  );
}
