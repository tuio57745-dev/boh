import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export interface UploadedMediaResult {
  url: string;
  filename: string;
  size: number;
  kind: 'video' | 'image';
}

async function parseApiError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    if (data?.error) return data.error;
  } catch {
    // ignore non-JSON body
  }
  return `${fallback} (${res.status})`;
}

async function fetchWithAuthRetry(
  url: string,
  init: RequestInit,
  forceRefreshOnce = true
): Promise<Response> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Devi accedere con Google per caricare file.');
  }
  const makeHeaders = async (refresh: boolean): Promise<Headers> => {
    const token = await user.getIdToken(refresh);
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    return headers;
  };

  let res = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    headers: await makeHeaders(false),
  });
  if (res.status === 401 && forceRefreshOnce) {
    res = await fetch(url, {
      ...init,
      credentials: 'same-origin',
      headers: await makeHeaders(true),
    });
  }
  return res;
}

function sendChunkWithProgress(
  url: string,
  blob: Blob,
  token: string,
  onLoaded: (loaded: number) => void
): Promise<{ status: number; bodyText: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.withCredentials = false;
    xhr.timeout = 45000;
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) onLoaded(ev.loaded);
    };
    xhr.onload = () => {
      resolve({ status: xhr.status, bodyText: xhr.responseText || '' });
    };
    xhr.onerror = () => {
      reject(new Error('NETWORK_ERROR'));
    };
    xhr.ontimeout = () => {
      reject(new Error('TIMEOUT_ERROR'));
    };
    xhr.send(blob);
  });
}

export async function uploadMediaFile(
  file: File | Blob,
  filename: string,
  onProgress?: (pct: number) => void
): Promise<UploadedMediaResult> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Devi accedere con Google per caricare file.');
  }

  // Step 1: Tiny JSON init (validates session & file BEFORE transferring any bytes)
  let initRes: Response;
  try {
    initRes = await fetchWithAuthRetry('/api/uploads/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename,
        mimeType: file.type || '',
        totalSize: file.size,
      }),
    });
  } catch (err) {
    console.error('Upload init failed:', err);
    throw new Error(
      navigator.onLine
        ? 'Connessione al server non riuscita. Ricarica la pagina e riprova.'
        : 'Sei offline. Controlla la connessione internet.'
    );
  }

  if (!initRes.ok) {
    throw new Error(await parseApiError(initRes, 'Impossibile avviare il caricamento'));
  }

  const { uploadId, chunkSize, totalChunks } = (await initRes.json()) as {
    uploadId: string;
    chunkSize: number;
    totalChunks: number;
  };

  // Step 2: Upload 2 MB chunks with automatic retry on transient network drops
  try {
    let token = await user.getIdToken(false);
    let completedBytes = 0;

    for (let index = 0; index < totalChunks; index++) {
      const start = index * chunkSize;
      const end = Math.min(file.size, start + chunkSize);
      const chunkBlob = file.slice(start, end);
      const url = `/api/uploads/${encodeURIComponent(uploadId)}/chunk?index=${index}`;

      let sent = false;
      let lastErr: Error | null = null;

      for (let attempt = 1; attempt <= 3 && !sent; attempt++) {
        try {
          const result = await sendChunkWithProgress(url, chunkBlob, token, (loaded) => {
            if (onProgress && file.size > 0) {
              const pct = Math.min(99, Math.round(((completedBytes + loaded) / file.size) * 100));
              onProgress(pct);
            }
          });

          if (result.status >= 200 && result.status < 300) {
            sent = true;
          } else if (result.status === 401 && attempt < 3) {
            token = await user.getIdToken(true);
            lastErr = new Error('Sessione scaduta. Riprova l’accesso.');
          } else {
            let msg = `Errore caricamento (${result.status})`;
            try {
              const parsed = JSON.parse(result.bodyText) as { error?: string };
              if (parsed.error) msg = parsed.error;
            } catch {
              // ignore non-JSON
            }
            if (result.status >= 400 && result.status < 500 && result.status !== 408 && result.status !== 429) {
              throw new Error(msg);
            }
            lastErr = new Error(msg);
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'NETWORK_ERROR';
          if (msg !== 'NETWORK_ERROR' && msg !== 'TIMEOUT_ERROR') {
            throw err;
          }
          lastErr = new Error(
            msg === 'TIMEOUT_ERROR'
              ? 'Timeout durante il caricamento. Controlla la connessione.'
              : 'Connessione interrotta durante il caricamento.'
          );
          if (attempt < 3) {
            await new Promise((r) => setTimeout(r, 700 * attempt));
          }
        }
      }

      if (!sent) {
        throw lastErr || new Error('Errore di rete durante il caricamento.');
      }

      completedBytes += end - start;
      if (onProgress && file.size > 0) {
        onProgress(Math.min(99, Math.round((completedBytes / file.size) * 100)));
      }
    }

    // Step 3: Finalize upload
    const completeRes = await fetchWithAuthRetry(
      `/api/uploads/${encodeURIComponent(uploadId)}/complete`,
      { method: 'POST' }
    );
    if (!completeRes.ok) {
      throw new Error(await parseApiError(completeRes, 'Errore salvataggio finale'));
    }

    const done = (await completeRes.json()) as UploadedMediaResult;
    if (onProgress) onProgress(100);
    return done;
  } catch (err) {
    // Best-effort temp cleanup
    fetchWithAuthRetry(`/api/uploads/${encodeURIComponent(uploadId)}`, {
      method: 'DELETE',
    }).catch(() => {});
    throw err;
  }
}

export async function deleteMediaFileByUrl(url: string): Promise<void> {
  if (!url.startsWith('/api/media/')) return;
  const user = auth.currentUser;
  if (!user) return;
  const filename = url.slice('/api/media/'.length);
  if (!filename) return;
  try {
    const token = await user.getIdToken();
    await fetch(`/api/media/${encodeURIComponent(filename)}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    // Best-effort cleanup
  }
}
