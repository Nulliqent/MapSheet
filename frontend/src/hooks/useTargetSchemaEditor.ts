import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient } from '../api/client';
import type { FieldType, TargetField, TargetSchema } from '../types/domain';
import { validateJsonFile } from '../utils/jsonCompare';
import { downloadJsonFile } from '../utils/jsonPreview';
import { parseDefaultValue, parseImportedSchemaJson } from '../utils/schemaIo';

export interface EditorField extends TargetField {
  rowId: string;
}

interface UseTargetSchemaEditorArgs {
  schemas: TargetSchema[];
  selectedSchemaId: string | null;
  onSelectSchema: (id: string) => void;
  onSchemasChanged: (schemas: TargetSchema[], selectId?: string | null) => void;
}

let rowCounter = 0;
const nextRowId = (): string => {
  rowCounter += 1;
  return `row-${rowCounter}`;
};

const toEditorField = (field: TargetField): EditorField => ({ ...field, rowId: nextRowId() });
const emptyField = (): EditorField =>
  toEditorField({ path: '', type: 'string', required: false, default: null });
const toEditorFields = (fields: TargetField[]): EditorField[] =>
  fields.length > 0 ? fields.map(toEditorField) : [emptyField()];

/** Strips the UI-only rowId so it never reaches TargetSchemaWrite. */
export function stripRowIds(fields: EditorField[]): TargetField[] {
  return fields.map(({ path, type, required, default: defaultValue }) => ({
    path: path.trim(),
    type,
    required,
    default: defaultValue,
  }));
}

function readFileText(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Read failed'));
    reader.readAsText(file);
  });
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export function useTargetSchemaEditor({
  schemas,
  selectedSchemaId,
  onSelectSchema,
  onSchemasChanged,
}: UseTargetSchemaEditorArgs) {
  const initialSchema = schemas.find((s) => s.id === selectedSchemaId) ?? null;
  const [editingId, setEditingId] = useState<string | null>(initialSchema?.id ?? null);
  const [isDraftNew, setIsDraftNew] = useState(false);
  const [name, setName] = useState(initialSchema?.name ?? '');
  const [fields, setFields] = useState<EditorField[]>(() =>
    toEditorFields(initialSchema?.fields ?? []),
  );
  const [showInferPanel, setShowInferPanel] = useState(false);
  const [sampleJson, setSampleJson] = useState('');
  const [saving, setSaving] = useState(false);
  const [inferring, setInferring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const hydrateFromSchema = useCallback((schema: TargetSchema) => {
    setEditingId(schema.id);
    setIsDraftNew(false);
    setName(schema.name);
    setFields(toEditorFields(schema.fields));
  }, []);

  const resetEditor = useCallback((draftNew: boolean, openInfer = false) => {
    setEditingId(null);
    setIsDraftNew(draftNew);
    setName('');
    setFields([emptyField()]);
    setShowInferPanel(openInfer);
  }, []);

  useEffect(() => {
    if (isDraftNew || !selectedSchemaId || editingId === selectedSchemaId) return;
    const match = schemas.find((s) => s.id === selectedSchemaId);
    if (match) hydrateFromSchema(match);
  }, [selectedSchemaId, schemas, editingId, isDraftNew, hydrateFromSchema]);

  const clearMessages = useCallback(() => {
    setError(null);
    setNotice(null);
  }, []);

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

  const changeField = useCallback((rowId: string, patch: Partial<TargetField>) => {
    setFields((prev) =>
      prev.map((item) => {
        if (item.rowId !== rowId) return item;
        const next = { ...item, ...patch };
        if (patch.type && patch.type !== item.type && item.default !== null) {
          next.default = parseDefaultValue(String(item.default), patch.type as FieldType);
        }
        return next;
      }),
    );
  }, []);

  const addField = useCallback(() => setFields((prev) => [...prev, emptyField()]), []);

  const removeField = useCallback((rowId: string) => {
    setFields((prev) =>
      prev.length > 1 ? prev.filter((f) => f.rowId !== rowId) : [emptyField()],
    );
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
        setEditingId(created.id);
        setIsDraftNew(false);
        onSchemasChanged([created, ...schemas], created.id);
        setNotice(`Created "${created.name}".`);
      }
    } catch (err) {
      setError(errorMessage(err, 'Failed to save Target Schema.'));
    } finally {
      setSaving(false);
    }
  }, [clearMessages, name, fields, editingId, schemas, onSchemasChanged]);

  const remove = useCallback(
    async (id: string) => {
      clearMessages();
      try {
        await apiClient.deleteSchema(id);
        const next = schemas.filter((s) => s.id !== id);
        const nextSelected = next[0] ?? null;
        onSchemasChanged(next, nextSelected?.id ?? null);
        if (nextSelected) loadSchemaIntoEditor(nextSelected);
        else resetEditor(false);
        setNotice('Target Schema deleted.');
      } catch (err) {
        setError(errorMessage(err, 'Failed to delete Target Schema.'));
      }
    },
    [clearMessages, schemas, onSchemasChanged, loadSchemaIntoEditor, resetEditor],
  );

  const infer = useCallback(async () => {
    clearMessages();
    let parsed: unknown;
    try {
      parsed = JSON.parse(sampleJson);
    } catch {
      setError('Sample JSON is not valid JSON. Check brackets, quotes, and commas.');
      return;
    }
    setInferring(true);
    try {
      const res = await apiClient.inferSchema(parsed);
      setFields(toEditorFields(res.fields));
      setShowInferPanel(false);
      setNotice(
        `Inferred ${res.fields.length} field${res.fields.length === 1 ? '' : 's'} from sample JSON.`,
      );
    } catch (err) {
      setError(errorMessage(err, 'Could not infer schema from sample JSON.'));
    } finally {
      setInferring(false);
    }
  }, [clearMessages, sampleJson]);

  const exportJson = useCallback(() => {
    const exportName = name.trim() || 'target-schema';
    const payload = { name: exportName, fields: stripRowIds(fields).filter((f) => f.path.length > 0) };
    const slug = exportName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadJsonFile(JSON.stringify(payload, null, 2), `${slug}.schema.json`);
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
        setEditingId(null);
        setIsDraftNew(true);
        setName(imported.name);
        setFields(toEditorFields(imported.fields));
        setNotice(`Imported "${file.name}". Review fields and click Save Target Schema.`);
      } catch (err: unknown) {
        setError(errorMessage(err, 'Could not read imported file. Ensure it is valid JSON.'));
      }
    },
    [clearMessages],
  );

  return useMemo(
    () => ({
      editingId, isDraftNew, name, fields, showInferPanel, sampleJson, saving, inferring, error, notice,
      setName, setShowInferPanel, setSampleJson,
      loadSchemaIntoEditor, startNewSchema, changeField, addField, removeField,
      save, remove, infer, exportJson, importJson,
    }),
    [
      editingId, isDraftNew, name, fields, showInferPanel, sampleJson, saving, inferring, error, notice,
      loadSchemaIntoEditor, startNewSchema, changeField, addField, removeField,
      save, remove, infer, exportJson, importJson,
    ],
  );
}
