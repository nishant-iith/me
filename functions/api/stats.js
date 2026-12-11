// Cached, same-origin proxy for the third-party stats APIs the home page uses.
// LeetCode (alfa-leetcode-api on Render's free tier) and Codeforces are slow and
// rate limited, so every visitor used to wait ~4.5s per widget. This caches the
// upstream JSON at the edge for 10 minutes and serves it from /api/stats.

const CACHE_TTL_SECONDS = 600;
const UPSTREAM_TIMEOUT_MS = 15000;
const USER_RE = /^[A-Za-z0-9_-]{1,40}$/;

const jsonResponse = (body, status, extraHeaders) =>
  new Response(JSON.stringify(body), {
    status: status || 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=60',
      ...(extraHeaders || {})
    }
  });

// Only these four upstream endpoints can be reached through the proxy.
const resolveUpstream = (route, user) => {
  switch (route) {
    case 'leetcode/calendar':
      return `https://alfa-leetcode-api.onrender.com/${user}/calendar`;
    case 'leetcode/solved':
      return `https://alfa-leetcode-api.onrender.com/${user}/solved`;
    case 'codeforces/status':
      return `https://codeforces.com/api/user.status?handle=${user}&from=1&count=10000`;
    case 'codeforces/info':
      return `https://codeforces.com/api/user.info?handles=${user}`;
    default:
      return null;
  }
};

export async function onRequestGet({ request, waitUntil }) {
  const url = new URL(request.url);
  const route = (url.searchParams.get('route') || '').toLowerCase();
  const user = url.searchParams.get('user') || '';

  if (!USER_RE.test(user)) return jsonResponse({ error: 'Invalid user' }, 400);

  const upstream = resolveUpstream(route, user);
  if (!upstream) return jsonResponse({ error: 'Unknown route' }, 404);

  const cache = caches.default;
  const cacheKey = new Request(`https://stats-cache.invalid/${route}/${user}`);

  const cached = await cache.match(cacheKey);
  if (cached) {
    const cachedBody = await cached.text();
    return new Response(cachedBody, {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'public, max-age=60',
        'x-stats-cache': 'HIT'
      }
    });
  }

  try {
    const upstreamResponse = await fetch(upstream, {
      headers: { accept: 'application/json', 'user-agent': 'nishant-portfolio-stats/1.0' },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
    });
    const body = await upstreamResponse.text();

    if (!upstreamResponse.ok) return jsonResponse({ error: 'Upstream error' }, 502);

    try {
      JSON.parse(body);
    } catch {
      return jsonResponse({ error: 'Upstream returned non-JSON' }, 502);
    }

    waitUntil(
      cache.put(
        cacheKey,
        new Response(body, {
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': `public, max-age=${CACHE_TTL_SECONDS}`
          }
        })
      )
    );

    return new Response(body, {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'public, max-age=60',
        'x-stats-cache': 'MISS'
      }
    });
  } catch {
    return jsonResponse({ error: 'Upstream unavailable' }, 502);
  }
}
