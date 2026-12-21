import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EMOJI_GROUPS,
  STICKER_CATALOG,
  buildFriendCallRoomCode,
  buildFriendDmSlug,
  findStickerById,
  isJumboEmojiMessage,
  isValidChatMediaUrl,
  normalizeChatMessageType,
  parseReactionsMap,
  toggleReactionInMap,
} from './chatRichMedia';

test('emoji and sticker catalogs provide rich non-empty items with unique IDs', () => {
  assert.ok(EMOJI_GROUPS.length >= 3);
  assert.ok(STICKER_CATALOG.length >= 10);
  const stickerIds = new Set(STICKER_CATALOG.map((s) => s.id));
  assert.equal(stickerIds.size, STICKER_CATALOG.length);
  assert.equal(findStickerById('gg-crown')?.caption, 'GGWP!');
  assert.equal(findStickerById('missing-sticker'), null);
});

test('isJumboEmojiMessage matches 1-3 pure emojis and rejects mixed text', () => {
  assert.equal(isJumboEmojiMessage('🔥'), true);
  assert.equal(isJumboEmojiMessage('🎮🔥🎉'), true);
  assert.equal(isJumboEmojiMessage('  ❤️  '), true);
  assert.equal(isJumboEmojiMessage('GG 🔥'), false);
  assert.equal(isJumboEmojiMessage('hello world'), false);
  assert.equal(isJumboEmojiMessage('😀😃😄😁'), false);
});

test('parseReactionsMap and toggleReactionInMap handle add, remove, and serialization safely', () => {
  const initial = parseReactionsMap('{"🔥":["Maya Chen"],"invalid":"bad"}');
  assert.deepEqual(initial, { '🔥': ['Maya Chen'] });

  const added = toggleReactionInMap(initial, '🔥', 'Kieran Vance');
  assert.deepEqual(added['🔥'], ['Maya Chen', 'Kieran Vance']);

  const removed = toggleReactionInMap(added, '🔥', 'Maya Chen');
  assert.deepEqual(removed['🔥'], ['Kieran Vance']);

  const cleared = toggleReactionInMap(removed, '🔥', 'Kieran Vance');
  assert.equal('🔥' in cleared, false);
});

test('buildFriendDmSlug and buildFriendCallRoomCode create deterministic symmetric identifiers', () => {
  assert.equal(buildFriendDmSlug(5, 2), 'dm-2-5');
  assert.equal(buildFriendDmSlug(2, 5), 'dm-2-5');
  assert.equal(buildFriendDmSlug(null, 7), 'dm-guest-7');

  assert.equal(buildFriendCallRoomCode(4, 'Maya Chen'), 'DM-MAYACHEN-4');
  assert.equal(buildFriendCallRoomCode(12, 'Sana Kulkarni!'), 'DM-SANAKULKAR-12');
});

test('isValidChatMediaUrl and normalizeChatMessageType enforce safe media paths and types', () => {
  assert.equal(isValidChatMediaUrl('/uploads/173432-clip.mp4'), true);
  assert.equal(isValidChatMediaUrl('https://cdn.example.com/photo.png'), true);
  assert.equal(isValidChatMediaUrl('javascript:alert(1)'), false);

  assert.equal(normalizeChatMessageType('sticker', false, '', true, ''), 'sticker');
  assert.equal(normalizeChatMessageType('video', true, 'video/webm', false, 'clip'), 'video');
  assert.equal(normalizeChatMessageType('image', true, 'image/png', false, ''), 'image');
  assert.equal(normalizeChatMessageType('text', false, '', false, '🔥'), 'emoji');
  assert.equal(normalizeChatMessageType('text', false, '', false, 'Let us play!'), 'text');
});
