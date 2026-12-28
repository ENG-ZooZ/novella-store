
import React, { useCallback, useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { ProductCard } from '../components/ProductCard';
import { useStore } from '../context/StoreContext';
import type { Product } from '../types';

export function CatalogPage() {
  const { currentPath, navigate, apiFetch } = useStore();
  const { t, i18n } = useTranslation();

  const isArabic = i18n.language.startsWith('ar');

  const parseQuery = useCallback(() => {
    const queryStr = currentPath.includes('?')
      ? currentPath.split('?')[1]
      : '';

    const params = new URLSearchParams(queryStr);

    return {
      gender: params.get('gender') || '',
      season: params.get('season') || '',
      family: params.get('family') || '',
      maxPrice: params.get('maxPrice') || '',
      inStock: params.get('inStock') === 'true',
      newArrival: params.get('newArrival') === 'true',
      bestSeller: params.get('bestSeller') === 'true',
      search: params.get('search') || '',
      sort: params.get('sort') || 'popularity',
    };
  }, [currentPath]);

  const [filters, setFilters] = useState(parseQuery);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setFilters(parseQuery());
  }, [parseQuery]);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);

      const q = new URLSearchParams();

      if (filters.gender) q.set('gender', filters.gender);
      if (filters.season) q.set('season', filters.season);
      if (filters.family) q.set('family', filters.family);
      if (filters.maxPrice) q.set('maxPrice', filters.maxPrice);
      if (filters.inStock) q.set('inStock', 'true');
      if (filters.newArrival) q.set('newArrival', 'true');
      if (filters.bestSeller) q.set('bestSeller', 'true');
      if (filters.search) q.set('search', filters.search);
      if (filters.sort) q.set('sort', filters.sort);

      try {
        const data = await apiFetch<{ products: Product[] }>(
          `/api/products?${q.toString()}`
        );

        if (active) setProducts(data.products);
      } catch {
        if (active) setProducts([]);
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, [apiFetch, filters]);

  const updateFilter = (patch: Partial<typeof filters>) => {
    const next = { ...filters, ...patch };
    setFilters(next);

    const q = new URLSearchParams();

    if (next.gender) q.set('gender', next.gender);
    if (next.season) q.set('season', next.season);
    if (next.family) q.set('family', next.family);
    if (next.maxPrice) q.set('maxPrice', next.maxPrice);
    if (next.inStock) q.set('inStock', 'true');
    if (next.newArrival) q.set('newArrival', 'true');
    if (next.bestSeller) q.set('bestSeller', 'true');
    if (next.search) q.set('search', next.search);
    if (next.sort && next.sort !== 'popularity') {
      q.set('sort', next.sort);
    }

    const qs = q.toString();
    navigate(`/perfumes${qs ? `?${qs}` : ''}`);
  };

  const resetFilters = () => {
    navigate('/perfumes');
  };

  const collections = [
    {
      id: 'all-perfumes',
      label: t('catalog.allPerfumes'),
      gender: '',
      season: '',
    },
    {
      id: 'summer',
      label: t('catalog.summer'),
      gender: 'men',
      season: 'summer',
    },
    {
      id: 'winter',
      label: t('catalog.winter'),
      gender: 'men',
      season: 'winter',
    },
    {
      id: 'for-her',
      label: t('catalog.forHer'),
      gender: 'women',
      season: '',
    },
    {
      id: 'all-season-unisex',
      label: t('catalog.unisex'),
      gender: '',
      season: 'all_season',
    },
  ];

  const getActiveCollection = () => {
    return (
      collections.find(
        (collection) =>
          collection.gender === filters.gender &&
          collection.season === filters.season
      )?.id || ''
    );
  };

  const activeCollection = getActiveCollection();

  const heading = (() => {
    if (activeCollection === 'all-perfumes') {
      return t('catalog.allPerfumes');
    }

    if (activeCollection === 'summer') {
      return t('catalog.menSummer');
    }

    if (activeCollection === 'winter') {
      return t('catalog.menWinter');
    }

    if (activeCollection === 'for-her') {
      return t('catalog.forHer');
    }

    if (activeCollection === 'all-season-unisex') {
      return t('catalog.unisex');
    }

    if (filters.newArrival) return t('catalog.newArrivals');
    if (filters.bestSeller) return t('catalog.bestSellers');
    if (filters.search) return t('catalog.searchResults');

    return t('catalog.allPerfumes');
  })();

  const selectCollection = (collection: typeof collections[number]) => {
    if (collection.id === 'all-perfumes') {
      resetFilters();
      return;
    }

    updateFilter({
      gender: collection.gender,
      season: collection.season,
    });
  };

  return (
    <main
      dir={isArabic ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#FAF9F6] text-[#25221E]"
    >
      <div className="mx-auto max-w-[1440px] px-4 pb-20 pt-12 sm:px-8 sm:pt-16 lg:px-12">

        {/* Collection Heading */}
        <header className="mb-10 text-center sm:mb-14">
          <p className="mb-4 text-[10px] uppercase tracking-[0.28em] text-[#A58B65] sm:text-[11px]">
            {t('catalog.library')}
          </p>

          <h1 className="font-display text-3xl leading-tight tracking-[-0.025em] text-[#25221E] sm:text-5xl lg:text-[56px]">
            {heading}
          </h1>

          <div className="mx-auto mt-6 h-px w-10 bg-[#B99A68]" />

          <p className="mt-5 text-xs tracking-wide text-[#958A7D] sm:text-sm">
            {t('catalog.description')}
          </p>

          {filters.search && (
            <p className="mt-3 break-words text-sm text-[#8B8379]">
              {t('catalog.showingResults', {
                search: filters.search,
              })}
            </p>
          )}
        </header>

        {/* Collections Navigation */}
        <section className="mb-8 border-y border-[#E9E5DE] sm:mb-10">
          <div className="scrollbar-hide flex items-center justify-center overflow-x-auto">
            {collections.map((collection) => {
              const isActive = activeCollection === collection.id;

              return (
                <button
                  key={collection.id}
                  type="button"
                  onClick={() => selectCollection(collection)}
                  className={`relative shrink-0 px-5 py-5 text-[11px] tracking-[0.08em] transition-colors duration-300 sm:px-8 sm:text-xs ${
                    isActive
                      ? 'font-semibold text-[#25221E]'
                      : 'text-[#958A7D] hover:text-[#25221E]'
                  }`}
                >
                  {collection.label}

                  <span
                    className={`absolute bottom-0 left-5 right-5 h-[2px] origin-center bg-[#B99A68] transition-transform duration-300 ${
                      isActive ? 'scale-x-100' : 'scale-x-0'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </section>

        {/* Toolbar */}
        <div
          className={`mb-7 flex items-center justify-between gap-4 ${
            isArabic ? 'flex-row-reverse' : ''
          }`}
        >
          <p className="tabular-nums text-[10px] uppercase tracking-[0.12em] text-[#958A7D] sm:text-[11px]">
            {loading
              ? t('catalog.loading')
              : t('catalog.fragrancesCount', {
                  count: products.length,
                })}
          </p>

          <div className="flex items-center gap-2">
            <label
              htmlFor="sort-select"
              className="whitespace-nowrap text-[10px] uppercase tracking-[0.13em] text-[#958A7D]"
            >
              {t('catalog.sortBy')}
            </label>

            <div className="relative">
              <select
                id="sort-select"
                value={filters.sort}
                onChange={(e) => updateFilter({ sort: e.target.value })}
                className={`appearance-none bg-transparent py-2 text-xs text-[#37312A] outline-none transition-colors hover:text-[#A58B65] ${
                  isArabic ? 'pl-7 pr-2' : 'pl-2 pr-7'
                }`}
              >
                <option value="popularity">
                  {t('catalog.popularity')}
                </option>
                <option value="newest">
                  {t('catalog.newest')}
                </option>
                <option value="price_asc">
                  {t('catalog.priceLowToHigh')}
                </option>
                <option value="price_desc">
                  {t('catalog.priceHighToLow')}
                </option>
              </select>

              <ChevronDown
                className={`pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A58B65] ${
                  isArabic ? 'left-1' : 'right-1'
                }`}
              />
            </div>
          </div>
        </div>

        {/* Products Grid */}
        {loading ? (
          <div className="grid grid-cols-1 gap-x-5 gap-y-10 sm:grid-cols-2 sm:gap-x-7 lg:grid-cols-3 xl:grid-cols-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <div
                key={n}
                className="h-[360px] animate-pulse bg-[#F0EDE7]"
              />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="py-20 text-center sm:py-28">
            <h2 className="mb-3 font-display text-2xl text-[#25221E] sm:text-3xl">
              {t('catalog.noFragrances')}
            </h2>

            <p className="mb-7 text-sm text-[#958A7D]">
              {t('catalog.emptyDescription')}
            </p>

            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center justify-center bg-[#25221E] px-7 py-3 text-[10px] uppercase tracking-[0.16em] text-white transition-colors duration-300 hover:bg-[#A58B65]"
            >
              {t('catalog.viewAll')}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-x-5 gap-y-10 sm:grid-cols-2 sm:gap-x-7 lg:grid-cols-3 xl:grid-cols-4">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}

      </div>
    </main>
  );
}
