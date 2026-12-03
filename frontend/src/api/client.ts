import type {
  MappingProfile,
  MappingProfileWrite,
  ProfileMatchResult,
  SheetPreview,
  TargetField,
  TargetSchema,
  TargetSchemaWrite,
  TransformExportRequest,
  TransformExportResult,
  TransformPreviewRequest,
  TransformPreviewResponse,
  UploadedSourceFile,
} from '../types/domain';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const isFormData = init?.body instanceof FormData;
  const headers: HeadersInit = isFormData
    ? { ...(init?.headers ?? {}) }
    : { 'Content-Type': 'application/json', ...(init?.headers ?? {}) };
  const res = await fetch(url, {
    ...init,
    headers,
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { detail?: string };
      if (body.detail) detail = body.detail;
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(detail);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export const apiClient = {
  listSchemas(): Promise<TargetSchema[]> {
    return request<TargetSchema[]>('/api/schemas');
  },
  createSchema(payload: TargetSchemaWrite): Promise<TargetSchema> {
    return request<TargetSchema>('/api/schemas', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateSchema(id: string, payload: TargetSchemaWrite): Promise<TargetSchema> {
    return request<TargetSchema>(`/api/schemas/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  deleteSchema(id: string): Promise<void> {
    return request<void>(`/api/schemas/${id}`, {
      method: 'DELETE',
    });
  },
  inferSchema(sample: unknown): Promise<{ fields: TargetField[] }> {
    return request<{ fields: TargetField[] }>('/api/schemas/infer', {
      method: 'POST',
      body: JSON.stringify({ sample }),
    });
  },
  uploadSourceFile(file: File): Promise<UploadedSourceFile> {
    const formData = new FormData();
    formData.append('file', file);
    return request<UploadedSourceFile>('/api/uploads', {
      method: 'POST',
      body: formData,
    });
  },
  deleteSourceFile(uploadId: string): Promise<void> {
    return request<void>(`/api/uploads/${encodeURIComponent(uploadId)}`, {
      method: 'DELETE',
    });
  },
  previewSheet(
    uploadId: string,
    sheet: string,
    headerRow = 1,
    page = 1,
    pageSize = 50,
  ): Promise<SheetPreview> {
    return request<SheetPreview>(
      `/api/uploads/${encodeURIComponent(uploadId)}/sheets/${encodeURIComponent(sheet)}/preview?header_row=${headerRow}&page=${page}&page_size=${pageSize}`,
    );
  },
  previewTransform(payload: TransformPreviewRequest): Promise<TransformPreviewResponse> {
    return request<TransformPreviewResponse>('/api/transform/preview', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  listProfiles(schemaId?: string): Promise<MappingProfile[]> {
    const qs = schemaId ? `?schema_id=${encodeURIComponent(schemaId)}` : '';
    return request<MappingProfile[]>(`/api/profiles${qs}`);
  },
  getProfile(id: string): Promise<MappingProfile> {
    return request<MappingProfile>(`/api/profiles/${encodeURIComponent(id)}`);
  },
  createProfile(payload: MappingProfileWrite): Promise<MappingProfile> {
    return request<MappingProfile>('/api/profiles', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateProfile(id: string, payload: MappingProfileWrite): Promise<MappingProfile> {
    return request<MappingProfile>(`/api/profiles/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  deleteProfile(id: string): Promise<void> {
    return request<void>(`/api/profiles/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
  matchProfiles(schemaId: string, sourceHeaders: string[]): Promise<ProfileMatchResult[]> {
    return request<ProfileMatchResult[]>('/api/profiles/match', {
      method: 'POST',
      body: JSON.stringify({ schema_id: schemaId, source_headers: sourceHeaders }),
    });
  },
  async exportTransform(payload: TransformExportRequest): Promise<TransformExportResult> {
    const res = await fetch('/api/transform/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      let detail = `Export failed (${res.status})`;
      try {
        const body = (await res.json()) as { detail?: string };
        if (body.detail) detail = body.detail;
      } catch {
        // ignore non-JSON error body
      }
      throw new Error(detail);
    }
    const jsonText = await res.text();
    const totalRecords = Number(res.headers.get('X-Total-Records') ?? '0');
    const skippedRows = Number(res.headers.get('X-Skipped-Rows') ?? '0');
    const ignoredRows = Number(res.headers.get('X-Ignored-Rows') ?? '0');
    return { jsonText, totalRecords, skippedRows, ignoredRows };
  },
};
