/**
 * RSS Feed Management Module for Archaeological News Aggregation Dashboard
 * @module rss
 */

// ---------------------------------------------------------------------------
// Feed Sources Configuration
// ---------------------------------------------------------------------------

/**
 * @typedef {Object} FeedSource
 * @property {string} id          - Slug identifier
 * @property {string} name        - Display name
 * @property {string} url         - RSS feed URL
 * @property {string} category    - Default category
 * @property {boolean} enabled    - Whether the source is active
 * @property {string} region      - Default region
 * @property {string} icon        - Emoji or short text icon
 */

/** @type {FeedSource[]} */
export const FEED_SOURCES = [
  {
    id: 'archaeology-magazine',
    name: 'Archaeology Magazine',
    url: 'https://www.archaeology.org/rss/news',
    category: 'Discoveries',
    enabled: true,
    region: 'Global',
    icon: '🏛️',
  },
  {
    id: 'smithsonian-archaeology',
    name: 'Smithsonian Magazine',
    url: 'https://www.smithsonianmag.com/rss/category/archaeology/',
    category: 'Discoveries',
    enabled: true,
    region: 'Global',
    icon: '🗽',
  },
  {
    id: 'live-science-archaeology',
    name: 'Live Science – Archaeology',
    url: 'https://www.livescience.com/feeds/all',
    category: 'Research',
    enabled: true,
    region: 'Global',
    icon: '🔬',
  },
  {
    id: 'sciencedaily-archaeology',
    name: 'ScienceDaily – Archaeology',
    url: 'https://www.sciencedaily.com/rss/fossils_ruins/archaeology.xml',
    category: 'Research',
    enabled: true,
    region: 'Global',
    icon: '📡',
  },
  {
    id: 'heritage-daily',
    name: 'HeritageDaily',
    url: 'https://www.heritagedaily.com/feed',
    category: 'Discoveries',
    enabled: true,
    region: 'Europe',
    icon: '🏰',
  },
  {
    id: 'google-news-archaeology',
    name: 'Google News – Archaeology',
    url: 'https://news.google.com/rss/search?q=archaeology&hl=en-US&gl=US&ceid=US:en',
    category: 'Discoveries',
    enabled: true,
    region: 'Global',
    icon: '📰',
  },
  {
    id: 'phys-org-archaeology',
    name: 'Phys.org – Archaeology',
    url: 'https://phys.org/rss-feed/archaeology-news/',
    category: 'Research',
    enabled: true,
    region: 'Global',
    icon: '⚛️',
  },
  {
    id: 'eurekalert-archaeology',
    name: 'EurekAlert – Archaeology',
    url: 'https://www.eurekalert.org/rss/earth_climate.xml',
    category: 'Research',
    enabled: true,
    region: 'Global',
    icon: '🔔',
  },
];

// ---------------------------------------------------------------------------
// CORS Proxies
// ---------------------------------------------------------------------------

/** @type {string[]} */
export const CORS_PROXIES = [
  'https://api.allorigins.win/raw?url=',
  'https://corsproxy.io/?',
  'https://api.codetabs.com/v1/proxy?quest=',
];

// ---------------------------------------------------------------------------
// Utility – HTML Cleaning
// ---------------------------------------------------------------------------

/**
 * Strip HTML tags, decode entities, normalize whitespace, and optionally truncate.
 * @param {string} html            - Raw HTML string
 * @param {number} [maxLength=200] - Maximum character length
 * @returns {string} Cleaned plain-text string
 */
