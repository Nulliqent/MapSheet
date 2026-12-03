import type { CellPopoverState, FocusedSheet } from '../hooks/useUploadTablesState';
import { PREVIEW_PAGE_SIZE } from '../hooks/useUploadTablesState';
import type {
  ColumnGarbageRule,
  MergedRegion,
  MergeFillRules,
  ProfileMatchResult,
  RowIgnoreRules,
  SelectedSourceTable,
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

interface SourceTablePreviewPanelProps {
  focused: FocusedSheet;
  focusedTable: SelectedSourceTable | null;
  preview: SheetPreview | null;
  headerRowInput: string;
  activeTab: 'grid' | 'ignored';
  showIgnoredInline: boolean;
  loadingPreview: boolean;
  mergedRegions: MergedRegion[];
  currentMergeRules: MergeFillRules;
  currentIgnoreRules: RowIgnoreRules;
  matchedProfile: ProfileMatchResult | null;
  ignoredRowsOnPage: EvaluatedRow[];
  visibleGridRows: EvaluatedRow[];
  maxColumns: number;
  cellPopover: CellPopoverState | null;
  page: number;
  totalPages: number;
  pageStartRow: number;
  pageEndRow: number;
  totalSheetRows: number;
  onActiveTabChange: (tab: 'grid' | 'ignored') => void;
  onHeaderRowInputChange: (val: string) => void;
  onHeaderRowChange: (row: number) => void;
  onMergeRulesChange: (rules: MergeFillRules) => void;
  onConfirmSuggestedMerges: () => void;
  onManualRangesChange: (value: string) => void;
  onToggleColumnRule: (rule: ColumnGarbageRule) => void;
  onToggleShowIgnoredInline: () => void;
  onToggleManualRow: (rowNumber: number) => void;
  onCellActivate: (
    cellEl: HTMLElement,
    rowNumber: number,
    colIdx: number,
    effectiveValue: unknown,
    region: MergedRegion | null,
  ) => void;
  onPageChange: (nextPage: number) => void;
}

export function SourceTablePreviewPanel({
  focused,
  focusedTable,
  preview,
  headerRowInput,
  activeTab,
  showIgnoredInline,
  loadingPreview,
  mergedRegions,
  currentMergeRules,
  currentIgnoreRules,
  matchedProfile,
  ignoredRowsOnPage,
  visibleGridRows,
  maxColumns,
  cellPopover,
  page,
  totalPages,
  pageStartRow,
  pageEndRow,
  totalSheetRows,
  onActiveTabChange,
  onHeaderRowInputChange,
  onHeaderRowChange,
  onMergeRulesChange,
  onConfirmSuggestedMerges,
  onManualRangesChange,
  onToggleColumnRule,
  onToggleShowIgnoredInline,
  onToggleManualRow,
  onCellActivate,
  onPageChange,
}: SourceTablePreviewPanelProps) {
  return (
    <section
      className="flex flex-col rounded-md border overflow-hidden"
      style={{ backgroundColor: 'var(--ms-surface)', borderColor: 'var(--ms-border)' }}
    >
      <SourceTablePanelHeader
        focused={focused}
        totalDataRows={preview ? preview.total_rows : null}
        activeTab={activeTab}
        ignoredCount={ignoredRowsOnPage.length}
        headerRowInput={headerRowInput}
        onActiveTabChange={onActiveTabChange}
        onHeaderRowInputChange={onHeaderRowInputChange}
        onHeaderRowChange={onHeaderRowChange}
      />

      {focusedTable && (
        <MergeConfirmationBanner
          mergedRegions={mergedRegions}
          mergeRules={currentMergeRules}
          onChange={onMergeRulesChange}
          suggestedProfileName={matchedProfile?.profile.name ?? null}
          suggestedMergeRules={matchedProfile?.profile.merge_rules ?? null}
          onConfirmSuggested={onConfirmSuggestedMerges}
        />
      )}

      {focusedTable && (
        <RowIgnoreToolbar
          manualRanges={currentIgnoreRules.manual_ranges}
          columnRules={currentIgnoreRules.column_rules}
          showIgnoredInline={showIgnoredInline}
          showInlineToggle={activeTab === 'grid'}
          onManualRangesChange={onManualRangesChange}
          onRemoveColumnRule={onToggleColumnRule}
          onToggleShowIgnoredInline={onToggleShowIgnoredInline}
        />
      )}

      <div
        className="border-b px-4 py-2"
        style={{ backgroundColor: 'var(--ms-ground)', borderColor: 'var(--ms-border)' }}
      >
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ms-fg-muted)' }}>
            Extracted Column Headers ({preview?.headers.length ?? 0})
          </span>
        </div>
        <div data-testid="extracted-headers" className="flex flex-wrap gap-1.5">
          {loadingPreview && !preview ? (
            <span className="text-xs" style={{ color: 'var(--ms-fg-muted)' }}>
              Loading preview…
            </span>
          ) : preview && preview.headers.length > 0 ? (
            preview.headers.map((header, colIdx) => (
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
        {activeTab === 'grid' ? (
          <RawGridTable
            preview={preview}
            visibleGridRows={visibleGridRows}
            maxColumns={maxColumns}
            hasFocusedTable={Boolean(focusedTable)}
            loadingPreview={loadingPreview}
            cellPopover={cellPopover}
            onHeaderRowChange={onHeaderRowChange}
            onToggleManualRow={onToggleManualRow}
            onCellActivate={onCellActivate}
          />
        ) : (
          <Step2IgnoredRowsTable
            ignoredRows={ignoredRowsOnPage}
            headers={preview?.headers ?? []}
            onRestoreManualRow={onToggleManualRow}
            onRemoveColumnRule={onToggleColumnRule}
          />
        )}
      </div>

      {preview && totalSheetRows > PREVIEW_PAGE_SIZE && (
        <TablePaginationBar
          page={page}
          totalPages={totalPages}
          startRow={pageStartRow}
          endRow={pageEndRow}
          totalRows={totalSheetRows}
          disabled={loadingPreview}
          onPageChange={onPageChange}
        />
      )}
    </section>
  );
}
