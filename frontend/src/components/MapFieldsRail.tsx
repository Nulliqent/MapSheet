import { AlertTriangle, Columns3, FileSpreadsheet, Table2 } from 'lucide-react';
import type { FieldMappingRule, SelectedSourceTable } from '../types/domain';
import { isRuleMapped } from '../utils/mappingHelpers';

interface MapFieldsRailProps {
  selectedTables: SelectedSourceTable[];
  activeTable: SelectedSourceTable;
  totalSchemaFields: number;
  tableMappings: Record<string, FieldMappingRule[]>;
  mappedColumnsSet: Set<string>;
  newColumnsSet: Set<string>;
  missingColumnsList: string[];
  onSelectTable: (tableId: string) => void;
}

function columnChipStyle(isMapped: boolean, isNew: boolean) {
  if (isMapped) {
    return {
      backgroundColor: 'var(--ms-primary-soft)',
      borderColor: 'var(--ms-primary)',
      color: 'var(--ms-primary)',
    };
  }
  if (isNew) {
    return {
      backgroundColor: 'var(--ms-warning-soft)',
      borderColor: 'var(--ms-warning)',
      color: 'var(--ms-fg)',
    };
  }
  return {
    backgroundColor: 'var(--ms-surface-subtle)',
    borderColor: 'var(--ms-border)',
    color: 'var(--ms-fg)',
  };
}

export function MapFieldsRail({
  selectedTables,
  activeTable,
  totalSchemaFields,
  tableMappings,
  mappedColumnsSet,
  newColumnsSet,
  missingColumnsList,
  onSelectTable,
}: MapFieldsRailProps) {
  return (
    <aside
      className="flex w-72 shrink-0 lg:w-64 xl:w-72 flex-col border-r overflow-y-auto"
      style={{
        backgroundColor: 'var(--ms-surface)',
        borderColor: 'var(--ms-border)',
      }}
    >
      <div className="border-b p-3" style={{ borderColor: 'var(--ms-border)' }}>
        <div className="flex items-center justify-between mb-2">
          <h2
            className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5"
            style={{ color: 'var(--ms-fg-muted)' }}
          >
            <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Source Tables ({selectedTables.length})</span>
          </h2>
        </div>

        <div className="space-y-1">
          {selectedTables.map((table) => {
            const isActive = table.id === activeTable.id;
            const tableRules = tableMappings[table.id] ?? [];
            const tableMappedCount = tableRules.filter(isRuleMapped).length;

            return (
              <button
                key={table.id}
                type="button"
                onClick={() => onSelectTable(table.id)}
                aria-current={isActive ? 'true' : undefined}
                className="w-full rounded border px-2.5 py-2 text-left transition-colors duration-150 cursor-pointer"
                style={{
                  backgroundColor: isActive ? 'var(--ms-primary-soft)' : 'transparent',
                  borderColor: isActive ? 'var(--ms-primary)' : 'var(--ms-border)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="truncate text-xs font-semibold"
                    style={{ color: isActive ? 'var(--ms-primary)' : 'var(--ms-fg)' }}
                  >
                    {table.sheet}
                  </span>
                  <span
                    className="ms-mono shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium"
                    style={{
                      backgroundColor: 'var(--ms-surface-subtle)',
                      color: 'var(--ms-fg-muted)',
                    }}
                  >
                    {table.total_rows} rows
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span
                    className="flex items-center gap-1 truncate text-[11px]"
                    style={{ color: 'var(--ms-fg-muted)' }}
                  >
                    <FileSpreadsheet className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{table.filename}</span>
                  </span>
                  <span
                    className="ms-mono shrink-0 text-[10px]"
                    style={{ color: 'var(--ms-fg-muted)' }}
                  >
                    {tableMappedCount}/{totalSchemaFields}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <section aria-label="Source Columns" className="flex-1 p-3 overflow-y-auto">
        <div className="flex items-center justify-between mb-2">
          <h2
            className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5"
            style={{ color: 'var(--ms-fg-muted)' }}
          >
            <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Source Columns ({activeTable.headers.length})</span>
          </h2>
        </div>

        {activeTable.headers.length === 0 ? (
          <p className="text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
            No headers extracted for this Source Table.
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {activeTable.headers.map((header) => {
              const isMapped = mappedColumnsSet.has(header);
              const isNew = newColumnsSet.has(header);
              return (
                <span
                  key={header}
                  className="ms-mono inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px]"
                  style={columnChipStyle(isMapped, isNew)}
                >
                  <span>{header}</span>
                  {isNew && (
                    <span
                      data-testid={`new-col-badge-${header}`}
                      className="rounded px-1 py-0 text-[9px] font-bold uppercase tracking-wide"
                      style={{
                        backgroundColor: 'var(--ms-warning)',
                        color: 'var(--ms-on-status)',
                      }}
                    >
                      New
                    </span>
                  )}
                </span>
              );
            })}
          </div>
        )}

        {missingColumnsList.length > 0 && (
          <div className="mt-3 pt-2.5 border-t" style={{ borderColor: 'var(--ms-border)' }}>
            <h3
              className="text-[10px] font-semibold uppercase tracking-wider mb-1.5 flex items-center gap-1"
              style={{ color: 'var(--ms-danger)' }}
            >
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              <span>Missing Expected ({missingColumnsList.length})</span>
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {missingColumnsList.map((col) => (
                <span
                  key={col}
                  className="ms-mono inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px]"
                  style={{
                    backgroundColor: 'var(--ms-danger-soft)',
                    borderColor: 'var(--ms-danger)',
                    color: 'var(--ms-danger)',
                  }}
                >
                  {col}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>
    </aside>
  );
}
