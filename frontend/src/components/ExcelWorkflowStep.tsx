import type { Dispatch, SetStateAction } from 'react';
import { MapFieldsStep } from './MapFieldsStep';
import { PreviewExportStep } from './PreviewExportStep';
import { TargetSchemaStep } from './TargetSchemaStep';
import { UploadTablesStep } from './UploadTablesStep';
import type {
  FieldMappingRule,
  SelectedSourceTable,
  SendToCompareTarget,
  Step4PreviewSettings,
  TargetSchema,
  UploadedSourceFile,
  WorkspaceStep,
} from '../types/domain';

export interface ExcelWorkflowStepProps {
  activeStep: WorkspaceStep;
  schemas: TargetSchema[];
  selectedSchemaId: string | null;
  selectedSchema: TargetSchema | null;
  loadingSchemas: boolean;
  uploadedFiles: UploadedSourceFile[];
  selectedTables: SelectedSourceTable[];
  tableMappings: Record<string, FieldMappingRule[]>;
  hasBaselineData: boolean;
  step4Settings: Step4PreviewSettings;
  onSelectSchema: (id: string) => void;
  onSchemasChanged: (next: TargetSchema[], selectId?: string | null) => void;
  onUploadedFilesChange: (next: UploadedSourceFile[]) => void;
  onSelectedTablesChange: (next: SelectedSourceTable[]) => void;
  onTableMappingsChange: (next: Record<string, FieldMappingRule[]>) => void;
  onStep4SettingsChange: Dispatch<SetStateAction<Step4PreviewSettings>>;
  onGoToStep: (step: WorkspaceStep) => void;
  onSendToJsonCompare: (
    jsonText: string,
    target: SendToCompareTarget,
    filename: string,
  ) => void;
}

export function ExcelWorkflowStep(params: ExcelWorkflowStepProps) {
  switch (params.activeStep) {
    case 1:
      return (
        <TargetSchemaStep
          schemas={params.schemas}
          selectedSchemaId={params.selectedSchemaId}
          loading={params.loadingSchemas}
          onSelectSchema={params.onSelectSchema}
          onSchemasChanged={params.onSchemasChanged}
        />
      );
    case 2:
      return (
        <UploadTablesStep
          selectedSchemaId={params.selectedSchemaId}
          uploadedFiles={params.uploadedFiles}
          selectedTables={params.selectedTables}
          onUploadedFilesChange={params.onUploadedFilesChange}
          onSelectedTablesChange={params.onSelectedTablesChange}
        />
      );
    case 3:
      return (
        <MapFieldsStep
          schema={params.selectedSchema}
          selectedTables={params.selectedTables}
          tableMappings={params.tableMappings}
          onTableMappingsChange={params.onTableMappingsChange}
          onGoToStep={params.onGoToStep}
        />
      );
    case 4:
      return (
        <PreviewExportStep
          schema={params.selectedSchema}
          selectedTables={params.selectedTables}
          tableMappings={params.tableMappings}
          hasBaselineData={params.hasBaselineData}
          step4Settings={params.step4Settings}
          onStep4SettingsChange={params.onStep4SettingsChange}
          onSelectedTablesChange={params.onSelectedTablesChange}
          onGoToStep={params.onGoToStep}
          onSendToJsonCompare={params.onSendToJsonCompare}
        />
      );
  }
}
