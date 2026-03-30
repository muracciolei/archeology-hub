import {
  FEED_SOURCES,
  fetchAllFeeds,
  cacheEntries,
  getCachedEntries,
} from './rss.js';
import { getMockEntries } from './data/mock-data.js';

const STORAGE_KEYS = Object.freeze({
  theme: 'archeology-hub-theme',
  autoRefresh: 'archeology-hub-auto-refresh',
  searchQuery: 'archeology-hub-search-query',
});

const AUTO_REFRESH_INTERVAL_MS = 15 * 60 * 1000;

const SOURCE_ID_ALIASES = Object.freeze({
  'archaeology-news': 'archaeology-magazine',
  'live-science': 'live-science-archaeology',
  'science-daily': 'sciencedaily-archaeology',
  sciencedaily: 'sciencedaily-archaeology',
  smithsonian: 'smithsonian-archaeology',
  'google-news': 'google-news-archaeology',
  'phys-org': 'phys-org-archaeology',
  eurekalert: 'eurekalert-archaeology',
});

const SOURCE_NAME_ALIASES = Object.freeze({
  'archaeology magazine': 'archaeology-magazine',
  'smithsonian magazine': 'smithsonian-archaeology',
  smithsonian: 'smithsonian-archaeology',
  'live science': 'live-science-archaeology',
  sciencedaily: 'sciencedaily-archaeology',
  'heritage daily': 'heritage-daily',
  'google news': 'google-news-archaeology',
  'phys.org': 'phys-org-archaeology',
  eurekalert: 'eurekalert-archaeology',
});

const CATEGORY_LABELS = Object.freeze({
  discoveries: 'Discoveries',
  excavations: 'Excavations',
  'ancient-civilizations': 'Ancient Civilizations',
  artifacts: 'Artifacts',
  research: 'Research',
});

const REGION_LABELS = Object.freeze({
  europe: 'Europe',
  'middle-east': 'Middle East',
  americas: 'Americas',
  asia: 'Asia',
  africa: 'Africa',
  oceania: 'Oceania',
  global: 'Global',
});

const state = {
  entries: [],
  filteredEntries: [],
  activeCategory: 'all',
  searchQuery: '',
  sortMode: 'newest',
  selectedSources: new Set(),
  selectedRegions: new Set(),
  autoRefresh: false,
  autoRefreshTimer: null,
  usingMockData: false,
  lastUpdatedIso: null,
};

const sourceById = new Map(FEED_SOURCES.map((source) => [source.id, source]));

const elements = {
  root: document.documentElement,
  articlesGrid: document.getElementById('articles-grid'),
  emptyState: document.getElementById('empty-state'),
  errorState: document.getElementById('error-state'),
  retryButton: document.getElementById('retry-btn'),
  statusAnnouncer: document.getElementById('status-announcer'),
  toastContainer: document.getElementById('toast-container'),
  themeToggle: document.getElementById('theme-toggle'),
  searchForm: document.querySelector('.search-form'),
  searchInput: document.getElementById('search-input'),
  autoRefreshToggle: document.getElementById('auto-refresh-toggle'),
  categoryButtons: Array.from(document.querySelectorAll('.category-btn')),
  sortSelect: document.getElementById('sort-select'),
  sourceFieldset: document.querySelector(
    'section[aria-labelledby="feed-sources-heading"] .checkbox-group',
  ),
  regionInputs: Array.from(document.querySelectorAll('input[name="region"]')),
  tagButtons: Array.from(document.querySelectorAll('.tag-btn')),
  sidebar: document.getElementById('sidebar'),
  sidebarToggle: document.getElementById('sidebar-toggle'),
  sidebarLastUpdated: document.getElementById('sidebar-last-updated'),
  footerLastUpdated: document.getElementById('footer-last-updated'),
  backToTop: document.getElementById('back-to-top'),
};

initialize();

