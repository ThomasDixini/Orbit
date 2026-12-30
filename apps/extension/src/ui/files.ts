import { PageFile } from '../domain/page-file';

/**
 * A file the user chose, as text the extension can store and send.
 * @example (await toPageFile(new File(['pdf'], 'cv.pdf'))).base64 // 'cGRm'
 */
export async function toPageFile(file: File): Promise<PageFile> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const letters = Array.from(bytes, (byte) => String.fromCodePoint(byte)).join('');
  return { fileName: file.name, type: file.type, base64: btoa(letters) };
}
