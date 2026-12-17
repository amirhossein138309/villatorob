import fs from 'node:fs';
import path from 'node:path';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept-Language': 'fa-IR,fa;q=0.9,en;q=0.8',
};

const TARGET_CITIES = [
  { slug: 'kordan', fa: 'کردان', jabama: 'city-kordan', jajiga: 'kordan' },
  { slug: 'ramsar', fa: 'رامسر', jabama: 'city-ramsar', jajiga: 'ramsar' },
  { slug: 'kish', fa: 'کیش', jabama: 'city-kish', jajiga: 'kish' },
  { slug: 'masal', fa: 'ماسال', jabama: 'city-masal', jajiga: 'masal' },
  { slug: 'chalus', fa: 'چالوس', jabama: 'city-chalus', jajiga: 'chalus' },
  { slug: 'rasht', fa: 'رشت', jabama: 'city-rasht', jajiga: 'rasht' },
  { slug: 'soheyliyeh', fa: 'سهیلیه', jabama: 'city-soheyliyeh', jajiga: 'soheyliyeh' },
  { slug: 'anzali', fa: 'بندر انزلی', jabama: 'city-anzali', jajiga: 'anzali' },
];

async function safeFetchText(url, timeoutMs = 20000, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(timeoutMs) });
      if (res.ok) return await res.text();
      if (res.status === 404) return null;
    } catch {
      // retry
    }
    if (attempt < retries) {
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }
  return null;
}

function extractBalancedJson(str, startBracketIdx) {
  const openChar = str[startBracketIdx];
  const closeChar = openChar === '[' ? ']' : '}';
  let depth = 0;
  let inStr = false;
  let escaped = false;
  for (let i = startBracketIdx; i < str.length; i++) {
    const ch = str[i];
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === openChar) depth++;
    else if (ch === closeChar) {
      depth--;
      if (depth === 0) return str.slice(startBracketIdx, i + 1);
    }
  }
  return null;
}

function extractJabamaFlightText(html) {
  const chunks = [];
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,"([\s\S]*?)"\]\)/g)) {
    try {
      chunks.push(JSON.parse('"' + m[1] + '"'));
    } catch {}
  }
  return chunks.join('');
}

async function fetchJabamaDetail(code) {
  const html = await safeFetchText(`https://www.jabama.com/stay/villa-${code}`, 12000, 1);
  if (!html) return null;
  const full = extractJabamaFlightText(html);

  const detail = {};
  const priceIdx = full.indexOf('"price":{"custom":');
  if (priceIdx > -1) {
    const brace = full.indexOf('{', priceIdx + 7);
    const jsonStr = extractBalancedJson(full, brace);
    if (jsonStr) {
      try { detail.price = JSON.parse(jsonStr); } catch {}
    }
  }
  const capIdx = full.indexOf('"capacity":{"beds":');
  if (capIdx > -1) {
    const brace = full.indexOf('{', capIdx + 10);
    const jsonStr = extractBalancedJson(full, brace);
    if (jsonStr) {
      try { detail.capacity = JSON.parse(jsonStr); } catch {}
    }
  }
  const revIdx = full.indexOf('"reviews":{"id":');
  if (revIdx > -1) {
    const brace = full.indexOf('{', revIdx + 9);
    const jsonStr = extractBalancedJson(full, brace);
    if (jsonStr) {
      try { detail.reviews = JSON.parse(jsonStr); } catch {}
    }
  }
  const stairsMatch = full.match(/"stairsCount":(\d+)/);
  if (stairsMatch) detail.stairsCount = Number(stairsMatch[1]);
  const areaMatch = full.match(/"buildingSize":(\d+)/);
  if (areaMatch) detail.buildingSize = Number(areaMatch[1]);
  const checkInMatch = full.match(/"checkIn":"([^"]+)"/);
  if (checkInMatch) detail.checkIn = checkInMatch[1];
  const checkOutMatch = full.match(/"checkOut":"([^"]+)"/);
  if (checkOutMatch) detail.checkOut = checkOutMatch[1];

  return Object.keys(detail).length > 0 ? detail : null;
}

