export const DEFAULT_CALL_ROOM_CODE = 'MTP-SQUAD-01';

/**
 * Normalizes user-provided or URL-provided room codes into a safe, uppercase room identifier.
 */
export function normalizeRoomCode(input: string | null | undefined, fallback = DEFAULT_CALL_ROOM_CODE): string {
  const cleaned = String(input ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
  return cleaned || fallback;
}

/**
 * Builds a shareable URL that opens MTP Games directly into the WebRTC Video Call Studio
 * with the specified room code pre-filled.
 */
export function buildCallInviteUrl(origin: string, roomCode: string): string {
  const normalized = normalizeRoomCode(roomCode);
  const safeOrigin = String(origin || '').replace(/\/+$/, '');
  return `${safeOrigin}/?call=${encodeURIComponent(normalized)}`;
}

/**
 * Extracts a normalized room code from a URL search string (e.g. "?call=MTP-SQUAD-01").
 */
export function parseCallRoomFromSearch(search: string): string | null {
  try {
    const params = new URLSearchParams(search);
    const raw = params.get('call');
    if (!raw || !raw.trim()) return null;
    const cleaned = raw
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 32);
    return cleaned || null;
  } catch {
    return null;
  }
}

/**
 * Deterministic tie-breaker for WebRTC Perfect Negotiation so simultaneous offers
 * between two peers never collide permanently (glare-free signaling).
 */
export function isPolitePeer(localSocketId: string, remoteSocketId: string): boolean {
  return localSocketId.localeCompare(remoteSocketId) < 0;
}

export interface MediaConstraintAttempt {
  label: string;
  constraints: MediaStreamConstraints;
  expectsVideo: boolean;
  expectsAudio: boolean;
}

/**
 * Builds an ordered list of getUserMedia constraint fallbacks so a missing camera
 * or missing microphone never blocks the working device from streaming.
 */
export function getMediaConstraintAttempts(
  wantVideo: boolean,
  preferredVideoDeviceId?: string,
  preferredAudioDeviceId?: string,
): MediaConstraintAttempt[] {
  const videoConstraint: MediaTrackConstraints = {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    ...(preferredVideoDeviceId ? { deviceId: { ideal: preferredVideoDeviceId } } : {}),
  };
  const audioConstraint: MediaTrackConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    ...(preferredAudioDeviceId ? { deviceId: { ideal: preferredAudioDeviceId } } : {}),
  };

  if (wantVideo) {
    return [
      {
        label: 'HD video + audio',
        constraints: { video: videoConstraint, audio: audioConstraint },
        expectsVideo: true,
        expectsAudio: true,
      },
      {
        label: 'Standard video + audio',
        constraints: { video: true, audio: true },
        expectsVideo: true,
        expectsAudio: true,
      },
      {
        label: 'Video only (no microphone detected)',
        constraints: { video: true, audio: false },
        expectsVideo: true,
        expectsAudio: false,
      },
      {
        label: 'Audio only (no camera detected)',
        constraints: { video: false, audio: true },
        expectsVideo: false,
        expectsAudio: true,
      },
    ];
  }

  return [
    {
      label: 'Voice audio',
      constraints: { video: false, audio: audioConstraint },
      expectsVideo: false,
      expectsAudio: true,
    },
    {
      label: 'Basic microphone audio',
      constraints: { video: false, audio: true },
      expectsVideo: false,
      expectsAudio: true,
    },
  ];
}

/**
 * Translates browser MediaDevices errors into clear, actionable guidance for the user.
 */
export function formatMediaError(err: unknown): string {
  const errorName =
    err && typeof err === 'object' && 'name' in err ? String((err as { name: unknown }).name) : '';

  switch (errorName) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'Camera/microphone permission was blocked by your browser. Click the camera icon in your browser address bar to allow access, then click Retry Camera/Mic.';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'No camera or microphone was detected on this device. You can still view and hear other participants in this room.';
    case 'NotReadableError':
    case 'TrackStartError':
      return 'Your camera or microphone is already in use by another app or tab. Close the other app and click Retry Camera/Mic.';
    case 'OverconstrainedError':
      return 'Your camera did not support the requested resolution. Click Retry Camera/Mic to reconnect with standard video.';
    case 'SecurityError':
      return 'Camera and microphone access requires a secure HTTPS or localhost connection.';
    default:
      return 'Could not access your camera or microphone, so you joined in listen/view mode. Click Retry Camera/Mic once permissions are enabled.';
  }
}

export interface ScreenShareErrorResult {
  blockedByIframe: boolean;
  message: string;
}

/**
 * Classifies getDisplayMedia failures so embedded iframe permissions-policy blocks
 * show a direct standalone-tab recovery path instead of a generic error.
 */
export function formatScreenShareError(
  err: unknown,
  isEmbeddedIframe: boolean,
): ScreenShareErrorResult {
  const errorName =
    err && typeof err === 'object' && 'name' in err ? String((err as { name: unknown }).name) : '';
  const errorMsg =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message: unknown }).message)
      : '';
  const lowerMsg = errorMsg.toLowerCase();

  const isPolicyBlock =
    lowerMsg.includes('permissions policy') ||
    lowerMsg.includes('disallowed') ||
    lowerMsg.includes('feature policy') ||
    (errorName === 'NotAllowedError' && isEmbeddedIframe && !lowerMsg.includes('by user'));

  if (isPolicyBlock) {
    return {
      blockedByIframe: true,
      message:
        'Screen sharing is restricted inside this embedded preview frame by browser security policy. Open this call in a full browser tab to share your screen.',
    };
  }

  if (errorName === 'NotReadableError' || errorName === 'InvalidStateError') {
    return {
      blockedByIframe: false,
      message:
        'Your operating system blocked screen capture. Enable Screen Recording permission for your browser in System Settings and try again.',
    };
  }

  if (errorName === 'AbortError' || errorName === 'NotAllowedError') {
    return {
      blockedByIframe: false,
      message:
        'Screen sharing was cancelled. Click Share Screen again and choose a screen, window, or browser tab.',
    };
  }

  if (errorName === 'NotFoundError') {
    return {
      blockedByIframe: false,
      message: 'No shareable screen or window source was available on this device.',
    };
  }

  return {
    blockedByIframe: isEmbeddedIframe,
    message: isEmbeddedIframe
      ? 'Screen sharing could not start inside the embedded preview. Open this call in a full browser tab to share your screen.'
      : 'Screen sharing could not start. Make sure your browser supports desktop screen capture and try again.',
  };
}

/**
 * Buffers remote ICE candidates that arrive before setRemoteDescription completes
 * so WebRTC peer connectivity never drops early candidates.
 */
export class IceCandidateQueue<T = RTCIceCandidateInit> {
  private readonly queues = new Map<string, T[]>();

  enqueue(peerId: string, candidate: T): void {
    const existing = this.queues.get(peerId);
    if (existing) {
      existing.push(candidate);
    } else {
      this.queues.set(peerId, [candidate]);
    }
  }

  drain(peerId: string): T[] {
    const items = this.queues.get(peerId) ?? [];
    this.queues.delete(peerId);
    return items;
  }

  size(peerId: string): number {
    return this.queues.get(peerId)?.length ?? 0;
  }

  clear(peerId: string): void {
    this.queues.delete(peerId);
  }

  clearAll(): void {
    this.queues.clear();
  }
}