function initialize() {
  if (!elements.articlesGrid) {
    return;
  }

  buildSourceFilterList();
  loadPreferences();
  bindEventHandlers();
  syncRegionSelectionFromDOM();
  syncSourceSelectionFromDOM();
  updateThemeToggleLabel();
  updateAutoRefreshUI();
  updateTagButtonState();
  configureAutoRefreshTimer();
  updateBackToTopVisibility();

  const hadCache = loadCachedEntries();
  if (hadCache) {
    showToast('Loaded cached entries while checking live feeds.', 'info');
  }

  refreshFeeds({ silent: hadCache });
}

function buildSourceFilterList() {
  if (!elements.sourceFieldset) {
    return;
  }

  const labels = FEED_SOURCES.map((source) => {
    const sourceName = escapeHTML(source.name);
    const sourceId = escapeAttribute(source.id);
    return (
      `<label class="checkbox-label">` +
      `<input type="checkbox" name="source" value="${sourceId}" checked aria-label="${sourceName}">` +
      `<span>${sourceName}</span>` +
      `</label>`
    );
  }).join('');

  elements.sourceFieldset.innerHTML =
    '<legend class="sr-only">Select feed sources</legend>' + labels;
}

function bindEventHandlers() {
  elements.themeToggle?.addEventListener('click', () => {
    toggleTheme();
  });

  const applySearch = debounce(() => {
    state.searchQuery = (elements.searchInput?.value || '').trim();
    persistPreference(STORAGE_KEYS.searchQuery, state.searchQuery);
    updateTagButtonState();
    applyFiltersAndRender();
  }, 120);

  elements.searchForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    state.searchQuery = (elements.searchInput?.value || '').trim();
    persistPreference(STORAGE_KEYS.searchQuery, state.searchQuery);
    updateTagButtonState();
    applyFiltersAndRender();
  });

  elements.searchInput?.addEventListener('input', () => {
    applySearch();
  });

  elements.sortSelect?.addEventListener('change', () => {
    state.sortMode = elements.sortSelect.value || 'newest';
    applyFiltersAndRender();
  });

  elements.categoryButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const nextCategory = button.getAttribute('data-category') || 'all';
      setActiveCategory(nextCategory);
      applyFiltersAndRender();
    });
  });

  elements.sourceFieldset?.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) {
      return;
    }
    if (target.name !== 'source') {
      return;
    }
    syncSourceSelectionFromDOM();
    applyFiltersAndRender();
  });

  elements.regionInputs.forEach((input) => {
    input.addEventListener('change', () => {
      syncRegionSelectionFromDOM();
      applyFiltersAndRender();
    });
  });

  elements.tagButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const tag = button.textContent?.trim() || '';
      if (!elements.searchInput) {
        return;
      }
      elements.searchInput.value = tag;
      state.searchQuery = tag;
      persistPreference(STORAGE_KEYS.searchQuery, state.searchQuery);
      updateTagButtonState();
      applyFiltersAndRender();
    });
  });

  elements.retryButton?.addEventListener('click', () => {
    refreshFeeds({ silent: false, fromRetry: true });
  });

  elements.autoRefreshToggle?.addEventListener('click', () => {
    state.autoRefresh = !state.autoRefresh;
    persistPreference(STORAGE_KEYS.autoRefresh, String(state.autoRefresh));
    updateAutoRefreshUI();
    configureAutoRefreshTimer();
    if (state.autoRefresh) {
      showToast('Auto-refresh enabled. Updates every 15 minutes.', 'info');
    } else {
      showToast('Auto-refresh paused.', 'info');
    }
  });

  elements.sidebarToggle?.addEventListener('click', () => {
    if (!elements.sidebar) {
      return;
    }
    const collapsed = elements.sidebar.classList.toggle('is-collapsed');
    elements.sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
  });

  window.addEventListener(
    'scroll',
    () => {
      updateBackToTopVisibility();
    },
    { passive: true },
  );

  elements.backToTop?.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

