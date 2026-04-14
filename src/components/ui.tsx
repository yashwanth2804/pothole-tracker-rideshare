import type { ChangeEventHandler, PropsWithChildren, ReactNode } from "react";
import type { StatusMessage } from "../types";

export function Panel({
  title,
  description,
  className = "",
  children,
}: PropsWithChildren<{ title: string; description?: string; className?: string }>) {
  return (
    <section className={`overflow-hidden rounded-lg border border-border bg-card shadow-sm ${className}`}>
      <div className="border-b border-border px-5 pt-4 pb-2">
        <h3 className="font-display  font-semibold text-card-foreground">
          {title}
        </h3>
        {description ? (
          <p className="mt-0.5  leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

export function MetricCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="border-l-2 border-brass bg-card py-3 pl-4 pr-3">
      <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
        {label}
      </p>
      <p className="font-mono mt-1.5 text-xl font-bold text-brass">
        {value}
      </p>
      {hint ? (
        <p className="mt-1.5  leading-relaxed text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function StatusBanner({ message }: { message: StatusMessage | null }) {
  if (!message) return null;

  const config = {
    info: "border-info bg-info-soft text-info",
    success: "border-sage bg-sage-soft text-sage",
    error: "border-destructive bg-destructive-soft text-destructive",
  } as const;

  const labels = { info: "INFO", success: "OK", error: "ERR" } as const;

  return (
    <div className={`flex items-start gap-3 border-l-2 rounded-md py-3 pl-4 pr-4 ${config[message.tone]}`}>
      <span className="font-mono flex-shrink-0  font-bold">
        [{labels[message.tone]}]
      </span>
      <span className="text-[12px] leading-relaxed text-foreground">
        {message.text}
      </span>
    </div>
  );
}

export function RangeField({
  label,
  description,
  min,
  max,
  step,
  value,
  onChange,
  formatValue,
}: {
  label: string;
  description: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: ChangeEventHandler<HTMLInputElement>;
  formatValue?: (value: number) => string;
}) {
  return (
    <label className="block cursor-pointer   py-3">
      <div className="mb-2 flex items-center justify-between gap-3">
        <div>
          <div className=" font-semibold text-card-foreground">
            {label}
          </div>
          <div className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
            {description}
          </div>
        </div>
        <div className="font-mono flex-shrink-0 rounded-md bg-primary-soft px-2 py-0.5 text-[11px] font-bold text-primary">
          {formatValue ? formatValue(value) : value}
        </div>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={onChange} />
    </label>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step,
  description,
}: {
  label: string;
  value: number;
  onChange: ChangeEventHandler<HTMLInputElement>;
  min: number;
  max: number;
  step: number;
  description: string;
}) {
  return (
    <label className="block cursor-pointer border-b border-border py-3">
      <div className="text-[11px] font-semibold text-card-foreground">
        {label}
      </div>
      <div className="mt-0.5 text-[10px] leading-relaxed text-muted-foreground">
        {description}
      </div>
      <input
        className="input-number"
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={onChange}
      />
    </label>
  );
}

export function ActionButton({
  children,
  variant = "secondary",
  disabled = false,
  onClick,
}: PropsWithChildren<{ variant?: "primary" | "secondary" | "danger" | "destructive"; disabled?: boolean; onClick: () => void }>) {
  const variants: Record<string, string> = {
    primary: "bg-primary text-primary-foreground border-transparent shadow-sm hover:brightness-110",
    secondary: "bg-card text-secondary-foreground border-input shadow-sm hover:bg-secondary",
    danger: "bg-card text-destructive border-destructive shadow-sm hover:bg-destructive-soft",
    destructive: "bg-card text-destructive shadow-sm hover:bg-destructive-soft",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`border rounded-md px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.1em] transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-35 ${variants[variant]}`}
    >
      {children}
    </button>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="border-l-2 border-brass rounded-lg bg-card px-8 py-16 text-center shadow-sm">
      <div className="font-display mx-auto mb-3 text-3xl text-brass/30">
        \u25C7
      </div>
      <h3 className="font-display text-[13px] font-semibold text-card-foreground">
        {title}
      </h3>
      <p className="mx-auto mt-2 max-w-md text-[11px] leading-relaxed text-muted-foreground">
        {body}
      </p>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
