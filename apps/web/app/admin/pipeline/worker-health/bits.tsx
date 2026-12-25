/** Small things the Mac mini page's parts share (phase1268). */

export function Panel({
  title,
  note,
  children,
}: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-2xl border border-line bg-surface p-4">
      <h2 className="font-semibold text-[13px]">{title}</h2>
      {note ? <p className="mt-0.5 mb-3 text-muted text-xs">{note}</p> : <div className="mb-3" />}
      {children}
    </section>
  );
}

export function Button({
  onClick,
  disabled,
  main = false,
  title,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  /** The one to press when in doubt. */
  main?: boolean;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs disabled:opacity-50 ${
        main
          ? 'border-green bg-green font-semibold text-white'
          : 'border-line bg-surface hover:border-green'
      }`}
    >
      {children}
    </button>
  );
}

export function Dot({ tone }: { tone: 'good' | 'warn' | 'bad' | 'off' }) {
  const colour = {
    good: 'bg-emerald-500',
    warn: 'bg-amber-500',
    bad: 'bg-red-500',
    off: 'bg-line-strong',
  }[tone];
  return <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${colour}`} aria-hidden />;
}
