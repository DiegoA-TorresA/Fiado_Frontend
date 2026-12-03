import { Info } from 'lucide-react';

export default function HelpTip({ text }: { text: string }) {
  return (
    <span className="relative inline-flex group align-middle ml-1">
      <button
        type="button"
        aria-label={text}
        className="text-slate-400 hover:text-cyan-600 focus:outline-none focus:text-cyan-600"
      >
        <Info size={14} />
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute z-50 bottom-full left-1/2 -translate-x-1/2 mb-2 w-60 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-normal leading-relaxed normal-case text-white shadow-lg ring-1 ring-white/10 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition"
      >
        {text}
      </span>
    </span>
  );
}
