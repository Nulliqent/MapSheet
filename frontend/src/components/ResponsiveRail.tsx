import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';

interface ResponsiveRailProps {
  /** Rail name shown on the narrow-viewport toggle, e.g. "Target Schemas". */
  title: string;
  count?: number;
  /** Optional context shown beside the toggle, such as the active Source Table. */
  detail?: ReactNode;
  /** The rail's `<aside>`; rendered inline at `lg` and wider, as a slide-over drawer below. */
  children: ReactNode;
}

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select, textarea, [href], [tabindex]:not([tabindex="-1"])';

/**
 * Keeps a step's left context rail inline on desktop and turns it into a toggleable
 * slide-over drawer below the `lg` breakpoint so the main workspace gets the full width.
 */
export function ResponsiveRail({ title, count, detail, children }: ResponsiveRailProps) {
  const [open, setOpen] = useState(false);
  const drawerId = useId();
  const drawerRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      const candidates = drawerRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [];
      Array.from(candidates).find((el) => el.getClientRects().length > 0)?.focus();
    });
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const drawerState = open
    ? 'translate-x-0 visible shadow-2xl [transition:transform_200ms_ease,visibility_0s]'
    : '-translate-x-full invisible [transition:transform_200ms_ease,visibility_0s_linear_200ms]';

  return (
    <>
      <div
        className="flex shrink-0 items-center gap-2 border-b px-3 py-1.5 lg:hidden"
        style={{ backgroundColor: 'var(--ms-surface)', borderColor: 'var(--ms-border)' }}
      >
        <button
          ref={toggleRef}
          type="button"
          aria-expanded={open}
          aria-controls={drawerId}
          onClick={() => setOpen((prev) => !prev)}
          className="flex h-8 items-center gap-1.5 rounded border px-2.5 text-xs font-medium transition-colors duration-150 cursor-pointer"
          style={{
            backgroundColor: 'var(--ms-surface-subtle)',
            borderColor: 'var(--ms-border)',
            color: 'var(--ms-fg)',
          }}
        >
          <PanelLeftOpen className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{title}</span>
          {count !== undefined && (
            <span className="ms-mono text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
              {count}
            </span>
          )}
        </button>
        {detail && (
          <span className="min-w-0 truncate text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
            {detail}
          </span>
        )}
      </div>

      {open && (
        <div
          className="fixed inset-0 z-30 lg:hidden"
          style={{ backgroundColor: 'rgb(0 0 0 / 0.45)' }}
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      <div
        id={drawerId}
        ref={drawerRef}
        className={`fixed inset-y-0 left-0 z-40 flex lg:static lg:z-auto lg:visible lg:translate-x-0 lg:shadow-none lg:[transition:none] ${drawerState}`}
      >
        {children}
        {open && (
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              toggleRef.current?.focus();
            }}
            aria-label={`Close ${title} panel`}
            className="absolute top-3 -right-11 flex h-8 w-8 items-center justify-center rounded border cursor-pointer lg:hidden"
            style={{
              backgroundColor: 'var(--ms-surface)',
              borderColor: 'var(--ms-border)',
              color: 'var(--ms-fg)',
            }}
          >
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </>
  );
}
