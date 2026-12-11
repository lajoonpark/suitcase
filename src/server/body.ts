/** The body as text, or null once it turns out to be longer than it may be. */
export async function readBody(req: Request, maxBytes: number): Promise<string | null> {
  if (Number(req.headers.get("content-length")) > maxBytes) return null;
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  const reader = req.body?.getReader();
  for (let part = await reader?.read(); part?.value; part = await reader!.read()) {
    bytes += part.value.byteLength;
    if (bytes > maxBytes) {
      void reader!.cancel();
      return null;
    }
    text += decoder.decode(part.value, { stream: true });
  }
  return text + decoder.decode();
}
