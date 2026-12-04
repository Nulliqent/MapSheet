import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CompareOptions, CompareResult, CompareTarget } from '../types/jsonCompare';
import { toErrorMessage } from '../utils/jsonCompare';
import {
  buildDiffReportFilename,
  buildSortedJsonFilename,
  downloadJsonFile,
  serializeDiffReport,
  serializeSortedPayload,
} from '../utils/jsonCompareExport';

interface UseJsonCompareExportsOptions {
  compareResult: CompareResult | null;
  compareOptions: CompareOptions;
  baselineFilename: string | null;
  comparisonFilename: string | null;
}

export function useJsonCompareExports({
  compareResult,
  compareOptions,
  baselineFilename,
  comparisonFilename,
}: UseJsonCompareExportsOptions) {
  const [copiedReport, setCopiedReport] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const clearExportFeedback = useCallback(() => {
    setExportError(null);
    setCopiedReport(false);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, []);

  const runExportAction = useCallback(
    async (fallbackMessage: string, action: () => Promise<void> | void): Promise<boolean> => {
      setExportError(null);
      try {
        await action();
        return true;
      } catch (err: unknown) {
        setExportError(toErrorMessage(err, fallbackMessage));
        return false;
      }
    },
    [],
  );

  const copyDiffReport = useCallback(async () => {
    if (!compareResult) return;
    const ok = await runExportAction(
      'Failed to copy Diff Report JSON to clipboard.',
      async () => {
        const reportText = serializeDiffReport(
          compareResult,
          compareOptions,
          baselineFilename,
          comparisonFilename,
        );
        await navigator.clipboard.writeText(reportText);
      },
    );
    if (!ok) return;
    setCopiedReport(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedReport(false);
      copyTimerRef.current = null;
    }, 2000);
  }, [compareResult, compareOptions, baselineFilename, comparisonFilename, runExportAction]);

  const downloadDiffReport = useCallback(() => {
    if (!compareResult) return;
    void runExportAction('Failed to download Diff Report JSON.', () => {
      const reportText = serializeDiffReport(
        compareResult,
        compareOptions,
        baselineFilename,
        comparisonFilename,
      );
      const filename = buildDiffReportFilename(baselineFilename, comparisonFilename);
      downloadJsonFile(reportText, filename);
    });
  }, [compareResult, compareOptions, baselineFilename, comparisonFilename, runExportAction]);

  const downloadSortedTarget = useCallback(
    (target: CompareTarget) => {
      if (!compareResult) return;
      const isBaseline = target === 'baseline';
      const sourceFilename = isBaseline ? baselineFilename : comparisonFilename;
      const payload = isBaseline
        ? compareResult.sortedBaseline
        : compareResult.sortedComparison;
      const label = isBaseline ? 'Sorted Baseline JSON' : 'Sorted Comparison JSON';

      void runExportAction(`Failed to download ${label}.`, () => {
        const filename = buildSortedJsonFilename(sourceFilename, target);
        downloadJsonFile(serializeSortedPayload(payload), filename);
      });
    },
    [compareResult, baselineFilename, comparisonFilename, runExportAction],
  );

  const downloadSortedBaseline = useCallback(
    () => downloadSortedTarget('baseline'),
    [downloadSortedTarget],
  );

  const downloadSortedComparison = useCallback(
    () => downloadSortedTarget('comparison'),
    [downloadSortedTarget],
  );

  return useMemo(
    () => ({
      copiedReport,
      exportError,
      clearExportFeedback,
      copyDiffReport,
      downloadDiffReport,
      downloadSortedBaseline,
      downloadSortedComparison,
    }),
    [
      copiedReport,
      exportError,
      clearExportFeedback,
      copyDiffReport,
      downloadDiffReport,
      downloadSortedBaseline,
      downloadSortedComparison,
    ],
  );
}
