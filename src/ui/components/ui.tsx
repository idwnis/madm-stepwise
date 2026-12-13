/**
 * The app's shared controls, built on Tailgrids components (src/components/tailgrids).
 * They keep the small API the screens already use (onClick, disabled, title, tone…) and translate it
 * to the Tailgrids / React Aria props underneath, so every screen picks up the Tailgrids look at once.
 */
import type { AriaAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';
import { Button as TgButton } from '@/components/tailgrids/button';
import { Badge as TgBadge } from '@/components/tailgrids/badge';
import { Card as TgCard, CardContent, CardHeader, CardTitle } from '@/components/tailgrids/card';
import { Input as TgInput, inputVariants } from '@/components/tailgrids/input';
import { NativeSelect } from '@/components/tailgrids/native-select';
import { Tooltip, TooltipTrigger } from '@/components/tailgrids/tooltip';
import { cn } from '@/utils/cn';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
export { cx };

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type BtnProps = {
  variant?: Variant;
  size?: 'sm' | 'md';
  onClick?: () => void;
  disabled?: boolean;
  /** Shown as a Tailgrids tooltip (React Aria buttons do not render a native title). */
  title?: string;
  className?: string;
  children?: ReactNode;
  id?: string;
} & Pick<AriaAttributes, 'aria-label' | 'aria-expanded' | 'aria-controls' | 'aria-pressed'> & { 'aria-current'?: 'page' | 'step' | 'true' | boolean };

const VARIANT: Record<Variant, { variant: 'default' | 'ghost' | 'destructive'; appearance: 'default' | 'outline'; extra?: string }> = {
  primary: { variant: 'default', appearance: 'default', extra: 'hover:bg-primary-strong' },
  secondary: { variant: 'default', appearance: 'outline', extra: 'border-stone-300 hover:border-stone-400' },
  ghost: { variant: 'ghost', appearance: 'default', extra: 'text-stone-700 hover:text-stone-900' },
  danger: { variant: 'ghost', appearance: 'default', extra: 'text-destructive hover:bg-destructive/10 hover:text-destructive' },
};

export function Button({ variant = 'secondary', size = 'md', onClick, disabled, title, className, children, ...aria }: BtnProps) {
  const v = VARIANT[variant];
  const button = (
    <TgButton {...aria} variant={v.variant} appearance={v.appearance} size="sm" isDisabled={disabled}
      onPress={onClick ? () => onClick() : undefined}
      className={cn(
        'rounded-xl py-0 font-medium [&_svg:not([class*=size-])]:size-4',
        size === 'sm' ? 'h-8 px-2.5 has-[>svg:first-child]:ps-2 has-[>svg:last-child]:pe-2' : 'h-10 px-4',
        v.extra, className,
      )}>
      {children}
    </TgButton>
  );
  if (!title) return button;
  return (
    <TooltipTrigger delay={400}>
      {button}
      <Tooltip>{title}</Tooltip>
    </TooltipTrigger>
  );
}

/** Square icon button; `label` is required for screen readers and shown as a tooltip. */
export function IconButton({ label, children, className, variant = 'ghost', ...p }: Omit<BtnProps, 'children' | 'title' | 'aria-label'> & { label: string; children: ReactNode }) {
  return (
    <Button {...p} variant={variant} aria-label={label} title={label} className={cn('h-9 w-9 shrink-0 px-0 has-[>svg:first-child]:ps-0 has-[>svg:last-child]:pe-0', className)}>
      {children}
    </Button>
  );
}

export function Card({ title, action, children, className, id }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <TgCard id={id} className={cn('gap-4 border-stone-200 md:min-w-0 [--card-spacing:--spacing(4)] sm:[--card-spacing:--spacing(6)]', !title && !action && 'pt-(--card-spacing)', className)}>
      {(title || action) && (
        <CardHeader className="flex items-center gap-2">
          {title && (
            <CardTitle className="text-[15px] leading-6 md:text-[15px]">
              <h2 className="flex items-center gap-2 font-semibold tracking-tight text-title before:size-[7px] before:shrink-0 before:rotate-45 before:bg-saffron">{title}</h2>
            </CardTitle>
          )}
          {action && <div className="ms-auto flex items-center gap-1">{action}</div>}
        </CardHeader>
      )}
      <CardContent className="pb-(--card-spacing) text-stone-900">{children}</CardContent>
    </TgCard>
  );
}