function loadPreferences() {
  const savedTheme = readPreference(STORAGE_KEYS.theme);
  if (savedTheme === 'dark' || savedTheme === 'light') {
    elements.root.setAttribute('data-theme', savedTheme);
  }

  const savedAutoRefresh = readPreference(STORAGE_KEYS.autoRefresh);
  state.autoRefresh = savedAutoRefresh === 'true';

  const savedSearchQuery = readPreference(STORAGE_KEYS.searchQuery) || '';
  state.searchQuery = savedSearchQuery.trim();
  if (elements.searchInput) {
    elements.searchInput.value = state.searchQuery;
  }

  const sortValue = elements.sortSelect?.value;
  state.sortMode = sortValue || 'newest';
}

function loadCachedEntries() {
  const cachedEntries = getCachedEntries();
  if (!Array.isArray(cachedEntries) || cachedEntries.length === 0) {
    return false;
  }

  state.entries = normalizeEntries(cachedEntries);
  state.lastUpdatedIso = inferLatestDate(state.entries);
  applyFiltersAndRender();
  updateTimestampDisplay(state.lastUpdatedIso);
  announceStatus(`Showing ${state.filteredEntries.length} cached articles.`);
  return true;
}

async function refreshFeeds({ silent = false, fromRetry = false } = {}) {
  setErrorVisible(false);
  setLoading(true);
  announceStatus('Refreshing archaeology feeds...');

  try {
    const result = await fetchAllFeeds(FEED_SOURCES, (completed, total, sourceName) => {
      if (!silent) {
        announceStatus(`Fetching ${sourceName} (${completed}/${total})`);
      }
    });

    const fetchedEntries = normalizeEntries(result?.entries || []);
    const failedSources = Array.isArray(result?.failedSources)
      ? result.failedSources.filter(Boolean)
      : [];

    let nextEntries = fetchedEntries;
    let usingMockData = false;

    if (nextEntries.length === 0) {
      nextEntries = normalizeEntries(await getMockEntries());
      usingMockData = true;
    }

    if (nextEntries.length === 0) {
      throw new Error('No entries available.');
    }

    state.entries = nextEntries;
    state.usingMockData = usingMockData;
    state.lastUpdatedIso = result?.timestamp || inferLatestDate(nextEntries);

    if (!usingMockData) {
      cacheEntries(nextEntries);
    }

    applyFiltersAndRender();
    updateTimestampDisplay(state.lastUpdatedIso);
    setLoading(false);

    if (!silent) {
      if (usingMockData) {
        showToast(
          'Live feeds are currently unavailable. Showing bundled sample data.',
          'warning',
        );
      } else if (fromRetry) {
        showToast('Feed refresh complete.', 'success');
      } else {
        showToast(`Loaded ${state.entries.length} articles.`, 'success');
      }

      if (failedSources.length > 0) {
        showToast(
          `${failedSources.length} source${failedSources.length === 1 ? '' : 's'} failed to respond.`,
          'warning',
        );
      }
    }

    announceStatus(`Showing ${state.filteredEntries.length} articles.`);
  } catch (error) {
    console.error('[main] refresh failed:', error);
    setLoading(false);

    if (state.entries.length === 0) {
      setErrorVisible(true);
      elements.articlesGrid.innerHTML = '';
      setEmptyVisible(false);
      announceStatus('Unable to load articles.');
    }

    showToast(
      'Could not refresh feeds. Keeping the latest available articles.',
      'error',
    );
  }
}

function applyFiltersAndRender() {
  const query = state.searchQuery.trim().toLowerCase();
  const tokens = tokenize(query);

  let entries = state.entries.filter((entry) => {
    if (!matchesSource(entry)) {
      return false;
    }
    if (!matchesRegion(entry)) {
      return false;
    }
    if (!matchesCategory(entry)) {
      return false;
    }
    if (!matchesSearch(entry, tokens)) {
      return false;
    }
    return true;
  });

  entries = sortEntries(entries, tokens);
  state.filteredEntries = entries;
  renderEntries(entries);
}