function cleanHTML(html, maxLength = 200) {
  if (!html) return '';

  let text = html;

  // Remove script / style blocks entirely
  text = text.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '');

  // Strip remaining tags
  text = text.replace(/<[^>]+>/g, '');

  // Decode common HTML entities
  const entities = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#39;': "'",
    '&apos;': "'",
    '&nbsp;': ' ',
    '&mdash;': '\u2014',
    '&ndash;': '\u2013',
    '&hellip;': '\u2026',
    '&ldquo;': '\u201C',
    '&rdquo;': '\u201D',
    '&lsquo;': '\u2018',
    '&rsquo;': '\u2019',
    '&bull;': '\u2022',
    '&copy;': '\u00A9',
    '&reg;': '\u00AE',
    '&trade;': '\u2122',
    '&eacute;': '\u00E9',
    '&egrave;': '\u00E8',
    '&egrave;': '\u00E8',
    '&aacute;': '\u00E1',
    '&agrave;': '\u00E0',
    '&uuml;': '\u00FC',
  };
  for (const [entity, char] of Object.entries(entities)) {
    text = text.split(entity).join(char);
  }

  // Decode numeric entities (&#123; and &#x1A;)
  text = text.replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
    String.fromCharCode(parseInt(hex, 16)),
  );
  text = text.replace(/&#(\d+);/g, (_, dec) =>
    String.fromCharCode(parseInt(dec, 10)),
  );

  // Normalize whitespace
  text = text.replace(/\s+/g, ' ').trim();

  // Truncate
  if (text.length > maxLength) {
    text = text.slice(0, maxLength - 1).trimEnd() + '\u2026';
  }

  return text;
}

// ---------------------------------------------------------------------------
// Utility – Date Formatting
// ---------------------------------------------------------------------------

/**
 * Parse a wide variety of RSS date formats into a Date object.
 * @param {string} dateString
 * @returns {Date|null}
 */
function parseDate(dateString) {
  if (!dateString) return null;
  const trimmed = dateString.trim();
  if (!trimmed) return null;

  // Try native parsing first
  const d = new Date(trimmed);
  if (!isNaN(d.getTime())) return d;

  // RFC 2822 without timezone name (common in RSS)
  // e.g. "Mon, 01 Jan 2024 12:00:00 +0000"
  const rfc = trimmed.replace(/\s*\([^)]*\)\s*$/, ''); // strip parenthetical tz
  const d2 = new Date(rfc);
  if (!isNaN(d2.getTime())) return d2;

  return null;
}

/**
 * Format a date string into a human-readable relative or absolute string.
 * @param {string} dateString - Raw date string from an RSS feed
 * @returns {string} Formatted date (e.g. "2 hours ago" or "Mar 15, 2024")
 */
