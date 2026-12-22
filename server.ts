import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const INVESTORGAIN_GMP_URL =
  'https://www.investorgain.com/report/ipo-gmp-live/331/';
const INVESTORGAIN_CLOUD_API_BASE =
  'https://webnodejs.investorgain.com/cloud/v2/report/data-read/331/1';

interface ParsedLiveIpo {
  id: string;
  investorGainId: number;
  name: string;
  symbol: string;
  board: 'Mainboard' | 'SME';
  statusTag: string;
  issuePrice: number;
  lotSize: number;
  gmpRs: number;
  gmpPercent: number;
  subscription: string;
  ipoSizeCr: string;
  peRatio: string;
  registrar: string;
  openDate: string;
  closeDate: string;
  allotmentDate: string;
  refundDate: string;
  listingDate: string;
  gmpUpdatedOn: string;
  reportUrl: string;
}

let cachedResponse: {
  fetchedAt: string;
  sourceUrl: string;
  count: number;
  ipos: ParsedLiveIpo[];
} | null = null;
let lastFetchTimestampMs = 0;
const CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes cache

function stripHtmlTags(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#8377;/g, '₹')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function addDaysIso(isoDate: string, offsetDays: number): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + offsetDays);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

function deriveSymbolFromName(name: string): string {
  const cleaned = name
    .replace(
      /\b(Ltd|Limited|India|Technologies|Technology|Industries|Private|Pvt|IPO|SME)\b/gi,
      ''
    )
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return name.slice(0, 8).toUpperCase();
  if (words.length === 1) {
    return (
      words[0]
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 10)
        .toUpperCase() || 'IPO'
    );
  }
  const firstWord = words[0].replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (firstWord.length >= 4 && firstWord.length <= 9) {
    return firstWord;
  }
  return (
    words
      .map((w) => w.replace(/[^a-zA-Z0-9]/g, '')[0] || '')
      .join('')
      .toUpperCase()
      .slice(0, 8) || 'IPO'
  );
}

function extractCurrentGmpRs(row: Record<string, unknown>): number {
  const gmpHtml = typeof row['GMP'] === 'string' ? row['GMP'] : '';
  const boldMatch = gmpHtml.match(
    /&#8377;\s*<b>\s*([+-]?\d+(?:\.\d+)?)\s*<\/b>/i
  );
  if (boldMatch && boldMatch[1]) {
    const parsed = parseFloat(boldMatch[1]);
    if (!Number.isNaN(parsed)) return parsed;
  }
  if (gmpHtml.includes('<b>--</b>')) {
    return 0;
  }
  const fallbackStr = String(row['~max_gmp1'] ?? '').replace(/[^0-9.-]/g, '');
  return parseFloat(fallbackStr) || 0;
}

function buildInvestorGainCloudApiUrl(): string {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const fyStart = month >= 4 ? year : year - 1;
  const fyEndShort = String((fyStart + 1) % 100).padStart(2, '0');
  const financialYear = `${fyStart}-${fyEndShort}`;
  const cacheWindow = Math.floor(Date.now() / 60000);
  return `${INVESTORGAIN_CLOUD_API_BASE}/${month}/${year}/${financialYear}/0/all?search=&v=${cacheWindow}`;
}

function extractReportTableDataFromHtml(
  html: string
): Array<Record<string, unknown>> {
  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)];
  for (const s of scripts) {
    const content = s[1];
    if (!content.includes('reportTableData')) continue;

    const pushMatches = [
      ...content.matchAll(/self\.__next_f\.push\(\[1,("[\s\S]*?")\]\)/g),
    ];
    for (const m of pushMatches) {
      try {
        const unescaped: string = JSON.parse(m[1]);
        if (!unescaped.includes('reportTableData')) continue;

        const lines = unescaped.split('\n');
        for (const line of lines) {
          if (!line.includes('reportTableData')) continue;
          const colonIdx = line.indexOf(':');
          if (colonIdx === -1) continue;
          const jsonCandidate = line.slice(colonIdx + 1);
          const parsed = JSON.parse(jsonCandidate);
          const rows =
            parsed?.[3]?.resultData?.initialTableResponse?.reportTableData;
          if (Array.isArray(rows) && rows.length > 0) {
            return rows;
          }
        }
      } catch {
        // continue checking other chunks
      }
    }
  }
  return [];
}