function renderEntries(entries) {
  if (!elements.articlesGrid) {
    return;
  }

  if (!Array.isArray(entries) || entries.length === 0) {
    elements.articlesGrid.innerHTML = '';
    elements.articlesGrid.setAttribute('aria-busy', 'false');
    setErrorVisible(false);
    setEmptyVisible(true);
    announceStatus('No articles match the selected filters.');
    return;
  }

  setErrorVisible(false);
  setEmptyVisible(false);

  elements.articlesGrid.innerHTML = entries
    .map((entry, index) => renderArticleCard(entry, index))
    .join('');

  elements.articlesGrid.setAttribute('aria-busy', 'false');
  attachImageFallbackHandlers();
}

function renderArticleCard(entry, index) {
  const title = escapeHTML(entry.title);
  const description = escapeHTML(truncate(entry.description, 240));
  const source = escapeHTML(entry.source);
  const region = escapeHTML(entry.region);
  const category = escapeHTML(entry.category);
  const categorySlug = escapeAttribute(slugify(entry.category));
  const link = escapeAttribute(normalizeLink(entry.link));
  const image = escapeAttribute(entry.image);
  const fallbackImage = escapeAttribute(createPlaceholderImage(entry.id));
  const pubDateIso = escapeAttribute(entry.pubDate);
  const dateLabel = escapeHTML(formatRelativeDate(entry.pubDate));

  return (
    `<article class="article-card" role="article" tabindex="0" style="--item-index:${index};">` +
    `<a class="article-image-link" href="${link}" target="_blank" rel="noopener noreferrer" aria-label="Open article: ${title}">` +
    `<img class="article-image" src="${image}" alt="${title}" loading="lazy" data-fallback-src="${fallbackImage}">` +
    `</a>` +
    `<div class="article-body">` +
    `<div class="card-kicker">` +
    `<span class="article-category" data-category="${categorySlug}">${category}</span>` +
    `<span class="article-region">${region}</span>` +
    `</div>` +
    `<h2 class="article-title">` +
    `<a class="article-title-link" href="${link}" target="_blank" rel="noopener noreferrer">${title}</a>` +
    `</h2>` +
    `<p class="article-description">${description}</p>` +
    `<div class="article-meta">` +
    `<time datetime="${pubDateIso}">${dateLabel}</time>` +
    `<span class="article-source">${source}</span>` +
    `</div>` +
    `</div>` +
    `</article>`
  );
}

function setLoading(isLoading) {
  if (!elements.articlesGrid) {
    return;
  }

  elements.articlesGrid.setAttribute('aria-busy', String(Boolean(isLoading)));

  if (isLoading && state.entries.length === 0) {
    elements.articlesGrid.innerHTML = renderSkeletonCards(6);
  }
}

function renderSkeletonCards(count) {
  const cards = [];
  for (let i = 0; i < count; i += 1) {
    cards.push(
      '<article class="skeleton-card" aria-hidden="true">' +
        '<div class="skeleton skeleton-image"></div>' +
        '<div class="skeleton-body">' +
          '<div class="skeleton skeleton-category"></div>' +
          '<div class="skeleton skeleton-title"></div>' +
          '<div class="skeleton skeleton-text"></div>' +
          '<div class="skeleton skeleton-text short"></div>' +
          '<div class="skeleton-meta">' +
            '<div class="skeleton skeleton-date"></div>' +
            '<div class="skeleton skeleton-source"></div>' +
          '</div>' +
        '</div>' +
      '</article>',
    );
  }
  return cards.join('');
}

function attachImageFallbackHandlers() {
  const images = document.querySelectorAll('.article-image');
  images.forEach((image) => {
    if (!(image instanceof HTMLImageElement)) {
      return;
    }
    if (image.dataset.bound === 'true') {
      return;
    }
    image.dataset.bound = 'true';
    image.addEventListener('error', () => {
      const fallback = image.dataset.fallbackSrc;
      if (!fallback || image.src === fallback) {
        return;
      }
      image.src = fallback;
    });
  });
}

