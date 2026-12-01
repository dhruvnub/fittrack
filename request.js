export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export function journalOrigins(request, env) {
  const origin = new URL(request.url).origin;
  return env.FITTRACK_CLOUD === '1' && env.FITTRACK_WEB_ORIGIN ? [origin, env.FITTRACK_WEB_ORIGIN] : [origin];
}

export async function readJson(request, maxBytes, invalid, tooLarge) {
  if (Number(request.headers.get('content-length')) > maxBytes) throw new RequestError(413, tooLarge);
  const reader = request.body?.getReader();
  if (!reader) throw new RequestError(400, invalid);
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new RequestError(413, tooLarge);
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
  try {
    return JSON.parse(text + decoder.decode());
  } catch {
    throw new RequestError(400, invalid);
  }
}
