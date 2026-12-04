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

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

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
      const result = await apiClient.exportTransform({
        schema_id: schema.id,
        fields: schema.fields,
        tables: tableInputs,
        mode: exportMode,
        pretty,
      });
      downloadJsonFile(result.jsonText, `${slugifyFilename(schema.name)}.json`);
    });
  }, [schema, tableInputs, exportMode, pretty, runExportStep]);

  const handleCopyJson = useCallback(async () => {
    if (!schema) return;
    const ok = await runExportStep('copy', 'Failed to copy JSON to clipboard.', async () => {
      const result = await apiClient.exportTransform({
        schema_id: schema.id,
        fields: schema.fields,
        tables: tableInputs,
        mode: exportMode,
        pretty,
      });
      await navigator.clipboard.writeText(result.jsonText);
    });
    if (!ok) return;
    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 2000);
  }, [schema, tableInputs, exportMode, pretty, runExportStep]);

  const handleSendToCompare = useCallback(
    async (target: SendToCompareTarget) => {
      if (!schema || !onSendToJsonCompare || totalRows === 0) return;
      await runExportStep('compare', 'Failed to send JSON to JSON Compare.', async () => {
        const result = await apiClient.exportTransform({
          schema_id: schema.id,
          fields: schema.fields,
          tables: tableInputs,
          mode: exportMode,
          pretty: true,
        });
        onSendToJsonCompare(result.jsonText, target, `${slugifyFilename(schema.name)}.json`);
      });
    },
    [schema, onSendToJsonCompare, totalRows, tableInputs, exportMode, runExportStep],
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