function setActiveCategory(category) {
  state.activeCategory = category;
  elements.categoryButtons.forEach((button) => {
    const isActive = (button.getAttribute('data-category') || 'all') === category;
    button.classList.toggle('active', isActive);
    button.setAttribute('aria-pressed', String(isActive));
  });
}

function syncSourceSelectionFromDOM() {
  const checked = Array.from(
    document.querySelectorAll('input[name="source"]:checked'),
  ).map((input) => normalizeSourceId(input.value));

  state.selectedSources = new Set(checked.filter(Boolean));
}

function syncRegionSelectionFromDOM() {
  const checked = elements.regionInputs
    .filter((input) => input.checked)
    .map((input) => slugify(input.value));

  state.selectedRegions = new Set(checked.filter(Boolean));
}

function matchesSource(entry) {
  if (state.selectedSources.size === 0) {
    return false;
  }
  return state.selectedSources.has(entry.sourceId);
}

function matchesRegion(entry) {
  if (state.selectedRegions.size === 0) {
    return false;
  }
  if (entry.regionSlug === 'global') {
    return true;
  }
  return state.selectedRegions.has(entry.regionSlug);
}

function matchesCategory(entry) {
  if (state.activeCategory === 'all') {
    return true;
  }
  return slugify(entry.category) === state.activeCategory;
}

function matchesSearch(entry, tokens) {
  if (tokens.length === 0) {
    return true;
  }

  const text = `${entry.title} ${entry.description} ${entry.source} ${entry.category} ${entry.region}`.toLowerCase();
  return tokens.every((token) => text.includes(token));
}

function sortEntries(entries, tokens) {
  const sorted = [...entries];
  if (state.sortMode === 'oldest') {
    sorted.sort((a, b) => dateValue(a.pubDate) - dateValue(b.pubDate));
    return sorted;
  }

  if (state.sortMode === 'relevant' && tokens.length > 0) {
    sorted.sort((a, b) => {
      const scoreDiff = relevanceScore(b, tokens) - relevanceScore(a, tokens);
      if (scoreDiff !== 0) {
        return scoreDiff;
      }
      return dateValue(b.pubDate) - dateValue(a.pubDate);
    });
    return sorted;
  }

  sorted.sort((a, b) => dateValue(b.pubDate) - dateValue(a.pubDate));
  return sorted;
}

function relevanceScore(entry, tokens) {
  const title = entry.title.toLowerCase();
  const description = entry.description.toLowerCase();
  const category = entry.category.toLowerCase();
  let score = 0;

  for (const token of tokens) {
    score += countOccurrences(title, token) * 6;
    score += countOccurrences(description, token) * 2;
    score += countOccurrences(category, token) * 3;
  }

  return score;
}

function countOccurrences(text, token) {
  if (!token) {
    return 0;
  }
  let count = 0;
  let startIndex = 0;
  while (startIndex < text.length) {
    const nextIndex = text.indexOf(token, startIndex);
    if (nextIndex === -1) {
      break;
    }
    count += 1;
    startIndex = nextIndex + token.length;
  }
  return count;
}

function normalizeEntries(entries) {
  const normalized = [];
  const seen = new Set();

  for (const entry of entries) {
    const clean = normalizeEntry(entry);
    if (!clean) {
      continue;
    }

    const dedupeKey = (clean.link || clean.id).toLowerCase();
    if (seen.has(dedupeKey)) {
      continue;
    }
    seen.add(dedupeKey);
    normalized.push(clean);
  }

  return normalized;
}

