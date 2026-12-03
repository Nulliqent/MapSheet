import type { CellPopoverState, FocusedSheet } from '../hooks/useUploadTablesState';
import { PREVIEW_PAGE_SIZE } from '../hooks/useUploadTablesState';
import type {
  ColumnGarbageRule,
  MergedRegion,
  MergeFillRules,
  ProfileMatchResult,
  RowIgnoreRules,
  SheetPreview,
} from '../types/domain';
import { columnLetter } from '../utils/tableCleanup';
import type { EvaluatedRow } from '../utils/tableCleanup';
import { MergeConfirmationBanner } from './MergeConfirmationBanner';
import { RawGridTable } from './RawGridTable';
import { RowIgnoreToolbar } from './RowIgnoreToolbar';
import { SourceTablePanelHeader } from './SourceTablePanelHeader';
import { Step2IgnoredRowsTable } from './Step2IgnoredRowsTable';
import { TablePaginationBar } from './TablePaginationBar';

export interface SheetPreviewSlice {
  focused: FocusedSheet;
  hasFocusedTable: boolean;
  preview: SheetPreview | null;
  loadingPreview: boolean;
  activeTab: 'grid' | 'ignored';
  headerRowInput: string;
  onActiveTabChange: (tab: 'grid' | 'ignored') => void;
  onHeaderRowInputChange: (val: string) => void;
  onHeaderRowChange: (row: number) => void;
}

export interface CleanupControlsSlice {
  mergedRegions: MergedRegion[];
  mergeRules: MergeFillRules;
  ignoreRules: RowIgnoreRules;
  matchedProfile: ProfileMatchResult | null;
  showIgnoredInline: boolean;
  onMergeRulesChange: (rules: MergeFillRules) => void;
  onConfirmSuggestedMerges: () => void;
  onManualRangesChange: (value: string) => void;
  onToggleColumnRule: (rule: ColumnGarbageRule) => void;
  onToggleShowIgnoredInline: () => void;
}

export interface GridDisplaySlice {
  visibleRows: EvaluatedRow[];
  ignoredRowsOnPage: EvaluatedRow[];
  maxColumns: number;
  cellPopover: CellPopoverState | null;
  onToggleManualRow: (rowNumber: number) => void;
  onCellActivate: (
    cellEl: HTMLElement,
    rowNumber: number,
    colIdx: number,
    effectiveValue: unknown,
    region: MergedRegion | null,
  ) => void;
}

export interface PreviewPaginationSlice {
  page: number;
  totalPages: number;
  startRow: number;
  endRow: number;
  totalSheetRows: number;
  onPageChange: (nextPage: number) => void;
}

interface SourceTablePreviewPanelProps {
  sheet: SheetPreviewSlice;
  cleanup: CleanupControlsSlice;
  grid: GridDisplaySlice;
  pagination: PreviewPaginationSlice;
}

export function SourceTablePreviewPanel({
  sheet,
  cleanup,
  grid,
  pagination,
}: SourceTablePreviewPanelProps) {
  return (
    <section
      className="flex flex-col rounded-md border overflow-hidden"
      style={{ backgroundColor: 'var(--ms-surface)', borderColor: 'var(--ms-border)' }}
    >
      <SourceTablePanelHeader
        focused={sheet.focused}
        totalDataRows={sheet.preview ? sheet.preview.total_rows : null}
        activeTab={sheet.activeTab}
        ignoredCount={grid.ignoredRowsOnPage.length}
        headerRowInput={sheet.headerRowInput}
        onActiveTabChange={sheet.onActiveTabChange}
        onHeaderRowInputChange={sheet.onHeaderRowInputChange}
        onHeaderRowChange={sheet.onHeaderRowChange}
      />

      {sheet.hasFocusedTable && (
        <MergeConfirmationBanner
          mergedRegions={cleanup.mergedRegions}
          mergeRules={cleanup.mergeRules}
          onChange={cleanup.onMergeRulesChange}
          suggestedProfileName={cleanup.matchedProfile?.profile.name ?? null}
          suggestedMergeRules={cleanup.matchedProfile?.profile.merge_rules ?? null}
          onConfirmSuggested={cleanup.onConfirmSuggestedMerges}
        />
      )}

      {sheet.hasFocusedTable && (
        <RowIgnoreToolbar
          manualRanges={cleanup.ignoreRules.manual_ranges}
          columnRules={cleanup.ignoreRules.column_rules}
          showIgnoredInline={cleanup.showIgnoredInline}
          showInlineToggle={sheet.activeTab === 'grid'}
          onManualRangesChange={cleanup.onManualRangesChange}
          onRemoveColumnRule={cleanup.onToggleColumnRule}
          onToggleShowIgnoredInline={cleanup.onToggleShowIgnoredInline}
        />
      )}

      <div
        className="border-b px-4 py-2"
        style={{ backgroundColor: 'var(--ms-ground)', borderColor: 'var(--ms-border)' }}
      >
        <div className="mb-1.5 flex items-center justify-between">
          <span
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ms-fg-muted)' }}
          >
            Extracted Column Headers ({sheet.preview?.headers.length ?? 0})
          </span>
        </div>
        <div data-testid="extracted-headers" className="flex flex-wrap gap-1.5">
          {sheet.loadingPreview && !sheet.preview ? (
            <span className="text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
              Loading preview…
            </span>
          ) : sheet.preview && sheet.preview.headers.length > 0 ? (
            sheet.preview.headers.map((header, colIdx) => (
              <span
                key={`${columnLetter(colIdx)}-${header}`}
                className="ms-mono rounded border px-2 py-0.5 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--ms-primary-soft)',
                  borderColor: 'var(--ms-primary)',
                  color: 'var(--ms-primary)',
                }}
              >
                {header}
              </span>
            ))
          ) : (
            <span
              className="rounded px-2 py-0.5 text-xs font-medium"
              style={{ backgroundColor: 'var(--ms-warning-soft)', color: 'var(--ms-warning)' }}
            >
              Selected header row has no column names. Pick a non-empty row below.
            </span>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        {sheet.activeTab === 'grid' ? (
          <RawGridTable
            preview={sheet.preview}
            visibleGridRows={grid.visibleRows}
            maxColumns={grid.maxColumns}
            hasFocusedTable={sheet.hasFocusedTable}
            loadingPreview={sheet.loadingPreview}
            cellPopover={grid.cellPopover}
            onHeaderRowChange={sheet.onHeaderRowChange}
            onToggleManualRow={grid.onToggleManualRow}
            onCellActivate={grid.onCellActivate}
          />
        ) : (
          <Step2IgnoredRowsTable
            ignoredRows={grid.ignoredRowsOnPage}
            headers={sheet.preview?.headers ?? []}
            onRestoreManualRow={grid.onToggleManualRow}
            onRemoveColumnRule={cleanup.onToggleColumnRule}
          />
        )}
      </div>

      {sheet.preview && pagination.totalSheetRows > PREVIEW_PAGE_SIZE && (
        <TablePaginationBar
          page={pagination.page}
          totalPages={pagination.totalPages}
          startRow={pagination.startRow}
          endRow={pagination.endRow}
          totalRows={pagination.totalSheetRows}
          disabled={sheet.loadingPreview}
          onPageChange={pagination.onPageChange}
        />
      )}
    </section>
  );
}
