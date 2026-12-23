// Limit the actual stream, including requests without a Content-Length header.
export async function readJson(request: Request, limit: number, allowVendorJson = false) {
  const type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (type !== "application/json" && !(allowVendorJson && type?.startsWith("application/") && type.endsWith("+json"))) return { status: 415, message: "Expected JSON form data." } as const;
  const tooLarge = { status: 413, message: "Request is too large." } as const;
  if (Number(request.headers.get("content-length")) > limit) return tooLarge;
  const invalid = { status: 400, message: "Invalid JSON data." } as const;
  const reader = request.body?.getReader();
  if (!reader) return invalid;
  try {
    const bytes = new Uint8Array(limit);
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.length > limit) {
        void reader.cancel().catch(() => {});
        return tooLarge;
      }
      bytes.set(value, size);
      size += value.length;
    }
    const body: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)));
    return { status: 200, body } as const;
  } catch {
    return invalid;
  } finally {
    reader.releaseLock();
  }
}
