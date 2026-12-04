import { Moon, Sun, ArrowRight, Check } from 'lucide-react';
import type { ThemeMode, WorkspaceStep, WorkspaceTool } from '../types/domain';

interface HeaderShellProps {
  activeTool?: WorkspaceTool;
  onSelectTool?: (tool: WorkspaceTool) => void;
  activeStep: WorkspaceStep;
  onSelectStep: (step: WorkspaceStep) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  /** Why Next Step is disabled; null when the user may advance. */
  nextStepBlocker: string | null;
  onNextStep: () => void;
}

const TOOLS: { id: WorkspaceTool; label: string }[] = [
  { id: 'excel-to-json', label: 'Excel → JSON' },
  { id: 'json-compare', label: 'JSON Compare' },
];

const STEPS: { id: WorkspaceStep; label: string }[] = [
  { id: 1, label: 'Target Schema' },
  { id: 2, label: 'Upload & Tables' },
  { id: 3, label: 'Map Fields' },
  { id: 4, label: 'Preview & Export' },
];

function getActiveShellTextColor(theme: ThemeMode): string {
  return theme === 'dark' ? '#e6edf3' : '#ffffff';
}

function getToolButtonStyle(selected: boolean, theme: ThemeMode) {
  return {
    backgroundColor: selected ? 'var(--ms-shell-pill-active)' : 'transparent',
    color: selected ? getActiveShellTextColor(theme) : 'var(--ms-shell-muted)',
  };
}

function getStepButtonStyle(isActive: boolean, isCompleted: boolean, theme: ThemeMode) {
  if (isActive) {
    return {
      backgroundColor: 'var(--ms-shell-pill-active)',
      color: getActiveShellTextColor(theme),
    };
  }
  if (isCompleted) {
    return {
      backgroundColor: 'var(--ms-shell-pill)',
      color: 'var(--ms-shell-fg)',
    };
  }
  return {
    backgroundColor: 'transparent',
    color: 'var(--ms-shell-muted)',
  };
}

function getThemeToggleMeta(theme: ThemeMode) {
  const isLight = theme === 'light';
  return {
    isLight,
    ariaLabel: isLight ? 'Switch to dark theme' : 'Switch to light theme',
    title: isLight ? 'Switch to Dark-Room theme' : 'Switch to Cartographic light theme',
  };
}

export function HeaderShell({
  activeTool = 'excel-to-json',
  onSelectTool,
  activeStep,
  onSelectStep,
  theme,
  onToggleTheme,
  nextStepBlocker,
  onNextStep,
}: HeaderShellProps) {
  const isExcelTool = activeTool === 'excel-to-json';
  const themeMeta = getThemeToggleMeta(theme);

  return (
    <header
      className="flex h-14 shrink-0 items-center justify-between gap-3 px-4 border-b"
      style={{
        backgroundColor: 'var(--ms-shell-bg)',
        borderColor: 'var(--ms-shell-border)',
        color: 'var(--ms-shell-fg)',
      }}
    >
      <div className="flex items-center gap-3 shrink-0">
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
        <span className="text-base font-semibold tracking-tight">Wrangler</span>

        <div
          role="group"
          aria-label="Tool switcher"
          className="ml-2 inline-flex items-center rounded border p-0.5"
          style={{
            backgroundColor: 'var(--ms-shell-pill)',
            borderColor: 'var(--ms-shell-border)',
          }}
        >
          {TOOLS.map((tool) => {
            const selected = tool.id === activeTool;
            return (
              <button
                key={tool.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onSelectTool?.(tool.id)}
                className="whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer"
                style={getToolButtonStyle(selected, theme)}
              >
                {tool.label}
              </button>
            );
          })}
        </div>
      </div>

      {isExcelTool && (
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
                title={`${step.id}. ${step.label}`}
                className="flex items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer xl:px-3"
                style={getStepButtonStyle(isActive, isCompleted, theme)}
              >
                {isCompleted && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                <span>
                  {step.id}.
                  <span className={isActive ? undefined : 'sr-only xl:not-sr-only'}>
                    {' '}
                    {step.label}
                  </span>
                </span>
              </button>
            );
          })}
        </nav>
      )}

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={themeMeta.ariaLabel}
          title={themeMeta.title}
          className="flex h-8 w-8 items-center justify-center rounded border transition-colors duration-150 cursor-pointer"
          style={{
            borderColor: 'var(--ms-shell-border)',
            backgroundColor: 'var(--ms-shell-pill)',
            color: 'var(--ms-shell-fg)',
          }}
        >
          {themeMeta.isLight ? (
            <Moon className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Sun className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        {isExcelTool && activeStep < 4 && nextStepBlocker && (
          <span
            id="next-step-blocker"
            className="hidden xl:inline text-[11px]"
            style={{ color: 'var(--ms-shell-muted)' }}
          >
            {nextStepBlocker}
          </span>
        )}

        {isExcelTool && activeStep < 4 && (
          <button
            type="button"
            disabled={Boolean(nextStepBlocker)}
            title={nextStepBlocker ?? undefined}
            aria-describedby={nextStepBlocker ? 'next-step-blocker' : undefined}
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
