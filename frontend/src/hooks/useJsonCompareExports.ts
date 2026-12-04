import { useCallback, useEffect, useRef, useState } from 'react';
import type { CompareOptions, CompareResult } from '../types/jsonCompare';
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

  const copyDiffReport = useCallback(async () => {
    if (!compareResult) return;
    setExportError(null);
    try {
      const reportText = serializeDiffReport(
        compareResult,
        compareOptions,
        baselineFilename,
        comparisonFilename,
      );
      await navigator.clipboard.writeText(reportText);
      setCopiedReport(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedReport(false);
        copyTimerRef.current = null;
      }, 2000);
    } catch (err: unknown) {
      setExportError(
        err instanceof Error ? err.message : 'Failed to copy Diff Report JSON to clipboard.',
      );
    }
  }, [compareResult, compareOptions, baselineFilename, comparisonFilename]);

  const downloadDiffReport = useCallback(() => {
    if (!compareResult) return;
    setExportError(null);
    try {
      const reportText = serializeDiffReport(
        compareResult,
        compareOptions,
        baselineFilename,
        comparisonFilename,
      );
      const filename = buildDiffReportFilename(baselineFilename, comparisonFilename);
      downloadJsonFile(reportText, filename);
    } catch (err: unknown) {
      setExportError(
        err instanceof Error ? err.message : 'Failed to download Diff Report JSON.',
      );
    }
  }, [compareResult, compareOptions, baselineFilename, comparisonFilename]);

  const downloadSortedBaseline = useCallback(() => {
    if (!compareResult) return;
    setExportError(null);
    try {
      const filename = buildSortedJsonFilename(baselineFilename, 'baseline');
      downloadJsonFile(serializeSortedPayload(compareResult.sortedBaseline), filename);
    } catch (err: unknown) {
      setExportError(
        err instanceof Error ? err.message : 'Failed to download Sorted Baseline JSON.',
      );
    }
  }, [compareResult, baselineFilename]);

  const downloadSortedComparison = useCallback(() => {
    if (!compareResult) return;
    setExportError(null);
    try {
      const filename = buildSortedJsonFilename(comparisonFilename, 'comparison');
      downloadJsonFile(serializeSortedPayload(compareResult.sortedComparison), filename);
    } catch (err: unknown) {
      setExportError(
        err instanceof Error ? err.message : 'Failed to download Sorted Comparison JSON.',
      );
    }
  }, [compareResult, comparisonFilename]);

  return {
    copiedReport,
    exportError,
    clearExportFeedback,
    copyDiffReport,
    downloadDiffReport,
    downloadSortedBaseline,
    downloadSortedComparison,
  };
}