function formatDate(dateString) {
  const date = parseDate(dateString);
  if (!date) return 'Unknown date';

  const now = Date.now();
  const diff = now - date.getTime();

  if (diff < 0) return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const weeks = Math.floor(days / 7);
  const months = Math.floor(days / 30);
  const years = Math.floor(days / 365);

  if (seconds < 60) return 'Just now';
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;
  if (weeks < 5) return `${weeks} week${weeks === 1 ? '' : 's'} ago`;
  if (months < 12) return `${months} month${months === 1 ? '' : 's'} ago`;

  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// ---------------------------------------------------------------------------
// Category Detection
// ---------------------------------------------------------------------------

/**
 * Detect the category of an article based on its title and description.
 * @param {string} title       - Article title
 * @param {string} description - Article description or summary
 * @returns {string} Detected category
 */
export function detectCategory(title, description) {
  const text = `${title || ''} ${description || ''}`.toLowerCase();

  const categoryPatterns = [
    {
      category: 'Excavations',
      keywords: ['excavation', 'dig ', 'digs ', 'digging', 'archaeological site', 'fieldwork', 'trench', 'archaeologists discovered', 'archaeologists unearthed', 'stratigraph'],
    },
    {
      category: 'Ancient Civilizations',
      keywords: ['civilization', 'empire', 'dynasty', 'pharaoh', 'roman', 'greek', 'egyptian', 'maya', 'aztec', 'mesopotamia', 'inca', 'sumerian', 'assyrian', 'babylonian', 'persian empire', 'ottoman'],
    },
    {
      category: 'Artifacts',
      keywords: ['artifact', 'artefact', 'pottery', 'coin', 'coins', 'jewelry', 'jewellery', 'statue', 'inscription', 'manuscript', 'scroll', 'tool ', 'weapon', 'mosaic', 'fresco', 'amulet', 'bead'],
    },
    {
      category: 'Research',
      keywords: ['study', 'research', 'analysis', 'dna ', 'carbon dating', 'radiocarbon', 'dating', 'published', 'journal', 'paper', 'peer-reviewed', 'isotope', 'genomic', 'genetic', 'spectroscop'],
    },
  ];

  for (const { category, keywords } of categoryPatterns) {
    if (keywords.some((kw) => text.includes(kw))) {
      return category;
    }
  }

  return 'Discoveries';
}

// ---------------------------------------------------------------------------
// Region Detection
// ---------------------------------------------------------------------------

/**
 * Detect the geographic region referenced in article content.
 * @param {string} title       - Article title
 * @param {string} description - Article description or summary
 * @returns {string} Detected region
 */
export function detectRegion(title, description) {
  const text = `${title || ''} ${description || ''}`.toLowerCase();

  const regionPatterns = [
    {
      region: 'Europe',
      keywords: ['rome', 'roman', 'greece', 'greek', 'britain', 'british', 'france', 'french', 'spain', 'spanish', 'germany', 'german', 'italy', 'italian', 'viking', 'celtic', 'celt ', 'stonehenge', 'pompeii', 'hadrian', 'gaul', 'ireland', 'scotland', 'portugal', 'netherlands', 'scandinav', 'balkan', 'bulgaria', 'romania', 'hungary', 'poland', 'ukraine', 'malta', 'crete'],
    },
    {
      region: 'Middle East',
      keywords: ['egypt', 'israel', 'jordan', 'iraq', 'iran', 'syria', 'turkey', 'turkish', 'mesopotamia', 'pharaoh', 'pyramid', 'dead sea', 'petra', 'gobekli', 'göbekli', 'nabataean', 'assyrian', 'babylon', 'sumer', 'persia', 'persian', 'saudi', 'qatar', 'lebanon', 'yemen', 'kurdistan'],
    },
    {
      region: 'Americas',
      keywords: ['maya', 'aztec', 'inca', 'peru', 'mexico', 'brazil', 'native american', 'pueblo', 'amazon', 'olmec', 'teotihuacan', 'nazca', 'moche', 'chavin', 'tiwanaku', 'hopewell', 'mississippian', 'clovis', 'chaco canyon', 'canyon', 'colombia', 'chile', 'argentina', 'bolivia', 'guatemala', 'honduras', 'costa rica', 'panama'],
    },
    {
      region: 'Asia',
      keywords: ['china', 'chinese', 'japan', 'japanese', 'india', 'indian', 'cambodia', 'indonesia', 'silk road', 'angkor', 'terracotta', 'korea', 'korean', 'vietnam', 'thailand', 'myanmar', 'tibet', 'mongolia', 'sri lanka', 'philippines', 'malaysia', 'neolithic china'],
    },
    {
      region: 'Africa',
      keywords: ['africa', 'african', 'ethiopia', 'kenya', 'sahara', 'nubia', 'nubian', 'zimbabwe', 'hominid', 'homo ', 'tanzania', 'south africa', 'morocco', 'algeria', 'tunisia', 'libya', 'ghana', 'mali', 'timbuktu', 'sudan', 'congo', 'madagascar', 'olduvai', 'lucy '],
    },
    {
      region: 'Oceania',
      keywords: ['australia', 'australian', 'pacific', 'polynesia', 'polynesian', 'maori', 'melanesia', 'melanesian', 'new zealand', 'papua', 'aboriginal', 'micronesia', 'easter island', 'rapa nui'],
    },
  ];

  for (const { region, keywords } of regionPatterns) {
    if (keywords.some((kw) => text.includes(kw))) {
      return region;
    }
  }

  return 'Global';
}

// ---------------------------------------------------------------------------
// Image Extraction
// ---------------------------------------------------------------------------

/**
 * Extract an image URL from a parsed RSS entry, trying multiple strategies.
 * @param {Element} item   - Parsed XML element (RSS <item> or Atom <entry>)
 * @returns {string} Image URL or category-based placeholder
 */
function extractImage(item) {
  // 1. media:content
  const mediaContent = item.getElementsByTagNameNS('*', 'content');
  for (const el of mediaContent) {
    const url = el.getAttribute('url');
    if (url && /\.(jpe?g|png|gif|webp|svg|bmp|avif)/i.test(url)) {
      return url;
    }
    const medium = el.getAttribute('medium');
    if (url && medium === 'image') return url;
  }

  // 2. media:thumbnail
  const mediaThumb = item.getElementsByTagNameNS('*', 'thumbnail');
  for (const el of mediaThumb) {
    const url = el.getAttribute('url');
    if (url) return url;
  }

  // 3. enclosure with image type
  const enclosures = item.getElementsByTagName('enclosure');
  for (const el of enclosures) {
    const type = el.getAttribute('type') || '';
    const url = el.getAttribute('url');
    if (url && type.startsWith('image')) return url;
    if (url && /\.(jpe?g|png|gif|webp|svg|bmp|avif)/i.test(url)) return url;
  }

  // 4. img tag in description or content:encoded
  const descriptionEl = item.getElementsByTagName('description')[0];
  const contentEl =
    item.getElementsByTagNameNS('http://purl.org/rss/1.0/modules/content/', 'encoded')[0] ||
    item.getElementsByTagName('content:encoded')[0];

  const htmlContent = contentEl?.textContent || descriptionEl?.textContent || '';
  const imgMatch = htmlContent.match(/<img[^>]+src\s*=\s*["']([^"']+)["']/i);
  if (imgMatch && imgMatch[1]) {
    return imgMatch[1];
  }

  // 5. og:image / link with image extension
  const linkEl = item.getElementsByTagName('link')[0];
  const linkHref =
    linkEl?.getAttribute('href') || linkEl?.textContent || '';

  // 6. Fallback placeholder
  const id = Math.floor(Math.random() * 1000);
  return `https://picsum.photos/seed/arch${id}/800/450`;
}

// ---------------------------------------------------------------------------
// Date extraction helper
// ---------------------------------------------------------------------------

/**
 * Extract a date string from an RSS item element.
 * @param {Element} item
 * @returns {string}
 */
function extractDate(item) {
  const candidates = ['pubDate', 'published', 'updated', 'dc:date', 'date'];
  for (const tag of candidates) {
    // Handle namespaced tags
    if (tag.includes(':')) {
      const [prefix, local] = tag.split(':');
      const el = item.getElementsByTagNameNS(`http://purl.org/dc/elements/1.1/`, local)[0];
      if (el?.textContent) return el.textContent.trim();
      continue;
    }
    const el = item.getElementsByTagName(tag)[0];
    if (el?.textContent) return el.textContent.trim();
  }
  return '';
}

// ---------------------------------------------------------------------------
// Link extraction helper
// ---------------------------------------------------------------------------

/**
 * Extract a link from an RSS item element.
 * @param {Element} item
 * @returns {string}
 */
function extractLink(item) {
  const linkEl = item.getElementsByTagName('link')[0];
  if (!linkEl) return '';

  // Atom feeds: <link href="..."/>
  const href = linkEl.getAttribute('href');
  if (href) return href;

  // RSS feeds: <link>url</link>
  return linkEl.textContent?.trim() || '';
}

// ---------------------------------------------------------------------------
// Text extraction helper
// ---------------------------------------------------------------------------

/**
 * Extract text content from an element, handling CDATA.
 * @param {Element} parent
 * @param {string} tagName
 * @param {string} [ns]
 * @returns {string}
 */
function getTagText(parent, tagName, ns) {
  let el;
  if (ns) {
    el = parent.getElementsByTagNameNS(ns, tagName)[0];
  } else {
    el = parent.getElementsByTagName(tagName)[0];
  }
  return el?.textContent || '';
}

// ---------------------------------------------------------------------------
// RSS Parsing
// ---------------------------------------------------------------------------

/**
 * Parse an RSS or Atom XML string into an array of normalized entry objects.
 * @param {string} xmlText            - Raw XML string
 * @param {FeedSource} source         - Source configuration
 * @returns {NormalizedEntry[]} Array of normalized entries
 * @throws {Error} If XML is invalid or cannot be parsed
 */

/**
 * @typedef {Object} NormalizedEntry
 * @property {string} id              - Unique identifier (hash)
 * @property {string} title           - Article title
 * @property {string} link            - Article URL
 * @property {string} description     - Cleaned & truncated description
 * @property {string} pubDate         - ISO 8601 date string
 * @property {string} pubDateFormatted - Human-readable date
 * @property {string} source          - Source display name
 * @property {string} sourceId        - Source slug id
 * @property {string} image           - Image URL
 * @property {string} category        - Detected category
 * @property {string} region          - Detected region
 */

export function parseRSS(xmlText, source) {
  if (!xmlText || typeof xmlText !== 'string') {
    throw new Error('Invalid RSS: empty or non-string input');
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'text/xml');

  // Check for parser errors
  const parserError = doc.getElementsByTagName('parsererror')[0];
  if (parserError) {
    throw new Error(`XML parse error: ${parserError.textContent.slice(0, 200)}`);
  }

  /** @type {NormalizedEntry[]} */
  const entries = [];

  // Detect feed type
  const rootTag = doc.documentElement.tagName.toLowerCase();
  let items;

  if (rootTag === 'rss' || doc.getElementsByTagName('item').length > 0) {
    // RSS 2.0
    items = doc.getElementsByTagName('item');
  } else if (rootTag === 'feed' || doc.getElementsByTagName('entry').length > 0) {
    // Atom
    items = doc.getElementsByTagName('entry');
  } else {
    throw new Error(`Unsupported feed format: root element <${rootTag}>`);
  }

  for (let i = 0; i < items.length; i++) {
    const item = items[i];

    const title = cleanHTML(getTagText(item, 'title'), 300);
    const link = extractLink(item);
    const descriptionRaw =
      getTagText(item, 'description') ||
      getTagText(item, 'summary', 'http://www.w3.org/2005/Atom') ||
      getTagText(item, 'content', 'http://www.w3.org/2005/Atom') ||
      getTagText(
        item,
        'encoded',
        'http://purl.org/rss/1.0/modules/content/',
      );
    const description = cleanHTML(descriptionRaw, 200);
    const pubDateRaw = extractDate(item);
    const image = extractImage(item);
    const category = detectCategory(title, descriptionRaw);
    const region = detectRegion(title, descriptionRaw);

    const pubDateISO = parseDate(pubDateRaw)?.toISOString() || new Date().toISOString();
    const pubDateFormatted = formatDate(pubDateRaw);

    // Generate a stable unique id
    const hashInput = `${source.id}::${title}::${link}`;
    let hash = 0;
    for (let c = 0; c < hashInput.length; c++) {
      hash = ((hash << 5) - hash + hashInput.charCodeAt(c)) | 0;
    }
    const id = `entry_${Math.abs(hash).toString(36)}`;

    // Resolve relative URLs
    let resolvedLink = link;
    if (link && !/^https?:\/\//i.test(link)) {
      try {
        const base = new URL(source.url);
        resolvedLink = new URL(link, base.origin).href;
      } catch {
        // keep original
      }
    }

    // Skip entries with no title at all
    if (!title && !description) continue;

    entries.push({
      id,
      title: title || 'Untitled',
      link: resolvedLink,
      description,
      pubDate: pubDateISO,
      pubDateFormatted,
      source: source.name,
      sourceId: source.id,
      image,
      category,
      region,
    });
  }

  return entries;
}

// ---------------------------------------------------------------------------
// Feed Fetching
// ---------------------------------------------------------------------------

/**
 * Fetch an RSS feed with CORS-proxy fallback and timeout support.
 * @param {FeedSource} source           - Feed source configuration
 * @param {number} [timeout=10000]      - Timeout in milliseconds
 * @returns {Promise<NormalizedEntry[]|null>} Parsed entries or null on failure
 */
export async function fetchFeed(source, timeout = 10000) {
  const urls = [source.url, ...CORS_PROXIES.map((proxy) => `${proxy}${encodeURIComponent(source.url)}`)];

  for (let i = 0; i < urls.length; i++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(urls[i], {
        signal: controller.signal,
        headers: { Accept: 'application/rss+xml, application/xml, text/xml, */*' },
      });

      clearTimeout(timer);

      if (!response.ok) {
        console.warn(`[rss] ${source.name}: HTTP ${response.status} from attempt ${i + 1}`);
        continue;
      }

      const xmlText = await response.text();
      if (!xmlText || xmlText.length < 50) {
        console.warn(`[rss] ${source.name}: empty response from attempt ${i + 1}`);
        continue;
      }

      const entries = parseRSS(xmlText, source);
      console.log(`[rss] ${source.name}: fetched ${entries.length} entries`);
      return entries;
    } catch (err) {
      clearTimeout(timer);

      if (err.name === 'AbortError') {
        console.warn(`[rss] ${source.name}: timeout after ${timeout}ms (attempt ${i + 1})`);
      } else {
        console.warn(`[rss] ${source.name}: ${err.message} (attempt ${i + 1})`);
      }
    }
  }

  console.error(`[rss] ${source.name}: all fetch attempts failed`);
  return null;
}

