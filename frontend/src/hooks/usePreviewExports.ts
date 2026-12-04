import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiClient } from '../api/client';
import type {
  ExportAction,
  ExportMode,
  SendToCompareTarget,
  TableTransformInput,
  TargetSchema,
} from '../types/domain';
import { toErrorMessage } from '../utils/jsonCompare';
import { downloadJsonFile, slugifyFilename } from '../utils/jsonPreview';

interface UsePreviewExportsOptions {
  schema: TargetSchema | null;
  /** Filename base for downloads and JSON Compare handoff; defaults to the schema name. */
  exportName?: string;
  tableInputs: TableTransformInput[];
  exportMode: ExportMode;
  pretty: boolean;
  totalRows: number;
  onSendToJsonCompare?: (
    jsonText: string,
    target: SendToCompareTarget,
    filename: string,
  ) => void;
}

export function usePreviewExports({
  schema,
  exportName,
  tableInputs,
  exportMode,
  pretty,
  totalRows,
  onSendToJsonCompare,
}: UsePreviewExportsOptions) {
  const [exportingAction, setExportingAction] = useState<ExportAction | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  const clearCopyTimer = useCallback(() => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearCopyTimer, [clearCopyTimer]);

  const exportPayload = useCallback(
    (payloadPretty: boolean) => {
      if (!schema) throw new Error('Select a Target Schema before exporting.');
      return apiClient.exportTransform({
        schema_id: schema.id,
        fields: schema.fields,
        tables: tableInputs,
        mode: exportMode,
        pretty: payloadPretty,
      });
    },
    [schema, tableInputs, exportMode],
  );

  const runExportStep = useCallback(
    async (
      actionType: ExportAction,
      fallbackError: string,
      task: () => Promise<void>,
    ): Promise<boolean> => {
      setExportingAction(actionType);
      setExportError(null);
      try {
        await task();
        return true;
      } catch (err: unknown) {
        setExportError(toErrorMessage(err, fallbackError));
        return false;
      } finally {
        setExportingAction(null);
      }
    },
    [],
  );

  const handleDownloadJson = useCallback(async () => {
    if (!schema) return;
    await runExportStep('download', 'Failed to export JSON.', async () => {
      const result = await exportPayload(pretty);
      downloadJsonFile(result.jsonText, `${slugifyFilename(exportName ?? schema.name)}.json`);
    });
  }, [schema, exportName, pretty, exportPayload, runExportStep]);

  const handleCopyJson = useCallback(async () => {
    if (!schema) return;
    const ok = await runExportStep('copy', 'Failed to copy JSON to clipboard.', async () => {
      const result = await exportPayload(pretty);
      await navigator.clipboard.writeText(result.jsonText);
    });
    if (!ok) return;
    setCopied(true);
    clearCopyTimer();
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 2000);
  }, [schema, pretty, exportPayload, runExportStep, clearCopyTimer]);

  const handleSendToCompare = useCallback(
    async (target: SendToCompareTarget) => {
      if (!schema || !onSendToJsonCompare || totalRows === 0) return;
      await runExportStep('compare', 'Failed to send JSON to JSON Compare.', async () => {
        const result = await exportPayload(true);
        onSendToJsonCompare(result.jsonText, target, `${slugifyFilename(exportName ?? schema.name)}.json`);
      });
    },
    [schema, exportName, onSendToJsonCompare, totalRows, exportPayload, runExportStep],
  );

  return useMemo(
    () => ({
      exportingAction,
      exportError,
      copied,
      handleDownloadJson,
      handleCopyJson,
      handleSendToCompare,
    }),
    [exportingAction, exportError, copied, handleDownloadJson, handleCopyJson, handleSendToCompare],
  );
}
