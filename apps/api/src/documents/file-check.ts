import { DOCUMENT_CONTENT_TYPES } from '@school/types';

const SIGNATURES: Record<(typeof DOCUMENT_CONTENT_TYPES)[number], number[]> = {
  'application/pdf': [0x25, 0x50, 0x44, 0x46], // %PDF
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/png': [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
};

/**
 * The file's real type from its first bytes, or null if it is not a PDF,
 * JPEG or PNG. The browser's content type is not trusted.
 */
export function detectContentType(
  bytes: Buffer,
): (typeof DOCUMENT_CONTENT_TYPES)[number] | null {
  for (const type of DOCUMENT_CONTENT_TYPES) {
    const sig = SIGNATURES[type];
    if (bytes.length >= sig.length && sig.every((b, i) => bytes[i] === b)) {
      return type;
    }
  }
  return null;
}

/** A file name safe to store and to send back in a header. */
export function cleanFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  let kept = '';
  for (let i = 0; i < base.length; i += 1) {
    const code = base.charCodeAt(i);
    if (code >= 0x20 && code !== 0x7f && code !== 0x22) kept += base[i];
  }
  const cleaned = kept.trim().slice(0, 200);
  return cleaned || 'document';
}

/** Content-Disposition for a download, with a UTF-8 name for any language. */
export function attachmentHeader(fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, '_').replace(/[%;\\]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}
