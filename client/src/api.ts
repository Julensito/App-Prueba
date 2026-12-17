export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const OFFLINE = 'Sin conexión con el centro de mando. Comprueba la red e inténtalo de nuevo.';

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch('/api' + path, {
      method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
      headers: {
        'X-Lumiere': '1',
        ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError(0, OFFLINE);
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* sin cuerpo JSON */
  }
  if (!res.ok) {
    const msg = (data as { error?: string } | null)?.error ?? `Error ${res.status}`;
    throw new ApiError(res.status, msg);
  }
  return data as T;
}

/** Subida multipart con progreso (XMLHttpRequest permite medirlo). */
export function upload<T = unknown>(
  path: string,
  form: FormData,
  onProgress?: (p: number) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api' + path);
    xhr.setRequestHeader('X-Lumiere', '1');
    xhr.withCredentials = true;
    xhr.timeout = 5 * 60_000;
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      let data: unknown = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* ignore */
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data as T);
      else reject(new ApiError(xhr.status, (data as { error?: string } | null)?.error ?? `Error ${xhr.status} al subir el archivo.`));
    };
    xhr.onerror = () => reject(new ApiError(0, OFFLINE));
    xhr.ontimeout = () => reject(new ApiError(0, 'La subida ha tardado demasiado. Prueba con un archivo más pequeño o una red mejor.'));
    xhr.send(form);
  });
}

export const PENDING_KEY = 'lumiere_pending_token';
