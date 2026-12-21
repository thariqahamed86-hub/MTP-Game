import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAutoplayEmbedUrl,
  classifyTrailerUrl,
  dedupeMediaUrls,
  extractYouTubeId,
  formatResolutionTier,
  getHeroSlideAdvanceMs,
  getHighResImageChain,
  getPrimaryHighResUrl,
  isGenericPlaceholderAsset,
  isLowResSteamMoviePoster,
  isSafeMediaUrl,
  isSubHdPoster,
  normalizeGameSearchTitle,
  parseTrailerField,
  pickBestAutoplayTrailer,
  serializeTrailers,
} from './mediaHelpers';

test('media URL validator accepts https, assets, and safe /uploads while rejecting unsafe schemes', () => {
  assert.equal(isSafeMediaUrl('https://shared.akamai.steamstatic.com/header.jpg'), true);
  assert.equal(isSafeMediaUrl('/src/assets/images/hero_cyber_city.jpg'), true);
  assert.equal(isSafeMediaUrl('/assets/aistudio/logo.jpg'), true);
  assert.equal(isSafeMediaUrl('/uploads/17343299-a1b2c3d4.webp'), true);
  assert.equal(isSafeMediaUrl('/uploads/trailer-4k.mp4'), true);
  assert.equal(isSafeMediaUrl('/uploads/evil.svg'), false);
  assert.equal(isSafeMediaUrl('/uploads/../secret.png'), false);
  assert.equal(isSafeMediaUrl('javascript:alert(1)'), false);
  assert.equal(isSafeMediaUrl('http://insecure.example.com/a.jpg'), false);
});

test('YouTube URL extraction normalizes watch, short, and embed links', () => {
  assert.equal(extractYouTubeId('https://www.youtube.com/watch?v=MmB9b5njVbA'), 'MmB9b5njVbA');
  assert.equal(extractYouTubeId('https://youtu.be/e_E9W2vsRbQ'), 'e_E9W2vsRbQ');
  assert.equal(extractYouTubeId('https://www.youtube.com/embed/2gUtfBmw86Y'), '2gUtfBmw86Y');
  assert.equal(extractYouTubeId('https://example.com/not-yt'), null);
});

test('trailer classification supports HLS, MP4, and YouTube streams with maxres posters', () => {
  const hls = classifyTrailerUrl(
    'https://video.akamai.steamstatic.com/store_trailers/1245620/hls_264_master.m3u8',
    'Elden Ring Trailer',
  );
  assert.equal(hls?.kind, 'hls');

  const yt = classifyTrailerUrl('https://youtu.be/MmB9b5njVbA', 'Minecraft Trailer');
  assert.equal(yt?.kind, 'youtube');
  assert.ok(yt?.url.includes('/embed/MmB9b5njVbA'));
  assert.equal(yt?.poster, 'https://i.ytimg.com/vi/MmB9b5njVbA/maxresdefault.jpg');
});

test('getHighResImageChain upgrades Steam, YouTube, and Wikimedia assets with safe fallbacks', () => {
  const steamHero = getHighResImageChain(
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/271590/header.jpg?t=1765387725',
    'hero',
  );
  assert.deepEqual(steamHero, [
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/271590/library_hero_2x.jpg',
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/271590/library_hero.jpg',
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/271590/capsule_616x353.jpg',
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/271590/header.jpg?t=1765387725',
  ]);

  const steamCard = getHighResImageChain(
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/271590/header.jpg?t=1765387725',
    'card',
  );
  assert.equal(
    steamCard[0],
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/271590/capsule_616x353.jpg',
  );
  assert.equal(
    steamCard[steamCard.length - 1],
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/271590/header.jpg?t=1765387725',
  );

  const ytPoster = getHighResImageChain('https://i.ytimg.com/vi/MmB9b5njVbA/hqdefault.jpg', 'poster');
  assert.deepEqual(ytPoster, [
    'https://i.ytimg.com/vi/MmB9b5njVbA/maxresdefault.jpg',
    'https://i.ytimg.com/vi/MmB9b5njVbA/sddefault.jpg',
    'https://i.ytimg.com/vi/MmB9b5njVbA/hqdefault.jpg',
  ]);

  const steamShot = getPrimaryHighResUrl(
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/730/ss_abc.600x338.jpg',
    'screenshot',
  );
  assert.equal(
    steamShot,
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/730/ss_abc.1920x1080.jpg',
  );

  const wikiThumb = getPrimaryHighResUrl(
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a4/Minetest_logo.svg/960px-Minetest_logo.svg.png',
    'card',
  );
  assert.ok(wikiThumb.includes('/1920px-Minetest_logo.svg.png'));
});