function normalizeEntry(entry) {
  if (!entry || typeof entry !== 'object') {
    return null;
  }

  const title = safeText(entry.title, 'Untitled article');
  const description = safeText(entry.description, 'No summary available.');
  const sourceId = normalizeSourceId(entry.sourceId || guessSourceId(entry.source));
  const source = sourceById.get(sourceId)?.name || safeText(entry.source, 'Unknown source');
  const categorySlug = slugify(entry.category);
  const regionSlug = slugify(entry.region);
  const pubDate = normalizeDate(entry.pubDate);
  const link = normalizeLink(entry.link);

  const id = safeText(
    entry.id,
    createStableId(`${sourceId}|${title}|${link}|${pubDate}`),
  );

  return {
    id,
    title,
    link,
    description,
    pubDate,
    source,
    sourceId: sourceId || 'unknown',
    image: normalizeImage(entry.image, id),
    category: CATEGORY_LABELS[categorySlug] || safeText(entry.category, 'Discoveries'),
    region: REGION_LABELS[regionSlug] || safeText(entry.region, 'Global'),
    regionSlug: regionSlug || 'global',
  };
}

function guessSourceId(sourceName) {
  const normalizedName = safeText(sourceName).toLowerCase();
  if (!normalizedName) {
    return '';
  }
  return SOURCE_NAME_ALIASES[normalizedName] || '';
}

function normalizeSourceId(sourceId) {
  const slug = slugify(sourceId);
  if (!slug) {
    return '';
  }
  return SOURCE_ID_ALIASES[slug] || slug;
}

function normalizeDate(value) {
  const timestamp = Date.parse(value || '');
  if (Number.isFinite(timestamp)) {
    return new Date(timestamp).toISOString();
  }
  return new Date().toISOString();
}

function normalizeImage(imageUrl, seed) {
  const candidate = safeText(imageUrl);
  if (/^https?:\/\//i.test(candidate)) {
    return candidate;
  }
  return createPlaceholderImage(seed);
}

function normalizeLink(link) {
  const candidate = safeText(link, '#');
  if (/^https?:\/\//i.test(candidate)) {
    return candidate;
  }
  return '#';
}

function createPlaceholderImage(seed) {
  const cleanSeed = slugify(seed || 'artifact').slice(0, 24) || 'artifact';
  return `https://picsum.photos/seed/${cleanSeed}/900/520`;
}

function createStableId(value) {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(i);
    hash |= 0;
  }
  return `entry-${Math.abs(hash)}`;
}

