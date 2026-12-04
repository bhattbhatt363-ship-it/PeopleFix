import type { UploadedMedia } from '../types';

let inMemoryAuthToken: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryAuthToken;
}

export async function apiFetch<T = unknown>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryAuthToken) {
    headers.set('Authorization', `Bearer ${inMemoryAuthToken}`);
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = (data && typeof data.error === 'string' && data.error) || `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export function uploadMediaWithProgress(
  file: File,
  options: {
    stage?: 'original' | 'progress' | 'completion';
    durationSeconds?: number;
    onProgress?: (percent: number) => void;
  } = {}
): Promise<UploadedMedia> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media/upload');
    if (inMemoryAuthToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${inMemoryAuthToken}`);
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && options.onProgress) {
        options.onProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed as UploadedMedia);
        } else {
          reject(new Error(parsed.error || `Upload failed (${xhr.status})`));
        }
      } catch {
        reject(new Error('Invalid server response during upload.'));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network connection interrupted during upload. Click Retry to resume.'));
    };

    xhr.onabort = () => {
      reject(new Error('Upload canceled.'));
    };

    const formData = new FormData();
    formData.append('file', file);
    if (options.stage) formData.append('stage', options.stage);
    if (options.durationSeconds !== undefined) {
      formData.append('durationSeconds', String(options.durationSeconds));
    }
    xhr.send(formData);
  });
}