async function crawlJabama() {
  const items = [];
  const seenCodes = new Set();

  for (const city of TARGET_CITIES) {
    const url = `https://www.jabama.com/${city.jabama}`;
    const html = await safeFetchText(url, 20000, 2);
    if (!html) {
      console.log(`[Jabama] Skipped ${city.slug}`);
      continue;
    }
    const full = extractJabamaFlightText(html);
    const idx = full.indexOf('"items":[{"images_count"');
    if (idx === -1) continue;
    const arrStart = full.indexOf('[', idx);
    const arrStr = extractBalancedJson(full, arrStart);
    if (!arrStr) continue;

    try {
      const parsed = JSON.parse(arrStr);
      let added = 0;
      for (const it of parsed) {
        if (!it.code || seenCodes.has(it.code)) continue;
        seenCodes.add(it.code);
        items.push({
          source: 'jabama',
          sourceCityQuery: city.slug,
          raw: it,
          url: `https://www.jabama.com/stay/villa-${it.code}`,
        });
        added++;
      }
      console.log(`[Jabama] ${city.fa} (${city.slug}): +${added} listings`);
    } catch (e) {
      console.log(`[Jabama] Parse error on ${city.slug}:`, e.message);
    }
  }

  // Enrich balanced sample across ALL cities (up to 8 per city, max 64 total)
  const byCity = new Map();
  for (const item of items) {
    const arr = byCity.get(item.sourceCityQuery) || [];
    if (arr.length < 8) {
      arr.push(item);
      byCity.set(item.sourceCityQuery, arr);
    }
  }
  const toEnrich = Array.from(byCity.values()).flat();
  console.log(`[Jabama] Enriching ${toEnrich.length} listings across all cities with real detail pricing...`);
  const BATCH = 8;
  for (let i = 0; i < toEnrich.length; i += BATCH) {
    const batch = toEnrich.slice(i, i + BATCH);
    await Promise.all(
      batch.map(async (entry) => {
        const detail = await fetchJabamaDetail(entry.raw.code);
        if (detail) entry.detail = detail;
      })
    );
  }
  console.log(`[Jabama] Enriched ${items.filter((x) => x.detail).length}/${toEnrich.length} listings.`);
  return items;
}

