import { useEffect, useMemo, useState } from 'react';
import { apiClient } from './api/client';
import { HeaderShell } from './components/HeaderShell';
import { JsonCompareStep } from './components/JsonCompareStep';
import { MapFieldsStep } from './components/MapFieldsStep';
import { PreviewExportStep } from './components/PreviewExportStep';
import { TargetSchemaStep } from './components/TargetSchemaStep';
import { UploadTablesStep } from './components/UploadTablesStep';
import { useJsonCompareState } from './hooks/useJsonCompareState';
import { countUnconfirmedMerges } from './utils/tableCleanup';
import type {
  FieldMappingRule,
  SelectedSourceTable,
  TargetSchema,
  ThemeMode,
  UploadedSourceFile,
  WorkspaceStep,
  WorkspaceTool,
} from './types/domain';

const THEME_STORAGE_KEY = 'wrangler-theme';

function getInitialTheme(): ThemeMode {
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  return stored === 'dark' ? 'dark' : 'light';
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [activeTool, setActiveTool] = useState<WorkspaceTool>('excel-to-json');
  const [activeStep, setActiveStep] = useState<WorkspaceStep>(1);
  const [schemas, setSchemas] = useState<TargetSchema[]>([]);
  const [selectedSchemaId, setSelectedSchemaId] = useState<string | null>(null);
  const [loadingSchemas, setLoadingSchemas] = useState(true);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedSourceFile[]>([]);
  const [selectedTables, setSelectedTables] = useState<SelectedSourceTable[]>([]);
  const [tableMappings, setTableMappings] = useState<Record<string, FieldMappingRule[]>>({});
  const compareState = useJsonCompareState();

  const selectedSchema = useMemo(
    () => schemas.find((s) => s.id === selectedSchemaId) ?? null,
    [schemas, selectedSchemaId],
  );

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

  const hasUnconfirmedMerges = useMemo(
    () =>
      selectedTables.some(
        (t) => countUnconfirmedMerges(t.merged_regions, t.merge_rules).total > 0,
      ),
    [selectedTables],
  );

  const canProceed =
    activeStep === 1
      ? Boolean(selectedSchemaId)
      : activeStep === 2
        ? selectedTables.length > 0 && !hasUnconfirmedMerges
        : true;

  return (
    <div className="flex h-full flex-col">
      <HeaderShell
        activeTool={activeTool}
        onSelectTool={setActiveTool}
        activeStep={activeStep}
        onSelectStep={setActiveStep}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        canProceed={canProceed}
        onNextStep={() => setActiveStep((s) => (s < 4 ? ((s + 1) as WorkspaceStep) : s))}
      />

      {activeTool === 'excel-to-json' ? (
        <>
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
              selectedSchemaId={selectedSchemaId}
              uploadedFiles={uploadedFiles}
              selectedTables={selectedTables}
              onUploadedFilesChange={setUploadedFiles}
              onSelectedTablesChange={setSelectedTables}
            />
          )}

          {activeStep === 3 && (
            <MapFieldsStep
              schema={selectedSchema}
              selectedTables={selectedTables}
              tableMappings={tableMappings}
              onTableMappingsChange={setTableMappings}
              onGoToStep={setActiveStep}
            />
          )}

          {activeStep === 4 && (
            <PreviewExportStep
              schema={selectedSchema}
              selectedTables={selectedTables}
              tableMappings={tableMappings}
              onSelectedTablesChange={setSelectedTables}
              onGoToStep={setActiveStep}
            />
          )}
        </>
      ) : (
        <JsonCompareStep compareState={compareState} />
      )}
    </div>
  );
}
