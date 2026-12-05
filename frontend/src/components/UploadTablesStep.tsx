import { useRef } from 'react';
import { AlertCircle, CheckCircle2, Sparkles, X } from 'lucide-react';
import { useUploadTablesState } from '../hooks/useUploadTablesState';
import type { SelectedSourceTable, UploadedSourceFile } from '../types/domain';
import { CellCleanupPopover } from './CellCleanupPopover';
import { SourceFilesRail } from './SourceFilesRail';
import { SourceTablePreviewPanel } from './SourceTablePreviewPanel';
import { UploadDropzone } from './UploadDropzone';
import { ResponsiveRail } from './ResponsiveRail';

interface UploadTablesStepProps {
  selectedSchemaId?: string | null;
  uploadedFiles: UploadedSourceFile[];
  selectedTables: SelectedSourceTable[];
  onUploadedFilesChange: (next: UploadedSourceFile[]) => void;
  onSelectedTablesChange: (next: SelectedSourceTable[]) => void;
}

export function UploadTablesStep({
  selectedSchemaId,
  uploadedFiles,
  selectedTables,
  onUploadedFilesChange,
  onSelectedTablesChange,
}: UploadTablesStepProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const {
    uploading,
    dragging,
    setDragging,
    error,
    notice,
    focusedTable,
    sheetPreview,
    cleanup,
    profileMatch,
    handleFiles,
    handleToggleSheet,
    handleFocusSheet,
    handleRemoveFile,
  } = useUploadTablesState({
    selectedSchemaId,
    uploadedFiles,
    selectedTables,
    onUploadedFilesChange,
    onSelectedTablesChange,
  });

  const handleBrowseFiles = () => fileInputRef.current?.click();

  const handleFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) void handleFiles(event.target.files);
    event.target.value = '';
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files) void handleFiles(event.dataTransfer.files);
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col lg:flex-row">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        onChange={handleFileInputChange}
        className="hidden"
        aria-label="Upload .xlsx Source Files"
      />

      <ResponsiveRail title="Source Files" count={uploadedFiles.length}>
      <SourceFilesRail
        uploadedFiles={uploadedFiles}
        selectedTables={selectedTables}
        focused={sheetPreview.focused}
        uploading={uploading}
        onBrowseFiles={handleBrowseFiles}
        onRemoveFile={(file) => void handleRemoveFile(file)}
        onToggleSheet={handleToggleSheet}
        onFocusSheet={handleFocusSheet}
      />
      </ResponsiveRail>

      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto p-4 md:p-6">
        <div className="mx-auto flex w-full max-w-[96rem] flex-1 flex-col space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded border px-3 py-2 text-xs font-medium"
              style={{ backgroundColor: 'var(--ms-danger-soft)', borderColor: 'var(--ms-danger)', color: 'var(--ms-danger)' }}
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="flex items-center gap-2 rounded border px-3 py-2 text-xs font-medium"
              style={{ backgroundColor: 'var(--ms-success-soft)', borderColor: 'var(--ms-success)', color: 'var(--ms-success)' }}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{notice}</span>
            </div>
          )}

          {profileMatch.profileRulesNotice && (
            <div
              role="status"
              data-testid="profile-cleanup-notice"
              className="flex items-center justify-between gap-2 rounded border px-3 py-2 text-xs font-medium"
              style={{ backgroundColor: 'var(--ms-primary-soft)', borderColor: 'var(--ms-primary)', color: 'var(--ms-primary)' }}
            >
              <div className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Auto-applied {profileMatch.profileRulesNotice.ruleCount} saved column ignore rule
                  {profileMatch.profileRulesNotice.ruleCount === 1 ? '' : 's'} from Mapping Profile &ldquo;
                  {profileMatch.profileRulesNotice.profileName}&rdquo; (
                  <span className="ms-mono font-semibold">
                    {cleanup.ignoredRowsOnPage.length} row
                    {cleanup.ignoredRowsOnPage.length === 1 ? '' : 's'} ignored
                  </span>
                  ).
                </span>
              </div>
              <button
                type="button"
                onClick={() => profileMatch.setProfileRulesNotice(null)}
                aria-label="Dismiss profile notice"
                className="rounded p-0.5 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          <UploadDropzone
            compact={uploadedFiles.length > 0}
            dragging={dragging}
            uploading={uploading}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onBrowseFiles={handleBrowseFiles}
          />

          {uploadedFiles.length > 0 && sheetPreview.focused && (
            <SourceTablePreviewPanel
              sheet={{
                focused: sheetPreview.focused,
                hasFocusedTable: Boolean(focusedTable),
                preview: sheetPreview.preview,
                loadingPreview: sheetPreview.loadingPreview,
                activeTab: sheetPreview.activeTab,
                headerRowInput: sheetPreview.headerRowInput,
                onActiveTabChange: sheetPreview.setActiveTab,
                onHeaderRowInputChange: sheetPreview.setHeaderRowInput,
                onHeaderRowChange: sheetPreview.handleHeaderRowChange,
              }}
              cleanup={{
                mergedRegions: sheetPreview.mergedRegions,
                mergeRules: cleanup.currentMergeRules,
                ignoreRules: cleanup.currentIgnoreRules,
                matchedProfile: profileMatch.matchedProfile,
                showIgnoredInline: cleanup.showIgnoredInline,
                onMergeRulesChange: cleanup.handleMergeRulesChange,
                onConfirmSuggestedMerges: profileMatch.handleConfirmSuggestedMerges,
                onManualRangesChange: cleanup.handleManualRangesChange,
                onToggleColumnRule: cleanup.handleToggleColumnRule,
                onToggleShowIgnoredInline: () => cleanup.setShowIgnoredInline((prev) => !prev),
              }}
              grid={{
                visibleRows: cleanup.visibleGridRows,
                ignoredRowsOnPage: cleanup.ignoredRowsOnPage,
                maxColumns: sheetPreview.maxColumns,
                cellPopover: cleanup.cellPopover,
                onToggleManualRow: cleanup.handleToggleManualRow,
                onCellActivate: cleanup.handleCellActivate,
              }}
              pagination={{
                page: sheetPreview.page,
                totalPages: sheetPreview.totalPages,
                startRow: sheetPreview.pageStartRow,
                endRow: sheetPreview.pageEndRow,
                totalSheetRows: sheetPreview.totalSheetRows,
                onPageChange: sheetPreview.handlePageChange,
              }}
            />
          )}
        </div>
      </main>

      {cleanup.cellPopover && cleanup.popoverRuleInfo && (
        <CellCleanupPopover
          rowNumber={cleanup.cellPopover.rowNumber}
          columnHeader={cleanup.cellPopover.columnHeader}
          displayValue={cleanup.popoverRuleInfo.displayValue}
          isRuleActive={cleanup.popoverRuleInfo.isActive}
          matchingCount={cleanup.popoverRuleInfo.matchingCount}
          region={cleanup.cellPopover.region}
          top={cleanup.cellPopover.top}
          left={cleanup.cellPopover.left}
          onToggleColumnRule={() =>
            cleanup.handleToggleColumnRule(cleanup.popoverRuleInfo!.candidateRule)
          }
          onRegionOverride={cleanup.handleRegionOverrideFromPopover}
          onSetHeaderRow={sheetPreview.handleHeaderRowChange}
          onClose={cleanup.handleClosePopover}
        />
      )}
    </div>
  );
}