function parseReportRowsToIpos(
  rawRows: Array<Record<string, unknown>>
): ParsedLiveIpo[] {
  const parsedIpos: ParsedLiveIpo[] = [];

  for (const row of rawRows) {
    const igId = Number(row['~id']) || 0;
    const rawName =
      typeof row['~ipo_name'] === 'string' && row['~ipo_name'].trim()
        ? row['~ipo_name'].trim()
        : stripHtmlTags(row['Name']);

    if (!rawName) continue;

    const categoryRaw = String(
      row['~IPO_Category'] || row['~ipo_category1'] || 'IPO'
    ).toUpperCase();
    const board: 'Mainboard' | 'SME' =
      categoryRaw === 'SME' ? 'SME' : 'Mainboard';

    const priceStr = String(row['Price (₹)'] ?? '').replace(/[^0-9.]/g, '');
    const issuePrice = parseFloat(priceStr) || 0;

    const lotStr = String(row['Lot'] ?? '').replace(/[^0-9]/g, '');
    const lotSize = parseInt(lotStr, 10) || 1;

    const gmpRs = extractCurrentGmpRs(row);

    const gmpPctStr = String(row['~gmp_percent_calc'] ?? '').replace(
      /[^0-9.-]/g,
      ''
    );
    const gmpPercent =
      parseFloat(gmpPctStr) ||
      (issuePrice > 0 ? Number(((gmpRs / issuePrice) * 100).toFixed(2)) : 0);

    const openDate =
      typeof row['~Srt_Open'] === 'string' ? row['~Srt_Open'].trim() : '';
    const closeDate =
      typeof row['~Srt_Close'] === 'string' ? row['~Srt_Close'].trim() : '';
    const allotmentDate =
      typeof row['~Srt_BoA_Dt'] === 'string' && row['~Srt_BoA_Dt'].trim()
        ? row['~Srt_BoA_Dt'].trim()
        : addDaysIso(closeDate, 1);
    const listingDate =
      typeof row['~Str_Listing'] === 'string' && row['~Str_Listing'].trim()
        ? row['~Str_Listing'].trim()
        : addDaysIso(allotmentDate, 2);

    let refundDate = addDaysIso(allotmentDate, 1);
    if (listingDate && refundDate > listingDate) {
      refundDate = allotmentDate;
    }

    if (!openDate || !closeDate || issuePrice <= 0) continue;

    const folderPath =
      typeof row['~urlrewrite_folder_name'] === 'string' &&
      row['~urlrewrite_folder_name'].startsWith('/')
        ? row['~urlrewrite_folder_name']
        : '/report/ipo-gmp-live/331/';

    parsedIpos.push({
      id:
        igId > 0
          ? `ig-${igId}`
          : `ig-${rawName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
      investorGainId: igId,
      name: rawName,
      symbol: deriveSymbolFromName(rawName),
      board,
      statusTag: String(row['~ipo_status1'] || ''),
      issuePrice,
      lotSize,
      gmpRs,
      gmpPercent,
      subscription: stripHtmlTags(row['Sub']) || '—',
      ipoSizeCr: stripHtmlTags(row['IPO Size']) || '',
      peRatio: String(row['~P/E'] || ''),
      registrar:
        board === 'SME'
          ? 'Bigshare / Link Intime'
          : 'Link Intime / KFinTech',
      openDate,
      closeDate,
      allotmentDate,
      refundDate,
      listingDate,
      gmpUpdatedOn: stripHtmlTags(row['Updated-On']) || 'Live',
      reportUrl: `https://www.investorgain.com${folderPath}`,
    });
  }

  const seenIds = new Set<string>();
  const seenIgIds = new Set<number>();
  const seenNameKeys = new Set<string>();
  const uniqueIpos: ParsedLiveIpo[] = [];

  for (const item of parsedIpos) {
    const normName = item.name
      .toLowerCase()
      .replace(/\([^)]*\)/g, ' ')
      .replace(
        /\b(ltd|limited|private|pvt|india|indian|ipo|sme|nse|bse|mainboard)\b/g,
        ' '
      )
      .replace(/[^a-z0-9]/g, '')
      .trim();
    const nameKey = `${normName}|${item.openDate.slice(0, 7)}`;

    if (seenIds.has(item.id)) continue;
    if (item.investorGainId > 0 && seenIgIds.has(item.investorGainId)) continue;
    if (normName.length >= 3 && seenNameKeys.has(nameKey)) continue;

    seenIds.add(item.id);
    if (item.investorGainId > 0) seenIgIds.add(item.investorGainId);
    if (normName.length >= 3) seenNameKeys.add(nameKey);
    uniqueIpos.push(item);
  }

  return uniqueIpos;
}

async function fetchLiveInvestorGainGmp(): Promise<ParsedLiveIpo[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    // Primary fast JSON fetch from InvestorGain Cloud v2 API
    try {
      const cloudApiUrl = buildInvestorGainCloudApiUrl();
      const cloudRes = await fetch(cloudApiUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      if (cloudRes.ok) {
        const cloudJson = (await cloudRes.json()) as {
          reportTableData?: Array<Record<string, unknown>>;
        };
        if (
          Array.isArray(cloudJson?.reportTableData) &&
          cloudJson.reportTableData.length > 0
        ) {
          const parsedFromCloud = parseReportRowsToIpos(
            cloudJson.reportTableData
          );
          if (parsedFromCloud.length > 0) {
            return parsedFromCloud;
          }
        }
      }
    } catch {
      // Fall back to HTML page extraction
    }

    // Secondary fallback: HTML report extraction
    const response = await fetch(INVESTORGAIN_GMP_URL, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept:
          'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-IN,en-US;q=0.9,en;q=0.8',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`InvestorGain returned HTTP ${response.status}`);
    }

    const html = await response.text();
    const rawRows = extractReportTableDataFromHtml(html);
    return parseReportRowsToIpos(rawRows);
  } finally {
    clearTimeout(timeout);
  }
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/live-ipo-gmp', async (req, res) => {
    const forceRefresh = req.query.force === '1' || req.query.force === 'true';
    const nowMs = Date.now();

    if (
      !forceRefresh &&
      cachedResponse &&
      nowMs - lastFetchTimestampMs < CACHE_TTL_MS
    ) {
      res.json({ ...cachedResponse, cached: true });
      return;
    }

    try {
      const ipos = await fetchLiveInvestorGainGmp();
      cachedResponse = {
        fetchedAt: new Date().toISOString(),
        sourceUrl: INVESTORGAIN_GMP_URL,
        count: ipos.length,
        ipos,
      };
      lastFetchTimestampMs = nowMs;
      res.json({ ...cachedResponse, cached: false });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to fetch live GMP data';
      if (cachedResponse) {
        res.json({
          ...cachedResponse,
          cached: true,
          warning: `Using recent cached snapshot (${message})`,
        });
        return;
      }
      res.status(502).json({
        error: 'Failed to fetch live GMP data from InvestorGain',
        details: message,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AllotDesk server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
