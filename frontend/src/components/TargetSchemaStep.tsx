import { useEffect, useRef, useState } from 'react';
import {
  Braces,
  Download,
  Plus,
  Save,
  Trash2,
  Upload,
  FileJson,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { apiClient } from '../api/client';
import type { FieldType, TargetField, TargetSchema } from '../types/domain';
import { MAX_JSON_FILE_BYTES, validateJsonFile } from '../utils/jsonCompare';
import { isPlainObject, isUnsafePathSegment } from '../utils/jsonCompareSort';

interface TargetSchemaStepProps {
  schemas: TargetSchema[];
  selectedSchemaId: string | null;
  loading: boolean;
  onSelectSchema: (id: string) => void;
  onSchemasChanged: (schemas: TargetSchema[], selectId?: string | null) => void;
}

const FIELD_TYPES: FieldType[] = ['string', 'number', 'boolean', 'date'];

const EMPTY_FIELD = (): TargetField => ({
  path: '',
  type: 'string',
  required: false,
  default: null,
});

function parseDefaultValue(raw: string, type: FieldType): string | number | boolean | null {
  if (raw === '') return null;
  if (type === 'number') {
    const n = Number(raw);
    return Number.isNaN(n) ? raw : n;
  }
  if (type === 'boolean') {
    if (raw.toLowerCase() === 'true') return true;
    if (raw.toLowerCase() === 'false') return false;
  }
  return raw;
}

function parseImportedSchemaField(raw: unknown): TargetField {
  if (!isPlainObject(raw) || typeof raw.path !== 'string') {
    throw new Error('Imported schema contains an invalid field definition.');
  }
  const cleanedPath = raw.path.trim();
  const segments = cleanedPath.split('.').map((s) => s.trim());
  if (!cleanedPath || segments.some((s) => !s || isUnsafePathSegment(s))) {
    throw new Error(`Imported schema contains an invalid or unsafe field path: "${raw.path}".`);
  }
  const rawDefault = raw.default;
  const defaultVal =
    rawDefault === null ||
    typeof rawDefault === 'string' ||
    typeof rawDefault === 'number' ||
    typeof rawDefault === 'boolean'
      ? rawDefault
      : null;
  return {
    path: cleanedPath,
    type:
      typeof raw.type === 'string' && FIELD_TYPES.includes(raw.type as FieldType)
        ? (raw.type as FieldType)
        : 'string',
    required: Boolean(raw.required),
    default: defaultVal,
  };
}

function parseImportedSchemaJson(
  text: string,
  filename: string,
): { name: string; fields: TargetField[] } {
  if (text.length > MAX_JSON_FILE_BYTES) {
    throw new Error('Imported Target Schema JSON exceeds the 20 MB maximum size limit.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (err: unknown) {
    if (err instanceof RangeError) {
      throw new Error('Imported Target Schema JSON exceeds parser nesting depth limit.');
    }
    throw new Error('Could not read imported file. Ensure it is valid JSON.');
  }
  if (!isPlainObject(parsed) || !Array.isArray(parsed.fields) || parsed.fields.length === 0) {
    throw new Error('Imported JSON must contain a non-empty "fields" array.');
  }
  const rawName = typeof parsed.name === 'string' ? parsed.name.trim() : '';
  return {
    name: rawName || filename.replace(/\.json$/i, ''),
    fields: parsed.fields.map(parseImportedSchemaField),
  };
}

export function TargetSchemaStep({
  schemas,
  selectedSchemaId,
  loading,
  onSelectSchema,
  onSchemasChanged,
}: TargetSchemaStepProps) {
  const initialSchema = schemas.find((s) => s.id === selectedSchemaId) ?? null;
  const [editingId, setEditingId] = useState<string | null>(initialSchema?.id ?? null);
  const [isDraftNew, setIsDraftNew] = useState(false);
  const [name, setName] = useState(initialSchema?.name ?? '');
  const [fields, setFields] = useState<TargetField[]>(
    initialSchema && initialSchema.fields.length > 0
      ? initialSchema.fields.map((f) => ({ ...f }))
      : [EMPTY_FIELD()],
  );
  const [showInferPanel, setShowInferPanel] = useState(false);
  const [sampleJson, setSampleJson] = useState('');
  const [saving, setSaving] = useState(false);
  const [inferring, setInferring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const hydrateFromSchema = (schema: TargetSchema) => {
    setEditingId(schema.id);
    setIsDraftNew(false);
    setName(schema.name);
    setFields(schema.fields.length > 0 ? schema.fields.map((f) => ({ ...f })) : [EMPTY_FIELD()]);
  };

  const resetEditor = (draftNew: boolean, openInfer = false) => {
    setEditingId(null);
    setIsDraftNew(draftNew);
    setName('');
    setFields([EMPTY_FIELD()]);
    setShowInferPanel(openInfer);
  };

  useEffect(() => {
    if (isDraftNew || !selectedSchemaId || editingId === selectedSchemaId) return;
    const match = schemas.find((s) => s.id === selectedSchemaId);
    if (match) {
      hydrateFromSchema(match);
    }
  }, [selectedSchemaId, schemas, editingId, isDraftNew]);

  const loadSchemaIntoEditor = (schema: TargetSchema) => {
    hydrateFromSchema(schema);
    setError(null);
    setNotice(null);
    onSelectSchema(schema.id);
  };

  const startNewSchema = (openInfer = false) => {
    resetEditor(true, openInfer);
    setError(null);
    setNotice(null);
  };

  const handleFieldChange = (index: number, patch: Partial<TargetField>) => {
    setFields((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        const next = { ...item, ...patch };
        if (patch.type && patch.type !== item.type && item.default !== null) {
          next.default = parseDefaultValue(String(item.default), patch.type);
        }
        return next;
      }),
    );
  };

  const handleAddField = () => {
    setFields((prev) => [...prev, EMPTY_FIELD()]);
  };

  const handleRemoveField = (index: number) => {
    setFields((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : [EMPTY_FIELD()]));
  };

  const handleSave = async () => {
    setError(null);
    setNotice(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Enter a Target Schema name before saving.');
      return;
    }
    const cleanedFields = fields
      .map((f) => ({ ...f, path: f.path.trim() }))
      .filter((f) => f.path.length > 0);
    if (cleanedFields.length === 0) {
      setError('Add at least one target field path.');
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        const updated = await apiClient.updateSchema(editingId, {
          name: trimmedName,
          fields: cleanedFields,
        });
        const next = schemas.map((s) => (s.id === updated.id ? updated : s));
        onSchemasChanged(next, updated.id);
        setNotice(`Saved "${updated.name}".`);
      } else {
        const created = await apiClient.createSchema({
          name: trimmedName,
          fields: cleanedFields,
        });
        const next = [created, ...schemas];
        setEditingId(created.id);
        setIsDraftNew(false);
        onSchemasChanged(next, created.id);
        setNotice(`Created "${created.name}".`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Target Schema.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    setNotice(null);
    try {
      await apiClient.deleteSchema(id);
      const next = schemas.filter((s) => s.id !== id);
      const nextSelected = next[0] ?? null;
      onSchemasChanged(next, nextSelected?.id ?? null);
      if (nextSelected) {
        loadSchemaIntoEditor(nextSelected);
      } else {
        resetEditor(false);
      }
      setNotice('Target Schema deleted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete Target Schema.');
    }
  };

  const handleInfer = async () => {
    setError(null);
    setNotice(null);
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
      setFields(res.fields);
      setShowInferPanel(false);
      setNotice(`Inferred ${res.fields.length} field${res.fields.length === 1 ? '' : 's'} from sample JSON.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not infer schema from sample JSON.');
    } finally {
      setInferring(false);
    }
  };

  const handleExportJson = () => {
    const payload = {
      name: name.trim() || 'target-schema',
      fields: fields.filter((f) => f.path.trim().length > 0),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${payload.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.schema.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError(null);
    setNotice(null);
    const fileError = validateJsonFile(file);
    if (fileError) {
      setError(fileError);
      return;
    }
    try {
      const text = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(reader.error ?? new Error('Read failed'));
        reader.readAsText(file);
      });
      const imported = parseImportedSchemaJson(text, file.name);
      setEditingId(null);
      setIsDraftNew(true);
      setName(imported.name);
      setFields(imported.fields);
      setNotice(`Imported "${file.name}". Review fields and click Save Target Schema.`);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not read imported file. Ensure it is valid JSON.',
      );
    }
  };

  const showEmptyState = !loading && schemas.length === 0 && !isDraftNew;

  return (
    <div className="flex flex-1 min-h-0">
      {/* Left rail: Saved Target Schemas */}
      <aside
        className="flex w-64 shrink-0 flex-col border-r p-3"
        style={{
          backgroundColor: 'var(--ms-surface)',
          borderColor: 'var(--ms-border)',
        }}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ms-fg-muted)' }}>
            Target Schemas ({schemas.length})
          </h2>
          <button
            type="button"
            onClick={() => startNewSchema(false)}
            className="flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer"
            style={{
              backgroundColor: 'var(--ms-primary-soft)',
              color: 'var(--ms-primary)',
            }}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New</span>
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-1 overflow-y-auto">
          {loading ? (
            <div className="space-y-2 py-2">
              <div className="h-9 rounded animate-pulse" style={{ backgroundColor: 'var(--ms-surface-subtle)' }} />
              <div className="h-9 rounded animate-pulse" style={{ backgroundColor: 'var(--ms-surface-subtle)' }} />
            </div>
          ) : schemas.length === 0 ? (
            <p className="rounded border border-dashed p-3 text-xs leading-relaxed" style={{ borderColor: 'var(--ms-border-strong)', color: 'var(--ms-fg-muted)' }}>
              No saved Target Schemas yet. Create one or import a schema JSON file.
            </p>
          ) : (
            schemas.map((schema) => {
              const active = schema.id === editingId && !isDraftNew;
              return (
                <div
                  key={schema.id}
                  className="group flex items-center justify-between rounded border px-2.5 py-2 transition-colors duration-150"
                  style={{
                    backgroundColor: active ? 'var(--ms-primary-soft)' : 'transparent',
                    borderColor: active ? 'var(--ms-primary)' : 'transparent',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => loadSchemaIntoEditor(schema)}
                    className="flex flex-1 flex-col items-start text-left min-w-0 cursor-pointer"
                  >
                    <span className="truncate w-full text-xs font-semibold" style={{ color: 'var(--ms-fg)' }}>
                      {schema.name}
                    </span>
                    <span className="ms-mono text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
                      {schema.fields.length} field{schema.fields.length === 1 ? '' : 's'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(schema.id)}
                    aria-label={`Delete ${schema.name}`}
                    className="ml-1 rounded p-1 opacity-60 hover:opacity-100 transition-opacity cursor-pointer"
                    style={{ color: 'var(--ms-danger)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="mt-3 pt-3 border-t" style={{ borderColor: 'var(--ms-border)' }}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJson}
            className="hidden"
            aria-label="Import Target Schema JSON"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full items-center justify-center gap-1.5 rounded border px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer"
            style={{
              borderColor: 'var(--ms-border-strong)',
              color: 'var(--ms-fg)',
              backgroundColor: 'var(--ms-surface-subtle)',
            }}
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Import Schema JSON</span>
          </button>
        </div>
      </aside>

      {/* Main editor workspace */}
      <main className="flex flex-1 flex-col overflow-y-auto p-6">
        {showEmptyState ? (
          <div className="mx-auto my-auto max-w-lg rounded-md border p-8 text-center" style={{ backgroundColor: 'var(--ms-surface)', borderColor: 'var(--ms-border)' }}>
            <div
              className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-md border"
              style={{
                backgroundColor: 'var(--ms-primary-soft)',
                borderColor: 'var(--ms-border)',
                color: 'var(--ms-primary)',
              }}
            >
              <FileJson className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="text-lg font-semibold" style={{ color: 'var(--ms-fg)' }}>
              Create your first Target Schema
            </h1>
            <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--ms-fg-muted)' }}>
              Define the fixed JSON structure each Output Record must match — either visually with dot-paths or by pasting a sample JSON object.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => startNewSchema(false)}
                className="flex items-center gap-1.5 rounded px-4 py-2 text-xs font-semibold transition-colors duration-150 cursor-pointer"
                style={{
                  backgroundColor: 'var(--ms-primary)',
                  color: 'var(--ms-primary-fg)',
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>New Target Schema</span>
              </button>
              <button
                type="button"
                onClick={() => startNewSchema(true)}
                className="flex items-center gap-1.5 rounded border px-4 py-2 text-xs font-semibold transition-colors duration-150 cursor-pointer"
                style={{
                  borderColor: 'var(--ms-border-strong)',
                  backgroundColor: 'var(--ms-surface-subtle)',
                  color: 'var(--ms-fg)',
                }}
              >
                <Braces className="h-4 w-4" aria-hidden="true" />
                <span>Paste Sample JSON</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-4xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-lg font-semibold" style={{ color: 'var(--ms-fg)' }}>
                  {editingId ? 'Edit Target Schema' : 'New Target Schema'}
                </h1>
                <p className="text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
                  Use dot-paths like <span className="ms-mono">product.sku</span> to produce nested JSON objects per Output Record.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowInferPanel((v) => !v)}
                  className="flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer"
                  style={{
                    borderColor: 'var(--ms-border-strong)',
                    backgroundColor: showInferPanel ? 'var(--ms-primary-soft)' : 'var(--ms-surface)',
                    color: showInferPanel ? 'var(--ms-primary)' : 'var(--ms-fg)',
                  }}
                >
                  <Braces className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Paste Sample JSON</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer"
                  style={{
                    borderColor: 'var(--ms-border-strong)',
                    backgroundColor: 'var(--ms-surface)',
                    color: 'var(--ms-fg)',
                  }}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="flex items-center gap-1.5 rounded px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150 disabled:opacity-50 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--ms-primary)',
                    color: 'var(--ms-primary-fg)',
                  }}
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{saving ? 'Saving…' : 'Save Target Schema'}</span>
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded border px-3 py-2 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--ms-danger-soft)',
                  borderColor: 'var(--ms-danger)',
                  color: 'var(--ms-danger)',
                }}
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {notice && (
              <div
                role="status"
                className="flex items-center gap-2 rounded border px-3 py-2 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--ms-success-soft)',
                  borderColor: 'var(--ms-success)',
                  color: 'var(--ms-success)',
                }}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{notice}</span>
              </div>
            )}

            {showInferPanel && (
              <section
                className="rounded-md border p-4 space-y-3"
                style={{
                  backgroundColor: 'var(--ms-surface)',
                  borderColor: 'var(--ms-primary)',
                }}
              >
                <div className="flex items-center justify-between">
                  <label htmlFor="sample-json-input" className="text-xs font-semibold" style={{ color: 'var(--ms-fg)' }}>
                    Sample JSON Object (or Array of Objects)
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowInferPanel(false)}
                    className="text-xs underline cursor-pointer"
                    style={{ color: 'var(--ms-fg-muted)' }}
                  >
                    Close
                  </button>
                </div>
                <textarea
                  id="sample-json-input"
                  rows={5}
                  value={sampleJson}
                  onChange={(e) => setSampleJson(e.target.value)}
                  placeholder='{"product": {"sku": "PRD-4092-BLK", "price": 42.5, "effectiveDate": "2026-11-15"}}'
                  className="ms-mono w-full rounded border p-2.5 text-xs"
                  style={{
                    backgroundColor: 'var(--ms-ground)',
                    borderColor: 'var(--ms-border-strong)',
                    color: 'var(--ms-fg)',
                  }}
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={inferring || !sampleJson.trim()}
                    onClick={handleInfer}
                    className="rounded px-3 py-1.5 text-xs font-semibold transition-colors duration-150 disabled:opacity-45 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--ms-primary)',
                      color: 'var(--ms-primary-fg)',
                    }}
                  >
                    {inferring ? 'Inferring…' : 'Infer Fields'}
                  </button>
                </div>
              </section>
            )}

            {/* Schema Name + Field Table */}
            <section
              className="rounded-md border overflow-hidden"
              style={{
                backgroundColor: 'var(--ms-surface)',
                borderColor: 'var(--ms-border)',
              }}
            >
              <div className="border-b px-4 py-3" style={{ borderColor: 'var(--ms-border)' }}>
                <label htmlFor="schema-name-input" className="block text-xs font-medium mb-1" style={{ color: 'var(--ms-fg-muted)' }}>
                  Schema Name
                </label>
                <input
                  id="schema-name-input"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Product Catalog v2"
                  className="w-full max-w-md rounded border px-2.5 py-1.5 text-sm font-medium"
                  style={{
                    backgroundColor: 'var(--ms-ground)',
                    borderColor: 'var(--ms-border-strong)',
                    color: 'var(--ms-fg)',
                  }}
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr
                      className="border-b text-[11px] font-semibold uppercase tracking-wider"
                      style={{
                        backgroundColor: 'var(--ms-surface-subtle)',
                        borderColor: 'var(--ms-border)',
                        color: 'var(--ms-fg-muted)',
                      }}
                    >
                      <th className="px-4 py-2">Target Path</th>
                      <th className="px-3 py-2 w-32">Type</th>
                      <th className="px-3 py-2 w-24 text-center">Required</th>
                      <th className="px-3 py-2 w-44">Default Value</th>
                      <th className="px-3 py-2 w-12" aria-label="Actions" />
                    </tr>
                  </thead>
                  <tbody>
                    {fields.map((field, idx) => (
                      <tr
                        key={idx}
                        className="border-b last:border-b-0"
                        style={{ borderColor: 'var(--ms-border)' }}
                      >
                        <td className="px-4 py-1.5">
                          <input
                            type="text"
                            value={field.path}
                            onChange={(e) => handleFieldChange(idx, { path: e.target.value })}
                            placeholder="e.g. product.sku"
                            aria-label={`Target path row ${idx + 1}`}
                            className="ms-mono w-full rounded border px-2 py-1 text-xs"
                            style={{
                              backgroundColor: 'var(--ms-ground)',
                              borderColor: 'var(--ms-border)',
                              color: 'var(--ms-fg)',
                            }}
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          <select
                            value={field.type}
                            onChange={(e) => handleFieldChange(idx, { type: e.target.value as FieldType })}
                            aria-label={`Field type row ${idx + 1}`}
                            className="w-full rounded border px-2 py-1 text-xs"
                            style={{
                              backgroundColor: 'var(--ms-ground)',
                              borderColor: 'var(--ms-border)',
                              color: 'var(--ms-fg)',
                            }}
                          >
                            {FIELD_TYPES.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-1.5 text-center">
                          <input
                            type="checkbox"
                            checked={field.required}
                            onChange={(e) => handleFieldChange(idx, { required: e.target.checked })}
                            aria-label={`Required row ${idx + 1}`}
                            className="h-4 w-4 cursor-pointer accent-[var(--ms-primary)]"
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          <input
                            type="text"
                            value={field.default === null ? '' : String(field.default)}
                            onChange={(e) =>
                              handleFieldChange(idx, {
                                default: parseDefaultValue(e.target.value, field.type),
                              })
                            }
                            placeholder="null"
                            aria-label={`Default value row ${idx + 1}`}
                            className="ms-mono w-full rounded border px-2 py-1 text-xs"
                            style={{
                              backgroundColor: 'var(--ms-ground)',
                              borderColor: 'var(--ms-border)',
                              color: 'var(--ms-fg)',
                            }}
                          />
                        </td>
                        <td className="px-3 py-1.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveField(idx)}
                            aria-label={`Remove field row ${idx + 1}`}
                            className="rounded p-1 opacity-65 hover:opacity-100 cursor-pointer"
                            style={{ color: 'var(--ms-danger)' }}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="border-t px-4 py-2.5" style={{ borderColor: 'var(--ms-border)', backgroundColor: 'var(--ms-surface-subtle)' }}>
                <button
                  type="button"
                  onClick={handleAddField}
                  className="flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer"
                  style={{
                    color: 'var(--ms-primary)',
                  }}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Field</span>
                </button>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