// ---------------------------------------------------------------------------
// Fetch All Feeds
// ---------------------------------------------------------------------------

/**
 * @typedef {Object} FetchAllResult
 * @property {NormalizedEntry[]} entries       - All successfully fetched entries
 * @property {string[]} failedSources          - IDs of sources that failed
 * @property {string} timestamp                - ISO 8601 timestamp of the fetch
 */

/**
 * Fetch all enabled feeds in parallel with progress reporting.
 * @param {FeedSource[]} sources                          - Array of source configurations
 * @param {function(completed:number, total:number, sourceName:string):void} [onProgress] - Progress callback
 * @returns {Promise<FetchAllResult>}
 */
export async function fetchAllFeeds(sources, onProgress) {
  const enabled = sources.filter((s) => s.enabled);
  const total = enabled.length;
  let completed = 0;

  const results = await Promise.allSettled(
    enabled.map(async (source) => {
      const entries = await fetchFeed(source);
      completed++;
      if (onProgress) onProgress(completed, total, source.name);
      return { source, entries };
    }),
  );

  /** @type {NormalizedEntry[]} */
  const entries = [];
  /** @type {string[]} */
  const failedSources = [];

  for (const result of results) {
    if (result.status === 'fulfilled' && result.value.entries) {
      entries.push(...result.value.entries);
    } else {
      const sourceId =
        result.status === 'fulfilled' ? result.value.source.id : 'unknown';
      failedSources.push(sourceId);
    }
  }

  // Sort by date descending (newest first)
  entries.sort((a, b) => new Date(b.pubDate).getTime() - new Date(a.pubDate).getTime());

  return {
    entries,
    failedSources,
    timestamp: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Caching
// ---------------------------------------------------------------------------

const CACHE_KEY = 'archeology-hub-cache';
const CACHE_TTL = 60 * 60 * 1000; // 1 hour

/**
 * Save entries to localStorage with timestamp and TTL metadata.
 * @param {NormalizedEntry[]} entries - Entries to cache
 */
export function cacheEntries(entries) {
  try {
    const payload = {
      entries,
      timestamp: new Date().toISOString(),
      expiry: Date.now() + CACHE_TTL,
    };
    localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
  } catch (err) {
    // Handle quota exceeded or storage unavailable
    if (err.name === 'QuotaExceededError' || err.code === 22) {
      console.warn('[rss] localStorage quota exceeded – attempting to clear and retry');
      try {
        localStorage.removeItem(CACHE_KEY);
        localStorage.setItem(CACHE_KEY, JSON.stringify({ entries: [], timestamp: new Date().toISOString(), expiry: Date.now() }));
      } catch {
        console.error('[rss] Unable to write to localStorage – caching disabled');
      }
    } else {
      console.error('[rss] Cache write error:', err.message);
    }
  }
}

/**
 * Retrieve cached entries from localStorage if they haven't expired.
 * @returns {NormalizedEntry[]|null} Cached entries or null
 */
export function getCachedEntries() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;

    const payload = JSON.parse(raw);
    if (!payload || !payload.entries) return null;

    if (Date.now() > payload.expiry) {
      localStorage.removeItem(CACHE_KEY);
      return null;
    }

    return payload.entries;
  } catch {
    return null;
  }
}

/**
 * Remove cached feed data from localStorage.
 */
export function clearCache() {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    // Storage unavailable – nothing to do
  }
}

// ---------------------------------------------------------------------------
// Default export for convenience
// ---------------------------------------------------------------------------

export default {
  FEED_SOURCES,
  CORS_PROXIES,
  detectCategory,
  detectRegion,
  parseRSS,
  fetchFeed,
  fetchAllFeeds,
  cacheEntries,
  getCachedEntries,
  clearCache,
};