/** Tailgrids input styling, sized for the dense tables and forms of this app. */
export const inputClass = cn(inputVariants(), 'h-10 rounded-xl px-3 py-0 text-[15px] hover:border-stone-400 aria-[invalid=true]:bg-destructive/5');

export function TextInput({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <TgInput {...p} className={cn(inputClass, className)} />;
}

// layout classes go on the wrapper (which also places the chevron), everything else on the <select>
const LAYOUT = /^(!?w-|!?max-w-|!?min-w-|flex-|basis-|grow|shrink|(sm|md|lg|xl):hidden|hidden|print:)/;

export function Select({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  const parts = (className ?? '').split(/\s+/).filter(Boolean);
  const wrapper = parts.filter((c) => LAYOUT.test(c)).map((c) => c.replace(/^!/, ''));
  const own = parts.filter((c) => !LAYOUT.test(c));
  return (
    <NativeSelect {...p} size="sm" wrapperClassName={cn(wrapper.length ? 'w-auto' : 'w-full', wrapper)}
      className={cn('h-10 cursor-pointer rounded-xl py-0 text-[15px] hover:border-stone-400', own)}>
      {children}
    </NativeSelect>
  );
}

export function Field({ label, children, hint, className }: { label: ReactNode; children: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <label className={cx('flex min-w-0 flex-col gap-1.5', className)}>
      <span className="text-xs font-medium text-title/80">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label, size = 'md', className }: {
  value: T; options: { value: T; text: ReactNode; title?: string; label?: string }[]; onChange: (v: T) => void; label: string; size?: 'sm' | 'md'; className?: string;
}) {
  // an option is announced by its own name: `label`, else its text when that is plain. A `title` stays a tooltip and
  // description, never the name (some browsers otherwise read the tooltip in place of a short label like «کیفی»)
  const nameOf = (o: { text: ReactNode; label?: string }) => o.label ?? (typeof o.text === 'string' ? o.text : undefined);
  return (
    <div role="radiogroup" aria-label={label} className={cx('inline-flex rounded-xl bg-muted p-1 ring-1 ring-inset ring-border/70', className)}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} title={o.title} aria-label={nameOf(o)} aria-description={o.title} onClick={() => onChange(o.value)}
          className={cx('flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-medium outline-none transition-all duration-150 focus-visible:ring-4 focus-visible:ring-ring/20',
            size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm',
            value === o.value ? 'bg-surface-raised text-title ring-1 ring-stone-300' : 'text-muted-foreground hover:text-title')}>
          {o.text}
        </button>
      ))}
    </div>
  );
}

const TONE = { neutral: 'secondary', good: 'success', bad: 'destructive', warn: 'warning', accent: 'default' } as const;

export function Badge({ tone = 'neutral', children, className }: { tone?: keyof typeof TONE; children: ReactNode; className?: string }) {
  return <TgBadge variant={TONE[tone]} size="sm" className={cn('gap-1', className)}>{children}</TgBadge>;
}

/** Selectable card used for radio / checkbox choices with a description. */
export function ChoiceCard({ checked, onChange, title, description, type = 'radio', name }: {
  checked: boolean; onChange: () => void; title: ReactNode; description?: ReactNode; type?: 'radio' | 'checkbox'; name?: string;
}) {
  return (
    <label className={cx('flex cursor-pointer gap-3 rounded-xl border p-3.5 transition-all duration-150',
      checked ? 'border-primary bg-primary-soft/60 ring-1 ring-primary' : 'border-border bg-card hover:border-stone-300 hover:shadow-card')}>
      <input type={type} name={name} checked={checked} onChange={onChange} className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-primary)]" />
      <span className="min-w-0">
        <span className="block text-sm font-medium text-title">{title}</span>
        {description && <span className={cx('mt-0.5 text-xs leading-5 text-stone-600', checked ? 'block' : 'hidden sm:block')}>{description}</span>}
      </span>
    </label>
  );
}