test('resolution tier and low-res poster detectors classify dimensions accurately', () => {
  assert.equal(formatResolutionTier(3840, 2160), '4K UHD');
  assert.equal(formatResolutionTier(2560, 1440), '1440p QHD');
  assert.equal(formatResolutionTier(1920, 1080), '1080p FHD');
  assert.equal(formatResolutionTier(1280, 720), '720p HD');
  assert.equal(
    isLowResSteamMoviePoster(
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/257036516/movie.293x165.jpg',
    ),
    true,
  );
  assert.equal(
    isLowResSteamMoviePoster('https://i.ytimg.com/vi/MmB9b5njVbA/maxresdefault.jpg'),
    false,
  );
  assert.equal(
    isSubHdPoster(
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/257109786/movie_600x337.jpg',
    ),
    true,
  );
  assert.equal(
    isSubHdPoster(
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/271590/ss_abc.1920x1080.jpg',
    ),
    false,
  );
});

test('parseTrailerField and serializeTrailers round-trip multiple trailers and deduplicate', () => {
  const serialized = serializeTrailers([
    {
      title: 'Official Launch Trailer',
      url: 'https://video.akamai.steamstatic.com/store_trailers/1091500/hls_264_master.m3u8',
      kind: 'hls',
    },
    {
      title: 'Official Launch Trailer',
      url: 'https://video.akamai.steamstatic.com/store_trailers/1091500/hls_264_master.m3u8',
      kind: 'hls',
    },
    {
      title: 'Gameplay Overview',
      url: 'https://www.youtube.com/watch?v=e_E9W2vsRbQ',
      kind: 'youtube',
    },
  ]);

  const parsed = parseTrailerField(serialized);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].kind, 'hls');
  assert.equal(parsed[1].kind, 'youtube');
  assert.equal(parsed[1].poster, 'https://i.ytimg.com/vi/e_E9W2vsRbQ/maxresdefault.jpg');
});

test('dedupeMediaUrls and title normalization work deterministically', () => {
  const urls = dedupeMediaUrls([
    'https://cdn.example.com/1.jpg',
    'https://cdn.example.com/1.jpg',
    'javascript:void(0)',
    'https://cdn.example.com/2.jpg',
  ]);
  assert.deepEqual(urls, ['https://cdn.example.com/1.jpg', 'https://cdn.example.com/2.jpg']);
  assert.equal(isGenericPlaceholderAsset('/src/assets/images/hero_cyber_city.jpg'), true);
  assert.equal(isGenericPlaceholderAsset('https://shared.akamai.steamstatic.com/header.jpg'), false);
  assert.equal(normalizeGameSearchTitle('Elden Ring: Shadow of the Erdtree'), 'Elden Ring');
  assert.equal(normalizeGameSearchTitle('Resident Evil 4 Remake'), 'Resident Evil 4');
});

test('pickBestAutoplayTrailer respects admin-selected trailer order and rejects unsafe URLs', () => {
  const best = pickBestAutoplayTrailer([
    { title: 'Bad', url: 'javascript:alert(1)', kind: 'mp4' },
    { title: 'YT', url: 'https://www.youtube.com/embed/MmB9b5njVbA', kind: 'youtube' },
    {
      title: 'Steam HLS',
      url: 'https://video.akamai.steamstatic.com/store_trailers/271590/hls_264_master.m3u8',
      kind: 'hls',
    },
  ]);
  assert.equal(best?.kind, 'youtube');
  assert.equal(pickBestAutoplayTrailer([]), null);

  const hlsFirst = pickBestAutoplayTrailer([
    {
      title: 'Steam HLS',
      url: 'https://video.akamai.steamstatic.com/store_trailers/271590/hls_264_master.m3u8',
      kind: 'hls',
    },
    { title: 'YT', url: 'https://www.youtube.com/embed/MmB9b5njVbA', kind: 'youtube' },
  ]);
  assert.equal(hlsFirst?.kind, 'hls');
});

test('buildAutoplayEmbedUrl and getHeroSlideAdvanceMs generate valid autoplay settings', () => {
  const mutedYt = buildAutoplayEmbedUrl('https://www.youtube.com/watch?v=MmB9b5njVbA', true);
  assert.ok(mutedYt.includes('autoplay=1'));
  assert.ok(mutedYt.includes('mute=1'));
  assert.ok(mutedYt.includes('playlist=MmB9b5njVbA'));
  assert.ok(mutedYt.includes('loop=1'));

  const unmutedYt = buildAutoplayEmbedUrl('https://www.youtube.com/embed/MmB9b5njVbA', false);
  assert.ok(unmutedYt.includes('mute=0'));

  assert.equal(getHeroSlideAdvanceMs(true, false), 24000);
  assert.equal(getHeroSlideAdvanceMs(false, false), 9000);
  assert.equal(getHeroSlideAdvanceMs(true, true), 0);
});

