import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CALL_ROOM_CODE,
  IceCandidateQueue,
  buildCallInviteUrl,
  formatMediaError,
  formatScreenShareError,
  getMediaConstraintAttempts,
  isPolitePeer,
  normalizeRoomCode,
  parseCallRoomFromSearch,
} from './webrtcHelpers';

test('normalizeRoomCode uppercases, strips unsafe characters, and falls back when empty', () => {
  assert.equal(normalizeRoomCode('  mtp-squad-07! '), 'MTP-SQUAD-07');
  assert.equal(normalizeRoomCode('squad_alpha/123'), 'SQUAD_ALPHA123');
  assert.equal(normalizeRoomCode('   '), DEFAULT_CALL_ROOM_CODE);
  assert.equal(normalizeRoomCode(null), DEFAULT_CALL_ROOM_CODE);
});

test('buildCallInviteUrl and parseCallRoomFromSearch round-trip room codes cleanly', () => {
  const url = buildCallInviteUrl('https://mtp.example.com/', 'raid-night-9');
  assert.equal(url, 'https://mtp.example.com/?call=RAID-NIGHT-9');
  const parsed = parseCallRoomFromSearch('?call=raid-night-9&ref=share');
  assert.equal(parsed, 'RAID-NIGHT-9');
  assert.equal(parseCallRoomFromSearch('?tab=store'), null);
  assert.equal(parseCallRoomFromSearch('?call=   '), null);
});

test('isPolitePeer assigns opposite roles deterministically to prevent WebRTC offer glare', () => {
  assert.equal(isPolitePeer('socket-a', 'socket-b'), true);
  assert.equal(isPolitePeer('socket-b', 'socket-a'), false);
  assert.notEqual(isPolitePeer('abc123', 'xyz789'), isPolitePeer('xyz789', 'abc123'));
});

test('getMediaConstraintAttempts cascades from HD video+audio to video-only and audio-only', () => {
  const videoAttempts = getMediaConstraintAttempts(true, 'cam-1', 'mic-1');
  assert.equal(videoAttempts.length, 4);
  assert.equal(videoAttempts[0].expectsVideo, true);
  assert.equal(videoAttempts[0].expectsAudio, true);
  assert.equal(videoAttempts[2].expectsVideo, true);
  assert.equal(videoAttempts[2].expectsAudio, false);
  assert.equal(videoAttempts[3].expectsVideo, false);
  assert.equal(videoAttempts[3].expectsAudio, true);

  const voiceAttempts = getMediaConstraintAttempts(false);
  assert.equal(voiceAttempts.length, 2);
  assert.equal(voiceAttempts.every((a) => !a.expectsVideo && a.expectsAudio), true);
});

test('formatMediaError returns specific actionable guidance per DOMException name', () => {
  assert.match(formatMediaError({ name: 'NotAllowedError' }), /permission was blocked/i);
  assert.match(formatMediaError({ name: 'NotFoundError' }), /No camera or microphone/i);
  assert.match(formatMediaError({ name: 'NotReadableError' }), /already in use/i);
  assert.match(formatMediaError({ name: 'SecurityError' }), /HTTPS or localhost/i);
  assert.match(formatMediaError(new Error('unknown')), /listen\/view mode/i);
});

test('formatScreenShareError classifies iframe permissions-policy blocks vs user cancel and OS errors', () => {
  const iframePolicy = formatScreenShareError(
    { name: 'NotAllowedError', message: 'Access to the feature "display-capture" is disallowed by permissions policy.' },
    true,
  );
  assert.equal(iframePolicy.blockedByIframe, true);
  assert.match(iframePolicy.message, /full browser tab/i);

  const userCancel = formatScreenShareError(
    { name: 'NotAllowedError', message: 'Permission denied by user' },
    false,
  );
  assert.equal(userCancel.blockedByIframe, false);
  assert.match(userCancel.message, /cancelled/i);

  const osBlocked = formatScreenShareError({ name: 'NotReadableError' }, false);
  assert.equal(osBlocked.blockedByIframe, false);
  assert.match(osBlocked.message, /Screen Recording/i);
});

test('IceCandidateQueue buffers candidates per peer and drains them in FIFO order', () => {
  const q = new IceCandidateQueue<{ candidate: string }>();
  q.enqueue('peer-1', { candidate: 'cand-1' });
  q.enqueue('peer-1', { candidate: 'cand-2' });
  q.enqueue('peer-2', { candidate: 'cand-a' });

  assert.equal(q.size('peer-1'), 2);
  assert.equal(q.size('peer-2'), 1);

  assert.deepEqual(q.drain('peer-1'), [{ candidate: 'cand-1' }, { candidate: 'cand-2' }]);
  assert.equal(q.size('peer-1'), 0);
  assert.equal(q.size('peer-2'), 1);

  q.clearAll();
  assert.equal(q.size('peer-2'), 0);
});
