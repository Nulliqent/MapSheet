import { useCallback, useEffect, useState } from 'react';
import { ExcelWorkflowStep } from './components/ExcelWorkflowStep';
import { HeaderShell } from './components/HeaderShell';
import { JsonCompareStep } from './components/JsonCompareStep';
import { useJsonCompareState } from './hooks/useJsonCompareState';
import { DEFAULT_STEP4_SETTINGS } from './hooks/usePreviewExportState';
import { useTargetSchemas } from './hooks/useTargetSchemas';
import { countUnconfirmedMerges } from './utils/tableCleanup';
import type {
  FieldMappingRule,
  SelectedSourceTable,
  SendToCompareTarget,
  Step4PreviewSettings,
  ThemeMode,
  UploadedSourceFile,
  WorkspaceStep,
  WorkspaceTool,
} from './types/domain';
import type { CompareTarget } from './types/jsonCompare';

const THEME_STORAGE_KEY = 'wrangler-theme';

function getInitialTheme(): ThemeMode {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    // Storage blocked (private mode / policy): fall back to the light default.
  }
  const theme: ThemeMode = stored === 'dark' ? 'dark' : 'light';
  // Apply before first paint so dark-theme users never see a light flash.
  document.documentElement.setAttribute('data-theme', theme);
  return theme;
}

function hasUnconfirmedTableMerges(selectedTables: SelectedSourceTable[]): boolean {
  return selectedTables.some(
    (t) => countUnconfirmedMerges(t.merged_regions, t.merge_rules).total > 0,
  );
}

function getNextStepBlocker(
  activeStep: WorkspaceStep,
  selectedSchemaId: string | null,
  selectedTables: SelectedSourceTable[],
): string | null {
  if (activeStep === 1 && !selectedSchemaId) return 'Select or create a Target Schema';
  if (activeStep === 2) {
    if (selectedTables.length === 0) return 'Select at least one Source Table';
    if (hasUnconfirmedTableMerges(selectedTables)) return 'Confirm merged regions to continue';
  }
  return null;
}

function resolveCompareTarget(
  target: SendToCompareTarget,
  hasBaselineData: boolean,
): CompareTarget {
  if (target !== 'auto') return target;
  return hasBaselineData ? 'comparison' : 'baseline';
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [activeTool, setActiveTool] = useState<WorkspaceTool>('excel-to-json');
  const [activeStep, setActiveStep] = useState<WorkspaceStep>(1);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedSourceFile[]>([]);
  const [selectedTables, setSelectedTables] = useState<SelectedSourceTable[]>([]);
  const [tableMappings, setTableMappings] = useState<Record<string, FieldMappingRule[]>>({});
  const [step4Settings, setStep4Settings] = useState<Step4PreviewSettings>(DEFAULT_STEP4_SETTINGS);

  const resetStep4Page = useCallback(() => {
    setStep4Settings((prev) => ({ ...prev, page: 1 }));
  }, []);

  const schemaState = useTargetSchemas(resetStep4Page);
  const compareState = useJsonCompareState();

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Preference simply won't persist when storage is unavailable.
    }
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const handleStep2TablesChange = (next: SelectedSourceTable[]) => {
    setSelectedTables(next);
    resetStep4Page();
  };

  const handleSendToJsonCompare = (
    jsonText: string,
    target: SendToCompareTarget,
    filename: string,
  ) => {
    const resolvedTarget = resolveCompareTarget(target, compareState.hasBaselineData);
    compareState.loadPayloadForTarget(resolvedTarget, jsonText, filename);
    setActiveTool('json-compare');
  };

  const nextStepBlocker = getNextStepBlocker(
    activeStep,
    schemaState.selectedSchemaId,
    selectedTables,
  );

  return (
    <div className="flex h-full min-w-[960px] flex-col">
      <HeaderShell
        activeTool={activeTool}
        onSelectTool={setActiveTool}
        activeStep={activeStep}
        onSelectStep={setActiveStep}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        nextStepBlocker={nextStepBlocker}
        onNextStep={() => setActiveStep((s) => (s < 4 ? ((s + 1) as WorkspaceStep) : s))}
      />

      {activeTool === 'excel-to-json' ? (
        <ExcelWorkflowStep
          activeStep={activeStep}
          schemas={schemaState.schemas}
          selectedSchemaId={schemaState.selectedSchemaId}
          selectedSchema={schemaState.selectedSchema}
          loadingSchemas={schemaState.loadingSchemas}
          uploadedFiles={uploadedFiles}
          selectedTables={selectedTables}
          tableMappings={tableMappings}
          hasBaselineData={compareState.hasBaselineData}
          step4Settings={step4Settings}
          onSelectSchema={schemaState.handleSelectSchema}
          onSchemasChanged={schemaState.handleSchemasChanged}
          onUploadedFilesChange={setUploadedFiles}
          onSelectedTablesChange={handleStep2TablesChange}
          onTableMappingsChange={setTableMappings}
          onStep4SettingsChange={setStep4Settings}
          onGoToStep={setActiveStep}
          onSendToJsonCompare={handleSendToJsonCompare}
        />
      ) : (
        <JsonCompareStep
          controls={compareState.controls}
          editors={compareState.editors}
          results={compareState.results}
        />
      )}
    </div>
  );
}
