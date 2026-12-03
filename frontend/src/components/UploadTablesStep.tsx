import { useRef } from 'react';
import { AlertCircle, CheckCircle2, Sparkles, X } from 'lucide-react';
import { useUploadTablesState } from '../hooks/useUploadTablesState';
import type { SelectedSourceTable, UploadedSourceFile } from '../types/domain';
import { CellCleanupPopover } from './CellCleanupPopover';
import { SourceFilesRail } from './SourceFilesRail';
import { SourceTablePreviewPanel } from './SourceTablePreviewPanel';
import { UploadDropzone } from './UploadDropzone';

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
  const state = useUploadTablesState({
    selectedSchemaId,
    uploadedFiles,
    selectedTables,
    onUploadedFilesChange,
    onSelectedTablesChange,
  });

  const handleBrowseFiles = () => fileInputRef.current?.click();

  const handleFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) void state.handleFiles(event.target.files);
    event.target.value = '';
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    state.setDragging(false);
    if (event.dataTransfer.files) void state.handleFiles(event.dataTransfer.files);
  };

  return (
    <div className="flex flex-1 min-h-0">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        onChange={handleFileInputChange}
        className="hidden"
        aria-label="Upload .xlsx Source Files"
      />

      <SourceFilesRail
        uploadedFiles={uploadedFiles}
        selectedTables={selectedTables}
        focused={state.focused}
        uploading={state.uploading}
        onBrowseFiles={handleBrowseFiles}
        onRemoveFile={(file) => void state.handleRemoveFile(file)}
        onToggleSheet={state.handleToggleSheet}
        onFocusSheet={state.handleFocusSheet}
      />

      <main className="flex flex-1 flex-col overflow-y-auto p-6">
        <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col space-y-4">
          {state.error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded border px-3 py-2 text-xs font-medium"
              style={{ backgroundColor: 'var(--ms-danger-soft)', borderColor: 'var(--ms-danger)', color: 'var(--ms-danger)' }}
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{state.error}</span>
            </div>
          )}

          {state.notice && (
            <div
              role="status"
              className="flex items-center gap-2 rounded border px-3 py-2 text-xs font-medium"
              style={{ backgroundColor: 'var(--ms-success-soft)', borderColor: 'var(--ms-success)', color: 'var(--ms-success)' }}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{state.notice}</span>
            </div>
          )}

          {state.profileRulesNotice && (
            <div
              role="status"
              data-testid="profile-cleanup-notice"
              className="flex items-center justify-between gap-2 rounded border px-3 py-2 text-xs font-medium"
              style={{ backgroundColor: 'var(--ms-primary-soft)', borderColor: 'var(--ms-primary)', color: 'var(--ms-primary)' }}
            >
              <div className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Auto-applied {state.profileRulesNotice.ruleCount} saved column ignore rule
                  {state.profileRulesNotice.ruleCount === 1 ? '' : 's'} from Mapping Profile &ldquo;
                  {state.profileRulesNotice.profileName}&rdquo; (
                  <span className="ms-mono font-semibold">
                    {state.ignoredRowsOnPage.length} row
                    {state.ignoredRowsOnPage.length === 1 ? '' : 's'} ignored
                  </span>
                  ).
                </span>
              </div>
              <button
                type="button"
                onClick={() => state.setProfileRulesNotice(null)}
                aria-label="Dismiss profile notice"
                className="rounded p-0.5 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          <UploadDropzone
            compact={uploadedFiles.length > 0}
            dragging={state.dragging}
            uploading={state.uploading}
            onDragOver={(e) => {
              e.preventDefault();
              state.setDragging(true);
            }}
            onDragLeave={() => state.setDragging(false)}
            onDrop={handleDrop}
            onBrowseFiles={handleBrowseFiles}
          />

          {uploadedFiles.length > 0 && state.focused && (
            <SourceTablePreviewPanel
              focused={state.focused}
              focusedTable={state.focusedTable}
              preview={state.preview}
              headerRowInput={state.headerRowInput}
              activeTab={state.activeTab}
              showIgnoredInline={state.showIgnoredInline}
              loadingPreview={state.loadingPreview}
              mergedRegions={state.mergedRegions}
              currentMergeRules={state.currentMergeRules}
              currentIgnoreRules={state.currentIgnoreRules}
              matchedProfile={state.matchedProfile}
              ignoredRowsOnPage={state.ignoredRowsOnPage}
              visibleGridRows={state.visibleGridRows}
              maxColumns={state.maxColumns}
              cellPopover={state.cellPopover}
              page={state.page}
              totalPages={state.totalPages}
              pageStartRow={state.pageStartRow}
              pageEndRow={state.pageEndRow}
              totalSheetRows={state.totalSheetRows}
              onActiveTabChange={state.setActiveTab}
              onHeaderRowInputChange={state.setHeaderRowInput}
              onHeaderRowChange={state.handleHeaderRowChange}
              onMergeRulesChange={state.handleMergeRulesChange}
              onConfirmSuggestedMerges={state.handleConfirmSuggestedMerges}
              onManualRangesChange={state.handleManualRangesChange}
              onToggleColumnRule={state.handleToggleColumnRule}
              onToggleShowIgnoredInline={() => state.setShowIgnoredInline((prev) => !prev)}
              onToggleManualRow={state.handleToggleManualRow}
              onCellActivate={state.handleCellActivate}
              onPageChange={state.handlePageChange}
            />
          )}
        </div>
      </main>

      {state.cellPopover && state.popoverRuleInfo && (
        <CellCleanupPopover
          rowNumber={state.cellPopover.rowNumber}
          columnHeader={state.cellPopover.columnHeader}
          displayValue={state.popoverRuleInfo.displayValue}
          isRuleActive={state.popoverRuleInfo.isActive}
          matchingCount={state.popoverRuleInfo.matchingCount}
          region={state.cellPopover.region}
          top={state.cellPopover.top}
          left={state.cellPopover.left}
          onToggleColumnRule={() =>
            state.handleToggleColumnRule(state.popoverRuleInfo!.candidateRule)
          }
          onRegionOverride={state.handleRegionOverrideFromPopover}
          onSetHeaderRow={state.handleHeaderRowChange}
          onClose={state.handleClosePopover}
        />
      )}
    </div>
  );
}
