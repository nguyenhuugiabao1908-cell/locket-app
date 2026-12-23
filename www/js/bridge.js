// Cầu nối tới phần native (Swift). Khi chạy thử trên máy tính, test gắn window.__testNative.
const plugin = () => window.__testNative || window.Capacitor?.Plugins?.Native;

export async function call(method, args = {}) {
  const native = plugin();
  if (!native) throw new Error('Phần native chưa sẵn sàng.');
  return native[method](args);
}

/** Phần native đang chạy có việc này không. IPA cũ thì chưa có những việc mới thêm. */
export const can = method => typeof plugin()?.[method] === 'function';

/** Bản web nhận thẳng canvas và tệp, khỏi đổi sang base64. */
export const direct = () => plugin()?.acceptsCanvas === true;

export function bytesToBase64(bytes) {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

export function base64ToBytes(data) {
  return Uint8Array.from(atob(data), c => c.charCodeAt(0));
}

export async function blobToBase64(blob) {
  return bytesToBase64(new Uint8Array(await blob.arrayBuffer()));
}

/** Đưa tệp lớn sang native theo từng khúc 1 MB để không tốn bộ nhớ. */
export async function toTempFile(blob, ext, onProgress) {
  if (direct()) return (await call('tempPut', { blob })).id;
  const { id } = await call('tempCreate', { ext });
  const step = 1024 * 1024;
  for (let offset = 0; offset < blob.size; offset += step) {
    await call('tempAppend', { id, data: await blobToBase64(blob.slice(offset, offset + step)) });
    onProgress?.(Math.min(1, (offset + step) / blob.size));
  }
  return id;
}
