import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  Download,
  ExternalLink,
  Gamepad2,
  Maximize2,
  Mic,
  MicOff,
  MonitorUp,
  Phone,
  PhoneOff,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Smile,
  Store,
  UserPlus,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ResilientImage } from './BrandMark';
import { ChatStickerArt } from './ChatStickerArt';
import { GameTrailerPlayer } from './GameTrailerPlayer';
import { AnimeGamePlayerModal } from './AnimeGamePlayerModal';
import { Splice3DGameModal } from './Splice3DGameModal';
import { InviteFriendsModal } from './InviteFriendsModal';
import { apiFetch } from '../lib/firebase';
import {
  ANIME_GAME_SLUG,
  SPLICE_3D_SLUG,
  isPlayableBrowserGame,
} from '../utils/animeGameEngine';
import { getPackageFileExt, isValidBrowserGameUrl, isValidDownloadPackageUrl } from '../utils/browserGameZip';
import { validateSafeUrl } from '../utils/catalogueLogic';
import { EMOJI_GROUPS, isJumboEmojiMessage } from '../utils/chatRichMedia';
import {
  DEFAULT_COPLAY_ROOM_CODE,
  buildCoplayInviteUrl,
  filterCoplayStoreGames,
  isInlinePlayableStoreGame,
  sanitizeCoplayRoomCode,
  type FriendRosterInput,
  type IncomingCoplayInvite,
  type InvitablePlayer,
  type OnlinePresencePeer,
} from '../utils/coplayRoom';
import {
  IceCandidateQueue,
  formatMediaError,
  formatScreenShareError,
  getMediaConstraintAttempts,
  isPolitePeer,
} from '../utils/webrtcHelpers';
import type { GameItem, UserProfile } from '../types/mtp';

interface CoplayWorkspaceViewProps {
  games: GameItem[];
  user: UserProfile | null;
  initialRoomCode?: string | null;
  initialGameSlug?: string | null;
  launchNonce?: number;
  pendingInviteTarget?: {
    userId?: number | null;
    socketId?: string | null;
    displayName: string;
  } | null;
  onClearPendingInvite?: () => void;
  onIncomingCoplayInvite?: (invite: IncomingCoplayInvite) => void;
  onRegisterInviteResponder?: (
    responder: ((payload: {
      toSocketId: string;
      inviteId?: string;
      roomCode: string;
      status: 'accepted' | 'declined';
    }) => void) | null,
  ) => void;
  onSelectGameDetail: (game: GameItem) => void;
  onNotify: (msg: string) => void;
}

type PeerConnStatus = 'connecting' | 'connected' | 'reconnecting' | 'failed';

interface RemotePeerTile {
  socketId: string;
  displayName: string;
  avatarColor: string;
  micEnabled: boolean;
  camEnabled: boolean;
  screenSharing: boolean;
  connectionState: PeerConnStatus;
  stream?: MediaStream;
  streamVersion: number;
}

interface RoomChatEntry {
  id: string;
  senderSocketId?: string;
  senderName: string;
  text: string;
  messageType?: string;
  mediaUrl?: string;
  mediaMime?: string;
  stickerId?: string;
  createdAt?: string;
}

