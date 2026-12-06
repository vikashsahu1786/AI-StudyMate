import { auth } from './firebase.ts';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to access your study workspace.');
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
  };
}

export async function apiRequest<T>(
  url: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    formData?: FormData;
  } = {}
): Promise<T> {
  const headers = await getAuthHeaders();
  const init: RequestInit = {
    method: options.method ?? 'GET',
    headers: { ...headers },
  };

  if (options.formData) {
    init.body = options.formData;
  } else if (options.body !== undefined) {
    (init.headers as Record<string, string>)['Content-Type'] = 'application/json';
    init.body = JSON.stringify(options.body);
  }

  const response = await fetch(url, init);
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // Non-JSON response
  }

  if (!response.ok) {
    const message =
      (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : null) || `Request failed (${response.status}). Please try again.`;
    throw new Error(message);
  }

  return data as T;
}

export async function apiUploadWithProgress<T>(
  url: string,
  formData: FormData,
  onProgress?: (percent: number) => void
): Promise<T> {
  const headers = await getAuthHeaders();

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.timeout = 120000;
    xhr.setRequestHeader('Authorization', headers.Authorization);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress(percent);
      }
    };

    xhr.upload.onload = () => {
      if (onProgress) onProgress(100);
    };

    xhr.onload = () => {
      let data: unknown = null;
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        // Non-JSON response
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        if (onProgress) onProgress(100);
        resolve(data as T);
      } else {
        const message =
          (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
            ? data.error
            : null) || `PDF upload failed (HTTP ${xhr.status}). Please try again.`;
        reject(new Error(message));
      }
    };

    xhr.ontimeout = () => {
      reject(
        new Error(
          'Upload timed out while processing the PDF. Please try a smaller PDF or try again.'
        )
      );
    };

    xhr.onerror = () => {
      reject(
        new Error('Network error while uploading PDF. Please check your connection and try again.')
      );
    };

    xhr.onabort = () => {
      reject(new Error('PDF upload was cancelled.'));
    };

    xhr.send(formData);
  });
}
