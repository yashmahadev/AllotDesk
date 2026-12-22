import { IpoEvent } from '../types/ipo';

const INVESTORGAIN_CLOUD_API_BASE =
  'https://webnodejs.investorgain.com/cloud/v2/report/data-read/331/1';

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
  const boldMatch = gmpHtml.match(/&#8377;\s*<b>\s*([+-]?\d+(?:\.\d+)?)\s*<\/b>/i);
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

export function parseInvestorGainReportRows(
  rawRows: Array<Record<string, unknown>>
): IpoEvent[] {
  const parsedIpos: IpoEvent[] = [];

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
      isLiveSynced: true,
    });
  }

  // Deduplicate rows by ID, investorGainId, and normalized company name + open month
  const seenIds = new Set<string>();
  const seenIgIds = new Set<number>();
  const seenNameKeys = new Set<string>();
  const uniqueIpos: IpoEvent[] = [];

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
    if (item.investorGainId && item.investorGainId > 0 && seenIgIds.has(item.investorGainId)) {
      continue;
    }
    if (normName.length >= 3 && seenNameKeys.has(nameKey)) continue;

    seenIds.add(item.id);
    if (item.investorGainId && item.investorGainId > 0) seenIgIds.add(item.investorGainId);
    if (normName.length >= 3) seenNameKeys.add(nameKey);
    uniqueIpos.push(item);
  }

  return uniqueIpos;
}

export function buildInvestorGainCloudApiUrl(): string {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const fyStart = month >= 4 ? year : year - 1;
  const fyEndShort = String((fyStart + 1) % 100).padStart(2, '0');
  const financialYear = `${fyStart}-${fyEndShort}`;
  const cacheWindow = Math.floor(Date.now() / 60000);
  return `${INVESTORGAIN_CLOUD_API_BASE}/${month}/${year}/${financialYear}/0/all?search=&v=${cacheWindow}`;
}

export async function fetchLiveIpoGmpWithFallback(forceRefresh = false): Promise<{
  ipos: IpoEvent[];
  fetchedAt: string;
}> {
  // Strategy 1: Try backend /api/live-ipo-gmp first when available
  try {
    const res = await fetch(
      `/api/live-ipo-gmp${forceRefresh ? '?force=1' : ''}`,
      {
        headers: { Accept: 'application/json' },
      }
    );
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = await res.json();
      if (Array.isArray(data?.ipos) && data.ipos.length > 0) {
        return {
          ipos: data.ipos,
          fetchedAt: data.fetchedAt || new Date().toISOString(),
        };
      }
    }
  } catch {
    // Proceed to Strategy 2 (Direct CORS-enabled InvestorGain Cloud v2 JSON API)
  }

  // Strategy 2: Fetch directly from InvestorGain's CORS-enabled Cloud v2 JSON endpoint
  // Works on static hosting (Firebase Hosting, Vercel, Netlify) as well as any browser
  const cloudUrl = buildInvestorGainCloudApiUrl();
  const directRes = await fetch(cloudUrl, {
    headers: { Accept: 'application/json' },
  });
  if (!directRes.ok) {
    throw new Error(`InvestorGain Cloud API returned HTTP ${directRes.status}`);
  }
  const directData = await directRes.json();
  const rawRows = Array.isArray(directData?.reportTableData)
    ? directData.reportTableData
    : [];
  const parsed = parseInvestorGainReportRows(rawRows);
  if (parsed.length === 0) {
    throw new Error('No live IPO rows returned from InvestorGain Cloud API');
  }

  return {
    ipos: parsed,
    fetchedAt: new Date().toISOString(),
  };
}
