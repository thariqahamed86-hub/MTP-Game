import path from 'node:path';

export const MAX_BROWSER_GAME_ZIP_BYTES = 100 * 1024 * 1024; // 100 MB compressed upload
export const MAX_BROWSER_GAME_EXTRACTED_BYTES = 150 * 1024 * 1024; // 150 MB uncompressed guard
export const MAX_BROWSER_GAME_FILE_COUNT = 1000;

const BLOCKED_EXECUTABLE_EXTENSIONS = new Set([
  '.exe',
  '.bat',
  '.cmd',
  '.sh',
  '.bash',
  '.ps1',
  '.php',
  '.py',
  '.rb',
  '.pl',
  '.cgi',
  '.jar',
  '.dll',
  '.so',
  '.dylib',
  '.msi',
  '.com',
  '.vbs',
  '.hta',
  '.scr',
  '.pif',
]);

export function detectZipMagicBytes(buffer: Uint8Array): boolean {
  if (!buffer || buffer.length < 4) return false;
  // Local file header PK\x03\x04, empty archive PK\x05\x06, or spanned PK\x07\x08
  return (
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    ((buffer[2] === 0x03 && buffer[3] === 0x04) ||
      (buffer[2] === 0x05 && buffer[3] === 0x06) ||
      (buffer[2] === 0x07 && buffer[3] === 0x08))
  );
}

export function detectExeMagicBytes(buffer: Uint8Array): boolean {
  if (!buffer || buffer.length < 64) return false;
  // Windows PE / DOS MZ header: "MZ" (0x4D 0x5A)
  return buffer[0] === 0x4d && buffer[1] === 0x5a;
}

export function isIgnoredArchiveMetadataPath(rawPath: string): boolean {
  const normalized = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!normalized || normalized.endsWith('/')) return true;
  const parts = normalized.split('/');
  const base = parts[parts.length - 1] || '';
  if (parts.some((p) => p === '__MACOSX')) return true;
  if (base === '.DS_Store' || base.toLowerCase() === 'thumbs.db') return true;
  return false;
}

export function sanitizeArchiveEntryPath(
  rawPath: string,
): { ok: true; cleanPath: string } | { ok: false; reason: string } {
  if (!rawPath || typeof rawPath !== 'string') {
    return { ok: false, reason: 'Empty archive entry path.' };
  }
  if (rawPath.includes('\0')) {
    return { ok: false, reason: 'Invalid null byte in archive path.' };
  }

  const slashNormalized = rawPath.replace(/\\/g, '/').trim();
  if (slashNormalized.startsWith('/') || /^[a-zA-Z]:/.test(slashNormalized)) {
    return { ok: false, reason: `Absolute archive path not allowed: ${rawPath}` };
  }

  const segments = slashNormalized.split('/').filter((seg) => seg.length > 0 && seg !== '.');
  if (segments.length === 0 || segments.some((seg) => seg === '..')) {
    return { ok: false, reason: `Unsafe relative path in archive: ${rawPath}` };
  }

  return { ok: true, cleanPath: path.posix.join(...segments) };
}

export function isSafeZipEntryPath(
  rawPath: string,
): { ok: true; cleanPath: string } | { ok: false; reason: string } {
  const sanitized = sanitizeArchiveEntryPath(rawPath);
  if (!sanitized.ok) return sanitized;

  const ext = path.posix.extname(sanitized.cleanPath).toLowerCase();
  if (BLOCKED_EXECUTABLE_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      reason: `Executable or server-side script "${sanitized.cleanPath}" is not permitted in a browser game bundle.`,
    };
  }

  return sanitized;
}

export interface PreparedZipFile {
  rawName: string;
  relativePath: string;
}

