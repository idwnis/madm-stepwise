import type { ButtonHTMLAttributes, ReactNode, SelectHTMLAttributes, InputHTMLAttributes } from 'react';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
export { cx };

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'sm' | 'md' };

export function Button({ variant = 'secondary', size = 'md', className, ...p }: BtnProps) {
  return (
    <button type="button" {...p} className={cx(
      'inline-flex select-none items-center justify-center gap-1.5 rounded-xl font-medium transition-[background-color,color,box-shadow,transform] duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-40',
      size === 'sm' ? 'h-8 px-2.5 text-sm' : 'h-10 px-4 text-sm',
      variant === 'primary' && 'bg-accent text-on-accent shadow-[inset_0_1px_0_oklch(1_0_0/0.18),0_1px_2px_oklch(0_0_0/0.12),0_6px_16px_-6px_var(--color-accent)] hover:bg-accent-strong',
      variant === 'secondary' && 'border border-stone-200 bg-surface text-stone-800 shadow-[0_1px_2px_oklch(0_0_0/0.05)] hover:border-stone-300 hover:bg-stone-50',
      variant === 'ghost' && 'text-stone-700 hover:bg-stone-100 hover:text-stone-900',
      variant === 'danger' && 'text-rose-700 hover:bg-rose-50',
      className,
    )} />
  );
}

/** Square icon button; `label` is required for screen readers and shown as a tooltip. */
export function IconButton({ label, children, className, variant = 'ghost', ...p }: Omit<BtnProps, 'children'> & { label: string; children: ReactNode }) {
  return (
    <Button {...p} variant={variant} aria-label={label} title={label} className={cx('!h-9 !w-9 !px-0 shrink-0', className)}>
      {children}
    </Button>
  );
}

export function Card({ title, action, children, className, id }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={cx('rounded-2xl border border-stone-200/80 bg-surface p-4 shadow-card sm:p-6', className)}>
      {(title || action) && (
        <div className="mb-4 flex items-center gap-2">
          {title && <h2 className="flex items-center gap-2 text-[15px] font-semibold tracking-tight text-stone-900 before:h-4 before:w-1 before:rounded-full before:bg-accent">{title}</h2>}
          {action && <div className="ms-auto flex items-center gap-1">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export const inputClass = 'h-10 w-full min-w-0 rounded-xl border border-stone-200 bg-surface px-3 text-[15px] text-stone-900 shadow-[inset_0_1px_2px_oklch(0_0_0/0.04)] transition-colors placeholder:text-stone-400 hover:border-stone-300 focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15 aria-[invalid=true]:border-rose-400 aria-[invalid=true]:bg-rose-50/60';

export function TextInput({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx(inputClass, className)} />;
}

export function Select({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={cx(inputClass, 'cursor-pointer pe-8', className)}>{children}</select>;
}

export function Field({ label, children, hint, className }: { label: ReactNode; children: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <label className={cx('flex min-w-0 flex-col gap-1', className)}>
      <span className="text-xs font-medium text-stone-600">{label}</span>
      {children}
      {hint && <span className="text-xs text-stone-500">{hint}</span>}
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label, size = 'md', className }: {
  value: T; options: { value: T; text: ReactNode; title?: string }[]; onChange: (v: T) => void; label: string; size?: 'sm' | 'md'; className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cx('inline-flex rounded-xl bg-stone-100 p-1 ring-1 ring-inset ring-stone-200/70', className)}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} title={o.title} onClick={() => onChange(o.value)}
          className={cx('flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-medium transition-all duration-150 focus-visible:outline-2 focus-visible:outline-accent',
            size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm',
            value === o.value ? 'bg-surface-raised text-stone-900 shadow-[0_1px_3px_oklch(0_0_0/0.12)]' : 'text-stone-500 hover:text-stone-900')}>
          {o.text}
        </button>
      ))}
    </div>
  );
}

export function Badge({ tone = 'neutral', children, className }: { tone?: 'neutral' | 'good' | 'bad' | 'accent' | 'warn'; children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
      tone === 'neutral' && 'bg-stone-100 text-stone-700',
      tone === 'good' && 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200',
      tone === 'bad' && 'bg-rose-50 text-rose-800 ring-1 ring-rose-200',
      tone === 'warn' && 'bg-amber-50 text-amber-900 ring-1 ring-amber-200',
      tone === 'accent' && 'bg-accent-soft text-accent',
      className)}>{children}</span>
  );
}

/** Selectable card used for radio / checkbox choices with a description. */
export function ChoiceCard({ checked, onChange, title, description, type = 'radio', name }: {
  checked: boolean; onChange: () => void; title: ReactNode; description?: ReactNode; type?: 'radio' | 'checkbox'; name?: string;
}) {
  return (
    <label className={cx('flex cursor-pointer gap-3 rounded-xl border p-3.5 transition-all duration-150',
      checked ? 'border-accent bg-accent-soft/60 ring-1 ring-accent' : 'border-stone-200 bg-surface hover:border-stone-300 hover:shadow-card')}>
      <input type={type} name={name} checked={checked} onChange={onChange} className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-accent)]" />
      <span className="min-w-0">
        <span className="block text-sm font-medium text-stone-900">{title}</span>
        {description && <span className={cx('mt-0.5 text-xs leading-5 text-stone-600', checked ? 'block' : 'hidden sm:block')}>{description}</span>}
      </span>
    </label>
  );
}
