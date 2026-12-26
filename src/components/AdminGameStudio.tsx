import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileArchive,
  Film,
  Gamepad2,
  Globe,
  Image as ImageIcon,
  Layers,
  Link2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Star,
  Store,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/firebase';
import { BrowserGamePlayerModal } from './BrowserGamePlayerModal';
import {
  NintendoIcon,
  PlayStationIcon,
  SteamPcIcon,
  XboxIcon,
} from './PlatformIcons';
import {
  getPackageFileExt,
  isValidBrowserGameUrl,
  isValidDownloadPackageUrl,
} from '../utils/browserGameZip';
import { useCurrency } from '../context/CurrencyContext';
import { FEATURED_HERO_LIMIT } from '../utils/catalogueLogic';
import {
  ADMIN_GENRES,
  ADMIN_PLATFORMS,
  buildAdminGamePayload,
  createEmptyAdminGameForm,
  formatUsdCentsToCurrencyInput,
  gameToAdminFormState,
  type AdminGameFormState,
} from '../utils/adminGameForm';
import {
  convertCurrencyInputToUsdCents,
  formatGamePrice,
  validateGameInput,
  validateSafeUrl,
} from '../utils/catalogueLogic';
import { classifyTrailerUrl, formatResolutionTier, isSafeMediaUrl } from '../utils/mediaHelpers';
import {
  OFFICIAL_STORE_SLOTS,
  buildOfficialStoreSearchPresets,
  inferStoreLabelFromUrl,
  isMtpDirectSlot,
  pickPrimaryStoreUrl,
} from '../utils/storeConnections';
import { ResilientImage } from './BrandMark';
import type {
  ExternalStoreSlotKey,
  GameItem,
  MtpDirectSlotKey,
  StoreConnection,
  StoreEcosystemKey,
  SystemSpecs,
} from '../types/mtp';

export interface AdminStudioEditTarget {
  gameId: number;
  tab: StudioTab;
  scrollToTrailers?: boolean;
  nonce: number;
}

interface AdminGameStudioProps {
  games: GameItem[];
  onRefreshCatalogue: () => Promise<void>;
  onReloadAnalytics: () => Promise<void>;
  onNotify: (msg: string) => void;
  initialEditTarget?: AdminStudioEditTarget | null;
}

type StudioTab = 'details' | 'media' | 'specs';

const SPEC_FIELDS: Array<{ key: keyof SystemSpecs; label: string; placeholder: string }> = [
  { key: 'os', label: 'Operating System', placeholder: 'Windows 11 (64-bit) / Ubuntu 24.04' },
  { key: 'cpu', label: 'Processor (CPU)', placeholder: 'Intel Core i7-12700K / AMD Ryzen 7 5800X' },
  { key: 'ram', label: 'Memory (RAM)', placeholder: '16 GB RAM' },
  { key: 'gpu', label: 'Graphics (GPU)', placeholder: 'NVIDIA RTX 3070 / AMD RX 6800 XT' },
  { key: 'storage', label: 'Storage', placeholder: '45 GB NVMe SSD space' },
  { key: 'directx', label: 'Graphics API / DirectX', placeholder: 'DirectX 12 / Vulkan 1.3' },
  { key: 'network', label: 'Network', placeholder: 'Broadband Internet connection' },
  { key: 'sound', label: 'Sound Card', placeholder: 'DirectX compatible audio device' },
  { key: 'notes', label: 'Additional Notes', placeholder: 'SSD recommended for 4K textures' },
];