export function CoplayWorkspaceView({
  games,
  user,
  initialRoomCode,
  initialGameSlug,
  launchNonce = 0,
  pendingInviteTarget = null,
  onClearPendingInvite,
  onIncomingCoplayInvite,
  onRegisterInviteResponder,
  onSelectGameDetail,
  onNotify,
}: CoplayWorkspaceViewProps) {
  const [roomCode, setRoomCode] = useState(() =>
    sanitizeCoplayRoomCode(initialRoomCode, DEFAULT_COPLAY_ROOM_CODE),
  );
  const [roomDraft, setRoomDraft] = useState(() =>
    sanitizeCoplayRoomCode(initialRoomCode, DEFAULT_COPLAY_ROOM_CODE),
  );
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [friends, setFriends] = useState<FriendRosterInput[]>([]);
  const [onlinePresence, setOnlinePresence] = useState<OnlinePresencePeer[]>([]);
  const [invitedKeys, setInvitedKeys] = useState<string[]>([]);

  // Store browser game state
  const [selectedSlug, setSelectedSlug] = useState<string>(() => {
    if (initialGameSlug && games.some((g) => g.slug === initialGameSlug)) {
      return initialGameSlug;
    }
    return '';
  });
  const [pickingGame, setPickingGame] = useState<boolean>(() => !initialGameSlug);
  const [storeFilterQuery, setStoreFilterQuery] = useState('');
  const [onlyPlayableFilter, setOnlyPlayableFilter] = useState(true);
  const [iframeReloadNonce, setIframeReloadNonce] = useState(0);
  const [lastSyncedBy, setLastSyncedBy] = useState<string | null>(null);

  // Real-time Socket & WebRTC Call state
  const [socketConnected, setSocketConnected] = useState(false);
  const [selfSocketId, setSelfSocketId] = useState('');
  const [inCall, setInCall] = useState(true);
  const [micEnabled, setMicEnabled] = useState(false);
  const [camEnabled, setCamEnabled] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [hasLocalVideo, setHasLocalVideo] = useState(false);
  const [hasLocalAudio, setHasLocalAudio] = useState(false);
  const [localStreamVersion, setLocalStreamVersion] = useState(0);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [remotePeers, setRemotePeers] = useState<RemotePeerTile[]>([]);
  const [focusedPeerIdx, setFocusedPeerIdx] = useState(0);
  const [remoteVideoHidden, setRemoteVideoHidden] = useState(false);
  const [remoteAudioMuted, setRemoteAudioMuted] = useState(false);
  const [needsRemoteAudioUnlock, setNeedsRemoteAudioUnlock] = useState(false);
  const [remoteHasFrame, setRemoteHasFrame] = useState(false);

  // Message Communication state
  const [chatMessages, setChatMessages] = useState<RoomChatEntry[]>([]);
  const [chatDraft, setChatDraft] = useState('');
  const [emojiMenuOpen, setEmojiMenuOpen] = useState(false);

  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const iceQueueRef = useRef<IceCandidateQueue<RTCIceCandidateInit>>(new IceCandidateQueue());
  const makingOfferRef = useRef<Map<string, boolean>>(new Map());
  const iceServersRef = useRef<RTCIceServer[]>([
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ]);

  const displayName = user?.displayName || 'Player';
  const avatarColor = user?.avatarColor || '#0071e3';
  const roomCodeRef = useRef(roomCode);
  const inCallRef = useRef(inCall);
  const displayNameRef = useRef(displayName);
  const avatarColorRef = useRef(avatarColor);
  const micEnabledRef = useRef(micEnabled);
  const camEnabledRef = useRef(camEnabled);
  const screenSharingRef = useRef(screenSharing);

  roomCodeRef.current = roomCode;
  inCallRef.current = inCall;
  displayNameRef.current = displayName;
  avatarColorRef.current = avatarColor;
  micEnabledRef.current = micEnabled;
  camEnabledRef.current = camEnabled;
  screenSharingRef.current = screenSharing;

  const onIncomingCoplayInviteRef = useRef(onIncomingCoplayInvite);
  onIncomingCoplayInviteRef.current = onIncomingCoplayInvite;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  const lastHandledLaunchNonceRef = useRef(launchNonce);

  // Resolve initial game slug if games finished loading after mount
  useEffect(() => {
    if (!initialGameSlug || selectedSlug || games.length === 0) return;
    const matched = games.find((g) => g.slug === initialGameSlug);
    if (matched) {
      setSelectedSlug(matched.slug);
      setPickingGame(false);
    }
  }, [initialGameSlug, selectedSlug, games]);

  const joinRoomByCode = useCallback((rawCode: string, notifySwitch = false) => {
    const nextRoom = sanitizeCoplayRoomCode(rawCode, DEFAULT_COPLAY_ROOM_CODE);
    setRoomDraft(nextRoom);
    if (nextRoom === roomCodeRef.current) return false;

    peerConnectionsRef.current.forEach((pc) => pc.close());
    peerConnectionsRef.current.clear();
    remoteStreamsRef.current.clear();
    iceQueueRef.current.clearAll();
    makingOfferRef.current.clear();
    setRemotePeers([]);
    setChatMessages([]);
    setInvitedKeys([]);
    setRoomCode(nextRoom);
    roomCodeRef.current = nextRoom;

    if (inCallRef.current && socketRef.current?.connected) {
      socketRef.current.emit('call:join', {
        roomCode: nextRoom,
        callType: 'group-video',
        displayName: displayNameRef.current,
        avatarColor: avatarColorRef.current,
        micEnabled: micEnabledRef.current,
        camEnabled: camEnabledRef.current,
      });
    }
    if (notifySwitch) {
      onNotifyRef.current(`Joined room ${nextRoom}.`);
    }
    return true;
  }, []);

  // Respond when App switches room or launches a game while CoplayWorkspaceView is already mounted
  useEffect(() => {
    if (!launchNonce || launchNonce === lastHandledLaunchNonceRef.current) return;
    if (initialGameSlug && games.length === 0) return;
    lastHandledLaunchNonceRef.current = launchNonce;

    if (initialRoomCode) {
      joinRoomByCode(initialRoomCode, false);
    }
    if (initialGameSlug) {
      const matched = games.find((g) => g.slug === initialGameSlug);
      if (matched) {
        setSelectedSlug(matched.slug);
        setPickingGame(false);
        setIframeReloadNonce((n) => n + 1);
      }
    }
  }, [launchNonce, initialRoomCode, initialGameSlug, games, joinRoomByCode]);

  const loadFriendsOverview = useCallback(async () => {
    try {
      const res = await apiFetch('/api/social/overview');
      const data = await res.json();
      if (Array.isArray(data.friends)) {
        setFriends(data.friends);
      }
    } catch {
      // non-fatal
    }
  }, []);

  useEffect(() => {
    loadFriendsOverview();
  }, [user?.id, loadFriendsOverview]);

  const activeGame = useMemo(
    () => games.find((g) => g.slug === selectedSlug) ?? null,
    [games, selectedSlug],
  );

  const filteredStoreGames = useMemo(
    () => filterCoplayStoreGames(games, storeFilterQuery, onlyPlayableFilter),
    [games, storeFilterQuery, onlyPlayableFilter],
  );

  const playableCount = useMemo(
    () => games.filter((g) => isInlinePlayableStoreGame(g)).length,
    [games],
  );

  const focusedRemotePeer =
    remotePeers[Math.min(focusedPeerIdx, Math.max(0, remotePeers.length - 1))] ?? null;

  useEffect(() => {
    chatScrollRef.current?.scrollTo({
      top: chatScrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [chatMessages.length]);

  useEffect(() => {
    fetch('/api/comms/ice-servers')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.iceServers) && d.iceServers.length > 0) {
          iceServersRef.current = d.iceServers;
        }
      })
      .catch(() => {});
  }, []);

  // Keep local <video> attached
  useEffect(() => {
    const el = localVideoRef.current;
    if (!el) return;
    const stream =
      screenSharing && screenStreamRef.current ? screenStreamRef.current : localStreamRef.current;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    if (stream) {
      el.muted = true;
      el.play().catch(() => {});
    }
  }, [localStreamVersion, camEnabled, screenSharing, inCall]);

  // Keep focused remote peer <video> attached
  useEffect(() => {
    const el = remoteVideoRef.current;
    const peerStream = focusedRemotePeer?.stream;
    if (!el || !peerStream || remoteVideoHidden) {
      setRemoteHasFrame(false);
      return;
    }
    if (el.srcObject !== peerStream) {
      setRemoteHasFrame(false);
      el.srcObject = peerStream;
    }
    el.muted = remoteAudioMuted;
    if (el.videoWidth > 0 && el.readyState >= 2) {
      setRemoteHasFrame(true);
    }
    const p = el.play();
    if (p && typeof p.then === 'function') {
      p.then(() => setNeedsRemoteAudioUnlock(false)).catch(() => {
        setNeedsRemoteAudioUnlock(true);
      });
    }
  }, [
    focusedRemotePeer?.stream,
    focusedRemotePeer?.streamVersion,
    focusedRemotePeer?.camEnabled,
    focusedRemotePeer?.screenSharing,
    remoteAudioMuted,
    remoteVideoHidden,
  ]);

  const flushQueuedIce = useCallback(async (peerId: string, pc: RTCPeerConnection) => {
    const queued = iceQueueRef.current.drain(peerId);
    for (const cand of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // ignore stale ICE candidate
      }
    }
  }, []);

  const sendOfferToPeer = useCallback(async (remoteSocketId: string, pc: RTCPeerConnection) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    if (makingOfferRef.current.get(remoteSocketId)) return;

    makingOfferRef.current.set(remoteSocketId, true);
    try {
      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      });
      if (pc.signalingState !== 'stable') return;
      await pc.setLocalDescription(offer);
      socket.emit('call:offer', {
        toSocketId: remoteSocketId,
        sdp: pc.localDescription,
        fromName: displayNameRef.current,
        fromAvatarColor: avatarColorRef.current,
        micEnabled: micEnabledRef.current,
        camEnabled: camEnabledRef.current,
        screenSharing: screenSharingRef.current,
        roomCode: roomCodeRef.current,
      });
    } catch {
      // non-fatal signaling retry on renegotiation
    } finally {
      makingOfferRef.current.set(remoteSocketId, false);
    }
  }, []);

  const syncLocalTracksToPeers = useCallback(
    async (renegotiate = true) => {
      const audioTrack = localStreamRef.current?.getAudioTracks()[0] ?? null;
      const videoTrack =
        (screenSharingRef.current ? screenStreamRef.current?.getVideoTracks()[0] : null) ??
        localStreamRef.current?.getVideoTracks()[0] ??
        null;
      const activeVideoStream =
        screenSharingRef.current && screenStreamRef.current
          ? screenStreamRef.current
          : localStreamRef.current;

      for (const [peerId, pc] of peerConnectionsRef.current.entries()) {
        if (pc.connectionState === 'closed') continue;
        let needsNegotiation = false;

        const audioTransceiver = pc
          .getTransceivers()
          .find((t) => t.receiver.track?.kind === 'audio' || t.sender.track?.kind === 'audio');
        if (audioTrack && localStreamRef.current) {
          if (audioTransceiver) {
            await audioTransceiver.sender.replaceTrack(audioTrack);
            if (audioTransceiver.direction === 'recvonly') {
              audioTransceiver.direction = 'sendrecv';
              needsNegotiation = true;
            }
          } else {
            pc.addTrack(audioTrack, localStreamRef.current);
            needsNegotiation = true;
          }
        }

        const videoTransceiver = pc
          .getTransceivers()
          .find((t) => t.receiver.track?.kind === 'video' || t.sender.track?.kind === 'video');
        if (videoTrack && activeVideoStream) {
          if (videoTransceiver) {
            await videoTransceiver.sender.replaceTrack(videoTrack);
            if (
              videoTransceiver.direction === 'recvonly' ||
              videoTransceiver.currentDirection === 'recvonly'
            ) {
              videoTransceiver.direction = 'sendrecv';
              needsNegotiation = true;
            }
          } else {
            pc.addTrack(videoTrack, activeVideoStream);
            needsNegotiation = true;
          }
        } else if (videoTransceiver && !videoTrack) {
          await videoTransceiver.sender.replaceTrack(null);
        }

        if (renegotiate && needsNegotiation && pc.signalingState === 'stable') {
          await sendOfferToPeer(peerId, pc);
        }
      }
    },
    [sendOfferToPeer],
  );

  const acquireLocalMedia = useCallback(
    async (
      wantVideo: boolean,
    ): Promise<{ stream: MediaStream | null; gotVideo: boolean; gotAudio: boolean; notice: string | null }> => {
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;

      if (!navigator.mediaDevices?.getUserMedia) {
        setHasLocalVideo(false);
        setHasLocalAudio(false);
        setLocalStreamVersion((v) => v + 1);
        return {
          stream: null,
          gotVideo: false,
          gotAudio: false,
          notice: null,
        };
      }

      const attempts = getMediaConstraintAttempts(wantVideo);
      let lastError: unknown = null;

      for (const attempt of attempts) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia(attempt.constraints);
          const gotVideo = stream.getVideoTracks().length > 0;
          const gotAudio = stream.getAudioTracks().length > 0;
          localStreamRef.current = stream;
          setHasLocalVideo(gotVideo);
          setHasLocalAudio(gotAudio);
          setLocalStreamVersion((v) => v + 1);
          return { stream, gotVideo, gotAudio, notice: null };
        } catch (err) {
          lastError = err;
          const errName =
            err && typeof err === 'object' && 'name' in err ? String((err as { name: unknown }).name) : '';
          if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError' || errName === 'SecurityError') {
            break;
          }
        }
      }

      setHasLocalVideo(false);
      setHasLocalAudio(false);
      setLocalStreamVersion((v) => v + 1);
      return {
        stream: null,
        gotVideo: false,
        gotAudio: false,
        notice: lastError ? formatMediaError(lastError) : null,
      };
    },
    [],
  );

  const emitMediaState = useCallback((nextMic: boolean, nextCam: boolean, nextScreen: boolean) => {
    socketRef.current?.emit('call:media-state', {
      roomCode: roomCodeRef.current,
      micEnabled: nextMic,
      camEnabled: nextCam,
      screenSharing: nextScreen,
    });
  }, []);

  // Connect Socket.IO & join Co-Play WebRTC Room + Game Sync
  useEffect(() => {
    const socket = io({
      path: '/socket.io',
      transports: ['polling', 'websocket'],
      reconnection: true,
      reconnectionAttempts: 12,
      reconnectionDelay: 1000,
    });
    socketRef.current = socket;

    const mapConnState = (pc: RTCPeerConnection): PeerConnStatus => {
      if (
        pc.connectionState === 'connected' ||
        pc.iceConnectionState === 'connected' ||
        pc.iceConnectionState === 'completed'
      ) {
        return 'connected';
      }
      if (pc.connectionState === 'failed' || pc.iceConnectionState === 'failed') return 'failed';
      if (pc.connectionState === 'disconnected' || pc.iceConnectionState === 'disconnected') {
        return 'reconnecting';
      }
      return 'connecting';
    };

    const createPeerConnection = (remoteSocketId: string, peerMeta?: Partial<RemotePeerTile>) => {
      const existing = peerConnectionsRef.current.get(remoteSocketId);
      if (existing && existing.connectionState !== 'closed') {
        if (peerMeta) {
          setRemotePeers((prev) =>
            prev.map((p) =>
              p.socketId === remoteSocketId
                ? {
                    ...p,
                    displayName: peerMeta.displayName || p.displayName,
                    avatarColor: peerMeta.avatarColor || p.avatarColor,
                    micEnabled: peerMeta.micEnabled ?? p.micEnabled,
                    camEnabled: peerMeta.camEnabled ?? p.camEnabled,
                    screenSharing: peerMeta.screenSharing ?? p.screenSharing,
                  }
                : p,
            ),
          );
        }
        return existing;
      }

      const pc = new RTCPeerConnection({
        iceServers: iceServersRef.current,
        iceCandidatePoolSize: 6,
      });
      peerConnectionsRef.current.set(remoteSocketId, pc);

      const audioTrack = localStreamRef.current?.getAudioTracks()[0] ?? null;
      const videoTrack =
        (screenSharingRef.current ? screenStreamRef.current?.getVideoTracks()[0] : null) ??
        localStreamRef.current?.getVideoTracks()[0] ??
        null;
      const activeVideoStream =
        screenSharingRef.current && screenStreamRef.current
          ? screenStreamRef.current
          : localStreamRef.current;

      if (audioTrack && localStreamRef.current) {
        pc.addTrack(audioTrack, localStreamRef.current);
      } else {
        pc.addTransceiver('audio', { direction: 'recvonly' });
      }

      if (videoTrack && activeVideoStream) {
        pc.addTrack(videoTrack, activeVideoStream);
      } else {
        pc.addTransceiver('video', { direction: 'recvonly' });
      }

      pc.onicecandidate = (evt) => {
        if (evt.candidate) {
          socket.emit('call:ice-candidate', {
            toSocketId: remoteSocketId,
            candidate: evt.candidate.toJSON ? evt.candidate.toJSON() : evt.candidate,
          });
        }
      };

      const updateStatus = () => {
        const nextStatus = mapConnState(pc);
        setRemotePeers((prev) =>
          prev.map((p) =>
            p.socketId === remoteSocketId ? { ...p, connectionState: nextStatus } : p,
          ),
        );
        if (nextStatus === 'failed' && typeof pc.restartIce === 'function') {
          try {
            pc.restartIce();
          } catch {
            // ignore
          }
        }
      };

      pc.onconnectionstatechange = updateStatus;
      pc.oniceconnectionstatechange = updateStatus;

      pc.ontrack = (evt) => {
        let tracks: MediaStreamTrack[] = [];
        const existingStream = remoteStreamsRef.current.get(remoteSocketId);
        if (existingStream) {
          tracks = existingStream
            .getTracks()
            .filter((t) => t.id !== evt.track.id && t.readyState !== 'ended');
        }
        if (evt.streams && evt.streams[0]) {
          for (const st of evt.streams[0].getTracks()) {
            if (!tracks.some((t) => t.id === st.id) && st.readyState !== 'ended') {
              tracks.push(st);
            }
          }
        }
        if (!tracks.some((t) => t.id === evt.track.id)) {
          tracks.push(evt.track);
        }
        const updatedStream = new MediaStream(tracks);
        remoteStreamsRef.current.set(remoteSocketId, updatedStream);

        const bump = () => {
          setRemotePeers((prev) =>
            prev.map((p) =>
              p.socketId === remoteSocketId
                ? {
                    ...p,
                    stream: updatedStream,
                    streamVersion: p.streamVersion + 1,
                    connectionState: mapConnState(pc),
                  }
                : p,
            ),
          );
        };
        evt.track.onunmute = bump;
        bump();
      };

      setRemotePeers((prev) => {
        if (prev.some((p) => p.socketId === remoteSocketId)) return prev;
        return [
          ...prev,
          {
            socketId: remoteSocketId,
            displayName: peerMeta?.displayName || 'Friend',
            avatarColor: peerMeta?.avatarColor || '#0EA5E9',
            micEnabled: peerMeta?.micEnabled ?? true,
            camEnabled: peerMeta?.camEnabled ?? false,
            screenSharing: peerMeta?.screenSharing ?? false,
            connectionState: 'connecting',
            streamVersion: 0,
          },
        ];
      });

      return pc;
    };

    const joinCallRoom = () => {
      socket.emit('call:join', {
        roomCode: roomCodeRef.current,
        callType: 'group-video',
        displayName: displayNameRef.current,
        avatarColor: avatarColorRef.current,
        micEnabled: micEnabledRef.current,
        camEnabled: camEnabledRef.current,
      });
    };

    socket.on('connect', () => {
      setSocketConnected(true);
      setSelfSocketId(socket.id || '');
      socket.emit('presence:identify', {
        userId: user?.id ?? null,
        displayName: displayNameRef.current,
        avatarColor: avatarColorRef.current,
        status: 'in-game',
      });
      if (inCallRef.current) {
        joinCallRoom();
      }
    });

    socket.on('presence:list', (list: OnlinePresencePeer[]) => {
      if (Array.isArray(list)) {
        setOnlinePresence(list);
      }
    });

    socket.on('coplay:invite', (invite: IncomingCoplayInvite) => {
      onIncomingCoplayInviteRef.current?.(invite);
    });

    socket.on(
      'coplay:invite-response',
      (payload: { fromName: string; status: 'accepted' | 'declined'; roomCode: string }) => {
        onNotifyRef.current(
          payload.status === 'accepted'
            ? `${payload.fromName} accepted your invite to room ${payload.roomCode}!`
            : `${payload.fromName} declined your Co-Play invite.`,
        );
      },
    );

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on('call:peers', async ({ peers }: { peers: RemotePeerTile[] }) => {
      for (const peer of peers) {
        if (peer.socketId === socket.id) continue;
        const pc = createPeerConnection(peer.socketId, peer);
        await sendOfferToPeer(peer.socketId, pc);
      }
    });

    socket.on('call:peer-joined', ({ peer }: { peer: RemotePeerTile }) => {
      if (peer.socketId === socket.id) return;
      createPeerConnection(peer.socketId, peer);
    });

    socket.on(
      'call:offer',
      async ({
        fromSocketId,
        fromName,
        fromAvatarColor,
        micEnabled: remoteMic,
        camEnabled: remoteCam,
        screenSharing: remoteScreen,
        sdp,
      }: {
        fromSocketId: string;
        fromName: string;
        fromAvatarColor?: string;
        micEnabled?: boolean;
        camEnabled?: boolean;
        screenSharing?: boolean;
        sdp: RTCSessionDescriptionInit;
      }) => {
        try {
          const pc = createPeerConnection(fromSocketId, {
            displayName: fromName,
            avatarColor: fromAvatarColor,
            micEnabled: remoteMic,
            camEnabled: remoteCam,
            screenSharing: remoteScreen,
          });
          const collision =
            makingOfferRef.current.get(fromSocketId) === true || pc.signalingState !== 'stable';
          if (collision) {
            if (!isPolitePeer(socket.id || '', fromSocketId)) return;
            await pc.setLocalDescription({ type: 'rollback' });
          }
          await pc.setRemoteDescription(new RTCSessionDescription(sdp));
          await flushQueuedIce(fromSocketId, pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit('call:answer', { toSocketId: fromSocketId, sdp: pc.localDescription });
        } catch {
          // ignore transient collision
        }
      },
    );

    socket.on(
      'call:answer',
      async ({ fromSocketId, sdp }: { fromSocketId: string; sdp: RTCSessionDescriptionInit }) => {
        const pc = peerConnectionsRef.current.get(fromSocketId);
        if (!pc) return;
        try {
          if (pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(sdp));
            await flushQueuedIce(fromSocketId, pc);
          }
        } catch {
          // ignore
        }
      },
    );

    socket.on(
      'call:ice-candidate',
      async ({ fromSocketId, candidate }: { fromSocketId: string; candidate: RTCIceCandidateInit }) => {
        if (!candidate) return;
        const pc = peerConnectionsRef.current.get(fromSocketId);
        if (pc && pc.remoteDescription && pc.remoteDescription.type) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          } catch {
            // ignore
          }
        } else {
          iceQueueRef.current.enqueue(fromSocketId, candidate);
        }
      },
    );

    socket.on('call:peer-updated', ({ peer }: { peer: Partial<RemotePeerTile> & { socketId: string } }) => {
      setRemotePeers((prev) =>
        prev.map((p) => (p.socketId === peer.socketId ? { ...p, ...peer } : p)),
      );
    });

    socket.on('call:peer-left', ({ socketId }: { socketId: string }) => {
      const pc = peerConnectionsRef.current.get(socketId);
      if (pc) {
        pc.close();
        peerConnectionsRef.current.delete(socketId);
      }
      remoteStreamsRef.current.delete(socketId);
      iceQueueRef.current.clear(socketId);
      makingOfferRef.current.delete(socketId);
      setRemotePeers((prev) => prev.filter((p) => p.socketId !== socketId));
    });

    socket.on('call:room-history', (history: RoomChatEntry[]) => {
      if (Array.isArray(history)) {
        setChatMessages(history);
      }
    });

    socket.on('call:room-chat', (msg: RoomChatEntry) => {
      setChatMessages((prev) => (prev.some((c) => c.id === msg.id) ? prev : [...prev, msg]));
    });

    socket.on(
      'coplay:game-selected',
      ({
        gameSlug,
        gameTitle,
        updatedBy,
      }: {
        roomCode: string;
        gameSlug: string;
        gameTitle?: string;
        updatedBy?: string;
      }) => {
        if (gameSlug) {
          setSelectedSlug(gameSlug);
          setPickingGame(false);
          setLastSyncedBy(
            updatedBy && updatedBy !== displayNameRef.current
              ? `${updatedBy} launched ${gameTitle || gameSlug}`
              : null,
          );
        } else {
          setSelectedSlug('');
          setPickingGame(true);
          setLastSyncedBy(null);
        }
      },
    );

    onRegisterInviteResponder?.((payload) => {
      if (!socket.connected) return;
      socket.emit('coplay:invite-response', {
        ...payload,
        fromName: displayNameRef.current,
      });
    });

    return () => {
      onRegisterInviteResponder?.(null);
      socket.emit('call:leave');
      socket.disconnect();
      peerConnectionsRef.current.forEach((pc) => pc.close());
      peerConnectionsRef.current.clear();
      remoteStreamsRef.current.clear();
      iceQueueRef.current.clearAll();
      makingOfferRef.current.clear();
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [user?.id, flushQueuedIce, sendOfferToPeer, onRegisterInviteResponder]);

  // Send queued live invite when launched from Comms friend row
  useEffect(() => {
    if (!socketConnected || !pendingInviteTarget || !socketRef.current?.connected) return;
    const target = pendingInviteTarget;
    onClearPendingInvite?.();

    const targetRoom = initialRoomCode
      ? sanitizeCoplayRoomCode(initialRoomCode, DEFAULT_COPLAY_ROOM_CODE)
      : roomCodeRef.current;

    socketRef.current.emit(
      'coplay:invite',
      {
        targetSocketId: target.socketId ?? null,
        targetUserId: target.userId ?? null,
        targetName: target.displayName,
        roomCode: targetRoom,
        gameSlug: activeGame?.slug || initialGameSlug || null,
        gameTitle: activeGame?.title || null,
        fromName: displayNameRef.current,
        fromAvatarColor: avatarColorRef.current,
      },
      (ack?: { ok: boolean; deliveredCount: number; offline: boolean }) => {
        if (target.userId) {
          const key = `user-${target.userId}`;
          setInvitedKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
        }
        if (ack && ack.deliveredCount > 0) {
          onNotifyRef.current(`Live Co-Play invite sent to ${target.displayName}!`);
        } else {
          const url = buildCoplayInviteUrl(
            typeof window !== 'undefined' ? window.location.origin : 'https://mtp.games',
            targetRoom,
            activeGame?.slug || initialGameSlug || null,
          );
          navigator.clipboard?.writeText(url).catch(() => {});
          onNotifyRef.current(
            `${target.displayName} is offline — Co-Play room link copied to clipboard.`,
          );
        }
      },
    );
  }, [
    socketConnected,
    pendingInviteTarget,
    initialRoomCode,
    initialGameSlug,
    activeGame?.slug,
    activeGame?.title,
    onClearPendingInvite,
  ]);

  // Acquire local media cleanly on room entry when media devices exist
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await acquireLocalMedia(true);
      if (cancelled) return;
      const gotCam = res.gotVideo;
      const gotMic = res.gotAudio;
      setCamEnabled(gotCam);
      setMicEnabled(gotMic);
      camEnabledRef.current = gotCam;
      micEnabledRef.current = gotMic;
      setMediaNotice(res.notice);
      await syncLocalTracksToPeers(true);
      emitMediaState(gotMic, gotCam, false);
    })();
    return () => {
      cancelled = true;
    };
  }, [acquireLocalMedia, syncLocalTracksToPeers, emitMediaState]);

  const handleSwitchRoom = (e: React.FormEvent) => {
    e.preventDefault();
    joinRoomByCode(roomDraft, true);
  };

  const handleSelectStoreGame = (game: GameItem) => {
    setSelectedSlug(game.slug);
    setPickingGame(false);
    setIframeReloadNonce((n) => n + 1);
    setLastSyncedBy(null);
    socketRef.current?.emit('coplay:select-game', {
      roomCode: roomCodeRef.current,
      gameSlug: game.slug,
      gameTitle: game.title,
      updatedBy: displayNameRef.current,
    });
  };

  const handleToggleLocalMic = async () => {
    const existing = localStreamRef.current?.getAudioTracks() ?? [];
    if (existing.length === 0) {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          onNotify('Microphone access is unavailable in this browser.');
          return;
        }
        const s = await navigator.mediaDevices.getUserMedia({ audio: true });
        const track = s.getAudioTracks()[0];
        if (track) {
          if (!localStreamRef.current) localStreamRef.current = new MediaStream([track]);
          else localStreamRef.current.addTrack(track);
          setHasLocalAudio(true);
          setMicEnabled(true);
          micEnabledRef.current = true;
          setLocalStreamVersion((v) => v + 1);
          await syncLocalTracksToPeers(true);
          emitMediaState(true, camEnabledRef.current, screenSharingRef.current);
          setMediaNotice(null);
          return;
        }
      } catch (err) {
        const msg = formatMediaError(err);
        setMediaNotice(msg);
        onNotify(msg);
        return;
      }
    }
    const next = !micEnabled;
    setMicEnabled(next);
    micEnabledRef.current = next;
    existing.forEach((t) => {
      t.enabled = next;
    });
    emitMediaState(next, camEnabledRef.current, screenSharingRef.current);
  };

  const handleToggleLocalCam = async () => {
    const existing = localStreamRef.current?.getVideoTracks() ?? [];
    if (existing.length === 0) {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          onNotify('Camera access is unavailable in this browser.');
          return;
        }
        const s = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        const track = s.getVideoTracks()[0];
        if (track) {
          if (!localStreamRef.current) localStreamRef.current = new MediaStream([track]);
          else localStreamRef.current.addTrack(track);
          setHasLocalVideo(true);
          setCamEnabled(true);
          camEnabledRef.current = true;
          setLocalStreamVersion((v) => v + 1);
          await syncLocalTracksToPeers(true);
          emitMediaState(micEnabledRef.current, true, screenSharingRef.current);
          setMediaNotice(null);
          return;
        }
      } catch (err) {
        const msg = formatMediaError(err);
        setMediaNotice(msg);
        onNotify(msg);
        return;
      }
    }
    const next = !camEnabled;
    setCamEnabled(next);
    camEnabledRef.current = next;
    existing.forEach((t) => {
      t.enabled = next;
    });
    setLocalStreamVersion((v) => v + 1);
    emitMediaState(micEnabledRef.current, next, screenSharingRef.current);
  };

  const stopScreenShare = useCallback(async () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      screenStreamRef.current = null;
    }
    setScreenSharing(false);
    screenSharingRef.current = false;
    setLocalStreamVersion((v) => v + 1);
    await syncLocalTracksToPeers(false);
    emitMediaState(micEnabledRef.current, camEnabledRef.current, false);
  }, [syncLocalTracksToPeers, emitMediaState]);

  const handleToggleScreenShare = async () => {
    if (screenSharing) {
      await stopScreenShare();
      return;
    }
    let isEmbeddedIframe = false;
    try {
      isEmbeddedIframe = window.self !== window.top;
    } catch {
      isEmbeddedIframe = true;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      onNotify('Screen sharing is supported on desktop browsers.');
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 60 } },
        audio: false,
      });
      const track = displayStream.getVideoTracks()[0];
      if (!track) {
        displayStream.getTracks().forEach((t) => t.stop());
        return;
      }
      screenStreamRef.current = displayStream;
      setScreenSharing(true);
      screenSharingRef.current = true;
      setLocalStreamVersion((v) => v + 1);
      await syncLocalTracksToPeers(true);
      emitMediaState(micEnabledRef.current, true, true);
      track.onended = () => {
        stopScreenShare();
      };
    } catch (err) {
      onNotify(formatScreenShareError(err, isEmbeddedIframe).message);
    }
  };

  const handleToggleCallMembership = async () => {
    if (inCall) {
      socketRef.current?.emit('call:leave');
      peerConnectionsRef.current.forEach((pc) => pc.close());
      peerConnectionsRef.current.clear();
      remoteStreamsRef.current.clear();
      iceQueueRef.current.clearAll();
      makingOfferRef.current.clear();
      setRemotePeers([]);
      setInCall(false);
      inCallRef.current = false;
      onNotify('Left video call audio/video channel.');
    } else {
      setInCall(true);
      inCallRef.current = true;
      socketRef.current?.emit('call:join', {
        roomCode: roomCodeRef.current,
        callType: 'group-video',
        displayName: displayNameRef.current,
        avatarColor: avatarColorRef.current,
        micEnabled: micEnabledRef.current,
        camEnabled: camEnabledRef.current,
      });
      onNotify(`Rejoined call in room ${roomCodeRef.current}.`);
    }
  };

  const inviteUrl = useMemo(
    () =>
      buildCoplayInviteUrl(
        typeof window !== 'undefined' ? window.location.origin : 'https://mtp.games',
        roomCode,
        selectedSlug || null,
      ),
    [roomCode, selectedSlug],
  );

  const handleCopyInviteUrl = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      onNotify(`Copied invite link for room ${roomCode}.`);
    } catch {
      onNotify(`Share room link: ${inviteUrl}`);
    }
  };

  const handleCopyRoomCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      onNotify(`Copied room code ${roomCode}.`);
    } catch {
      onNotify(`Share room code: ${roomCode}`);
    }
  };

  const handleSendPlayerInvite = (player: InvitablePlayer) => {
    const markInvited = () => {
      setInvitedKeys((prev) => (prev.includes(player.key) ? prev : [...prev, player.key]));
    };

    if (!socketRef.current?.connected) {
      handleCopyInviteUrl();
      markInvited();
      return;
    }

    socketRef.current.emit(
      'coplay:invite',
      {
        targetSocketId: player.socketId,
        targetUserId: player.userId,
        targetName: player.displayName,
        roomCode: roomCodeRef.current,
        gameSlug: activeGame?.slug || null,
        gameTitle: activeGame?.title || null,
        fromName: displayNameRef.current,
        fromAvatarColor: avatarColorRef.current,
      },
      (ack?: { ok: boolean; deliveredCount: number; offline: boolean }) => {
        markInvited();
        if (ack && ack.deliveredCount > 0) {
          onNotify(`Live game invite sent to ${player.displayName}!`);
        } else {
          navigator.clipboard?.writeText(inviteUrl).catch(() => {});
          onNotify(`${player.displayName} is offline — invite link copied to clipboard.`);
        }
      },
    );
  };

  const handleAddFriendFromModal = async (friendUserId: number) => {
    const res = await apiFetch(`/api/social/friends/${friendUserId}`, {
      method: 'POST',
      body: JSON.stringify({ action: 'add' }),
    });
    if (res.ok) {
      await loadFriendsOverview();
      onNotify('Friend added to your MTP list.');
    }
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatDraft.trim();
    if (!trimmed) return;
    socketRef.current?.emit('call:room-chat', {
      roomCode: roomCodeRef.current,
      senderName: displayNameRef.current,
      text: trimmed,
      messageType: isJumboEmojiMessage(trimmed) ? 'emoji' : 'text',
    });
    setChatDraft('');
    setEmojiMenuOpen(false);
  };

  const totalParticipants = remotePeers.length + (inCall ? 1 : 0);
  const remoteLiveVideoTrack = Boolean(
    focusedRemotePeer?.stream?.getVideoTracks().some((t) => t.readyState === 'live'),
  );
  const showRemoteVideoSurface = Boolean(
    !remoteVideoHidden &&
      focusedRemotePeer?.stream &&
      remoteLiveVideoTrack &&
      remoteHasFrame &&
      (focusedRemotePeer.camEnabled || focusedRemotePeer.screenSharing),
  );

  return (
    <div
      data-testid="coplay-workspace"
      data-room-code={roomCode}
      className="mx-auto max-w-[1440px] space-y-3 px-4 py-4 sm:px-6 lg:px-8"
    >
      {/* Slim Room & Invite Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/[0.08] bg-white px-4 py-2.5 dark:border-white/[0.09] dark:bg-[#111318]">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Gamepad2 className="h-4 w-4 text-[#0071e3] dark:text-[#0a84ff]" />
            <h1 className="font-display text-sm font-bold text-[#1d1d1f] sm:text-base dark:text-white">
              Play Together
            </h1>
          </div>
          <span className="font-mono-tabular text-xs text-[#6e6e73] dark:text-[#86868b]">
            Room {roomCode} · {totalParticipants} in room · {socketConnected ? 'Synced' : 'Connecting'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleSwitchRoom} className="flex items-center gap-1.5">
            <input
              type="text"
              value={roomDraft}
              onChange={(e) => setRoomDraft(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
              aria-label="Co-Play room code"
              className="font-mono-tabular h-8 w-28 rounded-lg border border-black/[0.1] bg-[#f5f5f7] px-2.5 text-xs text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.12] dark:bg-[#080a0f] dark:text-white"
            />
            <button
              type="submit"
              className="h-8 whitespace-nowrap shrink-0 rounded-lg border border-black/[0.1] bg-white px-2.5 text-xs font-semibold text-[#1d1d1f] transition-colors hover:bg-black/[0.04] dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12]"
            >
              Join
            </button>
          </form>

          <button
            type="button"
            onClick={() => setPickingGame((v) => !v)}
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-black/[0.1] bg-[#f5f5f7] px-3 text-xs font-semibold text-[#1d1d1f] transition-colors hover:bg-black/[0.06] dark:border-white/[0.12] dark:bg-white/[0.07] dark:text-white dark:hover:bg-white/[0.14]"
          >
            <Store className="h-3.5 w-3.5 text-[#0071e3] dark:text-[#0a84ff]" />
            <span>{pickingGame || !activeGame ? 'Store Catalogue' : 'Switch Game'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              loadFriendsOverview();
              setInviteModalOpen(true);
            }}
            data-testid="open-invite-friends-btn"
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#0071e3] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#0077ed]"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Invite Friends</span>
          </button>
        </div>
      </div>

      <InviteFriendsModal
        open={inviteModalOpen}
        roomCode={roomCode}
        inviteUrl={inviteUrl}
        activeGameTitle={activeGame?.title || null}
        user={user}
        selfSocketId={selfSocketId}
        friends={friends}
        onlinePresence={onlinePresence}
        invitedKeys={invitedKeys}
        onSendInvite={handleSendPlayerInvite}
        onAddFriend={handleAddFriendFromModal}
        onCopyInviteUrl={handleCopyInviteUrl}
        onCopyRoomCode={handleCopyRoomCode}
        onClose={() => setInviteModalOpen(false)}
      />

      {/* WIREFRAME SPLIT LAYOUT: LEFT (~68%) GAME PLAY + RIGHT (~32%) ANYONE / ME / CHAT */}
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
        {/* LEFT: GAME PLAY VIEWPORT */}
        <section
          ref={stageWrapRef}
          aria-label="Game Play Viewport"
          data-testid="coplay-game-stage"
          className="relative flex h-[540px] flex-col overflow-hidden rounded-2xl border border-black/[0.1] bg-[#0a0e18] text-white shadow-sm lg:col-span-8 lg:h-[690px] dark:border-white/[0.12]"
        >
          {/* Active Stage Toolbar */}
          <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0e1320]/95 px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="truncate font-display text-xs font-bold tracking-wide text-white sm:text-sm">
                {pickingGame || !activeGame ? 'GAME PLAY · Store Browser Games' : activeGame.title}
              </span>
              {lastSyncedBy && (
                <span className="hidden truncate text-[11px] text-[#66b3ff] sm:inline">
                  · {lastSyncedBy}
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {!pickingGame && activeGame && isValidBrowserGameUrl(activeGame.browserGameUrl || '') && (
                <>
                  <button
                    type="button"
                    onClick={() => setIframeReloadNonce((n) => n + 1)}
                    aria-label="Restart active browser game"
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-white/15 bg-white/[0.06] px-2.5 text-[11px] font-semibold text-zinc-100 hover:bg-white/[0.14]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span className="hidden sm:inline">Restart</span>
                  </button>
                  <a
                    href={activeGame.browserGameUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Open game in new tab"
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-white/15 bg-white/[0.06] px-2.5 text-[11px] font-semibold text-zinc-100 hover:bg-white/[0.14]"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span className="hidden sm:inline">Tab</span>
                  </a>
                </>
              )}
              {!pickingGame && activeGame && (
                <button
                  type="button"
                  onClick={() => setPickingGame(true)}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[#38bdf8]/40 bg-[#0ea5e9]/15 px-2.5 text-[11px] font-semibold text-sky-200 hover:bg-[#0ea5e9]/30"
                >
                  <Store className="h-3 w-3" />
                  <span>Browse Games</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => stageWrapRef.current?.requestFullscreen?.().catch(() => {})}
                aria-label="Fullscreen game viewport"
                className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-white/[0.06] text-zinc-100 hover:bg-white/[0.14]"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Inner Canvas / Iframe / Store Picker Surface with Wireframe Blue Corner Reticles */}
          <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#060912]">
            {/* Wireframe Blue Corner Brackets */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-2.5 z-30">
              <span className="absolute left-0 top-0 h-5 w-5 rounded-tl-md border-l-2 border-t-2 border-[#38bdf8]/75" />
              <span className="absolute right-0 top-0 h-5 w-5 rounded-tr-md border-r-2 border-t-2 border-[#38bdf8]/75" />
              <span className="absolute bottom-0 left-0 h-5 w-5 rounded-bl-md border-b-2 border-l-2 border-[#38bdf8]/75" />
              <span className="absolute bottom-0 right-0 h-5 w-5 rounded-br-md border-b-2 border-r-2 border-[#38bdf8]/75" />
            </div>

            {pickingGame || !activeGame ? (
              <div
                data-testid="coplay-store-picker"
                className="mtp-scroll-thin relative z-10 flex flex-1 flex-col gap-4 overflow-y-auto p-5 sm:p-7"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-white sm:text-xl">
                      Pick Any Store Browser Game
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Launch instant Store browser games, uploaded HTML5 .zip builds, or co-view any Store title with friends on call.
                    </p>
                  </div>

                  <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-1">
                    <button
                      type="button"
                      onClick={() => setOnlyPlayableFilter(true)}
                      className={`whitespace-nowrap rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                        onlyPlayableFilter
                          ? 'bg-[#0071e3] text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Playable in Browser ({playableCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setOnlyPlayableFilter(false)}
                      className={`whitespace-nowrap rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                        !onlyPlayableFilter
                          ? 'bg-[#0071e3] text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      All Store ({games.length})
                    </button>
                  </div>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={storeFilterQuery}
                    onChange={(e) => setStoreFilterQuery(e.target.value)}
                    placeholder="Search Store games by title, genre, or studio..."
                    aria-label="Search Store browser games"
                    className="h-10 w-full rounded-xl border border-white/15 bg-[#0e1422] pl-9 pr-4 text-xs text-white placeholder:text-slate-500 focus:border-[#38bdf8] focus:outline-none"
                  />
                </div>

                {filteredStoreGames.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 p-8 text-center">
                    <Gamepad2 className="h-8 w-8 text-slate-500" />
                    <p className="mt-2 text-sm font-semibold text-white">
                      No matching Store games found
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Try clearing your search or switch to All Store ({games.length}) to see every title.
                    </p>
                    {onlyPlayableFilter && (
                      <button
                        type="button"
                        onClick={() => setOnlyPlayableFilter(false)}
                        className="mt-4 h-9 rounded-lg bg-[#0071e3] px-4 text-xs font-semibold text-white hover:bg-[#0077ed]"
                      >
                        Show All Store Games
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
                    {filteredStoreGames.slice(0, 24).map((game) => {
                      const playable = isPlayableBrowserGame(game.slug, game.browserGameUrl);
                      const isZip = Boolean(game.browserGameUrl?.trim());
                      const isCurrent = game.slug === selectedSlug;
                      return (
                        <article
                          key={game.id}
                          className={`group flex flex-col overflow-hidden rounded-xl border transition-all ${
                            isCurrent
                              ? 'border-[#38bdf8] bg-[#101c30]'
                              : 'border-white/[0.1] bg-[#0e1422] hover:border-white/25'
                          }`}
                        >
                          <div className="relative aspect-[16/9] overflow-hidden bg-black">
                            <ResilientImage
                              src={game.coverArt}
                              fallbackSrc={game.heroBanner}
                              alt={game.title}
                              variant="card"
                              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                            />
                            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/80 to-transparent" />
                          </div>
                          <div className="flex flex-1 flex-col justify-between p-3">
                            <div>
                              <p className="truncate text-[11px] font-medium text-slate-400">
                                {game.genre} ·{' '}
                                {isZip
                                  ? 'HTML5 ZIP Game'
                                  : game.slug === SPLICE_3D_SLUG
                                    ? '3D Browser Game'
                                    : game.slug === ANIME_GAME_SLUG
                                      ? '2D Browser Game'
                                      : 'Store Title'}
                              </p>
                              <h3 className="font-display mt-0.5 line-clamp-1 text-sm font-bold text-white">
                                {game.title}
                              </h3>
                            </div>
                            <div className="mt-3 flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleSelectStoreGame(game)}
                                className={`inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                                  playable
                                    ? 'bg-[#0071e3] text-white hover:bg-[#0077ed]'
                                    : 'border border-white/15 bg-white/[0.06] text-slate-100 hover:bg-white/[0.14]'
                                }`}
                              >
                                <Play className="h-3 w-3 fill-current" />
                                <span>{playable ? 'Play Now' : 'Open in Stage'}</span>
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : activeGame.slug === SPLICE_3D_SLUG ? (
              <Splice3DGameModal
                open
                embedded
                gameTitle={activeGame.title}
                onClose={() => setPickingGame(true)}
                onSessionComplete={({ captures }) =>
                  onNotify(`SpliceDex 3D Progress: ${captures}/30 Unlocked`)
                }
              />
            ) : activeGame.slug === ANIME_GAME_SLUG ? (
              <AnimeGamePlayerModal
                open
                embedded
                gameTitle={activeGame.title}
                onClose={() => setPickingGame(true)}
                onSessionComplete={({ endingTitle }) => onNotify(`Unlocked: ${endingTitle}`)}
              />
            ) : isValidBrowserGameUrl(activeGame.browserGameUrl || '') ? (
              <iframe
                key={`${activeGame.browserGameUrl}-${iframeReloadNonce}`}
                src={activeGame.browserGameUrl}
                title={activeGame.title}
                data-testid="coplay-browser-game-iframe"
                sandbox="allow-scripts allow-pointer-lock allow-forms allow-same-origin"
                allow="fullscreen; gamepad; autoplay"
                className="relative z-10 h-full w-full flex-1 border-0 bg-black"
              />
            ) : (
              /* Store Showcase / Co-Watch Stage for non-HTML5 Store titles */
              <div className="mtp-scroll-thin relative z-10 flex flex-1 flex-col gap-4 overflow-y-auto p-5 sm:p-7">
                {activeGame.trailers && activeGame.trailers.length > 0 ? (
                  <div className="overflow-hidden rounded-xl border border-white/10 bg-black">
                    <GameTrailerPlayer
                      trailer={activeGame.trailers[0]}
                      fallbackPoster={activeGame.heroBanner || activeGame.coverArt}
                      autoPlay={false}
                    />
                  </div>
                ) : (
                  <div className="relative aspect-[16/9] max-h-[340px] w-full overflow-hidden rounded-xl border border-white/10 bg-black">
                    <ResilientImage
                      src={activeGame.heroBanner || activeGame.coverArt}
                      fallbackSrc={activeGame.coverArt}
                      alt={activeGame.title}
                      variant="hero"
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="max-w-xl space-y-1.5">
                    <p className="text-xs font-medium text-sky-300">
                      {activeGame.genre} · {activeGame.developer}
                    </p>
                    <h2 className="font-display text-xl font-bold text-white">
                      {activeGame.title}
                    </h2>
                    <p className="line-clamp-3 text-xs leading-relaxed text-slate-300">
                      {activeGame.subtitle || activeGame.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleToggleScreenShare}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0071e3] px-3.5 text-xs font-semibold text-white hover:bg-[#0077ed]"
                    >
                      <MonitorUp className="h-3.5 w-3.5" />
                      <span>{screenSharing ? 'Stop Screen Share' : 'Share Game Window'}</span>
                    </button>
                    {isValidDownloadPackageUrl(activeGame.downloadPackageUrl || '') && (
                      <a
                        href={activeGame.downloadPackageUrl}
                        download
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.08] px-3.5 text-xs font-semibold text-white hover:bg-white/[0.15]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download .{getPackageFileExt(activeGame.downloadPackageUrl || '')}</span>
                      </a>
                    )}
                    {validateSafeUrl(activeGame.officialStoreUrl) && (
                      <a
                        href={activeGame.officialStoreUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.08] px-3.5 text-xs font-semibold text-white hover:bg-white/[0.15]"
                      >
                        <span>Store Page</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectGameDetail(activeGame)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
                    >
                      <span>Details</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: ANYONE VIDEO + ME VIDEO + MESSAGE COMMUNICATION */}
        <aside className="flex flex-col gap-3 lg:col-span-4 lg:h-[690px]">
          {/* TOP PANEL: ANYONE -> VIDEO CALL COMMUNICATION */}
          <div
            data-testid="coplay-anyone-panel"
            className="flex flex-col overflow-hidden rounded-2xl border border-black/[0.08] bg-[#eef5ff] dark:border-white/[0.1] dark:bg-[#0d1422]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-black/[0.06] px-3.5 py-2 dark:border-white/[0.08]">
              <span className="font-display text-xs font-bold text-[#1d1d1f] dark:text-white">
                Anyone {focusedRemotePeer ? `· ${focusedRemotePeer.displayName}` : ''}
              </span>
              {remotePeers.length > 1 ? (
                <div className="flex items-center gap-1">
                  {remotePeers.map((p, idx) => (
                    <button
                      key={p.socketId}
                      type="button"
                      onClick={() => setFocusedPeerIdx(idx)}
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        idx === Math.min(focusedPeerIdx, remotePeers.length - 1)
                          ? 'bg-[#0071e3] text-white'
                          : 'bg-black/10 text-[#424245] dark:bg-white/10 dark:text-zinc-300'
                      }`}
                    >
                      {p.displayName.slice(0, 10)}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="font-mono-tabular text-[11px] text-[#6e6e73] dark:text-slate-400">
                  {focusedRemotePeer
                    ? focusedRemotePeer.connectionState === 'connected'
                      ? 'Live'
                      : 'Connecting'
                    : 'Waiting'}
                </span>
              )}
            </div>

            <div className="relative flex h-[156px] items-center justify-center overflow-hidden bg-[#dce9fb] dark:bg-[#090f1c]">
              {focusedRemotePeer?.stream && !remoteVideoHidden && (
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  muted={remoteAudioMuted}
                  onLoadedData={() => setRemoteHasFrame(true)}
                  onPlaying={() => {
                    if ((remoteVideoRef.current?.videoWidth ?? 0) > 0) setRemoteHasFrame(true);
                  }}
                  className={`absolute inset-0 h-full w-full ${
                    focusedRemotePeer.screenSharing ? 'object-contain bg-black' : 'object-cover'
                  } ${showRemoteVideoSurface ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
                />
              )}

              {!showRemoteVideoSurface && (
                <div className="relative z-10 flex flex-col items-center px-4 pb-11 text-center">
                  {focusedRemotePeer ? (
                    <>
                      <div
                        className="flex h-10 w-10 items-center justify-center rounded-full font-display text-base font-bold text-white shadow"
                        style={{ backgroundColor: focusedRemotePeer.avatarColor }}
                      >
                        {focusedRemotePeer.displayName.slice(0, 1).toUpperCase()}
                      </div>
                      <p className="mt-1 text-[11px] font-medium text-[#1d1d1f] dark:text-slate-300">
                        {remoteVideoHidden
                          ? 'Video hidden'
                          : focusedRemotePeer.micEnabled
                            ? 'Audio connected'
                            : 'Camera & mic muted'}
                      </p>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          loadFriendsOverview();
                          setInviteModalOpen(true);
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#0071e3]/35 bg-white/90 px-4 text-xs font-semibold text-[#0071e3] shadow-xs transition-colors hover:bg-[#0071e3] hover:text-white dark:border-[#0a84ff]/40 dark:bg-[#0071e3]/20 dark:text-[#66b3ff] dark:hover:bg-[#0071e3] dark:hover:text-white"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>Invite Friends</span>
                      </button>
                    </>
                  )}
                </div>
              )}

              {needsRemoteAudioUnlock && focusedRemotePeer && (
                <button
                  type="button"
                  onClick={() => {
                    if (remoteVideoRef.current) {
                      remoteVideoRef.current.muted = false;
                      remoteVideoRef.current
                        .play()
                        .then(() => {
                          setRemoteAudioMuted(false);
                          setNeedsRemoteAudioUnlock(false);
                        })
                        .catch(() => {});
                    }
                  }}
                  className="absolute left-2.5 top-2.5 z-20 inline-flex items-center gap-1 rounded-md bg-[#0071e3] px-2 py-1 text-[10px] font-semibold text-white shadow"
                >
                  <Volume2 className="h-3 w-3" />
                  <span>Enable Audio</span>
                </button>
              )}

              {/* Wireframe Bottom Circular Controls: Video, Mic/Audio, Hangup */}
              <div className="absolute bottom-2 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRemoteVideoHidden((v) => !v)}
                  aria-label={remoteVideoHidden ? 'Show friend video' : 'Hide friend video'}
                  className={`flex h-9 w-9 items-center justify-center rounded-full shadow transition-colors ${
                    remoteVideoHidden
                      ? 'bg-zinc-700 text-zinc-200'
                      : 'bg-[#1d2433]/90 text-white hover:bg-[#2c3549]'
                  }`}
                >
                  {remoteVideoHidden ? <VideoOff className="h-4 w-4" /> : <Video className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !remoteAudioMuted;
                    setRemoteAudioMuted(next);
                    if (remoteVideoRef.current) remoteVideoRef.current.muted = next;
                  }}
                  aria-label={remoteAudioMuted ? 'Unmute friend audio' : 'Mute friend audio'}
                  className={`flex h-9 w-9 items-center justify-center rounded-full shadow transition-colors ${
                    remoteAudioMuted
                      ? 'bg-amber-600 text-white'
                      : 'bg-[#1d2433]/90 text-white hover:bg-[#2c3549]'
                  }`}
                >
                  {remoteAudioMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={handleToggleCallMembership}
                  aria-label={inCall ? 'Leave call room' : 'Rejoin call room'}
                  className={`flex h-9 w-9 items-center justify-center rounded-full text-white shadow transition-colors ${
                    inCall ? 'bg-red-600 hover:bg-red-500' : 'bg-emerald-600 hover:bg-emerald-500'
                  }`}
                >
                  {inCall ? <PhoneOff className="h-4 w-4" /> : <Phone className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* MIDDLE PANEL: ME -> VIDEO CALL COMMUNICATION */}
          <div
            data-testid="coplay-me-panel"
            className="flex flex-col overflow-hidden rounded-2xl border border-black/[0.08] bg-[#f1faf4] dark:border-white/[0.1] dark:bg-[#0d1914]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-black/[0.06] px-3.5 py-2 dark:border-white/[0.08]">
              <span className="font-display text-xs font-bold text-[#1d1d1f] dark:text-white">
                Me · {displayName}
              </span>
              <div className="flex items-center gap-2">
                {mediaNotice && !hasLocalVideo && !hasLocalAudio && (
                  <button
                    type="button"
                    onClick={() => acquireLocalMedia(true)}
                    title={mediaNotice}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 hover:bg-amber-500/15 dark:text-amber-300"
                  >
                    <RefreshCw className="h-2.5 w-2.5" />
                    <span>Retry</span>
                  </button>
                )}
                <span className="font-mono-tabular text-[11px] text-[#6e6e73] dark:text-slate-400">
                  {!inCall
                    ? 'Call Paused'
                    : screenSharing
                      ? 'Sharing Screen'
                      : camEnabled && hasLocalVideo
                        ? 'Camera On'
                        : micEnabled && hasLocalAudio
                          ? 'Voice On'
                          : 'Listen Mode'}
                </span>
              </div>
            </div>

            <div className="relative flex h-[156px] items-center justify-center overflow-hidden bg-[#dff3e6] dark:bg-[#08120e]">
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className={`absolute inset-0 h-full w-full transition-opacity ${
                  screenSharing ? 'object-contain bg-black' : 'scale-x-[-1] object-cover'
                } ${
                  inCall && ((camEnabled && hasLocalVideo) || screenSharing)
                    ? 'opacity-100'
                    : 'pointer-events-none opacity-0'
                }`}
              />

              {!(inCall && ((camEnabled && hasLocalVideo) || screenSharing)) && (
                <div className="relative z-10 flex flex-col items-center px-4 pb-11 text-center">
                  <div
                    className="flex h-10 w-10 items-center justify-center rounded-full font-display text-base font-bold text-white shadow"
                    style={{ backgroundColor: avatarColor }}
                  >
                    {displayName.slice(0, 1).toUpperCase()}
                  </div>
                  <p className="mt-1 text-[11px] font-medium text-[#424245] dark:text-slate-400">
                    {!inCall
                      ? 'Rejoin call to stream video'
                      : hasLocalAudio
                        ? micEnabled
                          ? 'Mic active · Camera off'
                          : 'Mic & Camera off'
                        : 'Camera & Mic off'}
                  </p>
                </div>
              )}

              {/* Wireframe Bottom Circular Controls: Camera, Mic, Screen Share, Hangup */}
              <div className="absolute bottom-2 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleLocalCam}
                  aria-label={camEnabled ? 'Turn off my camera' : 'Turn on my camera'}
                  className={`flex h-9 w-9 items-center justify-center rounded-full shadow transition-colors ${
                    camEnabled && hasLocalVideo
                      ? 'bg-[#1d2433]/90 text-white hover:bg-[#2c3549]'
                      : 'bg-zinc-700 text-zinc-200 hover:bg-zinc-600'
                  }`}
                >
                  {camEnabled && hasLocalVideo ? (
                    <Video className="h-4 w-4" />
                  ) : (
                    <VideoOff className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleToggleLocalMic}
                  aria-label={micEnabled ? 'Mute my microphone' : 'Unmute my microphone'}
                  className={`flex h-9 w-9 items-center justify-center rounded-full shadow transition-colors ${
                    micEnabled && hasLocalAudio
                      ? 'bg-[#1d2433]/90 text-white hover:bg-[#2c3549]'
                      : 'bg-zinc-700 text-zinc-200 hover:bg-zinc-600'
                  }`}
                >
                  {micEnabled && hasLocalAudio ? (
                    <Mic className="h-4 w-4" />
                  ) : (
                    <MicOff className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleToggleScreenShare}
                  aria-label={screenSharing ? 'Stop screen sharing' : 'Share my screen'}
                  className={`flex h-9 w-9 items-center justify-center rounded-full shadow transition-colors ${
                    screenSharing
                      ? 'bg-[#0071e3] text-white'
                      : 'bg-[#1d2433]/90 text-white hover:bg-[#2c3549]'
                  }`}
                >
                  <MonitorUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleToggleCallMembership}
                  aria-label={inCall ? 'Leave call' : 'Join call'}
                  className={`flex h-9 w-9 items-center justify-center rounded-full text-white shadow transition-colors ${
                    inCall ? 'bg-red-600 hover:bg-red-500' : 'bg-emerald-600 hover:bg-emerald-500'
                  }`}
                >
                  {inCall ? <PhoneOff className="h-4 w-4" /> : <Phone className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* BOTTOM PANEL: MESSAGE COMMUNICATION */}
          <div
            data-testid="coplay-chat-panel"
            className="flex min-h-[240px] flex-1 flex-col overflow-hidden rounded-2xl border border-black/[0.08] bg-white dark:border-white/[0.1] dark:bg-[#111318]"
          >
            <div className="flex items-center justify-between border-b border-black/[0.06] px-3.5 py-2 dark:border-white/[0.08]">
              <span className="font-display text-xs font-bold text-[#1d1d1f] dark:text-white">
                Message Communication
              </span>
              <span className="font-mono-tabular text-[11px] text-[#6e6e73] dark:text-slate-400">
                {totalParticipants} online
              </span>
            </div>

            <div
              ref={chatScrollRef}
              className="mtp-scroll-thin flex-1 space-y-2.5 overflow-y-auto p-3"
            >
              {chatMessages.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#6e6e73] dark:text-slate-500">
                  Send a message while playing together in room {roomCode}.
                </p>
              ) : (
                chatMessages.map((msg) => {
                  const isMine =
                    (selfSocketId && msg.senderSocketId === selfSocketId) ||
                    (!msg.senderSocketId && msg.senderName === displayName);
                  const isJumbo = msg.messageType === 'emoji' || isJumboEmojiMessage(msg.text);
                  return (
                    <div
                      key={msg.id}
                      data-testid="coplay-chat-bubble"
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <span className="mb-0.5 px-1 text-[10px] font-medium text-[#6e6e73] dark:text-slate-400">
                        {isMine ? 'You' : msg.senderName}
                      </span>
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                          isMine
                            ? 'rounded-br-sm bg-[#0071e3] text-white'
                            : 'rounded-bl-sm bg-[#e6effc] text-[#1d1d1f] dark:bg-[#1e293b] dark:text-slate-100'
                        }`}
                      >
                        {msg.messageType === 'sticker' && msg.stickerId ? (
                          <ChatStickerArt stickerId={msg.stickerId} size="sm" />
                        ) : msg.messageType === 'image' && msg.mediaUrl ? (
                          <img
                            src={msg.mediaUrl}
                            alt={msg.text}
                            referrerPolicy="no-referrer"
                            className="max-h-32 rounded-lg object-cover"
                          />
                        ) : isJumbo ? (
                          <span className="text-2xl leading-none">{msg.text}</span>
                        ) : (
                          <span className="whitespace-pre-wrap break-words">{msg.text}</span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {emojiMenuOpen && (
              <div className="flex flex-wrap gap-1 border-t border-black/[0.06] bg-[#f5f5f7] px-3 py-2 dark:border-white/[0.08] dark:bg-[#0b0d12]">
                {EMOJI_GROUPS[0].emojis.slice(0, 14).map((item) => (
                  <button
                    key={item.char}
                    type="button"
                    onClick={() => setChatDraft((prev) => `${prev}${item.char}`)}
                    aria-label={`Insert ${item.name}`}
                    className="rounded-md p-1 text-base hover:bg-black/[0.08] dark:hover:bg-white/[0.1]"
                  >
                    {item.char}
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={handleSendChat}
              className="flex items-center gap-2 border-t border-black/[0.06] p-2.5 dark:border-white/[0.08]"
            >
              <button
                type="button"
                onClick={() => setEmojiMenuOpen((v) => !v)}
                aria-label="Toggle emoji picker"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-black/[0.08] bg-[#f5f5f7] text-[#424245] hover:bg-black/[0.06] dark:border-white/[0.1] dark:bg-[#0b0d12] dark:text-slate-300"
              >
                <Smile className="h-4 w-4" />
              </button>
              <input
                type="text"
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                placeholder="Message..."
                aria-label="Room chat message"
                className="h-9 min-w-0 flex-1 rounded-xl border border-black/[0.1] bg-[#f5f5f7] px-3 text-xs text-[#1d1d1f] placeholder:text-[#86868b] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.12] dark:bg-[#090b10] dark:text-white"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0071e3] text-white transition-colors hover:bg-[#0077ed]"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </aside>
      </div>
    </div>
  );
}
