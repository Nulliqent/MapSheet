import { Plus, Trash2 } from 'lucide-react';
import type { FieldType, TargetField } from '../types/domain';
import type { EditorField } from '../hooks/useTargetSchemaEditor';
import { FIELD_TYPES, parseDefaultValue } from '../utils/schemaIo';

interface TargetSchemaFieldsTableProps {
  name: string;
  fields: EditorField[];
  onNameChange: (value: string) => void;
  onFieldChange: (rowId: string, patch: Partial<TargetField>) => void;
  onRemoveField: (rowId: string) => void;
  onAddField: () => void;
}

const inputStyle = {
  backgroundColor: 'var(--ms-ground)',
  borderColor: 'var(--ms-border)',
  color: 'var(--ms-fg)',
};

interface FieldRowProps {
  field: EditorField;
  position: number;
  onFieldChange: TargetSchemaFieldsTableProps['onFieldChange'];
  onRemoveField: TargetSchemaFieldsTableProps['onRemoveField'];
}

function FieldRow({ field, position, onFieldChange, onRemoveField }: FieldRowProps) {
  const { rowId } = field;
  return (
    <tr className="border-b last:border-b-0" style={{ borderColor: 'var(--ms-border)' }}>
      <td className="px-4 py-1.5">
        <input
          type="text"
          value={field.path}
          onChange={(e) => onFieldChange(rowId, { path: e.target.value })}
          placeholder="e.g. product.sku"
          aria-label={`Target path row ${position}`}
          className="ms-mono w-full rounded border px-2 py-1 text-xs"
          style={inputStyle}
        />
      </td>
      <td className="px-3 py-1.5">
        <select
          value={field.type}
          onChange={(e) => onFieldChange(rowId, { type: e.target.value as FieldType })}
          aria-label={`Field type row ${position}`}
          className="w-full rounded border px-2 py-1 text-xs"
          style={inputStyle}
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
          onChange={(e) => onFieldChange(rowId, { required: e.target.checked })}
          aria-label={`Required row ${position}`}
          className="h-4 w-4 cursor-pointer accent-[var(--ms-primary)]"
        />
      </td>
      <td className="px-3 py-1.5">
        <input
          type="text"
          value={field.default === null ? '' : String(field.default)}
          onChange={(e) => onFieldChange(rowId, { default: parseDefaultValue(e.target.value, field.type) })}
          placeholder="null"
          aria-label={`Default value row ${position}`}
          className="ms-mono w-full rounded border px-2 py-1 text-xs"
          style={inputStyle}
        />
      </td>
      <td className="px-3 py-1.5 text-right">
        <button
          type="button"
          onClick={() => onRemoveField(rowId)}
          aria-label={`Remove field row ${position}`}
          className="rounded p-1 opacity-65 hover:opacity-100 cursor-pointer"
          style={{ color: 'var(--ms-danger)' }}
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </td>
    </tr>
  );
}

export function TargetSchemaFieldsTable({
  name,
  fields,
  onNameChange,
  onFieldChange,
  onRemoveField,
  onAddField,
}: TargetSchemaFieldsTableProps) {
  return (
    <section
      className="rounded-md border overflow-hidden"
      style={{ backgroundColor: 'var(--ms-surface)', borderColor: 'var(--ms-border)' }}
    >
      <div className="border-b px-4 py-3" style={{ borderColor: 'var(--ms-border)' }}>
        <label htmlFor="schema-name-input" className="block text-xs font-medium mb-1" style={{ color: 'var(--ms-fg-muted)' }}>
          Schema Name
        </label>
        <input
          id="schema-name-input"
          type="text"
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder="e.g. Product Catalog v2"
          className="w-full max-w-md rounded border px-2.5 py-1.5 text-sm font-medium"
          style={{ ...inputStyle, borderColor: 'var(--ms-border-strong)' }}
        />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[36rem] border-collapse text-left">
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
              <FieldRow
                key={field.rowId}
                field={field}
                position={idx + 1}
                onFieldChange={onFieldChange}
                onRemoveField={onRemoveField}
              />
            ))}
          </tbody>
        </table>
      </div>
      <div
        className="border-t px-4 py-2.5"
        style={{ borderColor: 'var(--ms-border)', backgroundColor: 'var(--ms-surface-subtle)' }}
      >
        <button
          type="button"
          onClick={onAddField}
          className="flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer"
          style={{ color: 'var(--ms-primary)' }}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Add Field</span>
        </button>
      </div>
    </section>
  );
}
