import type { JsonCompareState } from '../hooks/useJsonCompareState';
import { JsonCompareSummaryBar } from './JsonCompareSummaryBar';
import { JsonCompareToolbar } from './JsonCompareToolbar';
import { JsonDiffResultsPane } from './JsonDiffResultsPane';
import { JsonEditorPane } from './JsonEditorPane';

interface JsonCompareStepProps {
  compareState: JsonCompareState;
}

export function JsonCompareStep({ compareState }: JsonCompareStepProps) {
  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 gap-4">
      <JsonCompareToolbar
        arrayPaths={compareState.arrayPaths}
        arrayPath={compareState.arrayPath}
        compareKeys={compareState.compareKeys}
        sortField={compareState.sortField}
        sortDirection={compareState.sortDirection}
        matchByKey={compareState.matchByKey}
        ignoreKeyOrder={compareState.ignoreKeyOrder}
        canApplySort={Boolean(compareState.compareResult && !compareState.compareResult.depthExceeded)}
        onArrayPathChange={compareState.setArrayPath}
        onSortFieldChange={compareState.setSortField}
        onSortDirectionChange={compareState.setSortDirection}
        onMatchByKeyChange={compareState.setMatchByKey}
        onToggleIgnoreKeyOrder={compareState.setIgnoreKeyOrder}
        onApplySortToEditors={compareState.applySortToEditors}
        onSwap={compareState.swapTargets}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <JsonEditorPane
          target="baseline"
          title="Baseline JSON"
          badge="A"
          value={compareState.baselineText}
          filename={compareState.baselineFilename}
          parsed={compareState.baselineParsed}
          error={compareState.baselineError}
          onChange={(text) => compareState.updateText('baseline', text)}
          onFileLoad={(file) => void compareState.loadFileForTarget('baseline', file)}
          onFormat={() => compareState.formatTarget('baseline')}
          onMinify={() => compareState.minifyTarget('baseline')}
          onSortKeys={() => compareState.sortKeysTarget('baseline')}
          onClear={() => compareState.clearTarget('baseline')}
        />
        <JsonEditorPane
          target="comparison"
          title="Comparison JSON"
          badge="B"
          value={compareState.comparisonText}
          filename={compareState.comparisonFilename}
          parsed={compareState.comparisonParsed}
          error={compareState.comparisonError}
          onChange={(text) => compareState.updateText('comparison', text)}
          onFileLoad={(file) => void compareState.loadFileForTarget('comparison', file)}
          onFormat={() => compareState.formatTarget('comparison')}
          onMinify={() => compareState.minifyTarget('comparison')}
          onSortKeys={() => compareState.sortKeysTarget('comparison')}
          onClear={() => compareState.clearTarget('comparison')}
        />
      </div>

      {compareState.compareResult && (
        <>
          <JsonCompareSummaryBar
            result={compareState.compareResult}
            filterMode={compareState.filterMode}
            onFilterModeChange={compareState.setFilterMode}
          />
          <JsonDiffResultsPane
            records={compareState.pagedRecords}
            filterMode={compareState.filterMode}
            resultsView={compareState.resultsView}
            onResultsViewChange={compareState.setResultsView}
            sortedBaselineText={compareState.sortedBaselineText}
            sortedComparisonText={compareState.sortedComparisonText}
            baselineFilename={compareState.baselineFilename}
            comparisonFilename={compareState.comparisonFilename}
            copiedReport={compareState.copiedReport}
            exportError={compareState.exportError}
            onCopyDiffReport={() => void compareState.copyDiffReport()}
            onDownloadDiffReport={compareState.downloadDiffReport}
            onDownloadSortedBaseline={compareState.downloadSortedBaseline}
            onDownloadSortedComparison={compareState.downloadSortedComparison}
            page={compareState.page}
            totalPages={compareState.totalPages}
            startRow={compareState.startRow}
            endRow={compareState.endRow}
            totalRows={compareState.totalFilteredRows}
            onPageChange={compareState.setPage}
          />
        </>
      )}
    </main>
  );
}
