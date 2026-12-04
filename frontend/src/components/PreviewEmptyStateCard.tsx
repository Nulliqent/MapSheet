interface PreviewEmptyStateCardProps {
  title: string;
  message: string;
  buttonLabel: string;
  onAction: () => void;
}

export function PreviewEmptyStateCard({
  title,
  message,
  buttonLabel,
  onAction,
}: PreviewEmptyStateCardProps) {
  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <div
        className="max-w-md rounded-md border p-6 text-center"
        style={{ backgroundColor: 'var(--ms-surface)', borderColor: 'var(--ms-border)' }}
      >
        <h2 className="text-base font-semibold" style={{ color: 'var(--ms-fg)' }}>
          {title}
        </h2>
        <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--ms-fg-muted)' }}>
          {message}
        </p>
        <button
          type="button"
          onClick={onAction}
          className="mt-4 rounded px-3 py-1.5 text-xs font-semibold cursor-pointer"
          style={{ backgroundColor: 'var(--ms-primary)', color: 'var(--ms-primary-fg)' }}
        >
          {buttonLabel}
        </button>
      </div>
    </main>
  );
}
