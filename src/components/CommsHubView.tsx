import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  MonitorUp,
  Users,
  MessageSquare,
  Gamepad2,
  Plus,
  Flag,
  Maximize2,
  UserPlus,
  ShieldAlert,
  Clock,
  Copy,
  Check,
  RefreshCw,
  Volume2,
  Wifi,
  ExternalLink,
  X,
  Search,
  SmilePlus,
  Download,
} from 'lucide-react';
import { apiFetch } from '../lib/firebase';
import { formatDuration } from '../utils/catalogueLogic';
import {
  QUICK_REACTION_EMOJIS,
  buildFriendCallRoomCode,
  isJumboEmojiMessage,
  parseReactionsMap,
  type StickerDefinition,
} from '../utils/chatRichMedia';
import {
  DEFAULT_CALL_ROOM_CODE,
  IceCandidateQueue,
  buildCallInviteUrl,
  formatMediaError,
  formatScreenShareError,
  getMediaConstraintAttempts,
  isPolitePeer,
  normalizeRoomCode,
} from '../utils/webrtcHelpers';
import {
  buildFriendCoplayRoomCode,
  type IncomingCoplayInvite,
} from '../utils/coplayRoom';
import { ChatStickerArt } from './ChatStickerArt';
import {
  RichMessageComposer,
  type StagedChatAttachment,
} from './RichMessageComposer';
import type {
  CallHistoryItem,
  ChatMessageItem,
  ChatRoomItem,
  FriendRecord,
  UserProfile,
} from '../types/mtp';

interface CommsHubViewProps {
  user: UserProfile | null;
  initialMode?: 'chat' | 'call';
  initialRoomCode?: string;
  onOpenAuth: () => void;
  onOpenCoplay?: (roomCode?: string, inviteFriend?: FriendRecord) => void;
  onIncomingCoplayInvite?: (invite: IncomingCoplayInvite) => void;
  onRegisterInviteResponder?: (
    responder: ((payload: {
      toSocketId: string;
      inviteId?: string;
      roomCode: string;
      status: 'accepted' | 'declined';
    }) => void) | null,
  ) => void;
  onNotify: (msg: string) => void;
}

type PeerConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'failed';

interface RemotePeerTile {
  socketId: string;
  displayName: string;
  avatarColor: string;
  micEnabled: boolean;
  camEnabled: boolean;
  screenSharing: boolean;
  connectionState: PeerConnectionStatus;
  stream?: MediaStream;
  streamVersion: number;
}

interface IncomingInvite {
  roomCode: string;
  callType: string;
  fromName: string;
  fromSocketId: string;
}

interface CallChatEntry {
  id: string;
  senderName: string;
  text: string;
  messageType?: string;
  mediaUrl?: string;
  mediaMime?: string;
  stickerId?: string;
}

interface FloatingCallReaction {
  id: string;
  senderName: string;
  emoji?: string;
  stickerId?: string;
}

