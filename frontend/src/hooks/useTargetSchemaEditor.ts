import { useCallback, useMemo } from 'react';
import type { TargetSchema } from '../types/domain';
import type { EditorField } from '../utils/schemaIo';
import { stripRowIds } from '../utils/schemaIo';
import { useSchemaFieldState } from './useSchemaFieldState';
import { useSchemaIoActions } from './useSchemaIoActions';

export type { EditorField };
export { stripRowIds };

interface UseTargetSchemaEditorArgs {
  schemas: TargetSchema[];
  selectedSchemaId: string | null;
  onSelectSchema: (id: string) => void;
  onSchemasChanged: (schemas: TargetSchema[], selectId?: string | null) => void;
}

export function useTargetSchemaEditor({
  schemas,
  selectedSchemaId,
  onSelectSchema,
  onSchemasChanged,
}: UseTargetSchemaEditorArgs) {
  const fieldState = useSchemaFieldState({ schemas, selectedSchemaId });
  const { hydrateFromSchema, resetEditor } = fieldState;

  const ioActions = useSchemaIoActions({
    schemas,
    editingId: fieldState.editingId,
    name: fieldState.name,
    fields: fieldState.fields,
    sampleJson: fieldState.sampleJson,
    onSelectSchema,
    onSchemasChanged,
    onHydrateFromSchema: hydrateFromSchema,
    onResetEditor: resetEditor,
    onMarkSavedNew: fieldState.markSavedNew,
    onApplyInferredFields: fieldState.applyInferredFields,
    onApplyImportedSchema: fieldState.applyImportedSchema,
  });

  const { clearMessages } = ioActions;

  const loadSchemaIntoEditor = useCallback(
    (schema: TargetSchema) => {
      hydrateFromSchema(schema);
      clearMessages();
      onSelectSchema(schema.id);
    },
    [hydrateFromSchema, clearMessages, onSelectSchema],
  );

  const startNewSchema = useCallback(
    (openInfer = false) => {
      resetEditor(true, openInfer);
      clearMessages();
    },
    [resetEditor, clearMessages],
  );

  return useMemo(
    () => ({
      editingId: fieldState.editingId,
      isDraftNew: fieldState.isDraftNew,
      name: fieldState.name,
      fields: fieldState.fields,
      showInferPanel: fieldState.showInferPanel,
      sampleJson: fieldState.sampleJson,
      saving: ioActions.saving,
      inferring: ioActions.inferring,
      error: ioActions.error,
      notice: ioActions.notice,
      setName: fieldState.setName,
      setShowInferPanel: fieldState.setShowInferPanel,
      setSampleJson: fieldState.setSampleJson,
      loadSchemaIntoEditor,
      startNewSchema,
      changeField: fieldState.changeField,
      addField: fieldState.addField,
      removeField: fieldState.removeField,
      save: ioActions.save,
      remove: ioActions.remove,
      infer: ioActions.infer,
      exportJson: ioActions.exportJson,
      importJson: ioActions.importJson,
    }),
    [fieldState, ioActions, loadSchemaIntoEditor, startNewSchema],
  );
}
