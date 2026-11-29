export async function boundedText(response: Response, mime: string, maxBytes: number): Promise<string> {
  const contentType = response.headers.get('content-type') ?? '';
  const charset = contentType.match(/;\s*charset\s*=\s*"?([^";\s]+)/i)?.[1];
  if (contentType.split(';')[0].trim().toLowerCase() !== mime || !response.body
      || (charset && !/^utf-?8$/i.test(charset))) {
    await response.body?.cancel();
    throw new Error(`The upstream response is not UTF-8 ${mime}`);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    if (Number(response.headers.get('content-length')) > maxBytes) {
      await reader.cancel();
      throw new Error('The upstream response exceeds the preview limit');
    }
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel();
        throw new Error('The upstream response exceeds the preview limit');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
}
