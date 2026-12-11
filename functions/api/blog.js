// Cached RSS-backed blog feed, replacing the old blog-proxy Worker call.
// Hashnode retired its free GraphQL API, so the worker already falls back to
// the publication's public RSS feed. This does the RSS fetch directly, caches
// it at the edge for 5 minutes, and keeps the same response shape the site
// expects: { data: { publication: { posts: { edges } } } }.

const HOST = 'lets-learn-cs.hashnode.dev';
const RSS_URL = `https://${HOST}/rss.xml`;
const CACHE_TTL_SECONDS = 300;
const UPSTREAM_TIMEOUT_MS = 15000;
const SLUG_RE = /^[a-zA-Z0-9_-]{1,200}$/;

const decodeXml = (s) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');

const stripHtml = (html) =>
  decodeXml(html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());

const tagValue = (chunk, tag) => {
  const match = chunk.match(new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([\\s\\S]*?))</${tag}>`));
  if (!match) return '';
  return (match[1] ?? match[2] ?? '').trim();
};

const rssItemToPost = (item) => {
  const link = tagValue(item, 'link');
  const slug = link.split('/').filter(Boolean).pop() || '';
  const title = decodeXml(tagValue(item, 'title'));
  const brief = stripHtml(tagValue(item, 'description'));
  const html = tagValue(item, 'content:encoded');
  const pubDate = tagValue(item, 'pubDate');
  const parsedDate = pubDate ? new Date(pubDate) : null;
  const categories = [...item.matchAll(/<category[^>]*>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([\s\S]*?))<\/category>/g)]
    .map((m) => decodeXml((m[1] ?? m[2] ?? '').trim()))
    .filter(Boolean);
  const wordCount = stripHtml(html).split(/\s+/).filter(Boolean).length;

  return {
    id: tagValue(item, 'guid') || link,
    slug,
    title,
    brief,
    publishedAt: parsedDate && !isNaN(parsedDate) ? parsedDate.toISOString() : '',
    readTimeInMinutes: Math.max(1, Math.round(wordCount / 200)),
    tags: categories.map((name) => ({ name, slug: name.toLowerCase().replace(/\s+/g, '-') })),
    coverImage: null,
    content: { html }
  };
};

const jsonResponse = (body, status) =>
  new Response(JSON.stringify(body), {
    status: status || 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=60'
    }
  });

const loadPosts = async () => {
  const response = await fetch(RSS_URL, {
    headers: { accept: 'application/rss+xml, application/xml, text/xml' },
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
  });
  if (!response.ok) throw new Error(`RSS responded ${response.status}`);
  const xml = await response.text();
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => rssItemToPost(m[1]));
};

export async function onRequestPost({ request, waitUntil }) {
  const body = await request.json().catch(() => null);
  if (!body || !body.operation) return jsonResponse({ error: 'Invalid request body' }, 400);

  const operation = body.operation;
  const variables = body.variables || {};
  if (operation !== 'GetPosts' && operation !== 'GetPost') {
    return jsonResponse({ error: 'Unknown operation' }, 400);
  }
  if (variables.host && variables.host !== HOST) return jsonResponse({ error: 'Invalid host' }, 400);

  let first = 10;
  if (operation === 'GetPosts') {
    first = Math.min(Math.max(parseInt(variables.first, 10) || 10, 1), 50);
  } else if (typeof variables.slug !== 'string' || !SLUG_RE.test(variables.slug)) {
    return jsonResponse({ error: 'Invalid slug' }, 400);
  }

  const cachePath = operation === 'GetPosts' ? `posts/${first}` : `post/${variables.slug}`;
  const cache = caches.default;
  const cacheKey = new Request(`https://blog-cache.invalid/${cachePath}`);

  const cached = await cache.match(cacheKey);
  if (cached) {
    const cachedBody = await cached.text();
    return new Response(cachedBody, {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'public, max-age=60',
        'x-blog-cache': 'HIT'
      }
    });
  }

  let posts;
  try {
    posts = await loadPosts();
  } catch {
    return jsonResponse({ error: 'Upstream API error' }, 502);
  }

  const payload = operation === 'GetPosts'
    ? { data: { publication: { posts: { edges: posts.slice(0, first).map((node) => ({ node })) } } } }
    : { data: { publication: { post: posts.find((item) => item.slug === variables.slug) || null } } };

  const serialized = JSON.stringify(payload);

  waitUntil(cache.put(cacheKey, new Response(serialized, {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': `public, max-age=${CACHE_TTL_SECONDS}`
    }
  })));

  return new Response(serialized, {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=60',
      'x-blog-cache': 'MISS'
    }
  });
}
