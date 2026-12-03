'use client';
import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import HelpTip from './HelpTip';

export const inputCls = 'mt-1 block w-full rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1.5';
export const btnCls = 'rounded-md bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 text-sm font-medium disabled:opacity-50';

type P = {
  label: string;
  help: string;
  options?: string[];
  error?: string;
  reserveError?: boolean;
} & React.InputHTMLAttributes<HTMLInputElement>;

export default function Field({ label, help, options, error, reserveError, type, ...p }: P) {
  const { id, name } = p;
  const fid = id ?? name;
  const isPassword = type === 'password';
  const [showPassword, setShowPassword] = useState(false);
  const invalidCls = error ? ' field-input-invalid' : '';

  return (
    <div className="text-sm">
      <label htmlFor={fid}>{label}</label>
      <HelpTip text={help} />
      {options ? (
        <select
          id={fid}
          name={name}
          defaultValue={p.defaultValue as string}
          aria-invalid={Boolean(error)}
          className={`${inputCls}${invalidCls}`}
        >
          {options.map(o => <option key={o}>{o}</option>)}
        </select>
      ) : isPassword ? (
        <div className="password-field-wrap">
          <input
            id={fid}
            type={showPassword ? 'text' : 'password'}
            aria-invalid={Boolean(error)}
            {...p}
            className={`${inputCls}${invalidCls}`}
          />
          <button
            type="button"
            className="password-toggle"
            onClick={() => setShowPassword(visible => !visible)}
            aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            title={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      ) : (
        <input
          id={fid}
          type={type}
          aria-invalid={Boolean(error)}
          {...p}
          className={`${inputCls}${invalidCls}`}
        />
      )}
      {(reserveError || error) && (
        <p className="field-error-slot" role={error ? 'alert' : undefined}>
          {error || '\u00A0'}
        </p>
      )}
    </div>
  );
}

export const Msg = ({ err, ok }: { err?: string; ok?: string }) => err
  ? <p role="alert" className="text-sm text-red-600 dark:text-red-400">{err}</p>
  : ok
    ? <p role="status" className="text-sm text-emerald-600 dark:text-emerald-400">{ok}</p>
    : null;
