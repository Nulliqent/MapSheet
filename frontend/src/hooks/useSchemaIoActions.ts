import { useCallback, useMemo, useState } from 'react';
import { apiClient } from '../api/client';
import type { TargetField, TargetSchema, TargetSchemaWrite } from '../types/domain';
import { toErrorMessage, validateJsonFile } from '../utils/jsonCompare';
import { downloadJsonFile } from '../utils/jsonPreview';
import {
  applyUpdatedSchema,
  buildSchemaExportPayload,
  formatInferredFieldsNotice,
  parseImportedSchemaJson,
  parseSampleJsonInput,
  readFileText,
  removeSchemaAndResolveNext,
  validateSchemaWriteInput,
} from '../utils/schemaIo';
import type { EditorField } from '../utils/schemaIo';

interface UseSchemaIoActionsArgs {
  schemas: TargetSchema[];
  editingId: string | null;
  name: string;
  fields: EditorField[];
  sampleJson: string;
  onSelectSchema: (id: string) => void;
  onSchemasChanged: (schemas: TargetSchema[], selectId?: string | null) => void;
  onHydrateFromSchema: (schema: TargetSchema) => void;
  onResetEditor: (draftNew: boolean, openInfer?: boolean) => void;
  onMarkSavedNew: (createdId: string) => void;
  onApplyInferredFields: (fields: TargetField[]) => void;
  onApplyImportedSchema: (name: string, fields: TargetField[]) => void;
}

async function persistSchemaSave(
  editingId: string | null,
  payload: TargetSchemaWrite,
  schemas: TargetSchema[],
  onMarkSavedNew: (createdId: string) => void,
  onSchemasChanged: (schemas: TargetSchema[], selectId?: string | null) => void,
): Promise<string> {
  if (editingId) {
    const updated = await apiClient.updateSchema(editingId, payload);
    onSchemasChanged(applyUpdatedSchema(schemas, updated), updated.id);
    return `Saved "${updated.name}".`;
  }
  const created = await apiClient.createSchema(payload);
  onMarkSavedNew(created.id);
  onSchemasChanged([created, ...schemas], created.id);
  return `Created "${created.name}".`;
}

export function useSchemaIoActions({
  schemas,
  editingId,
  name,
  fields,
  sampleJson,
  onSelectSchema,
  onSchemasChanged,
  onHydrateFromSchema,
  onResetEditor,
  onMarkSavedNew,
  onApplyInferredFields,
  onApplyImportedSchema,
}: UseSchemaIoActionsArgs) {
  const [saving, setSaving] = useState(false);
  const [inferring, setInferring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const clearMessages = useCallback(() => {
    setError(null);
    setNotice(null);
  }, []);

  const runAsyncAction = useCallback(
    async (
      action: () => Promise<string>,
      fallback: string,
      setPending?: (pending: boolean) => void,
    ) => {
      clearMessages();
      setPending?.(true);
      try {
        setNotice(await action());
      } catch (err: unknown) {
        setError(toErrorMessage(err, fallback));
      } finally {
        setPending?.(false);
      }
    },
    [clearMessages],
  );

  const save = useCallback(async () => {
    const validation = validateSchemaWriteInput(name, fields);
    if (validation.error !== null) {
      clearMessages();
      setError(validation.error);
      return;
    }
    const { payload } = validation;
    await runAsyncAction(
      () => persistSchemaSave(editingId, payload, schemas, onMarkSavedNew, onSchemasChanged),
      'Failed to save Target Schema.',
      setSaving,
    );
  }, [clearMessages, editingId, fields, name, onMarkSavedNew, onSchemasChanged, runAsyncAction, schemas]);

  const remove = useCallback(
    async (id: string) => {
      await runAsyncAction(async () => {
        await apiClient.deleteSchema(id);
        const { nextSchemas, nextSelected, nextSelectedId } = removeSchemaAndResolveNext(schemas, id);
        onSchemasChanged(nextSchemas, nextSelectedId);
        if (nextSelected) {
          onHydrateFromSchema(nextSelected);
          onSelectSchema(nextSelected.id);
        } else {
          onResetEditor(false);
        }
        return 'Target Schema deleted.';
      }, 'Failed to delete Target Schema.');
    },
    [onHydrateFromSchema, onResetEditor, onSchemasChanged, onSelectSchema, runAsyncAction, schemas],
  );

  const infer = useCallback(async () => {
    const parsed = parseSampleJsonInput(sampleJson);
    if (parsed.error !== null) {
      clearMessages();
      setError(parsed.error);
      return;
    }
    await runAsyncAction(
      async () => {
        const res = await apiClient.inferSchema(parsed.value);
        onApplyInferredFields(res.fields);
        return formatInferredFieldsNotice(res.fields.length);
      },
      'Could not infer schema from sample JSON.',
      setInferring,
    );
  }, [clearMessages, onApplyInferredFields, runAsyncAction, sampleJson]);

  const exportJson = useCallback(() => {
    const { payload, filename } = buildSchemaExportPayload(name, fields);
    downloadJsonFile(JSON.stringify(payload, null, 2), filename);
  }, [name, fields]);

  const importJson = useCallback(
    async (file: File) => {
      const fileError = validateJsonFile(file);
      if (fileError) {
        clearMessages();
        setError(fileError);
        return;
      }
      await runAsyncAction(async () => {
        const imported = parseImportedSchemaJson(await readFileText(file), file.name);
        onApplyImportedSchema(imported.name, imported.fields);
        return `Imported "${file.name}". Review fields and click Save Target Schema.`;
      }, 'Could not read imported file. Ensure it is valid JSON.');
    },
    [clearMessages, onApplyImportedSchema, runAsyncAction],
  );

  return useMemo(
    () => ({
      saving,
      inferring,
      error,
      notice,
      clearMessages,
      save,
      remove,
      infer,
      exportJson,
      importJson,
    }),
    [saving, inferring, error, notice, clearMessages, save, remove, infer, exportJson, importJson],
  );
}
