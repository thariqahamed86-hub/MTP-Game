import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { chatMessages, chatRooms } from '../db/schema.ts';
import {
  findStickerById,
  isValidChatMediaUrl,
  normalizeChatMessageType,
  parseReactionsMap,
  toggleReactionInMap,
} from '../utils/chatRichMedia.ts';

interface PresenceEntry {
  socketId: string;
  userId: number | null;
  displayName: string;
  avatarColor: string;
  status: string;
}

interface CallPeer {
  socketId: string;
  displayName: string;
  avatarColor: string;
  micEnabled: boolean;
  camEnabled: boolean;
  screenSharing: boolean;
}

interface CallRoomChatEntry {
  id: string;
  senderSocketId: string;
  senderName: string;
  text: string;
  messageType: string;
  mediaUrl: string;
  mediaMime: string;
  stickerId: string;
  createdAt: string;
}

export function attachRealtimeServer(httpServer: HttpServer) {
  const io = new SocketIOServer(httpServer, {
    path: '/socket.io',
    pingInterval: 20000,
    pingTimeout: 20000,
    cors: {
      origin: true,
      methods: ['GET', 'POST'],
    },
  });

  const onlineUsers = new Map<string, PresenceEntry>();
  const callRooms = new Map<string, Map<string, CallPeer>>();
  const callRoomChatHistory = new Map<string, CallRoomChatEntry[]>();
  const coplayRoomGames = new Map<string, { gameSlug: string; gameTitle: string; updatedBy: string }>();

  const normalizeCallRoomCode = (raw: unknown): string =>
    String(raw ?? '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 32);

  const broadcastPresence = () => {
    io.emit('presence:list', Array.from(onlineUsers.values()));
  };

  io.on('connection', (socket) => {
    const leaveAllCallRooms = () => {
      for (const [roomCode, peers] of callRooms.entries()) {
        if (peers.has(socket.id)) {
          peers.delete(socket.id);
          socket.leave(`call:${roomCode}`);
          socket.to(`call:${roomCode}`).emit('call:peer-left', { roomCode, socketId: socket.id });
          if (peers.size === 0) {
            callRooms.delete(roomCode);
            coplayRoomGames.delete(roomCode);
          }
        }
      }
    };

    socket.on(
      'presence:identify',
      (payload: { userId?: number | null; displayName?: string; avatarColor?: string; status?: string }) => {
        const displayName = (payload?.displayName || 'Guest Player').trim().slice(0, 48);
        onlineUsers.set(socket.id, {
          socketId: socket.id,
          userId: payload?.userId ?? null,
          displayName,
          avatarColor: payload?.avatarColor || '#7C3AED',
          status: payload?.status || 'online',
        });
        broadcastPresence();
      },
    );

    socket.on('chat:join', (roomSlug: string) => {
      if (typeof roomSlug === 'string' && roomSlug.length <= 80) {
        socket.join(`chat:${roomSlug}`);
      }
    });

    socket.on('chat:typing', (payload: { roomSlug: string; displayName: string; isTyping: boolean }) => {
      if (!payload?.roomSlug) return;
      socket.to(`chat:${payload.roomSlug}`).emit('chat:typing', {
        displayName: String(payload.displayName || 'Player').slice(0, 48),
        isTyping: Boolean(payload.isTyping),
      });
    });

    socket.on(
      'chat:send',
      async (
        payload: {
          roomId: number;
          roomSlug: string;
          senderId?: number | null;
          senderName: string;
          content?: string;
          messageType?: string;
          mediaUrl?: string;
          mediaMime?: string;
          stickerId?: string;
        },
        ack?: (res: { ok: boolean; message?: unknown; error?: string }) => void,
      ) => {
        try {
          const rawContent = String(payload?.content || '').trim().slice(0, 1000);
          const rawMediaUrl = String(payload?.mediaUrl || '').trim().slice(0, 500);
          const rawMediaMime = String(payload?.mediaMime || '').trim().slice(0, 64);
          const rawStickerId = String(payload?.stickerId || '').trim().slice(0, 64);

          const validMediaUrl = isValidChatMediaUrl(rawMediaUrl) ? rawMediaUrl : '';
          const validSticker = findStickerById(rawStickerId);
          const stickerId = validSticker ? validSticker.id : '';

          if (!rawContent && !validMediaUrl && !stickerId) {
            ack?.({ ok: false, error: 'Message, sticker, or media attachment is required.' });
            return;
          }

          const messageType = normalizeChatMessageType(
            payload?.messageType,
            Boolean(validMediaUrl),
            rawMediaMime,
            Boolean(stickerId),
            rawContent,
          );
          const finalContent =
            rawContent ||
            (validSticker
              ? validSticker.label
              : messageType === 'video'
                ? 'Shared a video'
                : messageType === 'image'
                  ? 'Shared an image'
                  : '');

          const senderName = String(payload?.senderName || 'Player').trim().slice(0, 64);

          let targetRoomId = Number(payload.roomId);
          if (!targetRoomId && payload.roomSlug) {
            const found = await db
              .select()
              .from(chatRooms)
              .where(eq(chatRooms.slug, payload.roomSlug))
              .limit(1);
            if (found.length) targetRoomId = found[0].id;
          }

          if (!targetRoomId) {
            ack?.({ ok: false, error: 'Chat room not found.' });
            return;
          }

          const [saved] = await db
            .insert(chatMessages)
            .values({
              roomId: targetRoomId,
              senderId: payload.senderId ?? null,
              senderName,
              content: finalContent,
              messageType,
              mediaUrl: validMediaUrl,
              mediaMime: rawMediaMime,
              stickerId,
              reactions: '{}',
            })
            .returning();

          const msgDto = {
            id: saved.id,
            roomId: saved.roomId,
            senderId: saved.senderId,
            senderName: saved.senderName,
            content: saved.content,
            messageType: saved.messageType,
            mediaUrl: saved.mediaUrl,
            mediaMime: saved.mediaMime,
            stickerId: saved.stickerId,
            reactions: {},
            reported: saved.reported,
            createdAt: saved.createdAt.toISOString(),
          };

          io.to(`chat:${payload.roomSlug}`).emit('chat:message', msgDto);
          ack?.({ ok: true, message: msgDto });
        } catch (err) {
          console.error('Socket chat:send error:', err);
          ack?.({ ok: false, error: 'Failed to deliver message.' });
        }
      },
    );

    socket.on(
      'chat:react',
      async (payload: { messageId: number; roomSlug: string; emoji: string; actorName: string }) => {
        try {
          const messageId = Number(payload?.messageId);
          const emoji = String(payload?.emoji || '').trim().slice(0, 16);
          const actorName = String(payload?.actorName || 'Player').trim().slice(0, 48);
          if (!messageId || !emoji || !payload?.roomSlug) return;

          const existing = await db
            .select()
            .from(chatMessages)
            .where(eq(chatMessages.id, messageId))
            .limit(1);
          if (!existing.length) return;

          const currentMap = parseReactionsMap(existing[0].reactions);
          const nextMap = toggleReactionInMap(currentMap, emoji, actorName);

          await db
            .update(chatMessages)
            .set({ reactions: JSON.stringify(nextMap) })
            .where(eq(chatMessages.id, messageId));

          io.to(`chat:${payload.roomSlug}`).emit('chat:reaction-updated', {
            messageId,
            reactions: nextMap,
          });
        } catch (err) {
          console.error('Socket chat:react error:', err);
        }
      },
    );

    // WebRTC Call Signaling & Group Room Management
    socket.on(
      'call:join',
      (
        payload: {
          roomCode: string;
          callType: string;
          displayName: string;
          avatarColor?: string;
          micEnabled?: boolean;
          camEnabled?: boolean;
        },
        ack?: (res: { ok: boolean; roomCode?: string; socketId?: string; peerCount?: number }) => void,
      ) => {
        const roomCode = normalizeCallRoomCode(payload?.roomCode);
        if (!roomCode) {
          ack?.({ ok: false });
          return;
        }

        // Leave any prior call room cleanly before joining the requested room
        leaveAllCallRooms();

        socket.join(`call:${roomCode}`);
        if (!callRooms.has(roomCode)) {
          callRooms.set(roomCode, new Map());
        }
        const roomPeers = callRooms.get(roomCode)!;

        // Send existing peers to the newly joined socket so it can initiate WebRTC offers
        const existingPeers = Array.from(roomPeers.values()).filter((p) => p.socketId !== socket.id);
        socket.emit('call:peers', { roomCode, peers: existingPeers, selfSocketId: socket.id });

        const history = callRoomChatHistory.get(roomCode);
        if (history && history.length > 0) {
          socket.emit('call:room-history', history);
        }

        const activeGame = coplayRoomGames.get(roomCode);
        if (activeGame) {
          socket.emit('coplay:game-selected', { roomCode, ...activeGame });
        }

        const peerInfo: CallPeer = {
          socketId: socket.id,
          displayName: String(payload.displayName || 'Player').trim().slice(0, 48),
          avatarColor: payload.avatarColor || '#7C3AED',
          micEnabled: payload.micEnabled ?? true,
          camEnabled: payload.camEnabled ?? false,
          screenSharing: false,
        };
        roomPeers.set(socket.id, peerInfo);

        socket.to(`call:${roomCode}`).emit('call:peer-joined', {
          roomCode,
          peer: peerInfo,
        });

        ack?.({
          ok: true,
          roomCode,
          socketId: socket.id,
          peerCount: roomPeers.size,
        });
      },
    );

    socket.on(
      'call:offer',
      (payload: {
        toSocketId: string;
        sdp: unknown;
        fromName: string;
        roomCode: string;
        fromAvatarColor?: string;
        micEnabled?: boolean;
        camEnabled?: boolean;
        screenSharing?: boolean;
      }) => {
        if (!payload?.toSocketId || !payload?.sdp) return;
        const normalizedRoom = normalizeCallRoomCode(payload.roomCode);
        const roomEntry = normalizedRoom ? callRooms.get(normalizedRoom)?.get(socket.id) : undefined;

        io.to(payload.toSocketId).emit('call:offer', {
          fromSocketId: socket.id,
          fromName: roomEntry?.displayName || String(payload.fromName || 'Remote Player').slice(0, 48),
          fromAvatarColor: roomEntry?.avatarColor || payload.fromAvatarColor || '#0EA5E9',
          micEnabled: roomEntry?.micEnabled ?? payload.micEnabled ?? true,
          camEnabled: roomEntry?.camEnabled ?? payload.camEnabled ?? true,
          screenSharing: roomEntry?.screenSharing ?? payload.screenSharing ?? false,
          roomCode: normalizedRoom || payload.roomCode,
          sdp: payload.sdp,
        });
      },
    );

    socket.on('call:answer', (payload: { toSocketId: string; sdp: unknown }) => {
      if (!payload?.toSocketId || !payload?.sdp) return;
      io.to(payload.toSocketId).emit('call:answer', {
        fromSocketId: socket.id,
        sdp: payload.sdp,
      });
    });

    socket.on('call:ice-candidate', (payload: { toSocketId: string; candidate: unknown }) => {
      if (!payload?.toSocketId || !payload?.candidate) return;
      io.to(payload.toSocketId).emit('call:ice-candidate', {
        fromSocketId: socket.id,
        candidate: payload.candidate,
      });
    });

    socket.on(
      'call:media-state',
      (payload: { roomCode: string; micEnabled: boolean; camEnabled: boolean; screenSharing: boolean }) => {
        const roomCode = normalizeCallRoomCode(payload?.roomCode);
        const peers = callRooms.get(roomCode);
        if (!peers) return;
        const entry = peers.get(socket.id);
        if (entry) {
          entry.micEnabled = Boolean(payload.micEnabled);
          entry.camEnabled = Boolean(payload.camEnabled);
          entry.screenSharing = Boolean(payload.screenSharing);
          socket.to(`call:${roomCode}`).emit('call:peer-updated', { roomCode, peer: entry });
        }
      },
    );

    socket.on(
      'call:invite',
      (payload: {
        targetSocketId?: string;
        targetUserId?: number;
        targetName?: string;
        roomCode: string;
        callType: string;
        fromName: string;
      }) => {
        const invitePayload = {
          roomCode: normalizeCallRoomCode(payload.roomCode),
          callType: payload.callType || 'video',
          fromName: String(payload.fromName || 'MTP Player').slice(0, 48),
          fromSocketId: socket.id,
          targetName: payload.targetName ? String(payload.targetName).slice(0, 48) : undefined,
        };
        if (payload.targetSocketId) {
          io.to(payload.targetSocketId).emit('call:incoming', invitePayload);
          return;
        }
        if (payload.targetUserId) {
          const targetSockets = Array.from(onlineUsers.values()).filter(
            (u) => u.userId === payload.targetUserId && u.socketId !== socket.id,
          );
          if (targetSockets.length > 0) {
            for (const entry of targetSockets) {
              io.to(entry.socketId).emit('call:incoming', invitePayload);
            }
            return;
          }
        }
        socket.broadcast.emit('call:incoming', invitePayload);
      },
    );

    socket.on(
      'call:room-chat',
      (payload: {
        roomCode: string;
        senderName: string;
        text?: string;
        messageType?: string;
        mediaUrl?: string;
        mediaMime?: string;
        stickerId?: string;
      }) => {
        const roomCode = normalizeCallRoomCode(payload?.roomCode);
        const text = String(payload?.text || '').trim().slice(0, 500);
        const rawMediaUrl = String(payload?.mediaUrl || '').trim().slice(0, 500);
        const validMediaUrl = isValidChatMediaUrl(rawMediaUrl) ? rawMediaUrl : '';
        const rawMediaMime = String(payload?.mediaMime || '').trim().slice(0, 64);
        const validSticker = findStickerById(payload?.stickerId);
        const stickerId = validSticker ? validSticker.id : '';

        if (!roomCode || (!text && !validMediaUrl && !stickerId)) return;

        const messageType = normalizeChatMessageType(
          payload?.messageType,
          Boolean(validMediaUrl),
          rawMediaMime,
          Boolean(stickerId),
          text,
        );

        const entry: CallRoomChatEntry = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          senderSocketId: socket.id,
          senderName: String(payload.senderName || 'Player').slice(0, 48),
          text: text || (validSticker ? validSticker.label : messageType === 'video' ? 'Shared a video' : 'Shared an image'),
          messageType,
          mediaUrl: validMediaUrl,
          mediaMime: rawMediaMime,
          stickerId,
          createdAt: new Date().toISOString(),
        };

        const existingHistory = callRoomChatHistory.get(roomCode) ?? [];
        callRoomChatHistory.set(roomCode, [...existingHistory.slice(-49), entry]);

        io.to(`call:${roomCode}`).emit('call:room-chat', entry);
      },
    );

    socket.on(
      'call:reaction',
      (payload: { roomCode: string; senderName: string; emoji?: string; stickerId?: string }) => {
        const roomCode = normalizeCallRoomCode(payload?.roomCode);
        if (!roomCode) return;
        const emoji = String(payload?.emoji || '').trim().slice(0, 16);
        const validSticker = findStickerById(payload?.stickerId);
        if (!emoji && !validSticker) return;

        io.to(`call:${roomCode}`).emit('call:reaction', {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          senderName: String(payload?.senderName || 'Player').slice(0, 48),
          emoji,
          stickerId: validSticker?.id || '',
          createdAt: new Date().toISOString(),
        });
      },
    );

    socket.on(
      'coplay:select-game',
      (payload: { roomCode: string; gameSlug: string | null; gameTitle?: string; updatedBy?: string }) => {
        const roomCode = normalizeCallRoomCode(payload?.roomCode);
        if (!roomCode) return;
        const gameSlug = String(payload?.gameSlug || '').trim().slice(0, 120);
        const gameTitle = String(payload?.gameTitle || '').trim().slice(0, 120);
        const updatedBy = String(payload?.updatedBy || 'Player').trim().slice(0, 48);

        if (!gameSlug) {
          coplayRoomGames.delete(roomCode);
          io.to(`call:${roomCode}`).emit('coplay:game-selected', {
            roomCode,
            gameSlug: '',
            gameTitle: '',
            updatedBy,
          });
          return;
        }

        const record = { gameSlug, gameTitle, updatedBy };
        coplayRoomGames.set(roomCode, record);
        io.to(`call:${roomCode}`).emit('coplay:game-selected', {
          roomCode,
          ...record,
        });
      },
    );

    socket.on(
      'coplay:invite',
      (
        payload: {
          targetSocketId?: string | null;
          targetUserId?: number | null;
          targetName?: string;
          roomCode: string;
          gameSlug?: string | null;
          gameTitle?: string | null;
          fromName: string;
          fromAvatarColor?: string;
        },
        ack?: (res: { ok: boolean; deliveredCount: number; offline: boolean }) => void,
      ) => {
        const roomCode = normalizeCallRoomCode(payload?.roomCode);
        if (!roomCode) {
          ack?.({ ok: false, deliveredCount: 0, offline: false });
          return;
        }

        const roomGame = coplayRoomGames.get(roomCode);
        const invitePayload = {
          inviteId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          roomCode,
          gameSlug: String(payload?.gameSlug || roomGame?.gameSlug || '').trim().slice(0, 120),
          gameTitle: String(payload?.gameTitle || roomGame?.gameTitle || '').trim().slice(0, 120),
          fromSocketId: socket.id,
          fromName: String(payload?.fromName || 'MTP Player').trim().slice(0, 48),
          fromAvatarColor: String(payload?.fromAvatarColor || '#0071e3').trim().slice(0, 24),
          createdAt: new Date().toISOString(),
        };

        const deliveredSockets = new Set<string>();
        if (payload?.targetSocketId && payload.targetSocketId !== socket.id) {
          if (io.sockets.sockets.has(payload.targetSocketId)) {
            io.to(payload.targetSocketId).emit('coplay:invite', invitePayload);
            deliveredSockets.add(payload.targetSocketId);
          }
        }
        if (typeof payload?.targetUserId === 'number' && payload.targetUserId > 0) {
          for (const entry of onlineUsers.values()) {
            if (
              entry.userId === payload.targetUserId &&
              entry.socketId !== socket.id &&
              !deliveredSockets.has(entry.socketId)
            ) {
              io.to(entry.socketId).emit('coplay:invite', invitePayload);
              deliveredSockets.add(entry.socketId);
            }
          }
        }

        ack?.({
          ok: true,
          deliveredCount: deliveredSockets.size,
          offline: deliveredSockets.size === 0,
        });
      },
    );

    socket.on(
      'coplay:invite-response',
      (payload: {
        toSocketId: string;
        inviteId?: string;
        roomCode: string;
        fromName: string;
        status: 'accepted' | 'declined';
      }) => {
        if (!payload?.toSocketId) return;
        io.to(payload.toSocketId).emit('coplay:invite-response', {
          inviteId: payload.inviteId || '',
          roomCode: normalizeCallRoomCode(payload.roomCode),
          fromName: String(payload.fromName || 'Friend').trim().slice(0, 48),
          status: payload.status === 'accepted' ? 'accepted' : 'declined',
        });
      },
    );

    socket.on('call:leave', () => {
      leaveAllCallRooms();
    });

    socket.on('disconnect', () => {
      onlineUsers.delete(socket.id);
      leaveAllCallRooms();
      broadcastPresence();
    });
  });

  return {
    io,
    getActiveStats: () => ({
      onlineUsersCount: onlineUsers.size,
      activeCallRoomsCount: callRooms.size,
      activeCallParticipants: Array.from(callRooms.values()).reduce((sum, m) => sum + m.size, 0),
    }),
  };
}
