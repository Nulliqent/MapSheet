import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient } from '../api/client';
import type { TargetSchema } from '../types/domain';

export function useTargetSchemas(onSelectionReset?: () => void) {
  const [schemas, setSchemas] = useState<TargetSchema[]>([]);
  const [selectedSchemaId, setSelectedSchemaId] = useState<string | null>(null);
  const [loadingSchemas, setLoadingSchemas] = useState(true);

  const selectedSchema = useMemo(
    () => schemas.find((s) => s.id === selectedSchemaId) ?? null,
    [schemas, selectedSchemaId],
  );

  useEffect(() => {
    let active = true;
    apiClient
      .listSchemas()
      .then((list) => {
        if (!active) return;
        setSchemas(list);
        if (list.length > 0) {
          setSelectedSchemaId(list[0].id);
        }
      })
      .finally(() => {
        if (active) setLoadingSchemas(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSchemasChanged = useCallback(
    (next: TargetSchema[], selectId?: string | null) => {
      setSchemas(next);
      if (selectId !== undefined) {
        setSelectedSchemaId(selectId);
        onSelectionReset?.();
      }
    },
    [onSelectionReset],
  );

  const handleSelectSchema = useCallback(
    (id: string) => {
      setSelectedSchemaId(id);
      onSelectionReset?.();
    },
    [onSelectionReset],
  );

  return {
    schemas,
    selectedSchemaId,
    selectedSchema,
    loadingSchemas,
    handleSchemasChanged,
    handleSelectSchema,
  };
}
