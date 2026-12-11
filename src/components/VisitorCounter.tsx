import { useState, useEffect } from 'react';
import { Eye } from 'lucide-react';

const WORKER_URL = import.meta.env.VITE_VIEW_COUNTER_URL ?? 'https://view-counter.iith-nishant.workers.dev';

const DEFAULT_VISITOR_COUNT = '1240'; // fallback when API is unavailable

interface ViewResponse {
  views: number;
  timestamp: number;
  cached?: boolean;
}

/**
 * Real-time visitor counter using Cloudflare KV + Workers
 * Tracks actual page views with rate limiting
 */
export default function VisitorCounter() {
  const [count, setCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    const fetchViews = async () => {
      try {
        // Show the current count straight away, then record this visit in the
        // background. The increment writes several KV keys, so waiting on it
        // only delayed the number being on screen.
        const hasIncremented = sessionStorage.getItem('view-incremented');

        const getRes = await fetch(`${WORKER_URL}/api/views`, {
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal
        });

        if (!getRes.ok) {
          throw new Error('Failed to fetch');
        }

        const data: ViewResponse = await getRes.json();
        setCount(data.views);

        if (!hasIncremented) {
          sessionStorage.setItem('view-incremented', 'true');
          void (async () => {
            try {
              const incrementRes = await fetch(`${WORKER_URL}/api/views/increment`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                keepalive: true
              });
              if (incrementRes.ok) {
                const incremented: ViewResponse = await incrementRes.json();
                setCount(incremented.views);
              }
            } catch {
              // Counting a view is best effort; the displayed count is enough.
            }
          })();
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        console.error('View counter error:', err);
        setError(true);
        const stored = localStorage.getItem('portfolio-visits') || DEFAULT_VISITOR_COUNT;
        setCount(parseInt(stored, 10));
      } finally {
        setLoading(false);
      }
    };

    fetchViews();
    
    return () => controller.abort();
  }, []);

  const formatCount = (num: number | null) => {
    if (num === null) return '—';
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'k';
    return num.toLocaleString();
  };

  return (
    <div className="inline-flex items-center gap-2 px-3 py-1.5 border border-dashed border-zinc-800 bg-black/10 rounded-sm">
      <Eye size={14} className="text-zinc-600" />
      <span className="font-mono text-[11px] text-zinc-500">
        {loading ? (
          <span className="animate-pulse">...</span>
        ) : (
          <>
            {formatCount(count)} views
            {error && <span className="text-zinc-700 ml-1">(cached)</span>}
          </>
        )}
      </span>
    </div>
  );
}