export function CommsHubView({
  user,
  initialMode,
  initialRoomCode,
  onOpenAuth,
  onOpenCoplay,
  onIncomingCoplayInvite,
  onRegisterInviteResponder,
  onNotify,
}: CommsHubViewProps) {
  const [mode, setMode] = useState<'chat' | 'call'>(initialMode ?? 'chat');
  const [friends, setFriends] = useState<FriendRecord[]>([]);
  const [friendSearch, setFriendSearch] = useState('');
  const [rooms, setRooms] = useState<ChatRoomItem[]>([]);
  const [activeRoom, setActiveRoom] = useState<ChatRoomItem | null>(null);
  const [activeFriend, setActiveFriend] = useState<FriendRecord | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [callLogs, setCallLogs] = useState<CallHistoryItem[]>([]);
  const [chatDraft, setChatDraft] = useState('');
  const [newRoomName, setNewRoomName] = useState('');
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const [onlineSocketUsers, setOnlineSocketUsers] = useState<
    Array<{ socketId: string; userId?: number | null; displayName: string }>
  >([]);
  const [socketConnected, setSocketConnected] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; caption: string } | null>(null);

  // WebRTC Call State
  const [roomCode, setRoomCode] = useState(() =>
    normalizeRoomCode(initialRoomCode, DEFAULT_CALL_ROOM_CODE),
  );
  const [activeCallTarget, setActiveCallTarget] = useState<FriendRecord | null>(null);
  const [callType, setCallType] = useState<'video' | 'voice' | 'group-video' | 'group-voice'>(
    'group-video',
  );
  const [callState, setCallState] = useState<'idle' | 'connecting' | 'connected'>('idle');
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [screenSharing, setScreenSharing] = useState(false);
  const [hasLocalVideo, setHasLocalVideo] = useState(false);
  const [hasLocalAudio, setHasLocalAudio] = useState(false);
  const [localStreamVersion, setLocalStreamVersion] = useState(0);
  const [callElapsed, setCallElapsed] = useState(0);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [screenShareNotice, setScreenShareNotice] = useState<{
    message: string;
    blockedByIframe: boolean;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideoDeviceId, setSelectedVideoDeviceId] = useState('');
  const [selectedAudioDeviceId, setSelectedAudioDeviceId] = useState('');
  const [remotePeers, setRemotePeers] = useState<RemotePeerTile[]>([]);
  const [callChatMessages, setCallChatMessages] = useState<CallChatEntry[]>([]);
  const [callChatDraft, setCallChatDraft] = useState('');
  const [floatingReactions, setFloatingReactions] = useState<FloatingCallReaction[]>([]);
  const [incomingInvite, setIncomingInvite] = useState<IncomingInvite | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const callContainerRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const iceQueueRef = useRef<IceCandidateQueue<RTCIceCandidateInit>>(new IceCandidateQueue());
  const makingOfferRef = useRef<Map<string, boolean>>(new Map());
  const iceServersRef = useRef<RTCIceServer[]>([
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ]);

  const displayName = user?.displayName || 'Guest Commander';
  const avatarColor = user?.avatarColor || '#0071e3';
  const roomCodeRef = useRef(roomCode);
  const activeRoomRef = useRef(activeRoom);
  const displayNameRef = useRef(displayName);
  const avatarColorRef = useRef(avatarColor);
  const micEnabledRef = useRef(micEnabled);
  const camEnabledRef = useRef(camEnabled);
  const screenSharingRef = useRef(screenSharing);
  const callStateRef = useRef(callState);

  roomCodeRef.current = roomCode;
  activeRoomRef.current = activeRoom;
  displayNameRef.current = displayName;
  avatarColorRef.current = avatarColor;
  micEnabledRef.current = micEnabled;
  camEnabledRef.current = camEnabled;
  screenSharingRef.current = screenSharing;
  callStateRef.current = callState;

  const onIncomingCoplayInviteRef = useRef(onIncomingCoplayInvite);
  onIncomingCoplayInviteRef.current = onIncomingCoplayInvite;

  useEffect(() => {
    if (!lightboxImage) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxImage(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxImage]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, activeRoom?.id]);

  const refreshMediaDevices = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const devices = await navigator.mediaDevices.enumerateDevices();
      setVideoDevices(devices.filter((d) => d.kind === 'videoinput'));
      setAudioDevices(devices.filter((d) => d.kind === 'audioinput'));
    } catch {
      // ignore if enumeration blocked
    }
  }, []);

  const loadOverview = useCallback(async () => {
    try {
      const res = await apiFetch('/api/social/overview');
      const data = await res.json();
      if (Array.isArray(data.friends)) setFriends(data.friends);
      if (Array.isArray(data.rooms)) {
        setRooms(data.rooms);
        setActiveRoom((prev) => prev || data.rooms[0] || null);
      }
      if (Array.isArray(data.callHistory)) setCallLogs(data.callHistory);
    } catch {
      // handled gracefully
    }
  }, []);

  useEffect(() => {
    loadOverview();
    fetch('/api/comms/ice-servers')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.iceServers) && d.iceServers.length > 0) {
          iceServersRef.current = d.iceServers;
        }
      })
      .catch(() => {});
  }, [user?.id, loadOverview]);

  // Load persisted messages when switching chat rooms
  useEffect(() => {
    if (!activeRoom) return;
    setLoadingMessages(true);
    fetch(`/api/chat/rooms/${activeRoom.id}/messages`)
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.messages)) {
          setMessages(
            data.messages.map((m: ChatMessageItem) => ({
              ...m,
              reactions: parseReactionsMap(m.reactions),
            })),
          );
        }
      })
      .catch(() => {})
      .finally(() => setLoadingMessages(false));
    socketRef.current?.emit('chat:join', activeRoom.slug);
  }, [activeRoom?.id]);

  // Keep local <video> element always synchronized with the active camera or screen share stream
  useEffect(() => {
    const videoEl = localVideoRef.current;
    if (!videoEl) return;
    const activeStream =
      screenSharing && screenStreamRef.current ? screenStreamRef.current : localStreamRef.current;
    if (videoEl.srcObject !== activeStream) {
      videoEl.srcObject = activeStream;
    }
    if (activeStream) {
      videoEl.muted = true;
      videoEl.play().catch(() => {});
    }
  }, [localStreamVersion, callState, mode, camEnabled, screenSharing]);

  const flushQueuedIceCandidates = useCallback(async (peerId: string, pc: RTCPeerConnection) => {
    const queued = iceQueueRef.current.drain(peerId);
    for (const cand of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // ignore stale ICE candidate after state reset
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
    } catch (err) {
      console.error('WebRTC offer error:', err);
    } finally {
      makingOfferRef.current.set(remoteSocketId, false);
    }
  }, []);

  const syncLocalTracksToPeerConnections = useCallback(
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

  // Connect real Socket.IO client to Express server on port 3000
  useEffect(() => {
    const socket = io({
      path: '/socket.io',
      transports: ['polling', 'websocket'],
      reconnection: true,
      reconnectionAttempts: 12,
      reconnectionDelay: 1000,
    });
    socketRef.current = socket;

    const mapConnectionState = (pc: RTCPeerConnection): PeerConnectionStatus => {
      if (
        pc.connectionState === 'connected' ||
        pc.iceConnectionState === 'connected' ||
        pc.iceConnectionState === 'completed'
      ) {
        return 'connected';
      }
      if (pc.connectionState === 'failed' || pc.iceConnectionState === 'failed') {
        return 'failed';
      }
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

      const updatePeerConnStatus = () => {
        const nextStatus = mapConnectionState(pc);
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

      pc.onconnectionstatechange = updatePeerConnStatus;
      pc.oniceconnectionstatechange = updatePeerConnStatus;

      pc.ontrack = (evt) => {
        let baseTracks: MediaStreamTrack[] = [];
        const existingStream = remoteStreamsRef.current.get(remoteSocketId);
        if (existingStream) {
          baseTracks = existingStream
            .getTracks()
            .filter((t) => t.id !== evt.track.id && t.readyState !== 'ended');
        }
        if (evt.streams && evt.streams[0]) {
          for (const st of evt.streams[0].getTracks()) {
            if (!baseTracks.some((t) => t.id === st.id) && st.readyState !== 'ended') {
              baseTracks.push(st);
            }
          }
        }
        if (!baseTracks.some((t) => t.id === evt.track.id)) {
          baseTracks.push(evt.track);
        }

        const updatedStream = new MediaStream(baseTracks);
        remoteStreamsRef.current.set(remoteSocketId, updatedStream);

        const bumpPeerStream = () => {
          setRemotePeers((prev) =>
            prev.map((p) =>
              p.socketId === remoteSocketId
                ? {
                    ...p,
                    stream: updatedStream,
                    streamVersion: p.streamVersion + 1,
                    connectionState: mapConnectionState(pc),
                  }
                : p,
            ),
          );
        };

        evt.track.onunmute = bumpPeerStream;
        bumpPeerStream();
      };

      setRemotePeers((prev) => {
        if (prev.some((p) => p.socketId === remoteSocketId)) return prev;
        return [
          ...prev,
          {
            socketId: remoteSocketId,
            displayName: peerMeta?.displayName || 'Remote Player',
            avatarColor: peerMeta?.avatarColor || '#0EA5E9',
            micEnabled: peerMeta?.micEnabled ?? true,
            camEnabled: peerMeta?.camEnabled ?? true,
            screenSharing: peerMeta?.screenSharing ?? false,
            connectionState: 'connecting',
            streamVersion: 0,
          },
        ];
      });

      return pc;
    };

    socket.on('connect', () => {
      setSocketConnected(true);
      socket.emit('presence:identify', {
        userId: user?.id ?? null,
        displayName: displayNameRef.current,
        avatarColor: avatarColorRef.current,
        status: 'online',
      });
      if (activeRoomRef.current) {
        socket.emit('chat:join', activeRoomRef.current.slug);
      }
      if (callStateRef.current === 'connected') {
        socket.emit('call:join', {
          roomCode: roomCodeRef.current,
          callType: 'group-video',
          displayName: displayNameRef.current,
          avatarColor: avatarColorRef.current,
          micEnabled: micEnabledRef.current,
          camEnabled: camEnabledRef.current,
        });
      }
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on(
      'presence:list',
      (list: Array<{ socketId: string; userId?: number | null; displayName: string }>) => {
        setOnlineSocketUsers(list);
      },
    );

    socket.on('chat:message', (msg: ChatMessageItem) => {
      if (activeRoomRef.current && msg.roomId !== activeRoomRef.current.id) return;
      const normalized = {
        ...msg,
        reactions: parseReactionsMap(msg.reactions),
      };
      setMessages((prev) => (prev.some((m) => m.id === normalized.id) ? prev : [...prev, normalized]));
    });

    socket.on(
      'chat:reaction-updated',
      ({ messageId, reactions }: { messageId: number; reactions: Record<string, string[]> }) => {
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, reactions } : m)),
        );
      },
    );

    socket.on('chat:typing', (payload: { displayName: string; isTyping: boolean }) => {
      setTypingUser(payload.isTyping ? payload.displayName : null);
    });

    socket.on('call:incoming', (invite: IncomingInvite) => {
      setIncomingInvite(invite);
    });

    socket.on('coplay:invite', (invite: IncomingCoplayInvite) => {
      onIncomingCoplayInviteRef.current?.(invite);
    });

    socket.on('call:room-chat', (msg: CallChatEntry) => {
      setCallChatMessages((prev) => (prev.some((c) => c.id === msg.id) ? prev : [...prev, msg]));
    });

    socket.on('call:reaction', (burst: FloatingCallReaction) => {
      setFloatingReactions((prev) => [...prev.slice(-6), burst]);
      window.setTimeout(() => {
        setFloatingReactions((prev) => prev.filter((item) => item.id !== burst.id));
      }, 2800);
    });

    socket.on('call:peers', async ({ peers }: { roomCode: string; peers: RemotePeerTile[] }) => {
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

          const offerCollision =
            makingOfferRef.current.get(fromSocketId) === true || pc.signalingState !== 'stable';
          const polite = isPolitePeer(socket.id || '', fromSocketId);

          if (offerCollision) {
            if (!polite) return;
            await pc.setLocalDescription({ type: 'rollback' });
          }

          await pc.setRemoteDescription(new RTCSessionDescription(sdp));
          await flushQueuedIceCandidates(fromSocketId, pc);

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit('call:answer', { toSocketId: fromSocketId, sdp: pc.localDescription });
        } catch (err) {
          console.error('WebRTC offer handling error:', err);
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
            await flushQueuedIceCandidates(fromSocketId, pc);
          }
        } catch (err) {
          console.error('WebRTC answer handling error:', err);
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
            // ignore out-of-order late candidate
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

    onRegisterInviteResponder?.((payload) => {
      if (!socket.connected) return;
      socket.emit('coplay:invite-response', {
        ...payload,
        fromName: displayNameRef.current,
      });
    });

    return () => {
      onRegisterInviteResponder?.(null);
      socket.disconnect();
      peerConnectionsRef.current.forEach((pc) => pc.close());
      peerConnectionsRef.current.clear();
      remoteStreamsRef.current.clear();
      iceQueueRef.current.clearAll();
      makingOfferRef.current.clear();
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [user?.id, flushQueuedIceCandidates, sendOfferToPeer, onRegisterInviteResponder]);

  useEffect(() => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('presence:identify', {
        userId: user?.id ?? null,
        displayName,
        avatarColor,
        status: 'online',
      });
    }
  }, [displayName, avatarColor, user?.id]);

  // Call timer
  useEffect(() => {
    if (callState !== 'connected') return;
    const t = window.setInterval(() => setCallElapsed((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [callState]);

  const acquireLocalMedia = useCallback(
    async (
      wantVideo: boolean,
      videoDeviceId = selectedVideoDeviceId,
      audioDeviceId = selectedAudioDeviceId,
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
          notice:
            'Your browser does not expose camera/microphone capture in this context. You can still view and hear other participants in this room.',
        };
      }

      const attempts = getMediaConstraintAttempts(wantVideo, videoDeviceId || undefined, audioDeviceId || undefined);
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
          refreshMediaDevices();

          let notice: string | null = null;
          if (wantVideo && !gotVideo && gotAudio) {
            notice = 'No camera detected — joined with microphone audio only. You can still view other participants.';
          } else if (gotVideo && !gotAudio) {
            notice = 'No microphone detected — joined with camera video only.';
          }
          return { stream, gotVideo, gotAudio, notice };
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
        notice: formatMediaError(lastError),
      };
    },
    [selectedVideoDeviceId, selectedAudioDeviceId, refreshMediaDevices],
  );

  const emitMediaState = useCallback(
    (nextMic: boolean, nextCam: boolean, nextScreen: boolean) => {
      socketRef.current?.emit('call:media-state', {
        roomCode: roomCodeRef.current,
        micEnabled: nextMic,
        camEnabled: nextCam,
        screenSharing: nextScreen,
      });
    },
    [],
  );

  const handleOpenFriendDm = async (friend: FriendRecord) => {
    try {
      const res = await apiFetch('/api/chat/dm', {
        method: 'POST',
        body: JSON.stringify({ friendUserId: friend.userId }),
      });
      const data = await res.json();
      if (!res.ok || !data.room) {
        onNotify(data.error || 'Could not open direct message.');
        return;
      }
      setActiveFriend(friend);
      setActiveRoom(data.room);
      if (Array.isArray(data.messages)) {
        setMessages(
          data.messages.map((m: ChatMessageItem) => ({
            ...m,
            reactions: parseReactionsMap(m.reactions),
          })),
        );
      }
      socketRef.current?.emit('chat:join', data.room.slug);
      setMode('chat');
    } catch {
      onNotify('Failed to open friend conversation.');
    }
  };

  const handleSendRichChat = async ({
    text,
    attachment,
    sticker,
  }: {
    text: string;
    attachment?: StagedChatAttachment | null;
    sticker?: StickerDefinition | null;
  }) => {
    if (!activeRoom) return;
    const messageType = sticker
      ? 'sticker'
      : attachment
        ? attachment.kind
        : isJumboEmojiMessage(text)
          ? 'emoji'
          : 'text';

    socketRef.current?.emit(
      'chat:send',
      {
        roomId: activeRoom.id,
        roomSlug: activeRoom.slug,
        senderId: user?.id ?? null,
        senderName: displayName,
        content: text,
        messageType,
        mediaUrl: attachment?.url || '',
        mediaMime: attachment?.mimeType || '',
        stickerId: sticker?.id || '',
      },
      (ack?: { ok: boolean; error?: string }) => {
        if (ack && !ack.ok) {
          onNotify(ack.error || 'Could not send message.');
        }
      },
    );
    if (!sticker) {
      setChatDraft('');
      socketRef.current?.emit('chat:typing', {
        roomSlug: activeRoom.slug,
        displayName,
        isTyping: false,
      });
    }
  };

  const handleToggleMessageReaction = (messageId: number, emoji: string) => {
    if (!activeRoom) return;
    socketRef.current?.emit('chat:react', {
      messageId,
      roomSlug: activeRoom.slug,
      emoji,
      actorName: displayName,
    });
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    if (newRoomName.trim().length < 3) return;
    const res = await apiFetch('/api/chat/rooms', {
      method: 'POST',
      body: JSON.stringify({ name: newRoomName.trim() }),
    });
    const data = await res.json();
    if (res.ok && data.room) {
      setRooms((prev) => [...prev, data.room]);
      setActiveFriend(null);
      setActiveRoom(data.room);
      setNewRoomName('');
      onNotify(`Created group room "${data.room.name}".`);
    }
  };

  const handleFriendAction = async (friendId: number, action: 'add' | 'remove' | 'block') => {
    if (!user) {
      onOpenAuth();
      return;
    }
    const res = await apiFetch(`/api/social/friends/${friendId}`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      await loadOverview();
      onNotify(
        action === 'block'
          ? 'User blocked.'
          : action === 'remove'
            ? 'Friend removed.'
            : 'Friend connected.',
      );
    }
  };

  const startCall = async (
    targetRoom = roomCode,
    targetType = callType,
    friendTarget: FriendRecord | null = activeCallTarget,
  ) => {
    const normalizedRoom = normalizeRoomCode(targetRoom);
    setMode('call');
    setCallState('connecting');
    setMediaNotice(null);
    setCallElapsed(0);
    setRoomCode(normalizedRoom);
    roomCodeRef.current = normalizedRoom;
    setCallType(targetType);
    setActiveCallTarget(friendTarget);

    peerConnectionsRef.current.forEach((pc) => pc.close());
    peerConnectionsRef.current.clear();
    remoteStreamsRef.current.clear();
    iceQueueRef.current.clearAll();
    makingOfferRef.current.clear();
    setRemotePeers([]);

    const wantVideo = targetType === 'video' || targetType === 'group-video';
    const mediaResult = await acquireLocalMedia(wantVideo);

    const activeCam = wantVideo && mediaResult.gotVideo;
    const activeMic = mediaResult.gotAudio;
    setCamEnabled(activeCam);
    setMicEnabled(activeMic);
    camEnabledRef.current = activeCam;
    micEnabledRef.current = activeMic;
    setScreenSharing(false);
    screenSharingRef.current = false;
    setMediaNotice(mediaResult.notice);

    const socket = socketRef.current;
    if (socket && !socket.connected) {
      await new Promise<void>((resolve) => {
        const timer = window.setTimeout(() => resolve(), 3500);
        socket.once('connect', () => {
          window.clearTimeout(timer);
          resolve();
        });
        socket.connect();
      });
    }

    socketRef.current?.emit('call:join', {
      roomCode: normalizedRoom,
      callType: targetType,
      displayName: displayNameRef.current,
      avatarColor: avatarColorRef.current,
      micEnabled: activeMic,
      camEnabled: activeCam,
    });

    if (friendTarget) {
      socketRef.current?.emit('call:invite', {
        targetUserId: friendTarget.userId,
        targetName: friendTarget.displayName,
        roomCode: normalizedRoom,
        callType: targetType,
        fromName: displayNameRef.current,
      });
    }

    setCallState('connected');
    callStateRef.current = 'connected';
    onNotify(
      friendTarget
        ? `Calling ${friendTarget.displayName} (${targetType === 'voice' ? 'Voice' : 'Video'}) in room ${normalizedRoom}.`
        : `Connected to live WebRTC room ${normalizedRoom}.`,
    );
  };

  const handleCallFriend = (friend: FriendRecord, kind: 'voice' | 'video') => {
    const friendRoom = buildFriendCallRoomCode(friend.userId, friend.displayName);
    startCall(friendRoom, kind, friend);
  };

  const handleRetryMedia = async () => {
    const wantVideo = callType === 'video' || callType === 'group-video' || camEnabled;
    const result = await acquireLocalMedia(wantVideo);
    const activeCam = wantVideo && result.gotVideo;
    const activeMic = result.gotAudio;
    setCamEnabled(activeCam);
    setMicEnabled(activeMic);
    camEnabledRef.current = activeCam;
    micEnabledRef.current = activeMic;
    setMediaNotice(result.notice);

    if (result.stream) {
      await syncLocalTracksToPeerConnections(true);
      emitMediaState(activeMic, activeCam, screenSharingRef.current);
      onNotify('Camera and microphone reconnected to your call.');
    }
  };

  const handleSwitchDevice = async (nextVideoId: string, nextAudioId: string) => {
    setSelectedVideoDeviceId(nextVideoId);
    setSelectedAudioDeviceId(nextAudioId);
    if (callState !== 'connected') return;

    const wantVideo = camEnabled || callType === 'video' || callType === 'group-video';
    const result = await acquireLocalMedia(wantVideo, nextVideoId, nextAudioId);
    const activeCam = wantVideo && result.gotVideo;
    const activeMic = result.gotAudio;
    setCamEnabled(activeCam);
    setMicEnabled(activeMic);
    camEnabledRef.current = activeCam;
    micEnabledRef.current = activeMic;
    setMediaNotice(result.notice);
    await syncLocalTracksToPeerConnections(true);
    emitMediaState(activeMic, activeCam, screenSharingRef.current);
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

    await syncLocalTracksToPeerConnections(false);
    emitMediaState(micEnabledRef.current, camEnabledRef.current, false);
  }, [syncLocalTracksToPeerConnections, emitMediaState]);

  const endCall = async () => {
    const duration = callElapsed;
    const participants = [
      displayName,
      ...(remotePeers.length > 0
        ? remotePeers.map((p) => p.displayName)
        : activeCallTarget
          ? [activeCallTarget.displayName]
          : []),
    ];
    socketRef.current?.emit('call:leave');
    peerConnectionsRef.current.forEach((pc) => pc.close());
    peerConnectionsRef.current.clear();
    remoteStreamsRef.current.clear();
    iceQueueRef.current.clearAll();
    makingOfferRef.current.clear();

    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;

    setHasLocalVideo(false);
    setHasLocalAudio(false);
    setLocalStreamVersion((v) => v + 1);
    setRemotePeers([]);
    setScreenSharing(false);
    screenSharingRef.current = false;
    setCallState('idle');
    callStateRef.current = 'idle';
    setMediaNotice(null);
    setScreenShareNotice(null);

    try {
      const res = await apiFetch('/api/comms/call-history', {
        method: 'POST',
        body: JSON.stringify({
          roomCode: roomCodeRef.current,
          callType,
          participants,
          durationSeconds: duration,
          status: 'completed',
        }),
      });
      const data = await res.json();
      if (res.ok && data.record) {
        setCallLogs((prev) => [data.record, ...prev]);
      }
    } catch {
      // non-fatal
    }
    onNotify(`Call ended (${formatDuration(duration)}) and logged to history.`);
  };

  const toggleMic = async () => {
    const existingAudio = localStreamRef.current?.getAudioTracks() ?? [];
    if (existingAudio.length === 0) {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setMediaNotice('Microphone capture is unavailable in this browser.');
          return;
        }
        const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const newAudioTrack = audioStream.getAudioTracks()[0];
        if (newAudioTrack) {
          if (!localStreamRef.current) {
            localStreamRef.current = new MediaStream([newAudioTrack]);
          } else {
            localStreamRef.current.addTrack(newAudioTrack);
          }
          setHasLocalAudio(true);
          setMicEnabled(true);
          micEnabledRef.current = true;
          setLocalStreamVersion((v) => v + 1);
          await syncLocalTracksToPeerConnections(true);
          emitMediaState(true, camEnabledRef.current, screenSharingRef.current);
          setMediaNotice(null);
          return;
        }
      } catch (err) {
        setMediaNotice(formatMediaError(err));
        return;
      }
    }

    const next = !micEnabled;
    setMicEnabled(next);
    micEnabledRef.current = next;
    existingAudio.forEach((t) => {
      t.enabled = next;
    });
    emitMediaState(next, camEnabledRef.current, screenSharingRef.current);
  };

  const toggleCamera = async () => {
    const existingVideo = localStreamRef.current?.getVideoTracks() ?? [];
    if (existingVideo.length === 0) {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setMediaNotice('Camera capture is unavailable in this browser.');
          return;
        }
        const videoStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        const newVideoTrack = videoStream.getVideoTracks()[0];
        if (newVideoTrack) {
          if (!localStreamRef.current) {
            localStreamRef.current = new MediaStream([newVideoTrack]);
          } else {
            localStreamRef.current.addTrack(newVideoTrack);
          }
          setHasLocalVideo(true);
          setCamEnabled(true);
          camEnabledRef.current = true;
          setLocalStreamVersion((v) => v + 1);
          await syncLocalTracksToPeerConnections(true);
          emitMediaState(micEnabledRef.current, true, screenSharingRef.current);
          setMediaNotice(null);
          refreshMediaDevices();
          return;
        }
      } catch (err) {
        setMediaNotice(formatMediaError(err));
        return;
      }
    }

    const next = !camEnabled;
    setCamEnabled(next);
    camEnabledRef.current = next;
    existingVideo.forEach((t) => {
      t.enabled = next;
    });
    setLocalStreamVersion((v) => v + 1);
    emitMediaState(micEnabledRef.current, next, screenSharingRef.current);
  };

  const toggleScreenShare = async () => {
    if (screenSharing) {
      await stopScreenShare();
      return;
    }

    setScreenShareNotice(null);

    let isEmbeddedIframe = false;
    try {
      isEmbeddedIframe = window.self !== window.top;
    } catch {
      isEmbeddedIframe = true;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      const msg =
        'Screen sharing is only supported on desktop browsers (Chrome, Edge, Firefox, or Safari on macOS).';
      setScreenShareNotice({ blockedByIframe: false, message: msg });
      onNotify(msg);
      return;
    }

    try {
      let displayStream: MediaStream;
      try {
        displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 30, max: 60 } },
          audio: false,
        });
      } catch (firstErr) {
        const firstName =
          firstErr && typeof firstErr === 'object' && 'name' in firstErr
            ? String((firstErr as { name: unknown }).name)
            : '';
        if (firstName === 'OverconstrainedError' || firstName === 'TypeError') {
          displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        } else {
          throw firstErr;
        }
      }

      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) {
        displayStream.getTracks().forEach((t) => t.stop());
        return;
      }

      if ('contentHint' in screenTrack) {
        try {
          screenTrack.contentHint = 'detail';
        } catch {
          // ignore if read-only in this browser
        }
      }

      screenStreamRef.current = displayStream;
      setScreenSharing(true);
      screenSharingRef.current = true;
      setLocalStreamVersion((v) => v + 1);

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = displayStream;
        localVideoRef.current.muted = true;
        localVideoRef.current.play().catch(() => {});
      }

      await syncLocalTracksToPeerConnections(true);
      emitMediaState(micEnabledRef.current, true, true);
      onNotify('Screen sharing is live for everyone in this room.');

      screenTrack.onended = () => {
        stopScreenShare();
      };
    } catch (err) {
      const classified = formatScreenShareError(err, isEmbeddedIframe);
      setScreenShareNotice(classified);
      onNotify(classified.message);
    }
  };

  const handleCopyRoomLink = async () => {
    const inviteUrl = buildCallInviteUrl(window.location.origin, roomCode);
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
      onNotify(`Copied invite link for room ${roomCode}. Share it to join the same call.`);
    } catch {
      onNotify(`Share this room code to join together: ${roomCode}`);
    }
  };

  const handleSendCallReaction = (emoji?: string, stickerId?: string) => {
    socketRef.current?.emit('call:reaction', {
      roomCode: roomCodeRef.current,
      senderName: displayName,
      emoji,
      stickerId,
    });
  };

  const handleSendCallChat = async ({
    text,
    attachment,
    sticker,
  }: {
    text: string;
    attachment?: StagedChatAttachment | null;
    sticker?: StickerDefinition | null;
  }) => {
    const messageType = sticker
      ? 'sticker'
      : attachment
        ? attachment.kind
        : isJumboEmojiMessage(text)
          ? 'emoji'
          : 'text';
    socketRef.current?.emit('call:room-chat', {
      roomCode: roomCodeRef.current,
      senderName: displayName,
      text,
      messageType,
      mediaUrl: attachment?.url || '',
      mediaMime: attachment?.mimeType || '',
      stickerId: sticker?.id || '',
    });
    if (!sticker) setCallChatDraft('');
  };

  const filteredFriends = friendSearch.trim()
    ? friends.filter(
        (f) =>
          f.displayName.toLowerCase().includes(friendSearch.trim().toLowerCase()) ||
          f.username.toLowerCase().includes(friendSearch.trim().toLowerCase()),
      )
    : friends;

  const participantCount = remotePeers.length + (callState === 'connected' ? 1 : 0);

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* Image Lightbox Modal */}
      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Shared image preview"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl border border-white/15 bg-[#0b0c10] p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-4 px-2">
              <p className="truncate text-xs font-medium text-zinc-200">{lightboxImage.caption}</p>
              <div className="flex items-center gap-2">
                <a
                  href={lightboxImage.url}
                  download
                  aria-label="Download image"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-medium text-white hover:bg-white/20"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Save</span>
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxImage(null)}
                  aria-label="Close image preview"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <img
              src={lightboxImage.url}
              alt={lightboxImage.caption}
              referrerPolicy="no-referrer"
              className="max-h-[78vh] w-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}

      {/* Incoming Call Overlay */}
      {incomingInvite && (
        <div
          role="alertdialog"
          aria-label="Incoming call invitation"
          className="fixed bottom-6 right-6 z-50 w-80 rounded-2xl border border-[#0a84ff]/50 bg-[#111318] p-5 text-white shadow-2xl"
        >
          <p className="text-xs font-semibold text-[#0a84ff]">
            Incoming {incomingInvite.callType} call
          </p>
          <p className="font-display mt-1 text-lg font-bold">{incomingInvite.fromName}</p>
          <p className="font-mono-tabular text-xs text-zinc-400">
            Room: {incomingInvite.roomCode}
          </p>
          <div className="mt-4 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                const inv = incomingInvite;
                setIncomingInvite(null);
                startCall(
                  inv.roomCode,
                  inv.callType as 'video' | 'voice' | 'group-video' | 'group-voice',
                  null,
                );
              }}
              className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              <Phone className="h-4 w-4" />
              <span>Accept</span>
            </button>
            <button
              type="button"
              onClick={() => setIncomingInvite(null)}
              className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-red-600 text-xs font-semibold text-white hover:bg-red-500"
            >
              <PhoneOff className="h-4 w-4" />
              <span>Decline</span>
            </button>
          </div>
        </div>
      )}

      {/* Header & Mode Switch */}
      <div className="flex flex-col gap-4 border-b border-black/[0.08] pb-5 sm:flex-row sm:items-center sm:justify-between dark:border-white/[0.08]">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#1d1d1f] dark:text-white">
            Friends &amp; Real-Time Comms
          </h1>
          <p className="mt-1 text-sm text-[#6e6e73] dark:text-[#86868b]">
            Direct friend messages, emojis, stickers, images, videos, and live WebRTC voice &amp; video calls.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-black/[0.08] bg-black/[0.04] p-1 dark:border-white/[0.1] dark:bg-[#111318]">
          <button
            type="button"
            onClick={() => setMode('chat')}
            className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              mode === 'chat'
                ? 'bg-white text-[#1d1d1f] shadow-sm dark:bg-[#0071e3] dark:text-white'
                : 'text-[#6e6e73] hover:text-[#1d1d1f] dark:text-[#a1a1a6] dark:hover:text-white'
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            <span>Messages &amp; Friends</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('call')}
            className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              mode === 'call'
                ? 'bg-white text-[#1d1d1f] shadow-sm dark:bg-[#0071e3] dark:text-white'
                : 'text-[#6e6e73] hover:text-[#1d1d1f] dark:text-[#a1a1a6] dark:hover:text-white'
            }`}
          >
            <Video className="h-4 w-4" />
            <span>Voice &amp; Video Studio</span>
          </button>
          {onOpenCoplay && (
            <button
              type="button"
              onClick={() => onOpenCoplay(roomCode)}
              className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg px-3.5 py-2 text-xs font-semibold text-[#0071e3] transition-colors hover:bg-black/[0.04] dark:text-[#66b3ff] dark:hover:bg-white/[0.06]"
            >
              <Gamepad2 className="h-4 w-4" />
              <span>Play Store Games</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Friends Direct Roster + Squad Channels */}
        <aside className="space-y-6 lg:col-span-3">
          {/* Friends & Direct Messages */}
          <div className="rounded-2xl border border-black/[0.08] bg-white p-4 dark:border-white/[0.08] dark:bg-[#111318]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold tracking-wide text-[#6e6e73] dark:text-[#86868b]">
                Friends ({friends.length})
              </h2>
              <span className="font-mono-tabular text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                {onlineSocketUsers.length} live
              </span>
            </div>

            <div className="relative mt-2.5">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-400" />
              <input
                type="text"
                value={friendSearch}
                onChange={(e) => setFriendSearch(e.target.value)}
                placeholder="Find friend..."
                aria-label="Filter friends list"
                className="h-8 w-full rounded-lg border border-black/[0.08] bg-zinc-50 pl-8 pr-2.5 text-xs text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none dark:border-white/[0.1] dark:bg-[#090a0f] dark:text-white"
              />
            </div>

            <div className="mt-3 max-h-[300px] space-y-1.5 overflow-y-auto pr-0.5">
              {filteredFriends.slice(0, 12).map((friend) => {
                const isSelectedDm =
                  activeFriend?.userId === friend.userId && mode === 'chat';
                const isLiveSocket = onlineSocketUsers.some(
                  (u) => u.userId === friend.userId,
                );
                return (
                  <div
                    key={friend.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-2 transition-colors ${
                      isSelectedDm
                        ? 'border-[#0071e3]/35 bg-[#0071e3]/[0.08] dark:border-[#0a84ff]/40 dark:bg-[#0a84ff]/[0.12]'
                        : 'border-transparent hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenFriendDm(friend)}
                      aria-label={`Message ${friend.displayName}`}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
                        style={{ backgroundColor: friend.avatarColor }}
                      >
                        {friend.displayName.slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#1d1d1f] dark:text-white">
                          {friend.displayName}
                        </p>
                        <p className="truncate text-[11px] text-[#6e6e73] dark:text-[#86868b]">
                          {isLiveSocket
                            ? 'Live now'
                            : friend.currentGame
                              ? `Playing ${friend.currentGame}`
                              : friend.status}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => handleOpenFriendDm(friend)}
                        aria-label={`Chat with ${friend.displayName}`}
                        title="Send message"
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-black/[0.06] hover:text-[#0071e3] dark:text-zinc-400 dark:hover:bg-white/[0.1] dark:hover:text-[#0a84ff]"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCallFriend(friend, 'voice')}
                        aria-label={`Voice call ${friend.displayName}`}
                        title="Voice call"
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-emerald-500/10 hover:text-emerald-600 dark:text-zinc-400 dark:hover:text-emerald-400"
                      >
                        <Phone className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCallFriend(friend, 'video')}
                        aria-label={`Video call ${friend.displayName}`}
                        title="Video call"
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-[#0071e3]/10 hover:text-[#0071e3] dark:text-zinc-400 dark:hover:text-[#0a84ff]"
                      >
                        <Video className="h-3.5 w-3.5" />
                      </button>
                      {onOpenCoplay && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenCoplay(
                              buildFriendCoplayRoomCode(friend.userId, friend.displayName),
                              friend,
                            )
                          }
                          aria-label={`Invite ${friend.displayName} to Co-Play`}
                          title="Invite to Co-Play"
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-[#0071e3]/10 hover:text-[#0071e3] dark:text-zinc-400 dark:hover:text-[#66b3ff]"
                        >
                          <Gamepad2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {friend.friendshipStatus !== 'accepted' ? (
                        <button
                          type="button"
                          onClick={() => handleFriendAction(friend.id, 'add')}
                          aria-label={`Add ${friend.displayName} as friend`}
                          title="Add friend"
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 hover:bg-emerald-500/10 hover:text-emerald-600 dark:text-zinc-400 dark:hover:text-emerald-400"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleFriendAction(friend.id, 'block')}
                          aria-label={`Block ${friend.displayName}`}
                          title="Block user"
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-red-500/10 hover:text-red-500"
                        >
                          <ShieldAlert className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              {filteredFriends.length === 0 && (
                <p className="py-3 text-center text-xs text-zinc-500">
                  No friends match "{friendSearch}".
                </p>
              )}
            </div>
          </div>

          {/* Squad Channels */}
          <div className="rounded-2xl border border-black/[0.08] bg-white p-4 dark:border-white/[0.08] dark:bg-[#111318]">
            <h2 className="text-xs font-bold tracking-wide text-[#6e6e73] dark:text-[#86868b]">
              Squad Channels ({rooms.length})
            </h2>
            <div className="mt-3 space-y-1">
              {rooms.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => {
                    setActiveFriend(null);
                    setActiveRoom(room);
                    setMode('chat');
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors ${
                    !activeFriend && activeRoom?.id === room.id && mode === 'chat'
                      ? 'bg-[#0071e3]/10 text-[#0071e3] dark:bg-[#0a84ff]/15 dark:text-[#66b3ff]'
                      : 'text-[#1d1d1f] hover:bg-black/[0.04] dark:text-zinc-300 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="truncate">{room.name}</span>
                </button>
              ))}
            </div>
            <form onSubmit={handleCreateRoom} className="mt-3 flex gap-1.5">
              <input
                type="text"
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                placeholder="New group room..."
                aria-label="New group chat room name"
                className="h-9 min-w-0 flex-1 rounded-lg border border-black/[0.08] bg-zinc-50 px-2.5 text-xs dark:border-white/[0.1] dark:bg-[#090a0f] dark:text-white"
              />
              <button
                type="submit"
                aria-label="Create group chat room"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0071e3] text-white hover:bg-[#0077ed]"
              >
                <Plus className="h-4 w-4" />
              </button>
            </form>
          </div>
        </aside>

        {/* Main Workspace */}
        <section className="lg:col-span-9">
          {mode === 'chat' ? (
            <div
              data-testid="comms-chat-panel"
              data-active-room-slug={activeRoom?.slug || ''}
              className="flex h-[680px] flex-col overflow-hidden rounded-2xl border border-black/[0.08] bg-white dark:border-white/[0.08] dark:bg-[#111318]"
            >
              {/* Active Conversation Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] px-5 py-3.5 dark:border-white/[0.08]">
                <div className="flex min-w-0 items-center gap-3">
                  {activeFriend && (
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white"
                      style={{ backgroundColor: activeFriend.avatarColor }}
                    >
                      {activeFriend.displayName.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h2 className="font-display truncate text-base font-bold text-[#1d1d1f] dark:text-white">
                      {activeFriend
                        ? activeFriend.displayName
                        : activeRoom?.name || 'Global Lobby'}
                    </h2>
                    <p className="truncate text-xs text-[#6e6e73] dark:text-[#86868b]">
                      {activeFriend
                        ? activeFriend.currentGame
                          ? `Direct Message · Playing ${activeFriend.currentGame}`
                          : `Direct Message · ${activeFriend.status}`
                        : 'Squad Channel · Messages, emojis, stickers, images & video'}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {activeFriend ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleCallFriend(activeFriend, 'voice')}
                        className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-black/[0.08] bg-zinc-50 px-3.5 text-xs font-semibold text-[#1d1d1f] transition-colors hover:bg-emerald-500/10 hover:text-emerald-600 dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-white dark:hover:text-emerald-400"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        <span>Voice Call</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCallFriend(activeFriend, 'video')}
                        className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0071e3] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#0077ed]"
                      >
                        <Video className="h-3.5 w-3.5" />
                        <span>Video Call</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          startCall(
                            normalizeRoomCode(
                              activeRoom?.slug.slice(0, 16) || DEFAULT_CALL_ROOM_CODE,
                            ),
                            'group-voice',
                            null,
                          )
                        }
                        className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-black/[0.08] bg-zinc-50 px-3.5 text-xs font-semibold text-[#1d1d1f] transition-colors hover:bg-emerald-500/10 hover:text-emerald-600 dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-white"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        <span>Voice Room</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          startCall(
                            normalizeRoomCode(
                              activeRoom?.slug.slice(0, 16) || DEFAULT_CALL_ROOM_CODE,
                            ),
                            'group-video',
                            null,
                          )
                        }
                        className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0071e3] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#0077ed]"
                      >
                        <Video className="h-3.5 w-3.5" />
                        <span>Video Call</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Message Feed */}
              <div className="mtp-scroll-thin flex-1 space-y-3 overflow-y-auto p-5">
                {loadingMessages ? (
                  <div className="space-y-3">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <div
                        key={i}
                        className="h-16 animate-pulse rounded-xl bg-black/[0.04] dark:bg-white/[0.04]"
                      />
                    ))}
                  </div>
                ) : messages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0071e3]/10 text-[#0071e3] dark:text-[#0a84ff]">
                      <MessageSquare className="h-6 w-6" />
                    </div>
                    <h3 className="font-display mt-4 text-lg font-bold text-[#1d1d1f] dark:text-white">
                      {activeFriend
                        ? `Say hi to ${activeFriend.displayName}`
                        : `Welcome to ${activeRoom?.name || 'Squad Chat'}`}
                    </h3>
                    <p className="mt-1 max-w-sm text-xs text-[#6e6e73] dark:text-[#86868b]">
                      Send text, emojis, custom gaming stickers, photos, or video clips—or launch a voice or video call right away.
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSendRichChat({ text: '👋' })}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-black/[0.08] bg-zinc-50 px-3.5 text-xs font-semibold text-[#1d1d1f] hover:bg-zinc-100 dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.1]"
                      >
                        <span>Wave 👋</span>
                      </button>
                      {activeFriend && (
                        <button
                          type="button"
                          onClick={() => handleCallFriend(activeFriend, 'video')}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0071e3] px-3.5 text-xs font-semibold text-white hover:bg-[#0077ed]"
                        >
                          <Video className="h-3.5 w-3.5" />
                          <span>Video Call {activeFriend.displayName}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  messages.map((m) => {
                    const msgType = m.messageType || 'text';
                    const reactionEntries = Object.entries(m.reactions || {});
                    const isJumbo = msgType === 'emoji' || isJumboEmojiMessage(m.content);
                    return (
                      <div
                        key={m.id}
                        data-testid="chat-message-item"
                        className="group relative flex items-start justify-between gap-3 rounded-2xl border border-black/[0.06] bg-zinc-50/70 p-3.5 transition-colors hover:border-black/[0.12] dark:border-white/[0.07] dark:bg-[#090a0f] dark:hover:border-white/[0.14]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-[#1d1d1f] dark:text-white">
                              {m.senderName}
                            </span>
                            <span aria-hidden="true" className="text-zinc-400">
                              ·
                            </span>
                            <span className="font-mono-tabular text-[11px] text-[#6e6e73] dark:text-[#86868b]">
                              {new Date(m.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>

                          {/* Rich Message Body */}
                          {msgType === 'sticker' && m.stickerId ? (
                            <div className="mt-2">
                              <ChatStickerArt stickerId={m.stickerId} size="lg" />
                            </div>
                          ) : msgType === 'image' && m.mediaUrl ? (
                            <div className="mt-2 space-y-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setLightboxImage({
                                    url: m.mediaUrl!,
                                    caption: `${m.senderName}: ${m.content}`,
                                  })
                                }
                                aria-label={`View image shared by ${m.senderName}`}
                                className="block overflow-hidden rounded-xl border border-black/[0.08] dark:border-white/[0.1]"
                              >
                                <img
                                  src={m.mediaUrl}
                                  alt={m.content || `Image from ${m.senderName}`}
                                  referrerPolicy="no-referrer"
                                  onLoad={() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })}
                                  className="max-h-72 w-auto max-w-full object-cover transition-transform duration-200 hover:scale-[1.02]"
                                />
                              </button>
                              {m.content && m.content !== 'Shared an image' && (
                                <p className="text-sm text-[#1d1d1f] dark:text-zinc-200">
                                  {m.content}
                                </p>
                              )}
                            </div>
                          ) : msgType === 'video' && m.mediaUrl ? (
                            <div className="mt-2 space-y-2">
                              <video
                                src={m.mediaUrl}
                                controls
                                playsInline
                                preload="metadata"
                                className="max-h-72 w-full max-w-md rounded-xl border border-black/[0.08] bg-black dark:border-white/[0.1]"
                              />
                              {m.content && m.content !== 'Shared a video' && (
                                <p className="text-sm text-[#1d1d1f] dark:text-zinc-200">
                                  {m.content}
                                </p>
                              )}
                            </div>
                          ) : isJumbo ? (
                            <p className="mt-1.5 text-4xl leading-none">{m.content}</p>
                          ) : (
                            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[#1d1d1f] dark:text-zinc-200">
                              {m.content}
                            </p>
                          )}

                          {/* Existing Reactions + Quick React Bar */}
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {reactionEntries.map(([emoji, actors]) => {
                              const reactedByMe = actors.includes(displayName);
                              return (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => handleToggleMessageReaction(m.id, emoji)}
                                  aria-label={`Toggle reaction ${emoji} (${actors.length})`}
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors ${
                                    reactedByMe
                                      ? 'border-[#0071e3]/50 bg-[#0071e3]/15 text-[#0071e3] dark:border-[#0a84ff]/60 dark:text-[#66b3ff]'
                                      : 'border-black/[0.08] bg-white text-zinc-700 hover:bg-zinc-100 dark:border-white/[0.1] dark:bg-[#14161c] dark:text-zinc-300 dark:hover:bg-white/[0.08]'
                                  }`}
                                >
                                  <span>{emoji}</span>
                                  <span className="font-mono-tabular text-[11px] font-semibold">
                                    {actors.length}
                                  </span>
                                </button>
                              );
                            })}

                            <div className="flex items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                              <SmilePlus className="mr-0.5 h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                              {QUICK_REACTION_EMOJIS.map((emoji) => (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => handleToggleMessageReaction(m.id, emoji)}
                                  aria-label={`React ${emoji} to message from ${m.senderName}`}
                                  className="rounded-md px-1 py-0.5 text-xs hover:bg-black/[0.06] dark:hover:bg-white/[0.1]"
                                >
                                  {emoji}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        {user && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/chat/messages/${m.id}/report`, {
                                method: 'POST',
                              });
                              onNotify('Message flagged for moderation review.');
                            }}
                            aria-label={`Report message from ${m.senderName}`}
                            className="shrink-0 text-zinc-400 opacity-0 transition-opacity hover:text-red-500 group-hover:opacity-100"
                          >
                            <Flag className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
                {typingUser && (
                  <p className="text-xs italic text-zinc-500">{typingUser} is typing...</p>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Rich Composer with Emoji, Sticker, Image, and Video */}
              <RichMessageComposer
                value={chatDraft}
                onChange={setChatDraft}
                onSend={handleSendRichChat}
                placeholder={
                  activeFriend
                    ? `Message ${activeFriend.displayName} (text, emoji, sticker, image, video)...`
                    : `Message ${activeRoom?.name || 'channel'} as ${displayName}...`
                }
                onNotify={onNotify}
                onTyping={(isTyping) => {
                  if (activeRoom) {
                    socketRef.current?.emit('chat:typing', {
                      roomSlug: activeRoom.slug,
                      displayName,
                      isTyping,
                    });
                  }
                }}
              />
            </div>
          ) : (
            <div className="space-y-6">
              {/* WebRTC Call Studio */}
              <div
                ref={callContainerRef}
                data-testid="webrtc-studio"
                data-call-state={callState}
                data-call-type={callType}
                data-remote-peers={remotePeers.length}
                className="overflow-hidden rounded-2xl border border-black/[0.08] bg-[#0D0E14] text-white dark:border-white/[0.08]"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-display text-base font-bold">
                      {activeCallTarget
                        ? `${callType.includes('voice') ? 'Voice' : 'Video'} Call with ${activeCallTarget.displayName}`
                        : 'WebRTC Communication Studio'}
                    </span>
                    <span className="font-mono-tabular text-xs text-zinc-400">
                      Room: {roomCode} ·{' '}
                      {callState === 'connected'
                        ? formatDuration(callElapsed)
                        : callState === 'connecting'
                          ? 'Connecting...'
                          : 'Standby'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      disabled={callState !== 'idle'}
                      value={roomCode}
                      onChange={(e) =>
                        setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))
                      }
                      aria-label="Call room code"
                      className="font-mono-tabular h-9 w-36 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 text-xs text-white disabled:opacity-50"
                    />
                    <select
                      disabled={callState !== 'idle'}
                      value={callType}
                      onChange={(e) => setCallType(e.target.value as typeof callType)}
                      aria-label="Call session type"
                      className="h-9 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 text-xs text-white disabled:opacity-50"
                    >
                      <option value="video">1-on-1 Video</option>
                      <option value="voice">1-on-1 Voice</option>
                      <option value="group-video">Group Video</option>
                      <option value="group-voice">Group Voice</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleCopyRoomLink}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#0a84ff]/40 bg-[#0a84ff]/15 px-3 text-xs font-semibold text-blue-200 transition-colors hover:bg-[#0a84ff]/30"
                    >
                      {copiedLink ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedLink ? 'Link Copied' : 'Copy Room Link'}</span>
                    </button>
                  </div>
                </div>

                {mediaNotice && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/30 bg-amber-500/10 px-5 py-2.5 text-xs text-amber-200">
                    <span>{mediaNotice}</span>
                    {callState === 'connected' && (
                      <button
                        type="button"
                        onClick={handleRetryMedia}
                        className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md bg-amber-500/20 px-2.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/35"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Retry Camera/Mic</span>
                      </button>
                    )}
                  </div>
                )}

                {screenShareNotice && (
                  <div
                    role="alert"
                    data-testid="screen-share-notice"
                    className="flex flex-wrap items-center justify-between gap-3 border-b border-[#0a84ff]/40 bg-[#0a84ff]/15 px-5 py-3 text-xs text-blue-100"
                  >
                    <span className="min-w-0 flex-1 leading-relaxed">
                      {screenShareNotice.message}
                    </span>
                    <div className="flex shrink-0 items-center gap-2">
                      {screenShareNotice.blockedByIframe && (
                        <a
                          href={buildCallInviteUrl(window.location.origin, roomCode)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-7 items-center gap-1.5 rounded-md bg-[#0071e3] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#0077ed]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Open Full Tab to Share Screen</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => setScreenShareNotice(null)}
                        aria-label="Dismiss screen share notice"
                        className="rounded-md p-1 text-blue-200 hover:bg-white/10"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Video / Participant Grid + In-Call Sidebar */}
                <div className="grid grid-cols-1 lg:grid-cols-12">
                  <div className="relative p-5 lg:col-span-8">
                    {/* Floating Live Call Reactions */}
                    {floatingReactions.length > 0 && (
                      <div
                        aria-live="polite"
                        className="pointer-events-none absolute right-6 top-6 z-20 flex flex-col items-end gap-2"
                      >
                        {floatingReactions.map((r) => (
                          <div
                            key={r.id}
                            className="flex items-center gap-2 rounded-full border border-white/15 bg-black/75 px-3 py-1.5 text-xs text-white shadow-lg backdrop-blur-md"
                          >
                            <span className="font-semibold text-blue-300">{r.senderName}</span>
                            {r.stickerId ? (
                              <ChatStickerArt stickerId={r.stickerId} size="sm" />
                            ) : (
                              <span className="text-lg leading-none">{r.emoji}</span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {callState === 'idle' ? (
                      <div className="flex min-h-[340px] flex-col items-center justify-center rounded-xl border border-white/[0.07] bg-[#07070B] p-8 text-center">
                        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0a84ff]/15 text-[#0a84ff]">
                          <Video className="h-7 w-7" />
                        </div>
                        <h3 className="font-display mt-4 text-xl font-bold">
                          HD Voice &amp; Video Calls with Friends
                        </h3>
                        <p className="mt-2 max-w-md text-xs leading-relaxed text-zinc-400">
                          Start a 1-on-1 or squad call in room{' '}
                          <span className="font-mono-tabular font-semibold text-blue-300">
                            {roomCode}
                          </span>
                          , or click Voice/Video Call next to any friend in the roster.
                        </p>
                        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                          <button
                            type="button"
                            onClick={() => startCall(roomCode, 'voice', activeCallTarget)}
                            className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-5 text-sm font-semibold text-white transition-colors hover:bg-white/[0.12]"
                          >
                            <Phone className="h-4 w-4 text-emerald-400" />
                            <span>Start Voice Call</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => startCall(roomCode, 'video', activeCallTarget)}
                            className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0071e3] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#0077ed]"
                          >
                            <Video className="h-4 w-4" />
                            <span>Start Video Call</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {/* Local Tile */}
                        <div
                          data-testid="local-video-tile"
                          data-screen-sharing={String(screenSharing)}
                          className={`relative aspect-video overflow-hidden rounded-xl border border-white/[0.08] bg-[#07070B] ${
                            screenSharing ? 'sm:col-span-2 border-[#0a84ff]/50 bg-black' : ''
                          }`}
                        >
                          <video
                            ref={localVideoRef}
                            autoPlay
                            playsInline
                            muted
                            className={`h-full w-full transition-opacity ${
                              screenSharing ? 'object-contain bg-black' : 'object-cover scale-x-[-1]'
                            } ${
                              (camEnabled && hasLocalVideo) || screenSharing
                                ? 'opacity-100'
                                : 'pointer-events-none opacity-0'
                            }`}
                          />
                          {!((camEnabled && hasLocalVideo) || screenSharing) && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#07070B]">
                              <div
                                className="flex h-16 w-16 items-center justify-center rounded-full font-display text-2xl font-bold text-white"
                                style={{ backgroundColor: avatarColor }}
                              >
                                {displayName.slice(0, 1).toUpperCase()}
                              </div>
                              <p className="mt-2 text-xs text-zinc-400">
                                {hasLocalAudio
                                  ? micEnabled
                                    ? 'Voice Active · Camera Off'
                                    : 'Camera Off · Muted'
                                  : 'Listen / View Mode'}
                              </p>
                            </div>
                          )}
                          <div className="absolute bottom-2.5 left-2.5 flex items-center gap-2 rounded-md bg-black/75 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
                            <span>
                              {displayName} (You) {screenSharing ? '· Sharing Screen' : ''}
                            </span>
                            {!micEnabled && <MicOff className="h-3.5 w-3.5 text-red-400" />}
                          </div>
                        </div>

                        {/* Remote Peer Tiles */}
                        {remotePeers.length === 0 ? (
                          <div className="flex aspect-video flex-col items-center justify-center rounded-xl border border-dashed border-zinc-800 bg-[#07070B]/70 p-6 text-center">
                            {activeCallTarget ? (
                              <>
                                <div
                                  className="flex h-14 w-14 items-center justify-center rounded-full font-display text-xl font-bold text-white"
                                  style={{ backgroundColor: activeCallTarget.avatarColor }}
                                >
                                  {activeCallTarget.displayName.slice(0, 1).toUpperCase()}
                                </div>
                                <p className="mt-2 text-sm font-semibold text-zinc-200">
                                  Ringing {activeCallTarget.displayName}...
                                </p>
                              </>
                            ) : (
                              <>
                                <Users className="h-7 w-7 text-zinc-500" />
                                <p className="mt-2 text-sm font-semibold text-zinc-200">
                                  Waiting for participants
                                </p>
                              </>
                            )}
                            <p className="font-mono-tabular mt-1 text-xs text-zinc-400">
                              Share room code {roomCode} or click Copy Room Link above.
                            </p>
                          </div>
                        ) : (
                          remotePeers.map((peer) => (
                            <RemotePeerVideoTile key={peer.socketId} peer={peer} />
                          ))
                        )}
                      </div>
                    )}

                    {/* Camera / Mic Device Switcher when multiple inputs exist */}
                    {callState === 'connected' &&
                      (videoDevices.length > 1 || audioDevices.length > 1) && (
                        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                          {videoDevices.length > 1 && (
                            <select
                              aria-label="Select camera"
                              value={selectedVideoDeviceId}
                              onChange={(e) =>
                                handleSwitchDevice(e.target.value, selectedAudioDeviceId)
                              }
                              className="h-8 max-w-[220px] rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 text-xs text-zinc-200"
                            >
                              <option value="">Default Camera</option>
                              {videoDevices.map((d, idx) => (
                                <option key={d.deviceId || idx} value={d.deviceId}>
                                  {d.label || `Camera ${idx + 1}`}
                                </option>
                              ))}
                            </select>
                          )}
                          {audioDevices.length > 1 && (
                            <select
                              aria-label="Select microphone"
                              value={selectedAudioDeviceId}
                              onChange={(e) =>
                                handleSwitchDevice(selectedVideoDeviceId, e.target.value)
                              }
                              className="h-8 max-w-[220px] rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 text-xs text-zinc-200"
                            >
                              <option value="">Default Microphone</option>
                              {audioDevices.map((d, idx) => (
                                <option key={d.deviceId || idx} value={d.deviceId}>
                                  {d.label || `Microphone ${idx + 1}`}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      )}

                    {/* Call Control Dock + Live Reaction Strip */}
                    {callState === 'connected' && (
                      <div className="mt-5 space-y-3 border-t border-white/[0.08] pt-4">
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <span className="text-[11px] text-zinc-400">Live Reactions:</span>
                          {QUICK_REACTION_EMOJIS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => handleSendCallReaction(emoji)}
                              aria-label={`Send live call reaction ${emoji}`}
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.05] text-sm transition-transform hover:scale-110 hover:bg-white/[0.12]"
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center justify-center gap-3">
                          <button
                            type="button"
                            onClick={toggleMic}
                            aria-label={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
                            className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
                              micEnabled
                                ? 'bg-zinc-800 text-white hover:bg-zinc-700'
                                : 'bg-red-600 text-white hover:bg-red-500'
                            }`}
                          >
                            {micEnabled ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
                          </button>
                          <button
                            type="button"
                            onClick={toggleCamera}
                            aria-label={camEnabled ? 'Disable camera' : 'Enable camera'}
                            className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
                              camEnabled
                                ? 'bg-zinc-800 text-white hover:bg-zinc-700'
                                : 'bg-red-600 text-white hover:bg-red-500'
                            }`}
                          >
                            {camEnabled ? (
                              <Video className="h-5 w-5" />
                            ) : (
                              <VideoOff className="h-5 w-5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={toggleScreenShare}
                            aria-label={screenSharing ? 'Stop screen sharing' : 'Share screen'}
                            className={`flex h-11 items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors ${
                              screenSharing
                                ? 'bg-[#0071e3] text-white hover:bg-[#0077ed]'
                                : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                            }`}
                          >
                            <MonitorUp className="h-4 w-4" />
                            <span>{screenSharing ? 'Stop Share' : 'Share Screen'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => callContainerRef.current?.requestFullscreen?.().catch(() => {})}
                            aria-label="Fullscreen call view"
                            className="flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                          >
                            <Maximize2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={endCall}
                            className="flex h-11 items-center gap-2 rounded-xl bg-red-600 px-5 text-xs font-semibold text-white hover:bg-red-500"
                          >
                            <PhoneOff className="h-4 w-4" />
                            <span>End Call</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* In-Call Rich Chat Sidebar */}
                  <div className="flex flex-col border-t border-white/[0.08] bg-[#07070B] lg:col-span-4 lg:border-l lg:border-t-0">
                    <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3 text-xs font-semibold text-zinc-300">
                      <span>Room Chat ({participantCount} in room)</span>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-normal ${
                          socketConnected ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        <Wifi className="h-3 w-3" />
                        <span>{socketConnected ? 'Signal Ready' : 'Reconnecting'}</span>
                      </span>
                    </div>
                    <div className="mtp-scroll-thin max-h-80 flex-1 space-y-2.5 overflow-y-auto p-4">
                      {callChatMessages.length === 0 ? (
                        <p className="text-xs text-zinc-500">
                          Send text, emojis, stickers, images, or video clips during this call.
                        </p>
                      ) : (
                        callChatMessages.map((c) => (
                          <div key={c.id} className="space-y-1 text-xs">
                            <span className="font-semibold text-blue-400">{c.senderName}: </span>
                            {c.messageType === 'sticker' && c.stickerId ? (
                              <div className="pt-1">
                                <ChatStickerArt stickerId={c.stickerId} size="sm" />
                              </div>
                            ) : c.messageType === 'image' && c.mediaUrl ? (
                              <div className="pt-1">
                                <img
                                  src={c.mediaUrl}
                                  alt={c.text}
                                  referrerPolicy="no-referrer"
                                  className="max-h-36 rounded-lg object-cover"
                                />
                              </div>
                            ) : c.messageType === 'video' && c.mediaUrl ? (
                              <div className="pt-1">
                                <video
                                  src={c.mediaUrl}
                                  controls
                                  playsInline
                                  className="max-h-36 w-full rounded-lg bg-black"
                                />
                              </div>
                            ) : (
                              <span
                                className={
                                  c.messageType === 'emoji' || isJumboEmojiMessage(c.text)
                                    ? 'text-2xl leading-none'
                                    : 'text-zinc-300'
                                }
                              >
                                {c.text}
                              </span>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                    <RichMessageComposer
                      compact
                      value={callChatDraft}
                      onChange={setCallChatDraft}
                      onSend={handleSendCallChat}
                      placeholder="In-call message..."
                      onNotify={onNotify}
                    />
                  </div>
                </div>
              </div>

              {/* Persisted Call History Table */}
              <div className="rounded-2xl border border-black/[0.08] bg-white p-6 dark:border-white/[0.08] dark:bg-[#111318]">
                <h3 className="font-display flex items-center gap-2 text-lg font-bold text-[#1d1d1f] dark:text-white">
                  <Clock className="h-4 w-4 text-[#0071e3] dark:text-[#0a84ff]" />
                  <span>Call History</span>
                </h3>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-black/[0.06] text-[#6e6e73] dark:border-white/[0.08] dark:text-[#86868b]">
                      <tr>
                        <th className="py-2.5 font-semibold">Room</th>
                        <th className="py-2.5 font-semibold">Type</th>
                        <th className="py-2.5 font-semibold">Participants</th>
                        <th className="py-2.5 font-semibold">Status</th>
                        <th className="py-2.5 text-right font-semibold">Duration</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                      {callLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="font-mono-tabular py-2.5 font-medium text-[#1d1d1f] dark:text-zinc-100">
                            {log.roomCode}
                          </td>
                          <td className="py-2.5 text-[#6e6e73] dark:text-zinc-400">
                            {log.callType}
                          </td>
                          <td className="py-2.5 text-[#6e6e73] dark:text-zinc-400">
                            {log.participants.join(', ')}
                          </td>
                          <td className="py-2.5 font-medium text-emerald-600 dark:text-emerald-400">
                            {log.status}
                          </td>
                          <td className="font-mono-tabular py-2.5 text-right text-[#1d1d1f] dark:text-zinc-300">
                            {formatDuration(log.durationSeconds)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function RemotePeerVideoTile({ peer }: { peer: RemotePeerTile }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [needsAudioUnlock, setNeedsAudioUnlock] = useState(false);
  const [hasRenderedFrame, setHasRenderedFrame] = useState(false);

  const hasLiveVideoTrack = Boolean(
    peer.stream?.getVideoTracks().some((t) => t.readyState === 'live'),
  );
  const showVideoSurface = Boolean(
    peer.stream && hasLiveVideoTrack && hasRenderedFrame && (peer.camEnabled || peer.screenSharing),
  );

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !peer.stream) {
      setHasRenderedFrame(false);
      return;
    }

    if (videoEl.srcObject !== peer.stream) {
      setHasRenderedFrame(false);
      videoEl.srcObject = peer.stream;
    }

    if (videoEl.videoWidth > 0 && videoEl.readyState >= 2) {
      setHasRenderedFrame(true);
    }

    const playPromise = videoEl.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => setNeedsAudioUnlock(false))
        .catch(() => {
          setNeedsAudioUnlock(true);
        });
    }
  }, [peer.stream, peer.streamVersion, peer.camEnabled, peer.screenSharing]);

  const handleUnlockAudio = () => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    videoEl.muted = false;
    videoEl
      .play()
      .then(() => setNeedsAudioUnlock(false))
      .catch(() => {});
  };

  return (
    <div
      data-testid="remote-peer-tile"
      data-peer-state={peer.connectionState}
      data-screen-sharing={String(peer.screenSharing)}
      className={`relative aspect-video overflow-hidden rounded-xl border border-white/[0.08] bg-[#07070B] ${
        peer.screenSharing ? 'sm:col-span-2 border-[#0a84ff]/50 bg-black' : ''
      }`}
    >
      {peer.stream && (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          onLoadedData={() => setHasRenderedFrame(true)}
          onPlaying={() => {
            if ((videoRef.current?.videoWidth ?? 0) > 0) {
              setHasRenderedFrame(true);
            }
          }}
          className={`h-full w-full transition-opacity ${
            peer.screenSharing ? 'object-contain bg-black' : 'object-cover'
          } ${
            showVideoSurface ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        />
      )}

      {!showVideoSurface && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#07070B]">
          <div
            className="flex h-16 w-16 items-center justify-center rounded-full font-display text-2xl font-bold text-white"
            style={{ backgroundColor: peer.avatarColor }}
          >
            {peer.displayName.slice(0, 1).toUpperCase()}
          </div>
          <p className="mt-2 text-xs text-zinc-400">
            {peer.connectionState === 'connecting'
              ? 'Establishing WebRTC stream...'
              : peer.micEnabled
                ? 'Voice Connected'
                : 'Muted'}
          </p>
        </div>
      )}

      <div className="absolute right-2.5 top-2.5 rounded-md bg-black/70 px-2 py-0.5 text-[11px] font-medium backdrop-blur-sm">
        <span
          className={
            peer.connectionState === 'connected'
              ? 'text-emerald-400'
              : peer.connectionState === 'failed'
                ? 'text-red-400'
                : 'text-amber-300'
          }
        >
          {peer.connectionState === 'connected'
            ? 'Live'
            : peer.connectionState === 'reconnecting'
              ? 'Reconnecting'
              : peer.connectionState === 'failed'
                ? 'Retry Needed'
                : 'Connecting'}
        </span>
      </div>

      {needsAudioUnlock && (
        <button
          type="button"
          onClick={handleUnlockAudio}
          className="absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-md bg-[#0071e3] px-2.5 py-1 text-[11px] font-semibold text-white shadow-lg hover:bg-[#0077ed]"
        >
          <Volume2 className="h-3.5 w-3.5" />
          <span>Enable Sound</span>
        </button>
      )}

      <div className="absolute bottom-2.5 left-2.5 flex items-center gap-2 rounded-md bg-black/75 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
        <span>
          {peer.displayName} {peer.screenSharing ? '· Screen' : ''}
        </span>
        {!peer.micEnabled && <MicOff className="h-3.5 w-3.5 text-red-400" />}
      </div>
    </div>
  );
}
