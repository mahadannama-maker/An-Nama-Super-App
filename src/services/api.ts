let activeStudentHeaderId: string | null = null;

export function setApiActiveStudentId(studentId: string | null) {
  activeStudentHeaderId = studentId;
}

export class ApiError extends Error {
  status: number;
  data: unknown;
  constructor(status: number, message: string, data?: unknown) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (activeStudentHeaderId) {
    headers.set('X-Active-Student-Id', activeStudentHeaderId);
  }
  if (!(options.body instanceof FormData) && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`/api${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = { message: text };
  }

  if (!res.ok) {
    const errObj = parsed as { error?: string; message?: string } | null;
    throw new ApiError(
      res.status,
      errObj?.error || errObj?.message || `Permintaan gagal (${res.status})`,
      parsed
    );
  }

  return parsed as T;
}