export function AdminGameStudio({
  games,
  onRefreshCatalogue,
  onReloadAnalytics,
  onNotify,
  initialEditTarget = null,
}: AdminGameStudioProps) {
  const { currency, meta } = useCurrency();
  const [studioTab, setStudioTab] = useState<StudioTab>('details');
  const [form, setForm] = useState<AdminGameFormState>(() => createEmptyAdminGameForm());
  const [saving, setSaving] = useState(false);
  const [syncingMedia, setSyncingMedia] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<string | null>(null);
  const [gameSearch, setGameSearch] = useState('');
  const [catalogueFilter, setCatalogueFilter] = useState<'all' | 'featured' | 'upcoming' | 'free' | 'paid'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const featuredCount = games.filter((g) => g.isFeatured).length;

  // Media & store draft inputs
  const [screenshotUrlDraft, setScreenshotUrlDraft] = useState('');
  const [trailerTitleDraft, setTrailerTitleDraft] = useState('');
  const [trailerUrlDraft, setTrailerUrlDraft] = useState('');
  const [trailerPosterDraft, setTrailerPosterDraft] = useState('');
  const [editingTrailerIdx, setEditingTrailerIdx] = useState<number | null>(null);
  const [editTrailerTitle, setEditTrailerTitle] = useState('');
  const [editTrailerUrl, setEditTrailerUrl] = useState('');
  const [editTrailerPoster, setEditTrailerPoster] = useState('');
  const [customStoreLabelDraft, setCustomStoreLabelDraft] = useState('');
  const [customStoreUrlDraft, setCustomStoreUrlDraft] = useState('');
  const [storePriceDrafts, setStorePriceDrafts] = useState<
    Partial<Record<Exclude<StoreEcosystemKey, 'custom'>, string>>
  >({});
  const [previewDimensions, setPreviewDimensions] = useState<Record<string, { w: number; h: number }>>({});
  const [zipBundleInfo, setZipBundleInfo] = useState<{ fileCount: number; sizeBytes: number } | null>(null);
  const [desktopPkgInfo, setDesktopPkgInfo] = useState<{
    fileCount: number;
    sizeBytes: number;
    exeName?: string | null;
  } | null>(null);
  const [previewPlayOpen, setPreviewPlayOpen] = useState(false);

  // Refs for file pickers
  const coverFileRef = useRef<HTMLInputElement>(null);
  const heroFileRef = useRef<HTMLInputElement>(null);
  const screenshotsFileRef = useRef<HTMLInputElement>(null);
  const videoFileRef = useRef<HTMLInputElement>(null);
  const featuredAutoplayVideoRef = useRef<HTMLInputElement>(null);
  const trailerPosterFileRef = useRef<HTMLInputElement>(null);
  const editTrailerVideoRef = useRef<HTMLInputElement>(null);
  const editTrailerPosterRef = useRef<HTMLInputElement>(null);
  const browserZipFileRef = useRef<HTMLInputElement>(null);
  const studioTopRef = useRef<HTMLDivElement>(null);

  const isEditing = form.id !== null;
  const mediaAssetCount =
    (form.coverArt ? 1 : 0) +
    (form.heroBanner ? 1 : 0) +
    form.screenshots.length +
    form.trailers.length +
    (form.browserGameUrl ? 1 : 0) +
    (form.downloadPackageUrl ? 1 : 0);

  const uploadMediaFile = async (
    file: File,
    targetKey: string,
  ): Promise<{ url: string; kind: 'image' | 'video'; mimeType: string; sizeBytes: number } | null> => {
    setUploadingTarget(targetKey);
    try {
      const res = await apiFetch('/api/admin/upload', {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'application/octet-stream',
          'X-Filename': encodeURIComponent(file.name),
        },
        body: file,
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || `Failed uploading ${file.name}.`);
        return null;
      }
      return data as { url: string; kind: 'image' | 'video'; mimeType: string; sizeBytes: number };
    } catch {
      onNotify(`Upload failed for ${file.name}.`);
      return null;
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const uploaded = await uploadMediaFile(file, 'cover');
    if (uploaded?.kind === 'image') {
      setForm((prev) => ({
        ...prev,
        coverArt: uploaded.url,
        heroBanner: prev.heroBanner || uploaded.url,
      }));
      onNotify('Cover artwork uploaded.');
    }
  };

  const handleHeroUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const uploaded = await uploadMediaFile(file, 'hero');
    if (uploaded?.kind === 'image') {
      setForm((prev) => ({
        ...prev,
        heroBanner: uploaded.url,
        coverArt: prev.coverArt || uploaded.url,
      }));
      onNotify('Hero banner uploaded.');
    }
  };

  const handleScreenshotsUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const uploadedUrls: string[] = [];
    for (const file of files) {
      const uploaded = await uploadMediaFile(file, 'screenshots');
      if (uploaded?.kind === 'image') {
        uploadedUrls.push(uploaded.url);
      }
    }
    if (uploadedUrls.length) {
      setForm((prev) => ({
        ...prev,
        screenshots: [...prev.screenshots, ...uploadedUrls.filter((u) => !prev.screenshots.includes(u))],
      }));
      onNotify(`Uploaded ${uploadedUrls.length} screenshot${uploadedUrls.length > 1 ? 's' : ''}.`);
    }
  };

  const handleTrailerPosterUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const uploaded = await uploadMediaFile(file, 'trailer-poster');
    if (uploaded?.kind === 'image') {
      setTrailerPosterDraft(uploaded.url);
      onNotify('Trailer poster image uploaded.');
    }
  };

  const handleVideoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const uploaded = await uploadMediaFile(file, 'video');
    if (uploaded?.kind === 'video') {
      const title =
        trailerTitleDraft.trim() ||
        file.name.replace(/\.(mp4|webm)$/i, '').replace(/[_-]+/g, ' ').trim() ||
        `${form.title || 'Gameplay'} Video`;
      const poster = isSafeMediaUrl(trailerPosterDraft)
        ? trailerPosterDraft.trim()
        : isSafeMediaUrl(form.heroBanner)
          ? form.heroBanner.trim()
          : undefined;
      const classified = classifyTrailerUrl(uploaded.url, title, poster);
      if (classified) {
        setForm((prev) => ({ ...prev, trailers: [...prev.trailers, classified] }));
        setTrailerTitleDraft('');
        setTrailerPosterDraft('');
        onNotify(`Uploaded video "${title}" (${(uploaded.sizeBytes / (1024 * 1024)).toFixed(1)} MB).`);
      }
    }
  };

  const handleFeaturedAutoplayUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const uploaded = await uploadMediaFile(file, 'featured-video');
    if (uploaded?.kind === 'video') {
      const title =
        file.name.replace(/\.(mp4|webm)$/i, '').replace(/[_-]+/g, ' ').trim() ||
        `${form.title || 'Featured'} Autoplay Trailer`;
      const poster = isSafeMediaUrl(form.heroBanner) ? form.heroBanner.trim() : undefined;
      const classified = classifyTrailerUrl(uploaded.url, title, poster);
      if (classified) {
        setForm((prev) => ({
          ...prev,
          trailers: [classified, ...prev.trailers.filter((item) => item.url !== classified.url)],
        }));
        setEditingTrailerIdx(null);
        onNotify(
          `Set "${title}" (${(uploaded.sizeBytes / (1024 * 1024)).toFixed(1)} MB) as Featured Autoplay. Click Save Changes.`,
        );
      }
    }
  };

  const handleEditTrailerVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const uploaded = await uploadMediaFile(file, 'edit-video');
    if (uploaded?.kind === 'video') {
      setEditTrailerUrl(uploaded.url);
      if (!editTrailerTitle.trim()) {
        setEditTrailerTitle(
          file.name.replace(/\.(mp4|webm)$/i, '').replace(/[_-]+/g, ' ').trim() ||
            `${form.title || 'Gameplay'} Video`,
        );
      }
      onNotify(`Video file uploaded (${(uploaded.sizeBytes / (1024 * 1024)).toFixed(1)} MB). Click Apply, then Save Changes.`);
    }
  };

  const handleEditTrailerPosterUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const uploaded = await uploadMediaFile(file, 'edit-trailer-poster');
    if (uploaded?.kind === 'image') {
      setEditTrailerPoster(uploaded.url);
      onNotify('Poster image uploaded. Click Apply, then Save Changes.');
    }
  };

  const handleBrowserZipUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingTarget('browser-zip');
    try {
      const res = await apiFetch('/api/admin/upload-game-file', {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'application/octet-stream',
          'X-Filename': encodeURIComponent(file.name),
        },
        body: file,
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || `Failed uploading ${file.name}.`);
        return;
      }

      if (data.kind === 'browser-html5') {
        setZipBundleInfo({
          fileCount: Number(data.fileCount) || 1,
          sizeBytes: Number(data.sizeBytes) || file.size,
        });
        setForm((prev) => ({
          ...prev,
          browserGameUrl: String(data.browserUrl || data.url || ''),
          platforms: prev.platforms.includes('Browser')
            ? prev.platforms
            : [...prev.platforms, 'Browser'],
        }));
        onNotify(
          `Browser game unpacked (${data.fileCount} files, entry: ${data.entryFile}). Save or publish to go live.`,
        );
      } else {
        setDesktopPkgInfo({
          fileCount: Number(data.fileCount) || 1,
          sizeBytes: Number(data.sizeBytes) || file.size,
          exeName: data.exeName || null,
        });
        setForm((prev) => ({
          ...prev,
          downloadPackageUrl: String(data.downloadUrl || ''),
          packageChecksum: String(data.checksum || prev.packageChecksum || ''),
          platforms: prev.platforms.includes('Windows')
            ? prev.platforms
            : [...prev.platforms, 'Windows'],
        }));
        onNotify(
          data.exeName
            ? `Windows build uploaded (${data.exeName} verified with SHA-256). Players will get a direct Download button.`
            : `Game archive uploaded (${data.fileCount} files, SHA-256 verified). Save or publish to go live.`,
        );
      }
    } catch {
      onNotify(`Upload failed for ${file.name}.`);
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleAddScreenshotUrl = () => {
    const clean = screenshotUrlDraft.trim();
    if (!isSafeMediaUrl(clean)) {
      onNotify('Screenshot URL must use https://, /assets/, or /uploads/.');
      return;
    }
    setForm((prev) => ({
      ...prev,
      screenshots: prev.screenshots.includes(clean) ? prev.screenshots : [...prev.screenshots, clean],
    }));
    setScreenshotUrlDraft('');
  };

  const handleAddTrailerUrl = () => {
    const cleanUrl = trailerUrlDraft.trim();
    const title = trailerTitleDraft.trim() || `${form.title || 'Official'} Trailer`;
    const poster = isSafeMediaUrl(trailerPosterDraft)
      ? trailerPosterDraft.trim()
      : isSafeMediaUrl(form.heroBanner)
        ? form.heroBanner.trim()
        : undefined;
    const classified = classifyTrailerUrl(cleanUrl, title, poster);
    if (!classified) {
      onNotify('Enter a valid YouTube link, HLS (.m3u8) stream, or HTTPS / uploaded MP4/WebM video URL.');
      return;
    }
    setForm((prev) => {
      if (prev.trailers.some((t) => t.url === classified.url)) return prev;
      return { ...prev, trailers: [...prev.trailers, classified] };
    });
    setTrailerTitleDraft('');
    setTrailerUrlDraft('');
    setTrailerPosterDraft('');
  };

  const togglePlatform = (platform: string) => {
    setForm((prev) => {
      const exists = prev.platforms.includes(platform);
      const next = exists
        ? prev.platforms.filter((p) => p !== platform)
        : [...prev.platforms, platform];
      return { ...prev, platforms: next.length ? next : ['Windows'] };
    });
  };

  const handleEditGame = (game: GameItem) => {
    setForm(gameToAdminFormState(game, currency));
    setStorePriceDrafts({});
    setZipBundleInfo(null);
    setDesktopPkgInfo(null);
    setEditingTrailerIdx(null);
    setStudioTab('details');
    studioTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  useEffect(() => {
    setStorePriceDrafts({});
  }, [currency]);

  useEffect(() => {
    if (!initialEditTarget) return;
    const match = games.find((g) => g.id === initialEditTarget.gameId);
    if (!match) return;
    setForm(gameToAdminFormState(match, currency));
    setStorePriceDrafts({});
    setZipBundleInfo(null);
    setDesktopPkgInfo(null);
    setEditingTrailerIdx(null);
    setStudioTab(initialEditTarget.tab);
    if (initialEditTarget.scrollToTrailers) {
      window.setTimeout(() => {
        document
          .getElementById('admin-trailers-section')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 120);
    } else {
      studioTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [initialEditTarget?.nonce]);

  const handleResetForm = () => {
    setForm(createEmptyAdminGameForm());
    setStorePriceDrafts({});
    setZipBundleInfo(null);
    setDesktopPkgInfo(null);
    setScreenshotUrlDraft('');
    setTrailerTitleDraft('');
    setTrailerUrlDraft('');
    setTrailerPosterDraft('');
    setEditingTrailerIdx(null);
    setCustomStoreLabelDraft('');
    setCustomStoreUrlDraft('');
    setStudioTab('details');
  };

  const orderedStoreSlots = [...OFFICIAL_STORE_SLOTS].sort((a, b) => {
    const order: Record<string, number> = {
      steam: 1,
      playstation: 2,
      xbox: 3,
      nintendo: 4,
      epic: 5,
      website: 6,
    };
    return (order[a.key] ?? 9) - (order[b.key] ?? 9);
  });

  const renderSlotIcon = (key: StoreEcosystemKey) => {
    switch (key) {
      case 'steam':
        return <SteamPcIcon className="h-3.5 w-3.5 text-sky-400" />;
      case 'playstation':
        return <PlayStationIcon className="h-3.5 w-3.5 text-blue-400" />;
      case 'xbox':
        return <XboxIcon className="h-3.5 w-3.5 text-emerald-400" />;
      case 'nintendo':
        return <NintendoIcon className="h-3.5 w-3.5 text-rose-400" />;
      case 'epic':
        return <Store className="h-3.5 w-3.5 text-zinc-300" />;
      case 'website':
        return <Globe className="h-3.5 w-3.5 text-violet-400" />;
      default:
        return <Link2 className="h-3.5 w-3.5 text-zinc-400" />;
    }
  };

  const getStoreSlot = (key: StoreEcosystemKey) =>
    form.storeLinks.find((c) => c.platform === key);

  const getStoreSlotValue = (key: StoreEcosystemKey) => getStoreSlot(key)?.url || '';

  const getStoreSlotPriceDraft = (key: Exclude<StoreEcosystemKey, 'custom'>): string => {
    if (Object.prototype.hasOwnProperty.call(storePriceDrafts, key)) {
      return storePriceDrafts[key] ?? '';
    }
    const existing = getStoreSlot(key);
    if (typeof existing?.customPriceCents !== 'number' || !Number.isFinite(existing.customPriceCents)) {
      return '';
    }
    return existing.customPriceCents <= 0
      ? '0'
      : formatUsdCentsToCurrencyInput(existing.customPriceCents, currency);
  };

  const updateStoreSlotUrl = (key: ExternalStoreSlotKey, label: string, rawUrl: string) => {
    setForm((prev) => {
      const existing = prev.storeLinks.find((c) => c.platform === key);
      const others = prev.storeLinks.filter((c) => c.platform !== key);
      const hasOverride = typeof existing?.customPriceCents === 'number';
      const nextLinks: StoreConnection[] =
        rawUrl.trim() || hasOverride
          ? [
              {
                ...(existing || {}),
                platform: key,
                label: existing?.label || label,
                url: rawUrl,
              },
              ...others,
            ]
          : others;
      const validLinks = nextLinks.filter(
        (c) => !isMtpDirectSlot(c.platform) && validateSafeUrl(c.url.trim()),
      );
      return {
        ...prev,
        storeLinks: nextLinks,
        officialStoreUrl: validLinks.length > 0 ? pickPrimaryStoreUrl(validLinks, '') : '',
      };
    });
  };

  const updateStoreSlotPrice = (
    key: Exclude<StoreEcosystemKey, 'custom'>,
    label: string,
    rawPrice: string,
  ) => {
    setStorePriceDrafts((prev) => ({ ...prev, [key]: rawPrice }));
    const trimmed = rawPrice.trim();
    setForm((prev) => {
      const existing = prev.storeLinks.find((c) => c.platform === key);
      const others = prev.storeLinks.filter((c) => c.platform !== key);
      if (trimmed === '') {
        if (existing && existing.url.trim()) {
          const { customPriceCents: _p, customDiscountPercent: _d, ...rest } = existing;
          return { ...prev, storeLinks: [rest, ...others] };
        }
        return { ...prev, storeLinks: others };
      }
      const parsed = Number(trimmed);
      if (!Number.isFinite(parsed) || parsed < 0) return prev;
      const nextCents = parsed === 0 ? 0 : convertCurrencyInputToUsdCents(parsed, currency);
      const nextEntry: StoreConnection = {
        platform: key,
        label: existing?.label || label,
        url: existing?.url || '',
        customPriceCents: nextCents,
      };
      if (nextCents > 0 && typeof existing?.customDiscountPercent === 'number' && existing.customDiscountPercent > 0) {
        nextEntry.customDiscountPercent = existing.customDiscountPercent;
      }
      return { ...prev, storeLinks: [nextEntry, ...others] };
    });
  };

  const updateStoreSlotDiscount = (
    key: Exclude<StoreEcosystemKey, 'custom'>,
    label: string,
    rawDiscount: string,
  ) => {
    const trimmed = rawDiscount.trim();
    const clamped = trimmed === '' ? 0 : Math.max(0, Math.min(95, Math.floor(Number(trimmed) || 0)));
    setForm((prev) => {
      const existing = prev.storeLinks.find((c) => c.platform === key);
      if (!existing || typeof existing.customPriceCents !== 'number' || existing.customPriceCents <= 0) {
        return prev;
      }
      const others = prev.storeLinks.filter((c) => c.platform !== key);
      const nextEntry: StoreConnection = {
        ...existing,
        platform: key,
        label: existing.label || label,
      };
      if (clamped > 0) {
        nextEntry.customDiscountPercent = clamped;
      } else {
        delete nextEntry.customDiscountPercent;
      }
      return { ...prev, storeLinks: [nextEntry, ...others] };
    });
  };

  const clearStoreSlotPrice = (key: Exclude<StoreEcosystemKey, 'custom'>) => {
    setStorePriceDrafts((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setForm((prev) => {
      const existing = prev.storeLinks.find((c) => c.platform === key);
      if (!existing) return prev;
      const others = prev.storeLinks.filter((c) => c.platform !== key);
      if (existing.url.trim()) {
        const { customPriceCents: _p, customDiscountPercent: _d, ...rest } = existing;
        return { ...prev, storeLinks: [rest, ...others] };
      }
      return { ...prev, storeLinks: others };
    });
  };

  const handleAddCustomStoreLink = () => {
    const cleanUrl = customStoreUrlDraft.trim();
    if (!validateSafeUrl(cleanUrl)) {
      onNotify('Enter a valid http(s) store link URL.');
      return;
    }
    const label = customStoreLabelDraft.trim() || inferStoreLabelFromUrl(cleanUrl, 'custom');
    setForm((prev) => {
      if (prev.storeLinks.some((c) => c.url.toLowerCase() === cleanUrl.toLowerCase())) {
        return prev;
      }
      const nextLinks: StoreConnection[] = [
        ...prev.storeLinks,
        { platform: 'custom', label: label.slice(0, 48), url: cleanUrl },
      ];
      return {
        ...prev,
        storeLinks: nextLinks,
        officialStoreUrl: prev.officialStoreUrl || pickPrimaryStoreUrl(nextLinks, ''),
      };
    });
    setCustomStoreLabelDraft('');
    setCustomStoreUrlDraft('');
  };

  const handleRemoveCustomStoreLink = (url: string) => {
    setForm((prev) => {
      const nextLinks = prev.storeLinks.filter((c) => c.url !== url);
      const validLinks = nextLinks.filter((c) => validateSafeUrl(c.url.trim()));
      return {
        ...prev,
        storeLinks: nextLinks,
        officialStoreUrl: validLinks.length > 0 ? pickPrimaryStoreUrl(validLinks, '') : '',
      };
    });
  };

  const handleFillStoreSearchPresets = () => {
    if (!form.title.trim()) {
      onNotify('Enter a Game Title first to auto-fill official store search links.');
      return;
    }
    const presets = buildOfficialStoreSearchPresets(form.title, form.developer);
    setForm((prev) => {
      const nextLinks = [...prev.storeLinks];
      let added = 0;
      for (const slot of orderedStoreSlots) {
        const key = slot.key as ExternalStoreSlotKey;
        const existingIdx = nextLinks.findIndex((c) => c.platform === key);
        if (existingIdx < 0 || !nextLinks[existingIdx].url.trim()) {
          const prevEntry = existingIdx >= 0 ? nextLinks[existingIdx] : undefined;
          const entry: StoreConnection = {
            ...(prevEntry || {}),
            platform: key,
            label: prevEntry?.label || slot.label,
            url: presets[key],
          };
          if (existingIdx >= 0) nextLinks[existingIdx] = entry;
          else nextLinks.push(entry);
          added += 1;
        }
      }
      if (added > 0) {
        onNotify(`Filled ${added} empty official store search link${added > 1 ? 's' : ''}.`);
      }
      return {
        ...prev,
        storeLinks: nextLinks,
        officialStoreUrl: prev.officialStoreUrl || pickPrimaryStoreUrl(nextLinks, ''),
      };
    });
  };

  const connectedStoreCount = form.storeLinks.filter(
    (c) => !isMtpDirectSlot(c.platform) && validateSafeUrl(c.url.trim()),
  ).length;
  const customStoreLinks = form.storeLinks.filter((c) => c.platform === 'custom');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = buildAdminGamePayload(form, currency);
    const check = validateGameInput({
      title: payload.title,
      genre: payload.genre,
      developer: payload.developer,
      publisher: payload.publisher,
      description: payload.description,
      officialStoreUrl: payload.officialStoreUrl,
      browserGameUrl: payload.browserGameUrl,
      downloadPackageUrl: payload.downloadPackageUrl,
      priceCents: payload.priceCents,
    });
    if (!check.valid) {
      setStudioTab('details');
      onNotify(check.errors.join(' '));
      return;
    }

    setSaving(true);
    try {
      const endpoint = isEditing ? `/api/admin/games/${form.id}` : '/api/admin/games';
      const method = isEditing ? 'PATCH' : 'POST';
      const res = await apiFetch(endpoint, {
        method,
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Could not save game.');
        return;
      }

      await Promise.all([onRefreshCatalogue(), onReloadAnalytics()]);
      if (isEditing) {
        setForm(gameToAdminFormState(data.game as GameItem, currency));
        setStorePriceDrafts({});
        onNotify(`Saved all changes for "${data.game.title}".`);
      } else {
        handleResetForm();
        onNotify(`Published "${data.game.title}" to MTP Games.`);
      }
    } catch {
      onNotify('Network error while saving game.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGame = async (id: number, title: string) => {
    const res = await apiFetch(`/api/admin/games/${id}`, { method: 'DELETE' });
    if (res.ok) {
      if (form.id === id) {
        handleResetForm();
      }
      await Promise.all([onRefreshCatalogue(), onReloadAnalytics()]);
      onNotify(`Deleted "${title}" from catalogue.`);
    }
  };

  const handleHydrateMedia = async () => {
    setSyncingMedia(true);
    try {
      const res = await apiFetch('/api/admin/media/sync', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Media sync failed.');
        return;
      }
      await onRefreshCatalogue();
      onNotify(
        `Media sync finished: ${data.enriched ?? 0} enriched, ${data.skipped ?? 0} skipped.`,
      );
    } catch {
      onNotify('Unable to sync external media.');
    } finally {
      setSyncingMedia(false);
    }
  };

  const filteredGames = games.filter((g) => {
    if (catalogueFilter === 'featured' && !g.isFeatured) return false;
    if (catalogueFilter === 'upcoming' && !g.isUpcoming) return false;
    if (catalogueFilter === 'free' && !g.isFree) return false;
    if (catalogueFilter === 'paid' && g.isFree) return false;
    if (!gameSearch.trim()) return true;
    const q = gameSearch.trim().toLowerCase();
    return (
      g.title.toLowerCase().includes(q) ||
      g.genre.toLowerCase().includes(q) ||
      g.developer.toLowerCase().includes(q)
    );
  });

  const renderDimTag = (key: string) => {
    const dims = previewDimensions[key];
    if (!dims || !dims.w || !dims.h) return null;
    const tier = formatResolutionTier(dims.w, dims.h);
    return (
      <span className="font-mono-tabular rounded bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur">
        {dims.w}×{dims.h} {tier ? `· ${tier}` : ''}
      </span>
    );
  };

  const hasValidBrowserZip = isValidBrowserGameUrl(form.browserGameUrl);
  const hasValidDownloadPkg = isValidDownloadPackageUrl(form.downloadPackageUrl);
  const hasAnyGameFile = hasValidBrowserZip || hasValidDownloadPkg;

  const renderMtpPriceRow = (
    slotKey: MtpDirectSlotKey,
    label: string,
    defaultLabel: string,
    accentClass: string,
  ) => {
    const slotEntry = getStoreSlot(slotKey);
    const priceDraft = getStoreSlotPriceDraft(slotKey);
    const hasPriceOverride = typeof slotEntry?.customPriceCents === 'number';
    const isPaidOverride = hasPriceOverride && (slotEntry?.customPriceCents ?? 0) > 0;
    const discountValue = isPaidOverride ? String(slotEntry?.customDiscountPercent ?? 0) : '';
    const fallbackHint = form.isFree
      ? 'Uses game price (Free)'
      : `Uses game price (${meta.symbol}${form.priceInput || '0'})`;

    return (
      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <span className={`text-[11px] font-medium ${accentClass}`}>
          {label} ({meta.code} {meta.symbol})
        </span>
        <div className="relative w-44 min-w-[140px] flex-1 sm:flex-none">
          <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-zinc-400">
            {meta.symbol}
          </span>
          <input
            id={`store-price-${slotKey}`}
            data-testid={`store-price-${slotKey}`}
            type="number"
            min="0"
            step={meta.decimals === 0 ? '1' : '0.01'}
            aria-label={`${defaultLabel} price (${meta.code})`}
            value={priceDraft}
            onChange={(e) => updateStoreSlotPrice(slotKey, defaultLabel, e.target.value)}
            placeholder={fallbackHint}
            className="h-8 w-full rounded-md border border-zinc-300 bg-white pl-6 pr-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-[#10101A] dark:text-white dark:placeholder:text-zinc-500"
          />
        </div>
        <div className="relative w-[72px] shrink-0">
          <input
            id={`store-discount-${slotKey}`}
            data-testid={`store-discount-${slotKey}`}
            type="number"
            min="0"
            max="95"
            step="1"
            disabled={!isPaidOverride}
            aria-label={`${defaultLabel} discount percent`}
            value={discountValue}
            onChange={(e) => updateStoreSlotDiscount(slotKey, defaultLabel, e.target.value)}
            placeholder="0"
            className="h-8 w-full rounded-md border border-zinc-300 bg-white pl-2 pr-5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-violet-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700 dark:bg-[#10101A] dark:text-white dark:placeholder:text-zinc-500"
          />
          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-zinc-400">
            %
          </span>
        </div>
        {hasPriceOverride && (
          <>
            <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
              {slotEntry?.customPriceCents === 0 ? 'Free' : 'Custom'}
            </span>
            <button
              type="button"
              onClick={() => clearStoreSlotPrice(slotKey)}
              title={`Reset ${defaultLabel} to base game price`}
              aria-label={`Reset ${defaultLabel} price to base game price`}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-300 bg-white text-zinc-500 transition-colors hover:border-red-400/60 hover:text-red-500 dark:border-zinc-700 dark:bg-[#10101A] dark:text-zinc-400 dark:hover:text-red-400"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </>
        )}
      </div>
    );
  };

  const renderBrowserZipSection = () => (
    <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-[#07070B]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-200">
            <Gamepad2 className="h-3.5 w-3.5 text-teal-500" />
            <span>Game File (.zip / .exe)</span>
          </h3>
          <p className="text-[11px] text-zinc-500">
            Upload an HTML5/WebGL .zip (plays live in browser) or a Windows .zip/.exe build (verified SHA-256 download, up to 100 MB), and set optional MTP direct prices (0 = Free).
          </p>
        </div>
        <button
          type="button"
          disabled={uploadingTarget === 'browser-zip'}
          onClick={() => browserZipFileRef.current?.click()}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-teal-600 px-3 text-xs font-semibold text-white hover:bg-teal-500 disabled:opacity-60"
        >
          <FileArchive className="h-3.5 w-3.5" />
          <span>
            {uploadingTarget === 'browser-zip' ? 'Processing File...' : 'Upload .zip / .exe'}
          </span>
        </button>
        <input
          ref={browserZipFileRef}
          type="file"
          accept=".zip,.exe,application/zip,application/x-zip-compressed,application/x-msdownload,application/octet-stream"
          onChange={handleBrowserZipUpload}
          aria-label="Upload browser game zip or Windows exe"
          className="hidden"
        />
      </div>

      {/* Playable Browser Bundle URL */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={form.browserGameUrl}
            onChange={(e) => setForm((p) => ({ ...p, browserGameUrl: e.target.value }))}
            placeholder="Browser HTML5 URL: /browser-games/.../index.html or https://..."
            aria-label="Playable browser game URL"
            className="font-mono-tabular h-9 min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 text-xs dark:border-zinc-700 dark:bg-[#10101A]"
          />
          {hasValidBrowserZip && (
            <button
              type="button"
              onClick={() => setPreviewPlayOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-teal-600 px-3 text-xs font-semibold text-white hover:bg-teal-500"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Test Play</span>
            </button>
          )}
          {form.browserGameUrl && (
            <button
              type="button"
              onClick={() => {
                setForm((p) => ({ ...p, browserGameUrl: '' }));
                setZipBundleInfo(null);
              }}
              aria-label="Remove browser game bundle"
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-zinc-300 px-2.5 text-xs font-medium text-zinc-600 hover:bg-red-500/10 hover:text-red-500 dark:border-zinc-700 dark:text-zinc-300"
            >
              <X className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
        {renderMtpPriceRow(
          'mtp_browser',
          'MTP Browser Game Price',
          'MTP Browser Game (.zip)',
          'text-teal-600 dark:text-teal-400',
        )}
        {hasValidBrowserZip && (
          <p className="font-mono-tabular text-[11px] text-teal-600 dark:text-teal-400">
            Ready to play in browser
            {zipBundleInfo
              ? ` · ${zipBundleInfo.fileCount} files extracted (${Math.max(1, Math.round(zipBundleInfo.sizeBytes / 1024))} KB)`
              : ''}
            {' · '}Players see Play in Browser Now.
          </p>
        )}
      </div>

      {/* Downloadable Windows .zip / .exe Package URL */}
      <div className="space-y-1.5 border-t border-zinc-200/80 pt-2.5 dark:border-zinc-800/80">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={form.downloadPackageUrl}
            onChange={(e) => setForm((p) => ({ ...p, downloadPackageUrl: e.target.value }))}
            placeholder="Desktop Windows Build (.zip / .exe): /api/packages/..."
            aria-label="Downloadable game package URL"
            className="font-mono-tabular h-9 min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 text-xs dark:border-zinc-700 dark:bg-[#10101A]"
          />
          {hasValidDownloadPkg && (
            <a
              href={form.downloadPackageUrl}
              download
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white hover:bg-violet-500"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download .{getPackageFileExt(form.downloadPackageUrl)}</span>
            </a>
          )}
          {form.downloadPackageUrl && (
            <button
              type="button"
              onClick={() => {
                setForm((p) => ({ ...p, downloadPackageUrl: '' }));
                setDesktopPkgInfo(null);
              }}
              aria-label="Remove desktop game package"
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-zinc-300 px-2.5 text-xs font-medium text-zinc-600 hover:bg-red-500/10 hover:text-red-500 dark:border-zinc-700 dark:text-zinc-300"
            >
              <X className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
        {renderMtpPriceRow(
          'mtp_exe',
          'MTP .exe / Build Price',
          'MTP Windows Build (.exe / .zip)',
          'text-violet-600 dark:text-violet-400',
        )}
        {hasValidDownloadPkg && (
          <p className="font-mono-tabular text-[11px] text-violet-600 dark:text-violet-400">
            Desktop build attached
            {desktopPkgInfo?.exeName ? ` · Detected ${desktopPkgInfo.exeName}` : ''}
            {desktopPkgInfo
              ? ` (${Math.max(1, Math.round(desktopPkgInfo.sizeBytes / 1024))} KB)`
              : ''}
            {form.packageChecksum ? ` · ${form.packageChecksum.slice(0, 19)}...` : ''}
            {' · '}Browsers download .exe/.zip builds as verified desktop installers.
          </p>
        )}
      </div>
    </div>
  );

  return (
    <div ref={studioTopRef} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Game & 4K Media Studio Editor */}
      <form
        onSubmit={handleSubmit}
        className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-6 lg:col-span-8 dark:border-zinc-800 dark:bg-[#10101A]"
      >
        <div className="space-y-5">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-violet-500/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                  {isEditing ? (
                    <>
                      <Pencil className="h-3 w-3" />
                      <span>Editing Title #{form.id}</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-3 w-3" />
                      <span>New Catalogue Release</span>
                    </>
                  )}
                </span>
              </div>
              <h2 className="font-display mt-1.5 text-xl font-bold text-zinc-950 dark:text-white">
                {isEditing ? form.title || 'Untitled Game' : 'Admin Game & 4K Media Studio'}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              {isEditing && (
                <button
                  type="button"
                  onClick={handleResetForm}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-300 px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>New Game</span>
                </button>
              )}
              <button
                type="submit"
                disabled={saving || Boolean(uploadingTarget)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Publish Title'}</span>
              </button>
            </div>
          </div>

          {/* Studio Section Tabs */}
          <div className="grid grid-cols-3 gap-2 rounded-xl bg-zinc-100 p-1 dark:bg-[#07070B]">
            {(
              [
                { id: 'details', label: 'Details & Pricing', icon: Layers },
                { id: 'media', label: `4K Images & Videos (${mediaAssetCount})`, icon: ImageIcon },
                { id: 'specs', label: 'System Requirements', icon: Cpu },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = studioTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStudioTab(tab.id)}
                  className={`flex h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-all ${
                    active
                      ? 'bg-white text-zinc-950 shadow-sm dark:bg-[#161624] dark:text-white'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 text-violet-500" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: DETAILS & PRICING */}
          {studioTab === 'details' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-500">Game Title *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="e.g. Aether Vanguard"
                    className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-[#07070B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-500">Subtitle / Tagline</label>
                  <input
                    type="text"
                    value={form.subtitle}
                    onChange={(e) => setForm((p) => ({ ...p, subtitle: e.target.value }))}
                    placeholder="e.g. 4K Tactical Sci-Fi RPG"
                    className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-[#07070B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-500">Genre *</label>
                  <select
                    value={form.genre}
                    onChange={(e) => setForm((p) => ({ ...p, genre: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-[#07070B]"
                  >
                    {ADMIN_GENRES.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-500">Release Date</label>
                  <input
                    type="date"
                    value={form.releaseDate}
                    onChange={(e) => setForm((p) => ({ ...p, releaseDate: e.target.value }))}
                    className="font-mono-tabular h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-[#07070B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-500">Version</label>
                  <input
                    type="text"
                    value={form.version}
                    onChange={(e) => setForm((p) => ({ ...p, version: e.target.value }))}
                    placeholder="1.0.0"
                    className="font-mono-tabular h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-[#07070B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-500">Install Size (GB)</label>
                  <input
                    type="number"
                    min="0.1"
                    step="0.1"
                    value={form.sizeGb}
                    onChange={(e) => setForm((p) => ({ ...p, sizeGb: e.target.value }))}
                    className="font-mono-tabular h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-[#07070B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-500">Developer *</label>
                  <input
                    type="text"
                    required
                    value={form.developer}
                    onChange={(e) => setForm((p) => ({ ...p, developer: e.target.value }))}
                    placeholder="Studio / Developer"
                    className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-[#07070B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-500">Publisher *</label>
                  <input
                    type="text"
                    required
                    value={form.publisher}
                    onChange={(e) => setForm((p) => ({ ...p, publisher: e.target.value }))}
                    placeholder="Publisher"
                    className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-[#07070B]"
                  />
                </div>
              </div>

              {/* Official Stores & Website Connections */}
              <div
                data-testid="admin-official-stores-section"
                className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-[#07070B]"
              >
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-200">
                        Official Stores &amp; Website{!hasAnyGameFile && connectedStoreCount === 0 ? ' *' : ''}
                      </span>
                      <span className="shrink-0 whitespace-nowrap rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-600 dark:text-violet-300">
                        {connectedStoreCount} connected
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                      Paste direct links and optional price overrides ({meta.code} {meta.symbol}) per store. Leave a store&apos;s price blank to keep auto-fetching its live official price (enter 0 for Free).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleFillStoreSearchPresets}
                    className="inline-flex h-8 shrink-0 self-start items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-300 bg-white px-2.5 text-[11px] font-semibold text-zinc-700 transition-colors hover:border-violet-500/50 hover:text-violet-600 dark:border-zinc-700 dark:bg-[#10101A] dark:text-zinc-200 dark:hover:text-violet-300"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-violet-500" />
                    <span>Fill Search URLs</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {orderedStoreSlots.map((slot) => {
                    const key = slot.key as ExternalStoreSlotKey;
                    const slotEntry = getStoreSlot(key);
                    const value = slotEntry?.url || '';
                    const valid = validateSafeUrl(value.trim());
                    const priceDraft = getStoreSlotPriceDraft(key);
                    const hasPriceOverride = typeof slotEntry?.customPriceCents === 'number';
                    const isPaidOverride = hasPriceOverride && (slotEntry?.customPriceCents ?? 0) > 0;
                    const discountValue = isPaidOverride
                      ? String(slotEntry?.customDiscountPercent ?? 0)
                      : '';
                    return (
                      <div
                        key={slot.key}
                        className="rounded-lg border border-zinc-200/80 bg-white/60 p-2.5 dark:border-zinc-800/80 dark:bg-[#0B0B12]"
                      >
                        <label
                          htmlFor={`store-slot-${slot.key}`}
                          className="mb-1 flex items-center justify-between text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            {renderSlotIcon(key)}
                            <span>{slot.label}</span>
                          </span>
                          <span className="inline-flex items-center gap-2">
                            {hasPriceOverride && (
                              <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                {slotEntry?.customPriceCents === 0 ? 'Free' : 'Custom'}
                              </span>
                            )}
                            {valid && (
                              <a
                                href={value.trim()}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 text-[10px] text-violet-500 hover:underline"
                              >
                                <span>Test</span>
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            )}
                          </span>
                        </label>
                        <input
                          id={`store-slot-${slot.key}`}
                          type="url"
                          value={value}
                          onChange={(e) => updateStoreSlotUrl(key, slot.label, e.target.value)}
                          placeholder={slot.placeholder}
                          className="h-8 w-full rounded-md border border-zinc-300 bg-white px-2.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-[#10101A] dark:text-white dark:placeholder:text-zinc-600"
                        />
                        <div className="mt-1.5 flex items-center gap-1.5">
                          <div className="relative min-w-0 flex-1">
                            <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-zinc-400">
                              {meta.symbol}
                            </span>
                            <input
                              id={`store-price-${slot.key}`}
                              data-testid={`store-price-${slot.key}`}
                              type="number"
                              min="0"
                              step={meta.decimals === 0 ? '1' : '0.01'}
                              aria-label={`${slot.label} price override (${meta.code})`}
                              value={priceDraft}
                              onChange={(e) => updateStoreSlotPrice(key, slot.label, e.target.value)}
                              placeholder="Auto (live price)"
                              className="h-8 w-full rounded-md border border-zinc-300 bg-white pl-6 pr-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-[#10101A] dark:text-white dark:placeholder:text-zinc-500"
                            />
                          </div>
                          <div className="relative w-[70px] shrink-0">
                            <input
                              id={`store-discount-${slot.key}`}
                              data-testid={`store-discount-${slot.key}`}
                              type="number"
                              min="0"
                              max="95"
                              step="1"
                              disabled={!isPaidOverride}
                              aria-label={`${slot.label} discount percent`}
                              value={discountValue}
                              onChange={(e) => updateStoreSlotDiscount(key, slot.label, e.target.value)}
                              placeholder="0"
                              className="h-8 w-full rounded-md border border-zinc-300 bg-white pl-2 pr-5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-violet-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700 dark:bg-[#10101A] dark:text-white dark:placeholder:text-zinc-500"
                            />
                            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-zinc-400">
                              %
                            </span>
                          </div>
                          {hasPriceOverride && (
                            <button
                              type="button"
                              onClick={() => clearStoreSlotPrice(key)}
                              title={`Reset ${slot.label} to auto live price`}
                              aria-label={`Reset ${slot.label} price to auto live price`}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-300 bg-white text-zinc-500 transition-colors hover:border-red-400/60 hover:text-red-500 dark:border-zinc-700 dark:bg-[#10101A] dark:text-zinc-400 dark:hover:text-red-400"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Optional extra store links (GOG, itch.io, GitHub, Battle.net, etc.) */}
                <div className="border-t border-zinc-200 pt-2.5 dark:border-zinc-800">
                  {customStoreLinks.length > 0 && (
                    <div className="mb-2 space-y-1.5">
                      {customStoreLinks.map((link) => (
                        <div
                          key={link.url}
                          className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-[#10101A]"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <Link2 className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                            <span className="shrink-0 font-semibold text-zinc-900 dark:text-white">
                              {link.label}
                            </span>
                            <span className="truncate text-[11px] text-zinc-500">{link.url}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomStoreLink(link.url)}
                            aria-label={`Remove ${link.label}`}
                            className="shrink-0 rounded p-1 text-zinc-400 hover:bg-red-500/10 hover:text-red-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-[150px_1fr_auto]">
                    <input
                      type="text"
                      value={customStoreLabelDraft}
                      onChange={(e) => setCustomStoreLabelDraft(e.target.value)}
                      placeholder="Other label (e.g. GOG)"
                      className="h-8 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs dark:border-zinc-700 dark:bg-[#10101A]"
                    />
                    <input
                      type="url"
                      value={customStoreUrlDraft}
                      onChange={(e) => setCustomStoreUrlDraft(e.target.value)}
                      placeholder="https://www.gog.com/en/game/..."
                      className="h-8 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs dark:border-zinc-700 dark:bg-[#10101A]"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomStoreLink}
                      className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-zinc-300 bg-white px-3 text-xs font-semibold text-zinc-700 hover:border-violet-500/50 hover:text-violet-600 dark:border-zinc-700 dark:bg-[#10101A] dark:text-zinc-200 dark:hover:text-violet-300"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Link</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Game File (.zip) immediately after Official Stores */}
              {renderBrowserZipSection()}

              {/* Pricing & Discount */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 sm:grid-cols-3 dark:border-zinc-800 dark:bg-[#07070B]">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-500">
                    Price ({meta.code} {meta.symbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    disabled={form.isFree}
                    step={meta.decimals === 0 ? '1' : '0.01'}
                    value={form.isFree ? '0' : form.priceInput}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        priceInput: e.target.value,
                        isFree: Number(e.target.value) <= 0,
                      }))
                    }
                    className="font-mono-tabular h-9 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm disabled:opacity-50 dark:border-zinc-700 dark:bg-[#10101A]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-500">Discount (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="95"
                    disabled={form.isFree}
                    value={form.isFree ? '0' : form.discountPercent}
                    onChange={(e) => setForm((p) => ({ ...p, discountPercent: e.target.value }))}
                    className="font-mono-tabular h-9 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm disabled:opacity-50 dark:border-zinc-700 dark:bg-[#10101A]"
                  />
                </div>
                <div className="flex items-end">
                  <label className="flex h-9 w-full cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:bg-[#10101A] dark:text-zinc-200">
                    <input
                      type="checkbox"
                      checked={form.isFree}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          isFree: e.target.checked,
                          priceInput: e.target.checked ? '0' : p.priceInput === '0' ? '499' : p.priceInput,
                        }))
                      }
                      className="h-4 w-4 accent-violet-600"
                    />
                    <span>Free to Play</span>
                  </label>
                </div>
              </div>

              {/* Storefront & Licensing Flags */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {(
                  [
                    { key: 'isOpenSource', label: 'Open-Source Install' },
                    { key: 'isFeatured', label: 'Featured Spotlight' },
                    { key: 'isExclusive', label: 'MTP Exclusive' },
                    { key: 'isUpcoming', label: 'Upcoming Release' },
                  ] as const
                ).map((flag) => {
                  const featuredLocked =
                    flag.key === 'isFeatured' &&
                    !form.isFeatured &&
                    featuredCount >= FEATURED_HERO_LIMIT;
                  return (
                    <label
                      key={flag.key}
                      className={`flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50/60 px-3 py-2 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:bg-[#07070B] dark:text-zinc-300 ${
                        featuredLocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={form[flag.key]}
                        disabled={featuredLocked}
                        onChange={(e) => setForm((p) => ({ ...p, [flag.key]: e.target.checked }))}
                        className="h-4 w-4 accent-violet-600"
                      />
                      <span>
                        {flag.label}
                        {flag.key === 'isFeatured'
                          ? ` (${featuredCount}/${FEATURED_HERO_LIMIT})`
                          : ''}
                      </span>
                    </label>
                  );
                })}
              </div>

              {/* Platforms */}
              <div>
                <span className="mb-1.5 block text-xs font-medium text-zinc-500">Target Platforms</span>
                <div className="flex flex-wrap gap-1.5">
                  {ADMIN_PLATFORMS.map((platform) => {
                    const active = form.platforms.includes(platform);
                    return (
                      <button
                        key={platform}
                        type="button"
                        onClick={() => togglePlatform(platform)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                          active
                            ? 'border-violet-600 bg-violet-600 text-white'
                            : 'border-zinc-300 bg-white text-zinc-600 hover:border-zinc-400 dark:border-zinc-700 dark:bg-[#07070B] dark:text-zinc-300'
                        }`}
                      >
                        {platform}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-500">Tags (comma-separated)</label>
                  <input
                    type="text"
                    value={form.tagsInput}
                    onChange={(e) => setForm((p) => ({ ...p, tagsInput: e.target.value }))}
                    placeholder="Sci-Fi, Co-op, 4K HDR, Open World"
                    className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-[#07070B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-500">Languages (comma-separated)</label>
                  <input
                    type="text"
                    value={form.languagesInput}
                    onChange={(e) => setForm((p) => ({ ...p, languagesInput: e.target.value }))}
                    placeholder="English, Hindi, Japanese, French"
                    className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-[#07070B]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-500">About This Game *</label>
                <textarea
                  rows={4}
                  required
                  minLength={15}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Write full storefront description, gameplay mechanics, story, and 4K technical highlights..."
                  className="w-full rounded-lg border border-zinc-300 bg-white p-3 text-sm leading-relaxed dark:border-zinc-700 dark:bg-[#07070B]"
                />
              </div>
            </div>
          )}

          {/* TAB 2: 4K IMAGES, SCREENSHOTS & VIDEOS */}
          {studioTab === 'media' && (
            <div className="space-y-6">
              {/* Cover Art & Hero Banner */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* Cover Art */}
                <div className="space-y-2.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-[#07070B]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                      Cover Art
                    </span>
                    <button
                      type="button"
                      disabled={uploadingTarget === 'cover'}
                      onClick={() => coverFileRef.current?.click()}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>{uploadingTarget === 'cover' ? 'Uploading...' : 'Upload Image'}</span>
                    </button>
                    <input
                      ref={coverFileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleCoverUpload}
                      className="hidden"
                    />
                  </div>
                  <input
                    type="text"
                    value={form.coverArt}
                    onChange={(e) => setForm((p) => ({ ...p, coverArt: e.target.value }))}
                    placeholder="https://... or /uploads/cover.webp"
                    className="h-9 w-full rounded-lg border border-zinc-300 bg-white px-3 text-xs dark:border-zinc-700 dark:bg-[#10101A]"
                  />
                  <div className="relative aspect-video overflow-hidden rounded-lg border border-zinc-200 bg-zinc-950 dark:border-zinc-800">
                    {isSafeMediaUrl(form.coverArt) ? (
                      <>
                        <ResilientImage
                          src={form.coverArt}
                          alt="Cover preview"
                          variant="card"
                          onResolvedDimensions={(w, h) =>
                            setPreviewDimensions((p) => ({ ...p, cover: { w, h } }))
                          }
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute bottom-2 right-2">{renderDimTag('cover')}</div>
                      </>
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-zinc-500">
                        Upload PNG, JPEG, or WebP cover artwork
                      </div>
                    )}
                  </div>
                </div>

                {/* Hero Banner */}
                <div className="space-y-2.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-[#07070B]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                      Hero Banner (4K Stage)
                    </span>
                    <button
                      type="button"
                      disabled={uploadingTarget === 'hero'}
                      onClick={() => heroFileRef.current?.click()}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>{uploadingTarget === 'hero' ? 'Uploading...' : 'Upload Banner'}</span>
                    </button>
                    <input
                      ref={heroFileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleHeroUpload}
                      className="hidden"
                    />
                  </div>
                  <input
                    type="text"
                    value={form.heroBanner}
                    onChange={(e) => setForm((p) => ({ ...p, heroBanner: e.target.value }))}
                    placeholder="https://... or /uploads/hero.jpg"
                    className="h-9 w-full rounded-lg border border-zinc-300 bg-white px-3 text-xs dark:border-zinc-700 dark:bg-[#10101A]"
                  />
                  <div className="relative aspect-video overflow-hidden rounded-lg border border-zinc-200 bg-zinc-950 dark:border-zinc-800">
                    {isSafeMediaUrl(form.heroBanner) ? (
                      <>
                        <ResilientImage
                          src={form.heroBanner}
                          alt="Hero banner preview"
                          variant="hero"
                          onResolvedDimensions={(w, h) =>
                            setPreviewDimensions((p) => ({ ...p, hero: { w, h } }))
                          }
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute bottom-2 right-2">{renderDimTag('hero')}</div>
                      </>
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-zinc-500">
                        Upload 16:9 / 4K hero banner image
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Screenshots Gallery */}
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-[#07070B]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-200">
                      Official 4K Screenshots ({form.screenshots.length})
                    </h3>
                    <p className="text-[11px] text-zinc-500">
                      Upload multiple PNG, JPEG, or WebP screenshots or paste CDN links.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={uploadingTarget === 'screenshots'}
                    onClick={() => screenshotsFileRef.current?.click()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{uploadingTarget === 'screenshots' ? 'Uploading...' : 'Upload Screenshots'}</span>
                  </button>
                  <input
                    ref={screenshotsFileRef}
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleScreenshotsUpload}
                    className="hidden"
                  />
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={screenshotUrlDraft}
                    onChange={(e) => setScreenshotUrlDraft(e.target.value)}
                    placeholder="Paste screenshot URL (https://... or /uploads/...)"
                    className="h-9 flex-1 rounded-lg border border-zinc-300 bg-white px-3 text-xs dark:border-zinc-700 dark:bg-[#10101A]"
                  />
                  <button
                    type="button"
                    onClick={handleAddScreenshotUrl}
                    className="h-9 rounded-lg border border-zinc-300 bg-white px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-[#10101A] dark:text-zinc-200"
                  >
                    Add URL
                  </button>
                </div>

                {form.screenshots.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {form.screenshots.map((shot, idx) => (
                      <div
                        key={`${shot}-${idx}`}
                        className="group relative aspect-video overflow-hidden rounded-lg border border-zinc-200 bg-zinc-950 dark:border-zinc-800"
                      >
                        <ResilientImage
                          src={shot}
                          alt={`Screenshot ${idx + 1}`}
                          variant="screenshot"
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/85 via-black/45 to-transparent p-2 opacity-100 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() =>
                              setForm((p) => ({ ...p, heroBanner: shot }))
                            }
                            title="Use as Hero Banner"
                            className="inline-flex items-center gap-1 rounded bg-white/15 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur hover:bg-violet-600"
                          >
                            <Sparkles className="h-3 w-3" />
                            <span>Hero</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setForm((p) => ({
                                ...p,
                                screenshots: p.screenshots.filter((_, i) => i !== idx),
                              }))
                            }
                            aria-label={`Remove screenshot ${idx + 1}`}
                            className="rounded bg-red-600/85 p-1 text-white hover:bg-red-500"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Trailers & Gameplay Videos */}
              <div
                id="admin-trailers-section"
                className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-[#07070B]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-200">
                      Trailers & Gameplay Videos ({form.trailers.length})
                    </h3>
                    <p className="text-[11px] text-zinc-500">
                      Upload MP4 / WebM video files (up to 60 MB) or add YouTube / HLS (.m3u8) URLs. The first video autoplays in <strong>Featured &amp; Recommended</strong> and opens from <strong>Watch Official Trailer</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={uploadingTarget === 'video'}
                    onClick={() => videoFileRef.current?.click()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
                  >
                    <Film className="h-3.5 w-3.5" />
                    <span>{uploadingTarget === 'video' ? 'Uploading Video...' : 'Upload Video File'}</span>
                  </button>
                  <input
                    ref={videoFileRef}
                    type="file"
                    accept="video/mp4,video/webm"
                    onChange={handleVideoFileUpload}
                    className="hidden"
                  />
                  <input
                    ref={featuredAutoplayVideoRef}
                    type="file"
                    accept="video/mp4,video/webm"
                    onChange={handleFeaturedAutoplayUpload}
                    className="hidden"
                  />
                  <input
                    ref={editTrailerVideoRef}
                    type="file"
                    accept="video/mp4,video/webm"
                    onChange={handleEditTrailerVideoUpload}
                    className="hidden"
                  />
                  <input
                    ref={editTrailerPosterRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleEditTrailerPosterUpload}
                    className="hidden"
                  />
                </div>

                {/* Featured Autoplay Video Chooser */}
                {(() => {
                  const activeAutoplayIdx = form.trailers.length > 0 ? 0 : -1;
                  const activeAutoplay = activeAutoplayIdx >= 0 ? form.trailers[0] : null;
                  return (
                    <div className="flex flex-col gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/[0.06] p-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-1">
                        <label
                          htmlFor="featured-autoplay-select"
                          className="block text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400"
                        >
                          Featured Autoplay Video
                        </label>
                        {form.trailers.length > 0 ? (
                          <>
                            <select
                              id="featured-autoplay-select"
                              value={String(activeAutoplayIdx)}
                              onChange={(e) => {
                                const pickedIdx = Number(e.target.value);
                                if (!Number.isInteger(pickedIdx) || pickedIdx < 0 || pickedIdx >= form.trailers.length) return;
                                const chosen = form.trailers[pickedIdx];
                                setForm((p) => {
                                  const next = [...p.trailers];
                                  const [moved] = next.splice(pickedIdx, 1);
                                  next.unshift(moved);
                                  return { ...p, trailers: next };
                                });
                                setEditingTrailerIdx((cur) => {
                                  if (cur === null) return null;
                                  if (cur === pickedIdx) return 0;
                                  if (cur < pickedIdx) return cur + 1;
                                  return cur;
                                });
                                onNotify(`"${chosen.title}" selected as Featured Autoplay. Click Save Changes.`);
                              }}
                              className="h-9 w-full rounded-lg border border-emerald-500/35 bg-white px-2.5 text-xs font-medium text-zinc-900 focus:border-emerald-500 focus:outline-none dark:bg-[#0B0D14] dark:text-white"
                            >
                              {form.trailers.map((tr, i) => (
                                <option key={`${tr.url}-${i}`} value={String(i)}>
                                  {`${tr.title} (${tr.kind.toUpperCase()})${i === 0 ? ' — Active' : ''}`}
                                </option>
                              ))}
                            </select>
                            {activeAutoplay?.kind === 'youtube' && (
                              <p className="text-[11px] text-amber-600 dark:text-amber-400">
                                YouTube embeds may display YouTube&apos;s own overlay controls. Use MP4/WebM or HLS (.m3u8) for a completely clean background video.
                              </p>
                            )}
                          </>
                        ) : (
                          <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                            No videos yet. Choose an MP4 / WebM file or add a video URL below.
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={uploadingTarget === 'featured-video'}
                        onClick={() => featuredAutoplayVideoRef.current?.click()}
                        className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60 sm:self-end"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>
                          {uploadingTarget === 'featured-video' ? 'Uploading...' : 'Choose Video File'}
                        </span>
                      </button>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={trailerTitleDraft}
                    onChange={(e) => setTrailerTitleDraft(e.target.value)}
                    placeholder="Trailer title (e.g. 4K Launch Trailer)"
                    className="h-9 rounded-lg border border-zinc-300 bg-white px-3 text-xs dark:border-zinc-700 dark:bg-[#10101A]"
                  />
                  <input
                    type="text"
                    value={trailerUrlDraft}
                    onChange={(e) => setTrailerUrlDraft(e.target.value)}
                    placeholder="YouTube, .m3u8, or .mp4 URL"
                    className="h-9 rounded-lg border border-zinc-300 bg-white px-3 text-xs dark:border-zinc-700 dark:bg-[#10101A]"
                  />
                  <div className="flex gap-1.5 sm:col-span-2">
                    <input
                      type="text"
                      value={trailerPosterDraft}
                      onChange={(e) => setTrailerPosterDraft(e.target.value)}
                      placeholder="Poster image URL (optional)"
                      className="h-9 min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 text-xs dark:border-zinc-700 dark:bg-[#10101A]"
                    />
                    <button
                      type="button"
                      disabled={uploadingTarget === 'trailer-poster'}
                      onClick={() => trailerPosterFileRef.current?.click()}
                      title="Upload poster image"
                      className="h-9 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-[#10101A] dark:text-zinc-300"
                    >
                      <Upload className="h-3.5 w-3.5" />
                    </button>
                    <input
                      ref={trailerPosterFileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleTrailerPosterUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={handleAddTrailerUrl}
                      className="h-9 shrink-0 rounded-lg bg-zinc-900 px-4 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-200 dark:text-zinc-950"
                    >
                      Add
                    </button>
                  </div>
                </div>

                {form.trailers.length > 0 && (() => {
                  const activeAutoplayIdx = 0;
                  return (
                  <div className="space-y-2">
                    {form.trailers.map((t, idx) => {
                      const isHeroAutoplay = idx === activeAutoplayIdx;
                      const isEditingThis = editingTrailerIdx === idx;
                      return (
                      <div
                        key={`${t.url}-${idx}`}
                        className={`rounded-lg border bg-white p-2.5 dark:bg-[#10101A] ${
                          isHeroAutoplay
                            ? 'border-emerald-500/45'
                            : 'border-zinc-200 dark:border-zinc-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="h-12 w-20 shrink-0 overflow-hidden rounded bg-zinc-950">
                              {t.poster ? (
                                <ResilientImage
                                  src={t.poster}
                                  alt={t.title}
                                  variant="poster"
                                  className="h-full w-full object-cover"
                                />
                              ) : t.kind === 'mp4' ? (
                                <video
                                  src={t.url}
                                  muted
                                  preload="metadata"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full items-center justify-center text-zinc-500">
                                  <Film className="h-4 w-4" />
                                </div>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-xs font-semibold text-zinc-950 dark:text-white">
                                  {t.title}
                                </span>
                                <span className="font-mono-tabular rounded bg-violet-500/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-violet-500">
                                  {t.kind}
                                </span>
                                {isHeroAutoplay && (
                                  <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                                    Featured Autoplay
                                  </span>
                                )}
                              </div>
                              <p className="truncate text-[11px] text-zinc-500">
                                {t.url}
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {!isHeroAutoplay && (
                              <button
                                type="button"
                                onClick={() => {
                                  setForm((p) => {
                                    const next = [...p.trailers];
                                    const [picked] = next.splice(idx, 1);
                                    next.unshift(picked);
                                    return { ...p, trailers: next };
                                  });
                                  setEditingTrailerIdx((cur) => {
                                    if (cur === null) return null;
                                    if (cur === idx) return 0;
                                    if (cur < idx) return cur + 1;
                                    return cur;
                                  });
                                }}
                                className="rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:border-emerald-500/40 hover:text-emerald-600 dark:border-zinc-700 dark:text-zinc-300 dark:hover:text-emerald-400"
                              >
                                Set Autoplay
                              </button>
                            )}
                            {form.trailers.length > 1 && (
                              <div className="flex items-center gap-0.5">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => {
                                    if (idx === 0) return;
                                    setForm((p) => {
                                      const next = [...p.trailers];
                                      [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                      return { ...p, trailers: next };
                                    });
                                    setEditingTrailerIdx((cur) => {
                                      if (cur === idx) return idx - 1;
                                      if (cur === idx - 1) return idx;
                                      return cur;
                                    });
                                  }}
                                  aria-label={`Move trailer ${t.title} up`}
                                  title="Move up"
                                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-30 dark:hover:bg-zinc-800 dark:hover:text-white"
                                >
                                  <ChevronUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === form.trailers.length - 1}
                                  onClick={() => {
                                    if (idx >= form.trailers.length - 1) return;
                                    setForm((p) => {
                                      const next = [...p.trailers];
                                      [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                                      return { ...p, trailers: next };
                                    });
                                    setEditingTrailerIdx((cur) => {
                                      if (cur === idx) return idx + 1;
                                      if (cur === idx + 1) return idx;
                                      return cur;
                                    });
                                  }}
                                  aria-label={`Move trailer ${t.title} down`}
                                  title="Move down"
                                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-30 dark:hover:bg-zinc-800 dark:hover:text-white"
                                >
                                  <ChevronDown className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditingThis) {
                                  setEditingTrailerIdx(null);
                                  return;
                                }
                                setEditingTrailerIdx(idx);
                                setEditTrailerTitle(t.title);
                                setEditTrailerUrl(t.url);
                                setEditTrailerPoster(t.poster || '');
                              }}
                              aria-label={`Edit trailer ${t.title}`}
                              title="Edit trailer title, URL, or poster"
                              className={`rounded-lg p-1.5 transition-colors ${
                                isEditingThis
                                  ? 'bg-violet-600 text-white'
                                  : 'text-zinc-400 hover:bg-violet-500/10 hover:text-violet-400'
                              }`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTrailerIdx((cur) => {
                                  if (cur === null) return null;
                                  if (cur === idx) return null;
                                  return cur > idx ? cur - 1 : cur;
                                });
                                setForm((p) => ({
                                  ...p,
                                  trailers: p.trailers.filter((_, i) => i !== idx),
                                }));
                              }}
                              aria-label={`Remove trailer ${t.title}`}
                              className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-500/10 hover:text-red-500"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        {isEditingThis && (
                          <div className="mt-3 space-y-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              <input
                                type="text"
                                value={editTrailerTitle}
                                onChange={(e) => setEditTrailerTitle(e.target.value)}
                                placeholder="Trailer title"
                                className="h-8 rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 text-xs dark:border-zinc-700 dark:bg-[#07070B]"
                              />
                              <div className="flex gap-1.5">
                                <input
                                  type="text"
                                  value={editTrailerUrl}
                                  onChange={(e) => setEditTrailerUrl(e.target.value)}
                                  placeholder="Video URL (.mp4, .m3u8, or YouTube)"
                                  className="h-8 min-w-0 flex-1 rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 text-xs dark:border-zinc-700 dark:bg-[#07070B]"
                                />
                                <button
                                  type="button"
                                  disabled={uploadingTarget === 'edit-video'}
                                  onClick={() => editTrailerVideoRef.current?.click()}
                                  title="Choose replacement MP4 / WebM video file"
                                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:bg-[#10101A] dark:text-zinc-200"
                                >
                                  <Film className="h-3 w-3" />
                                  <span>{uploadingTarget === 'edit-video' ? '...' : 'Choose Video'}</span>
                                </button>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={editTrailerPoster}
                                onChange={(e) => setEditTrailerPoster(e.target.value)}
                                placeholder="Poster image URL (optional)"
                                className="h-8 min-w-[180px] flex-1 rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 text-xs dark:border-zinc-700 dark:bg-[#07070B]"
                              />
                              <button
                                type="button"
                                disabled={uploadingTarget === 'edit-trailer-poster'}
                                onClick={() => editTrailerPosterRef.current?.click()}
                                title="Upload replacement poster image"
                                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:bg-[#10101A] dark:text-zinc-200"
                              >
                                <Upload className="h-3 w-3" />
                                <span>{uploadingTarget === 'edit-trailer-poster' ? '...' : 'Poster'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingTrailerIdx(null)}
                                className="h-8 rounded-lg border border-zinc-300 px-3 text-[11px] font-semibold text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const cleanUrl = editTrailerUrl.trim();
                                  const cleanPoster = editTrailerPoster.trim();
                                  const classified = classifyTrailerUrl(
                                    cleanUrl,
                                    editTrailerTitle.trim() || t.title,
                                    cleanPoster && isSafeMediaUrl(cleanPoster) ? cleanPoster : undefined,
                                  );
                                  if (!classified) {
                                    onNotify('Enter a valid YouTube, .m3u8, or .mp4 video URL.');
                                    return;
                                  }
                                  setForm((p) => ({
                                    ...p,
                                    trailers: p.trailers.map((item, i) =>
                                      i === idx ? classified : item,
                                    ),
                                  }));
                                  setEditingTrailerIdx(null);
                                  onNotify('Trailer updated. Click Save Changes to apply.');
                                }}
                                className="h-8 rounded-lg bg-emerald-600 px-3 text-[11px] font-semibold text-white hover:bg-emerald-500"
                              >
                                Apply
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                      );
                    })}
                  </div>
                  );
                })()}
              </div>

              {/* Browser Game ZIP Upload (HTML5 / WebGL Playable Build) */}
              {renderBrowserZipSection()}
            </div>
          )}

          {/* TAB 3: SYSTEM REQUIREMENTS */}
          {studioTab === 'specs' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-zinc-500">
                  Configure authentic hardware specifications displayed on the storefront game details page.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setForm((p) => ({ ...p, recSpecs: { ...p.minSpecs } }))
                  }
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-300 px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Minimum → Recommended</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {(
                  [
                    { key: 'minSpecs', heading: 'Minimum Requirements' },
                    { key: 'recSpecs', heading: 'Recommended Requirements' },
                  ] as const
                ).map((col) => (
                  <div
                    key={col.key}
                    className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-[#07070B]"
                  >
                    <h3 className="font-display text-sm font-bold text-zinc-950 dark:text-white">
                      {col.heading}
                    </h3>
                    {SPEC_FIELDS.map((field) => (
                      <div key={`${col.key}-${field.key}`}>
                        <label className="mb-1 block text-[11px] font-medium text-zinc-500">
                          {field.label}
                        </label>
                        <input
                          type="text"
                          value={form[col.key][field.key] || ''}
                          onChange={(e) =>
                            setForm((p) => ({
                              ...p,
                              [col.key]: {
                                ...p[col.key],
                                [field.key]: e.target.value,
                              },
                            }))
                          }
                          placeholder={field.placeholder}
                          className="h-9 w-full rounded-lg border border-zinc-300 bg-white px-3 text-xs dark:border-zinc-700 dark:bg-[#10101A]"
                        />
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Bottom Action Bar */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <div className="text-xs text-zinc-500">
            {isEditing
              ? `Editing existing entry #${form.id} · Changes apply immediately to storefront & library.`
              : 'All uploaded media, videos, and specs persist directly to PostgreSQL.'}
          </div>
          <button
            type="submit"
            disabled={saving || Boolean(uploadingTarget)}
            className="h-10 rounded-lg bg-violet-600 px-5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
          >
            {saving
              ? 'Saving...'
              : isEditing
                ? 'Save All Changes'
                : 'Publish Complete Game Listing'}
          </button>
        </div>
      </form>

      {/* Right: Manage Catalogue & Batch Sync */}
      <div className="flex flex-col rounded-2xl border border-zinc-200 bg-white p-5 lg:col-span-4 dark:border-zinc-800 dark:bg-[#10101A]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white">
            Catalogue ({filteredGames.length})
          </h2>
          <button
            type="button"
            disabled={syncingMedia}
            onClick={handleHydrateMedia}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-300 px-2.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <RefreshCw className={`h-3 w-3 ${syncingMedia ? 'animate-spin' : ''}`} />
            <span>{syncingMedia ? 'Syncing...' : 'Sync 4K Media'}</span>
          </button>
        </div>

        <input
          type="search"
          value={gameSearch}
          onChange={(e) => setGameSearch(e.target.value)}
          placeholder="Filter by title, genre, or studio..."
          className="mb-2.5 h-9 w-full rounded-lg border border-black/[0.1] bg-black/[0.02] px-3 text-xs text-[#1d1d1f] placeholder:text-[#86868b] focus:border-violet-500 focus:outline-none dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-white"
        />

        <div className="mb-3 flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'featured', label: 'Featured' },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'free', label: 'Free' },
              { id: 'paid', label: 'Paid' },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setCatalogueFilter(pill.id)}
              className={`rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
                catalogueFilter === pill.id
                  ? 'bg-[#1d1d1f] text-white dark:bg-white dark:text-[#0b0c10]'
                  : 'bg-black/[0.04] text-[#6e6e73] hover:text-[#1d1d1f] dark:bg-white/[0.06] dark:text-[#a1a1a6] dark:hover:text-white'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <div className="max-h-[720px] flex-1 divide-y divide-black/[0.06] overflow-y-auto pr-1 dark:divide-white/[0.07]">
          {filteredGames.map((g) => {
            const active = form.id === g.id;
            const confirmingDelete = confirmDeleteId === g.id;
            const storeCount = g.storeLinks?.length || (g.officialStoreUrl ? 1 : 0);
            return (
              <div
                key={g.id}
                className={`flex items-center justify-between gap-2.5 rounded-lg px-2 py-2.5 text-xs transition-colors ${
                  active ? 'bg-violet-500/10' : 'hover:bg-black/[0.025] dark:hover:bg-white/[0.04]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="h-10 w-16 shrink-0 overflow-hidden rounded bg-zinc-950">
                    <ResilientImage
                      src={g.coverArt}
                      fallbackSrc={g.heroBanner}
                      alt={g.title}
                      variant="card"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate font-semibold text-zinc-950 dark:text-white">{g.title}</p>
                      {g.isFeatured && (
                        <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" aria-label="Featured" />
                      )}
                    </div>
                    <p className="truncate text-[11px] text-zinc-500">
                      {g.genre} · {formatGamePrice(g.priceCents, g.discountPercent, g.isFree, currency)} · {storeCount} store{storeCount === 1 ? '' : 's'}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {confirmingDelete ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          void handleDeleteGame(g.id, g.title);
                        }}
                        className="rounded-md bg-red-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-red-500"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        aria-label="Cancel delete"
                        className="rounded-md p-1 text-zinc-400 hover:bg-white/10 hover:text-zinc-200"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleEditGame(g)}
                        aria-label={`Edit ${g.title}`}
                        className={`rounded-lg p-1.5 transition-colors ${
                          active
                            ? 'bg-violet-600 text-white'
                            : 'text-zinc-500 hover:bg-violet-500/10 hover:text-violet-500'
                        }`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(g.id)}
                        aria-label={`Delete ${g.title}`}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-500/10 hover:text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
          {filteredGames.length === 0 && (
            <p className="py-8 text-center text-xs text-zinc-500">
              No games match this filter.
            </p>
          )}
        </div>
      </div>

      <BrowserGamePlayerModal
        open={previewPlayOpen}
        gameTitle={form.title || 'Browser Game Preview'}
        browserGameUrl={form.browserGameUrl}
        onClose={() => setPreviewPlayOpen(false)}
      />
    </div>
  );
}
