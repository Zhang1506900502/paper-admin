const ALLOWED_HTTP_PROTOCOLS = new Set(['http:', 'https:']);

const ALLOWED_PREVIEW_MIME_TYPES = new Set(['application/pdf', 'text/plain', 'image/png', 'image/jpeg', 'image/webp']);

const BLOCKED_ACTIVE_MIME_TYPES = new Set([
  'text/html',
  'image/svg+xml',
  'application/xhtml+xml',
  'text/xml',
  'application/xml',
  'text/javascript',
  'application/javascript'
]);

export type SafePreviewKind = 'pdf' | 'image' | 'text';

export interface SanitizedPreviewBlob {
  blob: Blob;
  mimeType: string;
  kind: SafePreviewKind;
}

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

/**
 * Validates that a URL uses an explicit http/https protocol with no embedded credentials.
 * Returns normalized URL string on success, or empty string if unsafe/invalid.
 */
export function toSafeHttpUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || hasControlChar(trimmed)) return '';

  try {
    const parsed = new URL(trimmed);
    if (!ALLOWED_HTTP_PROTOCOLS.has(parsed.protocol)) return '';
    if (parsed.username || parsed.password) return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

/**
 * Validates a post-login redirect path so it can only target an in-app path
 * and cannot open-redirect or loop into login / iframe-page routes.
 */
export function isSafeRedirectPath(redirect: unknown): redirect is string {
  if (typeof redirect !== 'string') return false;
  if (!redirect.startsWith('/')) return false;
  if (redirect.startsWith('//') || redirect.startsWith('/\\')) return false;
  if (redirect.startsWith('/login') || redirect.startsWith('/iframe-page')) return false;
  if (hasControlChar(redirect)) return false;
  return true;
}

async function hasPdfMagicHeader(blob: Blob): Promise<boolean> {
  if (blob.size < 5) return false;
  const header = new Uint8Array(await blob.slice(0, 5).arrayBuffer());
  return (
    header[0] === 0x25 && // %
    header[1] === 0x50 && // P
    header[2] === 0x44 && // D
    header[3] === 0x46 && // F
    header[4] === 0x2d // -
  );
}

/**
 * Strictly validates a preview Blob against an explicit MIME allowlist and verifies
 * the `%PDF-` magic header for PDFs before creating an object URL.
 */
export async function sanitizePreviewBlob(blob: Blob): Promise<SanitizedPreviewBlob> {
  const rawMime = (blob.type || '').split(';')[0].trim().toLowerCase();

  if (BLOCKED_ACTIVE_MIME_TYPES.has(rawMime)) {
    throw new Error('不支持预览该文件类型');
  }

  const isPdfHeader = await hasPdfMagicHeader(blob);

  if (rawMime === 'application/pdf') {
    if (!isPdfHeader) {
      throw new Error('预览文件不是有效的 PDF 文档');
    }
    return {
      blob: new Blob([blob], { type: 'application/pdf' }),
      mimeType: 'application/pdf',
      kind: 'pdf'
    };
  }

  if (rawMime === '' || rawMime === 'application/octet-stream') {
    if (isPdfHeader) {
      return {
        blob: new Blob([blob], { type: 'application/pdf' }),
        mimeType: 'application/pdf',
        kind: 'pdf'
      };
    }
    throw new Error('不支持预览未知文件类型');
  }

  if (!ALLOWED_PREVIEW_MIME_TYPES.has(rawMime)) {
    throw new Error('不支持预览该文件类型');
  }

  if (rawMime === 'text/plain') {
    return {
      blob: new Blob([blob], { type: 'text/plain;charset=utf-8' }),
      mimeType: 'text/plain',
      kind: 'text'
    };
  }

  return {
    blob: new Blob([blob], { type: rawMime }),
    mimeType: rawMime,
    kind: 'image'
  };
}

/**
 * Prevents active HTML/SVG/XHTML MIME types from being assigned to downloaded Blob URLs.
 */
export function sanitizeDownloadBlob(blob: Blob): Blob {
  const rawMime = (blob.type || '').split(';')[0].trim().toLowerCase();
  if (!rawMime || BLOCKED_ACTIVE_MIME_TYPES.has(rawMime)) {
    return new Blob([blob], { type: 'application/octet-stream' });
  }
  return blob;
}
