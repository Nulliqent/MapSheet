import { useEffect, useMemo, useState } from 'react';
import { apiClient } from './api/client';
import { HeaderShell } from './components/HeaderShell';
import { JsonCompareStep } from './components/JsonCompareStep';
import { MapFieldsStep } from './components/MapFieldsStep';
import { PreviewExportStep } from './components/PreviewExportStep';
import { TargetSchemaStep } from './components/TargetSchemaStep';
import { UploadTablesStep } from './components/UploadTablesStep';
import { useJsonCompareState } from './hooks/useJsonCompareState';
import { DEFAULT_STEP4_SETTINGS } from './hooks/usePreviewExportState';
import { countUnconfirmedMerges } from './utils/tableCleanup';
import type {
  FieldMappingRule,
  SelectedSourceTable,
  SendToCompareTarget,
  Step4PreviewSettings,
  TargetSchema,
  ThemeMode,
  UploadedSourceFile,
  WorkspaceStep,
  WorkspaceTool,
} from './types/domain';
import type { CompareTarget } from './types/jsonCompare';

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
  const [step4Settings, setStep4Settings] = useState<Step4PreviewSettings>(DEFAULT_STEP4_SETTINGS);
  const compareState = useJsonCompareState();
  const hasBaselineData = compareState.baselineText.trim().length > 0;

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
      setStep4Settings((prev) => ({ ...prev, page: 1 }));
    }
  };

  const handleSelectSchema = (id: string) => {
    setSelectedSchemaId(id);
    setStep4Settings((prev) => ({ ...prev, page: 1 }));
  };

  const handleStep2TablesChange = (next: SelectedSourceTable[]) => {
    setSelectedTables(next);
    setStep4Settings((prev) => ({ ...prev, page: 1 }));
  };

  const handleSendToJsonCompare = (
    jsonText: string,
    target: SendToCompareTarget,
    filename: string,
  ) => {
    const resolvedTarget: CompareTarget =
      target === 'auto' ? (hasBaselineData ? 'comparison' : 'baseline') : target;
    compareState.loadPayloadForTarget(resolvedTarget, jsonText, filename);
    setActiveTool('json-compare');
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
              onSelectSchema={handleSelectSchema}
              onSchemasChanged={handleSchemasChanged}
            />
          )}

          {activeStep === 2 && (
            <UploadTablesStep
              selectedSchemaId={selectedSchemaId}
              uploadedFiles={uploadedFiles}
              selectedTables={selectedTables}
              onUploadedFilesChange={setUploadedFiles}
              onSelectedTablesChange={handleStep2TablesChange}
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
              hasBaselineData={hasBaselineData}
              step4Settings={step4Settings}
              onStep4SettingsChange={setStep4Settings}
              onSelectedTablesChange={setSelectedTables}
              onGoToStep={setActiveStep}
              onSendToJsonCompare={handleSendToJsonCompare}
            />
          )}
        </>
      ) : (
        <JsonCompareStep compareState={compareState} />
      )}
    </div>
  );
}
