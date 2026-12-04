import type {
  CompareTarget,
  JsonCompareControlsSlice,
  JsonCompareEditorsSlice,
  JsonCompareResultsSlice,
} from '../types/jsonCompare';
import { JsonCompareExportControls } from './JsonCompareExportControls';
import { JsonCompareSortBar } from './JsonCompareSortBar';
import { JsonCompareSummaryBar } from './JsonCompareSummaryBar';
import { JsonCompareToolbar } from './JsonCompareToolbar';
import { JsonDiffRecordTable } from './JsonDiffRecordTable';
import { JsonDiffResultsPane } from './JsonDiffResultsPane';
import { JsonEditorPane } from './JsonEditorPane';
import { JsonSortedSideBySideView } from './JsonSortedSideBySideView';

interface JsonCompareStepProps {
  controls: JsonCompareControlsSlice;
  editors: JsonCompareEditorsSlice;
  results: JsonCompareResultsSlice;
}

const EDITOR_PANES: { target: CompareTarget; title: string; badge: 'A' | 'B' }[] = [
  { target: 'baseline', title: 'Baseline JSON', badge: 'A' },
  { target: 'comparison', title: 'Comparison JSON', badge: 'B' },
];

export function JsonCompareStep({ controls, editors, results }: JsonCompareStepProps) {
  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 gap-4">
      <JsonCompareToolbar
        ignoreKeyOrder={controls.ignoreKeyOrder}
        onToggleIgnoreKeyOrder={controls.onToggleIgnoreKeyOrder}
        onSwap={controls.onSwapTargets}
        sortBar={
          <JsonCompareSortBar
            arrayPaths={controls.arrayPaths}
            arrayPath={controls.arrayPath}
            compareKeys={controls.compareKeys}
            sortField={controls.sortField}
            sortDirection={controls.sortDirection}
            matchByKey={controls.matchByKey}
            canApplySort={controls.canApplySort}
            onArrayPathChange={controls.onArrayPathChange}
            onSortFieldChange={controls.onSortFieldChange}
            onSortDirectionChange={controls.onSortDirectionChange}
            onMatchByKeyChange={controls.onMatchByKeyChange}
            onApplySortToEditors={controls.onApplySortToEditors}
          />
        }
      />

      <div className="grid shrink-0 grid-cols-1 gap-4 lg:grid-cols-2">
        {EDITOR_PANES.map(({ target, title, badge }) => {
          const pane = target === 'baseline' ? editors.baseline : editors.comparison;
          return (
            <JsonEditorPane
              key={target}
              target={target}
              title={title}
              badge={badge}
              value={pane.text}
              filename={pane.filename}
              parsed={pane.parsed}
              error={pane.error}
              onChange={(text) => editors.onUpdateText(target, text)}
              onFileLoad={(file) => editors.onLoadFile(target, file)}
              onFormat={() => editors.onFormat(target)}
              onMinify={() => editors.onMinify(target)}
              onSortKeys={() => editors.onSortKeys(target)}
              onClear={() => editors.onClear(target)}
            />
          );
        })}
      </div>

      {results.compareResult && (
        <>
          <JsonCompareSummaryBar
            result={results.compareResult}
            filterMode={results.filterMode}
            onFilterModeChange={results.onFilterModeChange}
          />
          <JsonDiffResultsPane
            resultsView={results.resultsView}
            onResultsViewChange={results.onResultsViewChange}
            totalRows={results.totalFilteredRows}
            exportError={results.exportError}
            exportControls={
              <JsonCompareExportControls
                copiedReport={results.copiedReport}
                onCopyDiffReport={results.onCopyDiffReport}
                onDownloadDiffReport={results.onDownloadDiffReport}
                onDownloadSortedBaseline={results.onDownloadSortedBaseline}
                onDownloadSortedComparison={results.onDownloadSortedComparison}
              />
            }
          >
            {results.resultsView === 'table' ? (
              <JsonDiffRecordTable
                records={results.pagedRecords}
                filterMode={results.filterMode}
                page={results.page}
                totalPages={results.totalPages}
                startRow={results.startRow}
                endRow={results.endRow}
                totalRows={results.totalFilteredRows}
                onPageChange={results.onPageChange}
              />
            ) : (
              <JsonSortedSideBySideView
                baselineText={results.sortedBaselineText}
                comparisonText={results.sortedComparisonText}
                baselineTruncated={results.sortedBaselineTruncated}
                comparisonTruncated={results.sortedComparisonTruncated}
                baselineError={results.sortedBaselineError}
                comparisonError={results.sortedComparisonError}
                baselineFilename={editors.baseline.filename}
                comparisonFilename={editors.comparison.filename}
              />
            )}
          </JsonDiffResultsPane>
        </>
      )}
    </main>
  );
}
