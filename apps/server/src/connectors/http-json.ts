export const readJson = async (
  body: ReadableStream<Uint8Array> | null,
  limit: number
): Promise<unknown> => {
  if (!body) {
    throw new SyntaxError("Missing body");
  }
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const parts: string[] = [];
  let size = 0;
  let ended = false;
  try {
    while (true) {
      // oxlint-disable-next-line no-await-in-loop -- Stream reads are sequential and stop at the byte limit.
      const result = await reader.read();
      if (result.done) {
        ended = true;
        return JSON.parse(parts.join("") + decoder.decode());
      }
      size += result.value.byteLength;
      if (size > limit) {
        throw new RangeError("Body exceeds the configured limit");
      }
      parts.push(decoder.decode(result.value, { stream: true }));
    }
  } finally {
    if (!ended) {
      reader.cancel().catch(() => false);
    }
    reader.releaseLock();
  }
};
