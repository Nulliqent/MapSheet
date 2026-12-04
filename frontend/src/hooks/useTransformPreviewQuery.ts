import { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import type {
  TableTransformInput,
  TargetSchema,
  TransformPreviewResponse,
} from '../types/domain';
import { toErrorMessage } from '../utils/jsonCompare';

export const DEFAULT_PREVIEW_PAGE_SIZE = 25;

export function loadPreviewResponse(
  schema: TargetSchema,
  tables: TableTransformInput[],
  page: number,
  onlyErrors: boolean,
): Promise<TransformPreviewResponse> {
  return apiClient.previewTransform({
    schema_id: schema.id,
    fields: schema.fields,
    tables,
    page,
    page_size: DEFAULT_PREVIEW_PAGE_SIZE,
    only_errors: onlyErrors,
  });
}

export function useTransformPreviewQuery(
  schema: TargetSchema | null,
  tableInputs: TableTransformInput[],
  page: number,
  onlyErrors: boolean,
) {
  const [preview, setPreview] = useState<TransformPreviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!schema || tableInputs.length === 0) {
      setPreview(null);
      return;
    }
    let active = true;
    setLoading(true);
    setLoadError(null);
    loadPreviewResponse(schema, tableInputs, page, onlyErrors)
      .then((res) => {
        if (active) setPreview(res);
      })
      .catch((err: unknown) => {
        if (active) setLoadError(toErrorMessage(err, 'Failed to load transform preview.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [schema, tableInputs, page, onlyErrors]);

  return { preview, loading, loadError };
}
