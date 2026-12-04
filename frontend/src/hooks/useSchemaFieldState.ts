import { useCallback, useEffect, useMemo, useState } from 'react';
import type { TargetField, TargetSchema } from '../types/domain';
import {
  applyFieldPatch,
  createEmptyEditorField,
  toEditorFields,
} from '../utils/schemaIo';
import type { EditorField } from '../utils/schemaIo';

interface UseSchemaFieldStateArgs {
  schemas: TargetSchema[];
  selectedSchemaId: string | null;
}

export function useSchemaFieldState({ schemas, selectedSchemaId }: UseSchemaFieldStateArgs) {
  const initialSchema = schemas.find((s) => s.id === selectedSchemaId) ?? null;
  const [editingId, setEditingId] = useState<string | null>(initialSchema?.id ?? null);
  const [isDraftNew, setIsDraftNew] = useState(false);
  const [name, setName] = useState(initialSchema?.name ?? '');
  const [fields, setFields] = useState<EditorField[]>(() =>
    toEditorFields(initialSchema?.fields ?? []),
  );
  const [showInferPanel, setShowInferPanel] = useState(false);
  const [sampleJson, setSampleJson] = useState('');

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
    setFields([createEmptyEditorField()]);
    setShowInferPanel(openInfer);
  }, []);

  const applyImportedSchema = useCallback((importedName: string, importedFields: TargetField[]) => {
    setEditingId(null);
    setIsDraftNew(true);
    setName(importedName);
    setFields(toEditorFields(importedFields));
  }, []);

  const applyInferredFields = useCallback((inferredFields: TargetField[]) => {
    setFields(toEditorFields(inferredFields));
    setShowInferPanel(false);
  }, []);

  const markSavedNew = useCallback((createdId: string) => {
    setEditingId(createdId);
    setIsDraftNew(false);
  }, []);

  useEffect(() => {
    if (isDraftNew || !selectedSchemaId || editingId === selectedSchemaId) return;
    const match = schemas.find((s) => s.id === selectedSchemaId);
    if (match) hydrateFromSchema(match);
  }, [selectedSchemaId, schemas, editingId, isDraftNew, hydrateFromSchema]);

  const changeField = useCallback((rowId: string, patch: Partial<TargetField>) => {
    setFields((prev) =>
      prev.map((item) => (item.rowId === rowId ? applyFieldPatch(item, patch) : item)),
    );
  }, []);

  const addField = useCallback(
    () => setFields((prev) => [...prev, createEmptyEditorField()]),
    [],
  );

  const removeField = useCallback((rowId: string) => {
    setFields((prev) =>
      prev.length > 1 ? prev.filter((f) => f.rowId !== rowId) : [createEmptyEditorField()],
    );
  }, []);

  return useMemo(
    () => ({
      editingId,
      isDraftNew,
      name,
      fields,
      showInferPanel,
      sampleJson,
      setName,
      setShowInferPanel,
      setSampleJson,
      hydrateFromSchema,
      resetEditor,
      applyImportedSchema,
      applyInferredFields,
      markSavedNew,
      changeField,
      addField,
      removeField,
    }),
    [
      editingId,
      isDraftNew,
      name,
      fields,
      showInferPanel,
      sampleJson,
      hydrateFromSchema,
      resetEditor,
      applyImportedSchema,
      applyInferredFields,
      markSavedNew,
      changeField,
      addField,
      removeField,
    ],
  );
}
