import { Moon, Sun, ArrowRight, Check } from 'lucide-react';
import type { ThemeMode, WorkspaceStep } from '../types/domain';

interface HeaderShellProps {
  activeStep: WorkspaceStep;
  onSelectStep: (step: WorkspaceStep) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  canProceed: boolean;
  onNextStep: () => void;
}

const STEPS: { id: WorkspaceStep; label: string }[] = [
  { id: 1, label: '1. Target Schema' },
  { id: 2, label: '2. Upload & Tables' },
  { id: 3, label: '3. Map Fields' },
  { id: 4, label: '4. Preview & Export' },
];

export function HeaderShell({
  activeStep,
  onSelectStep,
  theme,
  onToggleTheme,
  canProceed,
  onNextStep,
}: HeaderShellProps) {
  return (
    <header
      className="flex h-14 shrink-0 items-center justify-between px-4 border-b"
      style={{
        backgroundColor: 'var(--ms-shell-bg)',
        borderColor: 'var(--ms-shell-border)',
        color: 'var(--ms-shell-fg)',
      }}
    >
      <div className="flex items-center gap-3">
        <div
          className="flex h-8 w-8 items-center justify-center rounded border"
          style={{
            borderColor: 'var(--ms-shell-muted)',
            backgroundColor: 'var(--ms-shell-pill)',
          }}
          aria-hidden="true"
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
            <rect x="2" y="2" width="14" height="14" rx="2" stroke="currentColor" strokeWidth="1.5" />
            <line x1="2" y1="7" x2="16" y2="7" stroke="currentColor" strokeWidth="1.3" />
            <line x1="7" y1="7" x2="7" y2="16" stroke="currentColor" strokeWidth="1.3" />
            <path d="M9.5 11.5L13.5 11.5M12 10L13.5 11.5L12 13" stroke="var(--ms-primary)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <span className="text-base font-semibold tracking-tight">MapSheet</span>
      </div>

      <nav aria-label="Workflow steps" className="flex items-center gap-1">
        {STEPS.map((step) => {
          const isActive = step.id === activeStep;
          const isCompleted = step.id < activeStep;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => onSelectStep(step.id)}
              aria-current={isActive ? 'step' : undefined}
              className="flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer"
              style={{
                backgroundColor: isActive
                  ? 'var(--ms-shell-pill-active)'
                  : isCompleted
                    ? 'var(--ms-shell-pill)'
                    : 'transparent',
                color: isActive
                  ? theme === 'dark'
                    ? '#e6edf3'
                    : '#ffffff'
                  : isCompleted
                    ? 'var(--ms-shell-fg)'
                    : 'var(--ms-shell-muted)',
              }}
            >
              {isCompleted && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{step.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
          title={theme === 'light' ? 'Switch to Dark-Room theme' : 'Switch to Cartographic light theme'}
          className="flex h-8 w-8 items-center justify-center rounded border transition-colors duration-150 cursor-pointer"
          style={{
            borderColor: 'var(--ms-shell-border)',
            backgroundColor: 'var(--ms-shell-pill)',
            color: 'var(--ms-shell-fg)',
          }}
        >
          {theme === 'light' ? (
            <Moon className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Sun className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        {activeStep < 4 && (
          <button
            type="button"
            disabled={!canProceed}
            onClick={onNextStep}
            className="flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors duration-150 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
            style={{
              backgroundColor: 'var(--ms-primary)',
              color: 'var(--ms-primary-fg)',
            }}
          >
            <span>Next Step</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </header>
  );
}
