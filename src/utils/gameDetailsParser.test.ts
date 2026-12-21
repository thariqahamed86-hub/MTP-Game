import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeHtmlEntities,
  htmlToCleanParagraphs,
  isSeedGenericSpecs,
  mergeSystemSpecs,
  needsOfficialDetailsEnrichment,
  parseSteamPcRequirements,
  parseSteamSupportedLanguages,
  parseStorageSizeGb,
  splitDescriptionParagraphs,
} from './gameDetailsParser.ts';

describe('gameDetailsParser', () => {
  it('parses Steam pc_requirements HTML with OS *:, DirectX, Network, and Additional Notes', () => {
    const html = `
      <strong>Minimum:</strong><br>
      <ul class="bb_ul">
        <li>Requires a 64-bit processor and operating system<br></li>
        <li><strong>OS *:</strong> Windows 10 64 Bit, Windows 8.1 64 Bit<br></li>
        <li><strong>Processor:</strong> Intel Core 2 Quad CPU Q6600 @ 2.40GHz / AMD Phenom 9850<br></li>
        <li><strong>Memory:</strong> 4 GB RAM<br></li>
        <li><strong>Graphics:</strong> NVIDIA 9800 GT 1GB / AMD HD 4870 1GB (DX 10, 10.1, 11)<br></li>
        <li><strong>DirectX:</strong> Version 11<br></li>
        <li><strong>Network:</strong> Broadband Internet connection<br></li>
        <li><strong>Storage:</strong> 110 GB available space<br></li>
        <li><strong>Sound Card:</strong> 100% DirectX 10 compatible<br></li>
        <li><strong>Additional Notes:</strong> SSD required for optimal texture streaming</li>
      </ul>
    `;

    const parsed = parseSteamPcRequirements(html);
    assert.ok(parsed);
    assert.equal(parsed.os, 'Windows 10 64 Bit, Windows 8.1 64 Bit');
    assert.equal(parsed.cpu, 'Intel Core 2 Quad CPU Q6600 @ 2.40GHz / AMD Phenom 9850');
    assert.equal(parsed.ram, '4 GB RAM');
    assert.equal(parsed.gpu, 'NVIDIA 9800 GT 1GB / AMD HD 4870 1GB (DX 10, 10.1, 11)');
    assert.equal(parsed.directx, 'Version 11');
    assert.equal(parsed.network, 'Broadband Internet connection');
    assert.equal(parsed.storage, '110 GB available space');
    assert.equal(parsed.sound, '100% DirectX 10 compatible');
    assert.ok(parsed.notes?.includes('Requires a 64-bit processor'));
    assert.ok(parsed.notes?.includes('SSD required'));
  });

  it('extracts accurate GB storage values from GB, MB, and TB strings', () => {
    assert.equal(parseStorageSizeGb('110 GB available space'), 110);
    assert.equal(parseStorageSizeGb('70.5 GB SSD space'), 70.5);
    assert.equal(parseStorageSizeGb('500 MB available space'), 0.5);
    assert.equal(parseStorageSizeGb('1.5 TB NVMe'), 1536);
    assert.equal(parseStorageSizeGb('Unknown'), null);
  });

  it('parses Steam supported_languages stripping audio asterisks and footnotes', () => {
    const raw =
      'English<strong>*</strong>, French, Italian, German, Spanish - Spain, Japanese<strong>*</strong>, Korean, Simplified Chinese<br><strong>*</strong>languages with full audio support';
    const langs = parseSteamSupportedLanguages(raw);
    assert.deepEqual(langs, [
      'English',
      'French',
      'Italian',
      'German',
      'Spanish - Spain',
      'Japanese',
      'Korean',
      'Simplified Chinese',
    ]);
  });

  it('sanitizes Steam about_the_game HTML into safe multi-paragraph plain text with no raw tags', () => {
    const raw = `
      <script>alert('xss')</script>
      <img src="https://cdn.example.com/banner.jpg" />
      <p>Cyberpunk 2077 is an open-world, action-adventure RPG set in the megalopolis of Night City&trade;.</p>
      <h2 class="bb_tag">CREATE YOUR OWN CYBERPUNK</h2>
      <p>Become an urban outlaw equipped with cybernetic enhancements and build your legend on the streets of Night City.</p>
      <ul class="bb_ul">
        <li>Explore the dark future across six unique districts.</li>
        <li>Take on the riskiest job of your life &amp; chase a prototype implant.</li>
      </ul>
    `;

    const clean = htmlToCleanParagraphs(raw);
    assert.ok(!clean.includes('<script>'));
    assert.ok(!clean.includes('<img'));
    assert.ok(!clean.includes('alert('));
    assert.ok(clean.includes('Night City™'));
    assert.ok(clean.includes('CREATE YOUR OWN CYBERPUNK'));
    assert.ok(clean.includes('• Explore the dark future across six unique districts.'));
    assert.ok(clean.includes('& chase a prototype implant.'));
    assert.ok(splitDescriptionParagraphs(clean).length >= 3);
  });

  it('detects seeded generic specs vs authentic hardware specs', () => {
    const seededMin = JSON.stringify({
      os: 'Windows 10 64-bit / Ubuntu 22.04 LTS',
      cpu: 'Intel Core i5-8400 / AMD Ryzen 5 2600',
      ram: '12 GB RAM',
      gpu: 'NVIDIA GTX 1060 6GB / AMD RX 580',
      storage: '40 GB available space',
    });
    const realMin = JSON.stringify({
      os: 'Windows 10 64-bit',
      cpu: 'Core i7-6700 or Ryzen 5 1600',
      ram: '12 GB RAM',
      gpu: 'GeForce GTX 1060 6GB or Radeon RX 580 8GB or Arc A380',
      storage: '70 GB available space',
      directx: 'Version 12',
    });

    assert.equal(isSeedGenericSpecs(seededMin), true);
    assert.equal(isSeedGenericSpecs(realMin), false);
    assert.equal(
      needsOfficialDetailsEnrichment({
        description: 'Short seed description.',
        minSpecs: realMin,
        recSpecs: realMin,
      }),
      true,
    );
    assert.equal(
      needsOfficialDetailsEnrichment({
        description:
          'Cyberpunk 2077 is an open-world, action-adventure RPG set in the megalopolis of Night City.\n\nBecome an urban outlaw equipped with cybernetic enhancements and build your legend.',
        minSpecs: realMin,
        recSpecs: realMin,
      }),
      false,
    );
  });

  it('merges parsed specs with fallback without dropping optional fields', () => {
    const merged = mergeSystemSpecs(
      { os: 'Windows 10 64-bit', cpu: 'Intel Core i5-8400', directx: 'Version 12' },
      { os: 'Win 10', cpu: 'Quad Core', ram: '8 GB RAM', gpu: 'GTX 1060', storage: '50 GB' },
    );
    assert.equal(merged.os, 'Windows 10 64-bit');
    assert.equal(merged.ram, '8 GB RAM');
    assert.equal(merged.directx, 'Version 12');
    assert.equal(decodeHtmlEntities('Rockstar&#39;s &ldquo;GTA V&rdquo;'), 'Rockstar\'s “GTA V”');
  });
});
