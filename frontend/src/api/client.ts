import type { TargetField, TargetSchema, TargetSchemaWrite } from '../types/domain';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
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
};
