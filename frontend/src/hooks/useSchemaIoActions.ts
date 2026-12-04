import { useCallback, useMemo, useState } from 'react';
import { apiClient } from '../api/client';
import type { TargetField, TargetSchema } from '../types/domain';
import { MAX_JSON_FILE_BYTES, toErrorMessage, validateJsonFile } from '../utils/jsonCompare';
import { downloadJsonFile } from '../utils/jsonPreview';
import {
  buildSchemaExportPayload,
  parseImportedSchemaJson,
  readFileText,
  stripRowIds,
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

  const save = useCallback(async () => {
    clearMessages();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Enter a Target Schema name before saving.');
      return;
    }
    const cleanedFields = stripRowIds(fields).filter((f) => f.path.length > 0);
    if (cleanedFields.length === 0) {
      setError('Add at least one target field path.');
      return;
    }
    setSaving(true);
    try {
      const payload = { name: trimmedName, fields: cleanedFields };
      if (editingId) {
        const updated = await apiClient.updateSchema(editingId, payload);
        onSchemasChanged(schemas.map((s) => (s.id === updated.id ? updated : s)), updated.id);
        setNotice(`Saved "${updated.name}".`);
      } else {
        const created = await apiClient.createSchema(payload);
        onMarkSavedNew(created.id);
        onSchemasChanged([created, ...schemas], created.id);
        setNotice(`Created "${created.name}".`);
      }
    } catch (err) {
      setError(toErrorMessage(err, 'Failed to save Target Schema.'));
    } finally {
      setSaving(false);
    }
  }, [clearMessages, name, fields, editingId, schemas, onSchemasChanged, onMarkSavedNew]);

  const remove = useCallback(
    async (id: string) => {
      clearMessages();
      try {
        await apiClient.deleteSchema(id);
        const next = schemas.filter((s) => s.id !== id);
        const nextSelected = next[0] ?? null;
        onSchemasChanged(next, nextSelected?.id ?? null);
        if (nextSelected) {
          onHydrateFromSchema(nextSelected);
          onSelectSchema(nextSelected.id);
        } else {
          onResetEditor(false);
        }
        setNotice('Target Schema deleted.');
      } catch (err) {
        setError(toErrorMessage(err, 'Failed to delete Target Schema.'));
      }
    },
    [clearMessages, schemas, onSchemasChanged, onHydrateFromSchema, onSelectSchema, onResetEditor],
  );

  const infer = useCallback(async () => {
    clearMessages();
    if (sampleJson.length > MAX_JSON_FILE_BYTES) {
      setError('Sample JSON exceeds the 20 MB maximum size limit.');
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(sampleJson);
    } catch (err: unknown) {
      setError(
        err instanceof RangeError
          ? 'Sample JSON exceeds parser nesting depth limit.'
          : 'Sample JSON is not valid JSON. Check brackets, quotes, and commas.',
      );
      return;
    }
    setInferring(true);
    try {
      const res = await apiClient.inferSchema(parsed);
      onApplyInferredFields(res.fields);
      setNotice(
        `Inferred ${res.fields.length} field${res.fields.length === 1 ? '' : 's'} from sample JSON.`,
      );
    } catch (err) {
      setError(toErrorMessage(err, 'Could not infer schema from sample JSON.'));
    } finally {
      setInferring(false);
    }
  }, [clearMessages, sampleJson, onApplyInferredFields]);

  const exportJson = useCallback(() => {
    const { payload, filename } = buildSchemaExportPayload(name, fields);
    downloadJsonFile(JSON.stringify(payload, null, 2), filename);
  }, [name, fields]);

  const importJson = useCallback(
    async (file: File) => {
      clearMessages();
      const fileError = validateJsonFile(file);
      if (fileError) {
        setError(fileError);
        return;
      }
      try {
        const imported = parseImportedSchemaJson(await readFileText(file), file.name);
        onApplyImportedSchema(imported.name, imported.fields);
        setNotice(`Imported "${file.name}". Review fields and click Save Target Schema.`);
      } catch (err: unknown) {
        setError(toErrorMessage(err, 'Could not read imported file. Ensure it is valid JSON.'));
      }
    },
    [clearMessages, onApplyImportedSchema],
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