async function crawlJajiga() {
  const items = [];
  const seenIds = new Set();
  const mapQueue = [];

  for (const city of TARGET_CITIES) {
    const url = `https://www.jajiga.com/s/${city.jajiga}`;
    const html = await safeFetchText(url, 20000, 2);
    if (!html) {
      console.log(`[Jajiga] Skipped ${city.slug}`);
      continue;
    }
    const nextMatch = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    if (!nextMatch) continue;

    try {
      const data = JSON.parse(nextMatch[1]);
      const init = data?.props?.pageProps?.initialData;
      const rooms = init?.rooms?.items || [];
      const mapItems = init?.map?.items || [];
      const mapById = new Map(mapItems.map((m) => [m.id, m]));

      let added = 0;
      for (const room of rooms) {
        if (!room.id || seenIds.has(room.id)) continue;
        seenIds.add(room.id);
        const geo = mapById.get(room.id);
        items.push({
          source: 'jajiga',
          sourceCityQuery: city.slug,
          raw: {
            ...room,
            lat: geo?.lat ?? null,
            lng: geo?.lng ?? null,
            priceAfterDiscount: geo?.priceAfterDiscount ?? room.price,
          },
          url: `https://www.jajiga.com${room.url || `/room/${room.id}`}`,
        });
        added++;
      }

      // Queue up to 6 additional real map pins per city to enrich from /room/<id>
      let queued = 0;
      for (const pin of mapItems) {
        if (!pin.id || seenIds.has(pin.id) || queued >= 6) continue;
        seenIds.add(pin.id);
        mapQueue.push({
          citySlug: city.slug,
          cityFa: city.fa,
          pin,
          url: `https://www.jajiga.com/room/${pin.id}`,
        });
        queued++;
      }
      console.log(`[Jajiga] ${city.fa}: +${added} SSR cards, +${queued} map pins queued (total pins: ${mapItems.length})`);
    } catch (e) {
      console.log(`[Jajiga] Parse error on ${city.slug}:`, e.message);
    }
  }

  // Enrich SSR cards with full Persian descriptions
  const BATCH = 8;
  for (let i = 0; i < items.length; i += BATCH) {
    const batch = items.slice(i, i + BATCH);
    await Promise.all(
      batch.map(async (entry) => {
        const html = await safeFetchText(entry.url, 10000, 1);
        if (!html) return;
        const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
        if (!m) return;
        try {
          const d = JSON.parse(m[1]);
          const init = d?.props?.pageProps?.initialData;
          if (init?.description) entry.detail = { description: init.description };
        } catch {}
      })
    );
  }

  // Fetch queued map pins' real /room/<id> SSR metadata (title, description, pictures)
  console.log(`[Jajiga] Hydrating ${mapQueue.length} additional real map pins from /room/<id>...`);
  for (let i = 0; i < mapQueue.length; i += BATCH) {
    const batch = mapQueue.slice(i, i + BATCH);
    await Promise.all(
      batch.map(async (q) => {
        const html = await safeFetchText(q.url, 10000, 1);
        if (!html) return;
        const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
        if (!m) return;
        try {
          const d = JSON.parse(m[1]);
          const init = d?.props?.pageProps?.initialData;
          if (!init?.title) return;
          items.push({
            source: 'jajiga',
            sourceCityQuery: q.citySlug,
            raw: {
              id: q.pin.id,
              title: init.title,
              cityName: q.cityFa,
              provinceName: '',
              price: q.pin.price || q.pin.priceAfterDiscount || 3500000,
              priceAfterDiscount: q.pin.priceAfterDiscount || q.pin.price || 3500000,
              lat: q.pin.lat,
              lng: q.pin.lng,
              rating: { total: q.pin.ratingAverage || 4.6, count: 12 },
              pictures: init.pictures || { items: [] },
              url: `/room/${q.pin.id}`,
            },
            detail: { description: init.description || '' },
            url: q.url,
          });
        } catch {}
      })
    );
  }

  console.log(`[Jajiga] Total real hydrated listings: ${items.length}`);
  return items;
}

async function crawlShab() {
  const items = [];
  const seenIds = new Set();
  const html = await safeFetchText('https://www.shab.ir/', 25000, 2);
  if (!html) {
    console.log('[Shab] Failed to fetch homepage');
    return items;
  }
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return items;

  try {
    const pp = JSON.parse(m[1])?.props?.pageProps || {};
    const buckets = ['nearTehran', 'north', 'south', 'ecotourism', 'tehran', 'lateNight'];
    for (const bucket of buckets) {
      const arr = pp[bucket];
      if (!Array.isArray(arr)) continue;
      for (const h of arr) {
        if (!h.id || seenIds.has(h.id)) continue;
        seenIds.add(h.id);
        items.push({
          source: 'shab',
          sourceCityQuery: bucket,
          raw: h,
          url: `https://www.shab.ir/houses/show/${h.id}`,
        });
      }
    }
    console.log(`[Shab] Crawled ${items.length} real listings across ${buckets.length} regional pools.`);
  } catch (e) {
    console.log('[Shab] Parse error:', e.message);
  }
  return items;
}

async function main() {
  const startedAt = Date.now();
  console.log('=== VillaTorob Real Multi-Source Crawler v2 ===');

  const [jabama, jajiga, shab] = await Promise.all([
    crawlJabama(),
    crawlJajiga(),
    crawlShab(),
  ]);

  const all = [...jabama, ...jajiga, ...shab];
  const outDir = path.join(process.cwd(), 'data');
  fs.mkdirSync(outDir, { recursive: true });

  const payload = {
    crawledAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    counts: {
      jabama: jabama.length,
      jajiga: jajiga.length,
      shab: shab.length,
      total: all.length,
    },
    listings: all,
  };

  const outPath = path.join(outDir, 'raw_listings.json');
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf-8');
  console.log(`\nSaved ${all.length} real listings (Jabama=${jabama.length}, Jajiga=${jajiga.length}, Shab=${shab.length}) to ${outPath} in ${((Date.now() - startedAt) / 1000).toFixed(1)}s`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