export function prepareBrowserGameZipEntries(
  rawEntryNames: string[],
):
  | { ok: true; entryFile: string; stripPrefix: string; files: PreparedZipFile[] }
  | { ok: false; error: string } {
  const safeFiles: Array<{ rawName: string; cleanPath: string }> = [];

  for (const rawName of rawEntryNames) {
    if (isIgnoredArchiveMetadataPath(rawName)) continue;
    const check = isSafeZipEntryPath(rawName);
    if (!check.ok) {
      return { ok: false, error: check.reason };
    }
    safeFiles.push({ rawName, cleanPath: check.cleanPath });
  }

  if (safeFiles.length === 0) {
    return { ok: false, error: 'The uploaded ZIP archive contains no playable files.' };
  }
  if (safeFiles.length > MAX_BROWSER_GAME_FILE_COUNT) {
    return {
      ok: false,
      error: `Archive contains ${safeFiles.length} files (maximum ${MAX_BROWSER_GAME_FILE_COUNT} files allowed).`,
    };
  }

  // Strip a single wrapping build folder (e.g. "dist/index.html" -> "index.html")
  // when every entry sits inside that shared top-level folder and no root index.html exists.
  const firstSegments = new Set(safeFiles.map((f) => f.cleanPath.split('/')[0]));
  const allNestedInSingleFolder =
    firstSegments.size === 1 && safeFiles.every((f) => f.cleanPath.includes('/'));
  const stripPrefix = allNestedInSingleFolder ? `${Array.from(firstSegments)[0]}/` : '';

  const files: PreparedZipFile[] = safeFiles.map((f) => ({
    rawName: f.rawName,
    relativePath: stripPrefix ? f.cleanPath.slice(stripPrefix.length) : f.cleanPath,
  }));

  // Pick entry HTML: exact root index.html first, then any root .html, then shallowest index.html / .html
  const htmlCandidates = files
    .map((f) => ({
      path: f.relativePath,
      lower: f.relativePath.toLowerCase(),
      depth: f.relativePath.split('/').length,
    }))
    .filter((f) => f.lower.endsWith('.html') || f.lower.endsWith('.htm'));

  if (htmlCandidates.length === 0) {
    return {
      ok: false,
      error:
        'No HTML entrypoint found. Make sure your browser game .zip includes index.html at the root or build folder.',
    };
  }

  htmlCandidates.sort((a, b) => {
    const aIsRootIndex = a.lower === 'index.html' ? 0 : 1;
    const bIsRootIndex = b.lower === 'index.html' ? 0 : 1;
    if (aIsRootIndex !== bIsRootIndex) return aIsRootIndex - bIsRootIndex;

    const aIsIndex = a.lower.endsWith('/index.html') || a.lower === 'index.htm' ? 0 : 1;
    const bIsIndex = b.lower.endsWith('/index.html') || b.lower === 'index.htm' ? 0 : 1;
    if (aIsIndex !== bIsIndex) return aIsIndex - bIsIndex;

    if (a.depth !== b.depth) return a.depth - b.depth;
    return a.path.localeCompare(b.path);
  });

  return {
    ok: true,
    entryFile: htmlCandidates[0].path,
    stripPrefix,
    files,
  };
}

export function isValidBrowserGameUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 512) return false;
  if (trimmed.includes('..') || /[\r\n\0]/.test(trimmed)) return false;

  if (/^\/browser-games\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9._-]+)+\.html?$/i.test(trimmed)) {
    return true;
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function normalizeBrowserGameUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  return isValidBrowserGameUrl(trimmed) ? trimmed : '';
}

export type DetectedZipGameKind =
  | { ok: true; kind: 'browser-html5'; fileCount: number; exeName: null }
  | { ok: true; kind: 'desktop-exe'; fileCount: number; exeName: string }
  | { ok: true; kind: 'desktop-archive'; fileCount: number; exeName: null }
  | { ok: false; error: string };

export function inspectGameZipKind(rawEntryNames: string[]): DetectedZipGameKind {
  const cleanPaths: string[] = [];

  for (const rawName of rawEntryNames) {
    if (isIgnoredArchiveMetadataPath(rawName)) continue;
    const sanitized = sanitizeArchiveEntryPath(rawName);
    if (!sanitized.ok) {
      return { ok: false, error: sanitized.reason };
    }
    cleanPaths.push(sanitized.cleanPath);
  }

  if (cleanPaths.length === 0) {
    return { ok: false, error: 'The uploaded ZIP archive contains no files.' };
  }
  if (cleanPaths.length > MAX_BROWSER_GAME_FILE_COUNT) {
    return {
      ok: false,
      error: `Archive contains ${cleanPaths.length} files (maximum ${MAX_BROWSER_GAME_FILE_COUNT} files allowed).`,
    };
  }

  const exeFiles = cleanPaths
    .filter((p) => /\.(exe|msi)$/i.test(p))
    .sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));

  if (exeFiles.length > 0) {
    return {
      ok: true,
      kind: 'desktop-exe',
      fileCount: cleanPaths.length,
      exeName: path.posix.basename(exeFiles[0]),
    };
  }

  const hasHtml = cleanPaths.some((p) => /\.(html|htm)$/i.test(p));
  const hasBlockedExec = cleanPaths.some((p) =>
    BLOCKED_EXECUTABLE_EXTENSIONS.has(path.posix.extname(p).toLowerCase()),
  );

  if (hasHtml && !hasBlockedExec) {
    return {
      ok: true,
      kind: 'browser-html5',
      fileCount: cleanPaths.length,
      exeName: null,
    };
  }

  return {
    ok: true,
    kind: 'desktop-archive',
    fileCount: cleanPaths.length,
    exeName: null,
  };
}

export function isValidDownloadPackageUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 512) return false;
  if (trimmed.includes('..') || /[\r\n\0]/.test(trimmed)) return false;

  if (/^\/api\/packages\/[a-zA-Z0-9][a-zA-Z0-9._-]{2,140}\.(zip|exe)$/i.test(trimmed)) {
    return true;
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function normalizeDownloadPackageUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  return isValidDownloadPackageUrl(trimmed) ? trimmed : '';
}

export function getPackageFileExt(rawUrl: string): 'exe' | 'zip' {
  return /\.exe(?:$|\?)/i.test(rawUrl.trim()) ? 'exe' : 'zip';
}