function formatRelativeDate(value) {
  const timestamp = Date.parse(value || '');
  if (!Number.isFinite(timestamp)) {
    return 'Unknown date';
  }

  const now = Date.now();
  const deltaMs = now - timestamp;
  const deltaSeconds = Math.floor(deltaMs / 1000);
  if (deltaSeconds < 60) {
    return 'Just now';
  }

  const deltaMinutes = Math.floor(deltaSeconds / 60);
  if (deltaMinutes < 60) {
    return `${deltaMinutes} minute${deltaMinutes === 1 ? '' : 's'} ago`;
  }

  const deltaHours = Math.floor(deltaMinutes / 60);
  if (deltaHours < 24) {
    return `${deltaHours} hour${deltaHours === 1 ? '' : 's'} ago`;
  }

  const deltaDays = Math.floor(deltaHours / 24);
  if (deltaDays < 7) {
    return `${deltaDays} day${deltaDays === 1 ? '' : 's'} ago`;
  }

  const deltaWeeks = Math.floor(deltaDays / 7);
  if (deltaWeeks < 5) {
    return `${deltaWeeks} week${deltaWeeks === 1 ? '' : 's'} ago`;
  }

  return new Date(timestamp).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function updateTimestampDisplay(isoString) {
  const timestamp = Date.parse(isoString || '');
  const date = Number.isFinite(timestamp) ? new Date(timestamp) : new Date();
  const machine = date.toISOString();
  const human = date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  if (elements.sidebarLastUpdated) {
    elements.sidebarLastUpdated.dateTime = machine;
    elements.sidebarLastUpdated.textContent = human;
  }
  if (elements.footerLastUpdated) {
    elements.footerLastUpdated.dateTime = machine;
    elements.footerLastUpdated.textContent = human;
  }
}

function inferLatestDate(entries) {
  let newest = 0;
  for (const entry of entries) {
    const value = Date.parse(entry.pubDate || '');
    if (Number.isFinite(value) && value > newest) {
      newest = value;
    }
  }
  if (newest === 0) {
    return new Date().toISOString();
  }
  return new Date(newest).toISOString();
}

function toggleTheme() {
  const currentTheme = elements.root.getAttribute('data-theme') || 'light';
  const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
  elements.root.setAttribute('data-theme', nextTheme);
  persistPreference(STORAGE_KEYS.theme, nextTheme);
  updateThemeToggleLabel();
}

function updateThemeToggleLabel() {
  if (!elements.themeToggle) {
    return;
  }
  const theme = elements.root.getAttribute('data-theme') || 'light';
  const darkModeEnabled = theme === 'dark';
  const label = darkModeEnabled ? 'Switch to light theme' : 'Switch to dark theme';
  elements.themeToggle.setAttribute('aria-label', label);
  elements.themeToggle.setAttribute('title', label);
}

function configureAutoRefreshTimer() {
  if (state.autoRefreshTimer) {
    clearInterval(state.autoRefreshTimer);
    state.autoRefreshTimer = null;
  }

  if (!state.autoRefresh) {
    return;
  }

  state.autoRefreshTimer = setInterval(() => {
    refreshFeeds({ silent: true });
  }, AUTO_REFRESH_INTERVAL_MS);
}

function updateAutoRefreshUI() {
  if (!elements.autoRefreshToggle) {
    return;
  }
  elements.autoRefreshToggle.classList.toggle('is-on', state.autoRefresh);
  elements.autoRefreshToggle.setAttribute('aria-pressed', String(state.autoRefresh));
  const label = state.autoRefresh
    ? 'Disable auto-refresh'
    : 'Enable auto-refresh';
  elements.autoRefreshToggle.setAttribute('aria-label', label);
  elements.autoRefreshToggle.setAttribute('title', label);
}

function updateBackToTopVisibility() {
  if (!elements.backToTop) {
    return;
  }
  const shouldShow = window.scrollY > 760;
  elements.backToTop.hidden = !shouldShow;
}

function updateTagButtonState() {
  const activeTag = state.searchQuery.trim().toLowerCase();
  elements.tagButtons.forEach((button) => {
    const text = (button.textContent || '').trim().toLowerCase();
    button.classList.toggle('active', Boolean(activeTag) && text === activeTag);
  });
}

function setEmptyVisible(isVisible) {
  if (elements.emptyState) {
    elements.emptyState.hidden = !isVisible;
  }
}

function setErrorVisible(isVisible) {
  if (elements.errorState) {
    elements.errorState.hidden = !isVisible;
  }
}

function showToast(message, type = 'info') {
  if (!elements.toastContainer) {
    return;
  }

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  elements.toastContainer.append(toast);

  window.setTimeout(() => {
    toast.classList.add('is-leaving');
    window.setTimeout(() => toast.remove(), 240);
  }, 4200);
}

function announceStatus(message) {
  if (!elements.statusAnnouncer) {
    return;
  }
  elements.statusAnnouncer.textContent = '';
  window.requestAnimationFrame(() => {
    elements.statusAnnouncer.textContent = message;
  });
}

function readPreference(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function persistPreference(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage might be unavailable; skip persistence silently.
  }
}

function debounce(fn, delayMs) {
  let timeoutId = null;
  return (...args) => {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
    timeoutId = window.setTimeout(() => fn(...args), delayMs);
  };
}

function tokenize(text) {
  return text
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean);
}

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function dateValue(value) {
  const parsed = Date.parse(value || '');
  return Number.isFinite(parsed) ? parsed : 0;
}

function truncate(value, maxLength) {
  if (!value || value.length <= maxLength) {
    return value;
  }
  return `${value.slice(0, maxLength - 1).trimEnd()}...`;
}

function safeText(value, fallback = '') {
  const text = String(value || '').trim();
  return text || fallback;
}

function escapeHTML(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttribute(value) {
  return escapeHTML(value).replace(/`/g, '&#96;');
}
