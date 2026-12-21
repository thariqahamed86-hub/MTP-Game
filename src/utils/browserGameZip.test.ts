import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectExeMagicBytes,
  detectZipMagicBytes,
  getPackageFileExt,
  inspectGameZipKind,
  isSafeZipEntryPath,
  isValidBrowserGameUrl,
  isValidDownloadPackageUrl,
  normalizeBrowserGameUrl,
  normalizeDownloadPackageUrl,
  prepareBrowserGameZipEntries,
} from './browserGameZip';

test('detectZipMagicBytes verifies PKZIP signatures and rejects non-ZIP buffers', () => {
  assert.equal(detectZipMagicBytes(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00])), true);
  assert.equal(detectZipMagicBytes(new Uint8Array([0x50, 0x4b, 0x05, 0x06, 0x00, 0x00])), true);
  assert.equal(detectZipMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])), false);
  assert.equal(detectZipMagicBytes(new Uint8Array([0x50, 0x4b])), false);
});

test('detectExeMagicBytes verifies Windows MZ header and rejects spoofed buffers', () => {
  const mz = new Uint8Array(64);
  mz[0] = 0x4d;
  mz[1] = 0x5a;
  assert.equal(detectExeMagicBytes(mz), true);
  assert.equal(detectExeMagicBytes(new Uint8Array([0x4d, 0x5a])), false);
  assert.equal(detectExeMagicBytes(new Uint8Array(64).fill(0x20)), false);
});

test('isSafeZipEntryPath rejects path traversal, absolute paths, and executable binaries', () => {
  assert.deepEqual(isSafeZipEntryPath('dist/index.html'), {
    ok: true,
    cleanPath: 'dist/index.html',
  });
  assert.equal(isSafeZipEntryPath('../secret.html').ok, false);
  assert.equal(isSafeZipEntryPath('assets/../../etc/passwd').ok, false);
  assert.equal(isSafeZipEntryPath('/abs/index.html').ok, false);
  assert.equal(isSafeZipEntryPath('C:\\game\\index.html').ok, false);
  assert.equal(isSafeZipEntryPath('payload.php').ok, false);
  assert.equal(isSafeZipEntryPath('launcher.exe').ok, false);
});

test('prepareBrowserGameZipEntries strips single wrapper directory and prefers root index.html', () => {
  const res = prepareBrowserGameZipEntries([
    '__MACOSX/my-game/._index.html',
    'my-game/.DS_Store',
    'my-game/index.html',
    'my-game/js/main.js',
    'my-game/assets/hero.png',
    'my-game/docs/about.html',
  ]);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.stripPrefix, 'my-game/');
    assert.equal(res.entryFile, 'index.html');
    assert.equal(res.files.length, 4);
    assert.ok(res.files.some((f) => f.relativePath === 'js/main.js'));
  }
});

test('prepareBrowserGameZipEntries rejects archives without any HTML entry', () => {
  const res = prepareBrowserGameZipEntries(['readme.txt', 'sprites/player.png']);
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.match(res.error, /No HTML entrypoint/i);
  }
});

test('inspectGameZipKind distinguishes browser HTML5 builds, Windows .exe builds, and plain archives', () => {
  const browserKind = inspectGameZipKind(['build/index.html', 'build/app.js']);
  assert.equal(browserKind.ok, true);
  if (browserKind.ok) assert.equal(browserKind.kind, 'browser-html5');

  const exeKind = inspectGameZipKind(['GameBuild/README.html', 'GameBuild/StarQuest.exe', 'GameBuild/UnityPlayer.dll']);
  assert.equal(exeKind.ok, true);
  if (exeKind.ok) {
    assert.equal(exeKind.kind, 'desktop-exe');
    assert.equal(exeKind.exeName, 'StarQuest.exe');
  }

  const archiveKind = inspectGameZipKind(['readme.txt', 'maps/level1.pak']);
  assert.equal(archiveKind.ok, true);
  if (archiveKind.ok) assert.equal(archiveKind.kind, 'desktop-archive');

  assert.equal(inspectGameZipKind(['../evil.exe']).ok, false);
});

test('isValidBrowserGameUrl and isValidDownloadPackageUrl enforce strict path rules', () => {
  assert.equal(isValidBrowserGameUrl('/browser-games/space-dash-123/index.html'), true);
  assert.equal(isValidBrowserGameUrl('https://play.example.com/game/index.html'), true);
  assert.equal(isValidBrowserGameUrl('/browser-games/../etc/passwd.html'), false);
  assert.equal(isValidBrowserGameUrl('javascript:alert(1)'), false);
  assert.equal(normalizeBrowserGameUrl('http://insecure.example.com/game.html'), '');

  assert.equal(isValidDownloadPackageUrl('/api/packages/star-quest-1234.zip'), true);
  assert.equal(isValidDownloadPackageUrl('/api/packages/star-quest-setup.exe'), true);
  assert.equal(isValidDownloadPackageUrl('https://cdn.example.com/builds/game.zip'), true);
  assert.equal(isValidDownloadPackageUrl('/api/packages/../secret.exe'), false);
  assert.equal(isValidDownloadPackageUrl('/api/packages/payload.html'), false);
  assert.equal(normalizeDownloadPackageUrl('javascript:alert(1)'), '');
  assert.equal(getPackageFileExt('/api/packages/setup.exe'), 'exe');
  assert.equal(getPackageFileExt('/api/packages/game.zip'), 'zip');
});
