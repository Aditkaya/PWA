// Never treat an HTML error page (including HTTP 200 SPA fallbacks) as API success.
export async function readApiJson(response: Response): Promise<any> {
  const endpoint = response.url ? new URL(response.url).pathname : '/api';
  let data: any;
  try {
    data = await response.json();
  } catch {
    throw new Error(`Server mengirim respons bukan JSON (HTTP ${response.status}, ${endpoint}). Hubungi IT untuk memeriksa routing API dan log server.`);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error(`Respons API tidak valid (HTTP ${response.status}, ${endpoint}). Silakan hubungi IT.`);
  }
  if (!response.ok) {
    throw new Error(typeof data.message === 'string' ? data.message : `Permintaan gagal (HTTP ${response.status}, ${endpoint}).`);
  }
  return data;
}
