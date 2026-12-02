import { useEffect, useState } from 'react';
import { apiClient } from './api/client';
import { HeaderShell } from './components/HeaderShell';
import { TargetSchemaStep } from './components/TargetSchemaStep';
import { UploadTablesStep } from './components/UploadTablesStep';
import type {
  SelectedSourceTable,
  TargetSchema,
  ThemeMode,
  UploadedSourceFile,
  WorkspaceStep,
} from './types/domain';

const THEME_STORAGE_KEY = 'mapsheet-theme';

function getInitialTheme(): ThemeMode {
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  return stored === 'dark' ? 'dark' : 'light';
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [activeStep, setActiveStep] = useState<WorkspaceStep>(1);
  const [schemas, setSchemas] = useState<TargetSchema[]>([]);
  const [selectedSchemaId, setSelectedSchemaId] = useState<string | null>(null);
  const [loadingSchemas, setLoadingSchemas] = useState(true);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedSourceFile[]>([]);
  const [selectedTables, setSelectedTables] = useState<SelectedSourceTable[]>([]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    let active = true;
    apiClient
      .listSchemas()
      .then((list) => {
        if (!active) return;
        setSchemas(list);
        if (list.length > 0) {
          setSelectedSchemaId(list[0].id);
        }
      })
      .finally(() => {
        if (active) setLoadingSchemas(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const handleSchemasChanged = (next: TargetSchema[], selectId?: string | null) => {
    setSchemas(next);
    if (selectId !== undefined) {
      setSelectedSchemaId(selectId);
    }
  };

  const canProceed =
    activeStep === 1
      ? Boolean(selectedSchemaId)
      : activeStep === 2
        ? selectedTables.length > 0
        : true;

  return (
    <div className="flex h-full flex-col">
      <HeaderShell
        activeStep={activeStep}
        onSelectStep={setActiveStep}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        canProceed={canProceed}
        onNextStep={() => setActiveStep((s) => (s < 4 ? ((s + 1) as WorkspaceStep) : s))}
      />

      {activeStep === 1 && (
        <TargetSchemaStep
          schemas={schemas}
          selectedSchemaId={selectedSchemaId}
          loading={loadingSchemas}
          onSelectSchema={setSelectedSchemaId}
          onSchemasChanged={handleSchemasChanged}
        />
      )}

      {activeStep === 2 && (
        <UploadTablesStep
          uploadedFiles={uploadedFiles}
          selectedTables={selectedTables}
          onUploadedFilesChange={setUploadedFiles}
          onSelectedTablesChange={setSelectedTables}
        />
      )}

      {activeStep > 2 && (
        <main className="flex flex-1 items-center justify-center p-8">
          <div
            className="max-w-md rounded-md border p-6 text-center"
            style={{
              backgroundColor: 'var(--ms-surface)',
              borderColor: 'var(--ms-border)',
            }}
          >
            <h2 className="text-base font-semibold" style={{ color: 'var(--ms-fg)' }}>
              Step {activeStep} — Not Available Yet
            </h2>
            <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--ms-fg-muted)' }}>
              Your Target Schema and Source Tables are ready. Field Mapping and Preview &amp; Export will be enabled in upcoming releases.
            </p>
            <button
              type="button"
              onClick={() => setActiveStep(2)}
              className="mt-4 rounded px-3 py-1.5 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--ms-primary)',
                color: 'var(--ms-primary-fg)',
              }}
            >
              Back to Upload &amp; Tables
            </button>
          </div>
        </main>
      )}
    </div>
  );
}
