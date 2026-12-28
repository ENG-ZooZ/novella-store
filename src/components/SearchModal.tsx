import React, { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Product } from '../types';

export function SearchModal() {
  const { searchOpen, setSearchOpen, apiFetch, navigate } = useStore();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!searchOpen) return;
    const handle = window.setTimeout(async () => {
      setLoading(true);
      try {
        const data = await apiFetch<{ products: Product[] }>(
          `/api/products?search=${encodeURIComponent(query.trim())}`
        );
        setResults(data.products.slice(0, 6));
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => window.clearTimeout(handle);
  }, [apiFetch, query, searchOpen]);

  if (!searchOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-10 sm:pt-20 px-3 sm:px-4 pt-safe pb-safe">
      <div
        className="fixed inset-0 bg-[#211D19]/60"
        onClick={() => setSearchOpen(false)}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-2xl bg-[#F5F0E8] border border-[#C7B49D] shadow-2xl max-h-[85dvh] flex flex-col">
        <div className="flex items-center gap-2 sm:gap-3 px-4 sm:px-5 py-3 bg-[#FFFFFF] border-b border-[#C7B49D]/50">
          <Search className="w-5 h-5 text-[#82796F] shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search perfume, note, or family..."
            className="flex-1 min-w-0 min-h-[44px] bg-transparent text-base sm:text-sm text-[#211D19] placeholder:text-[#82796F] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            aria-label="Close search"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#82796F] hover:text-[#211D19] shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#C7B49D]/30">
          {loading ? (
            <div className="p-8 text-center text-sm text-[#82796F]">Searching fragrances...</div>
          ) : results.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#82796F]">
              No fragrances matched &ldquo;{query}&rdquo;.
            </div>
          ) : (
            results.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  navigate(`/perfume/${p.slug}`);
                }}
                className="w-full min-h-[64px] text-left px-4 sm:px-5 py-3 flex items-center gap-3.5 sm:gap-4 hover:bg-[#FFFFFF] transition-colors"
              >
                <div className="w-12 h-12 sm:w-14 sm:h-14 bg-[#EDE6DA] shrink-0 overflow-hidden border border-[#C7B49D]/40">
                  {p.images[0]?.image_url && (
                    <img
                      src={p.images[0].image_url}
                      alt={p.name}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-display text-base text-[#211D19] truncate">{p.name}</div>
                  <div className="text-xs text-[#82796F] truncate">
                    {p.fragrance_family} · {p.gender} · {p.season.replace('_', ' ')}
                  </div>
                </div>
                <div className="text-sm font-medium tabular-nums text-[#211D19] shrink-0">
                  ${(p.sale_price ?? p.price).toFixed(2)}
                </div>
              </button>
            ))
          )}
        </div>

        <div className="px-4 sm:px-5 py-3 bg-[#FFFFFF] border-t border-[#C7B49D]/40 flex flex-wrap justify-between items-center gap-2 text-xs">
          <span className="text-[#82796F]">Showing {results.length} matching creations</span>
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              navigate(`/perfumes${query.trim() ? `?search=${encodeURIComponent(query.trim())}` : ''}`);
            }}
            className="min-h-[36px] tracking-[0.12em] uppercase text-[#211D19] hover:text-[#C6A15B] font-medium"
          >
            View All in Catalog →
          </button>
        </div>
      </div>
    </div>
  );
}
