
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AdminUser,
  CartState,
  Category,
  Product,
  StoreSettings,
  UserProfile,
} from '../types';

interface ToastMessage {
  id: number;
  text: string;
  type: 'info' | 'error';
}

interface StoreContextValue {
  currentPath: string;
  navigate: (to: string) => void;
  settings: StoreSettings;
  categories: Category[];
  bestSellers: Product[];
  newArrivals: Product[];
  fragranceFamilies: string[];
  onlinePaymentEnabled: boolean;
  codEnabled: boolean;
  paymobCurrency: string;
  paymobExchangeRate: number;
  bootstrapLoading: boolean;
  refreshBootstrap: () => Promise<void>;
  cart: CartState;
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  refreshCart: () => Promise<void>;
  addToCart: (productId: number, sizeMl?: number, quantity?: number, openDrawer?: boolean) => Promise<boolean>;
  updateCartQty: (itemId: number, quantity: number) => Promise<void>;
  removeCartItem: (itemId: number) => Promise<void>;
  applyCoupon: (code: string) => Promise<{ ok: boolean; error?: string }>;
  removeCoupon: () => Promise<void>;
  wishlist: Product[];
  isInWishlist: (productId: number) => boolean;
  toggleWishlist: (productId: number) => Promise<void>;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  customerToken: string | null;
  customer: UserProfile | null;
  setCustomerSession: (token: string | null, user: UserProfile | null) => void;
  adminToken: string | null;
  adminUser: AdminUser | null;
  setAdminSession: (token: string | null, admin: AdminUser | null) => void;
  apiFetch: <T = unknown>(url: string, options?: RequestInit & { useAdminAuth?: boolean }) => Promise<T>;
  toast: ToastMessage | null;
  showToast: (text: string, type?: 'info' | 'error') => void;
}

const DEFAULT_SETTINGS: StoreSettings = {
  brand_name: 'NOVELLA',
  brand_slogan: 'THE ART OF FRAGRANCE',
  hero_kicker: 'NOVELLA PERFUMES',
  hero_heading: 'THE ART OF QUIET LUXURY',
  hero_description: 'Timeless fragrances crafted with intention, designed to be felt, never announced.',
  hero_cta: 'DISCOVER THE COLLECTION',
  hero_image: '/src/assets/images/hero_novella_perfume_1796703599371.jpg',
  contact_email: 'concierge@novellaparfums.com',
  contact_phone: '+33 1 42 68 55 00',
  contact_address: '24 Rue Saint-Honoré, 75001 Paris',
  free_shipping_threshold: '600',
  shipping_fee: '50',
  story_title: 'Crafted in Silence, Remembered Forever',
  story_body:
    'Born from an obsession with raw botanicals and patient maceration, NOVELLA composes small-batch Eau de Parfum and Extrait formulations in Grasse.',
  story_image: '/src/assets/images/brand_story_atelier_1796703600812.jpg',
  show_best_sellers: 'true',
  show_new_arrivals: 'true',
  show_newsletter: 'true',
};

const EMPTY_CART: CartState = {
  items: [],
  itemCount: 0,
  subtotal: 0,
  discountAmount: 0,
  shippingFee: 0,
  freeShippingThreshold: 600,
  total: 0,
  coupon: null,
};

// Storefront data refresh interval: 30 seconds.
const STOREFRONT_REFRESH_INTERVAL = 30_000;

// Admin session persistence.
const ADMIN_SESSION_STORAGE_KEY = 'novella_admin_session';

interface StoredAdminSession {
  token: string;
  admin: AdminUser;
}

function readStoredAdminSession(): StoredAdminSession | null {
  try {
    const raw = window.localStorage.getItem(ADMIN_SESSION_STORAGE_KEY);

    if (!raw) return null;

    const session = JSON.parse(raw) as StoredAdminSession;

    if (
      typeof session.token !== 'string' ||
      !session.token ||
      !session.admin ||
      typeof session.admin !== 'object'
    ) {
      window.localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
      return null;
    }

    return session;
  } catch {
    return null;
  }
}

function getOrCreateGuestBasketKey(): string {
  const storageKey = 'novella_basket_key';

  try {
    let existing = window.localStorage.getItem(storageKey);

    if (!existing || existing.length < 12) {
      existing = `nb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
      window.localStorage.setItem(storageKey, existing);
    }

    return existing;
  } catch {
    return `nb_${Date.now().toString(36)}`;
  }
}

const StoreContext = createContext<StoreContextValue | undefined>(undefined);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [currentPath, setCurrentPath] = useState<string>(
    () => `${window.location.pathname}${window.location.search}`
  );

  const [basketKey] = useState<string>(() => getOrCreateGuestBasketKey());

  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [bestSellers, setBestSellers] = useState<Product[]>([]);
  const [newArrivals, setNewArrivals] = useState<Product[]>([]);
  const [fragranceFamilies, setFragranceFamilies] = useState<string[]>([]);

  const [onlinePaymentEnabled, setOnlinePaymentEnabled] = useState(false);
  const [codEnabled, setCodEnabled] = useState(true);
  const [paymobCurrency, setPaymobCurrency] = useState('EGP');
  const [paymobExchangeRate, setPaymobExchangeRate] = useState(1);
  const [bootstrapLoading, setBootstrapLoading] = useState(true);

  const [cart, setCart] = useState<CartState>(EMPTY_CART);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [wishlist, setWishlist] = useState<Product[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);

  // Customer session remains in React memory.
  const [customerToken, setCustomerToken] = useState<string | null>(null);
  const [customer, setCustomer] = useState<UserProfile | null>(null);

  // Restore the admin session from browser storage.
  const [initialAdminSession] = useState<StoredAdminSession | null>(
    () => readStoredAdminSession()
  );

  const [adminToken, setAdminToken] = useState<string | null>(
    () => initialAdminSession?.token ?? null
  );

  const [adminUser, setAdminUser] = useState<AdminUser | null>(
    () => initialAdminSession?.admin ?? null
  );

  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Prevent overlapping storefront refresh requests.
  const bootstrapRequestRef = useRef<Promise<void> | null>(null);

  const showToast = useCallback((text: string, type: 'info' | 'error' = 'info') => {
    const id = Date.now();

    setToast({ id, text, type });

    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3500);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(`${window.location.pathname}${window.location.search}`);
      window.scrollTo({ top: 0, behavior: 'auto' });
    };

    window.addEventListener('popstate', onPopState);

    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string) => {
    if (to !== `${window.location.pathname}${window.location.search}`) {
      window.history.pushState({}, '', to);
      setCurrentPath(to);
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const apiFetch = useCallback(
    async <T = unknown,>(
      url: string,
      options: RequestInit & { useAdminAuth?: boolean } = {}
    ): Promise<T> => {
      const { useAdminAuth, headers: customHeaders, ...rest } = options;

      const headers = new Headers(customHeaders);

      if (
        !headers.has('Content-Type') &&
        rest.body &&
        !(rest.body instanceof FormData)
      ) {
        headers.set('Content-Type', 'application/json');
      }

      headers.set('X-Session-Token', basketKey);

      const token = useAdminAuth ? adminToken : customerToken;

      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }

      const res = await fetch(url, { ...rest, headers });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          (data as { error?: string }).error || `Request failed (${res.status})`
        );
      }

      return data as T;
    },
    [adminToken, basketKey, customerToken]
  );

  // Validate a restored admin session with the backend.
  useEffect(() => {
    if (!adminToken || !adminUser) return;

    let cancelled = false;

    const validateAdminSession = async () => {
      try {
        const response = await fetch('/api/admin/me', {
          headers: {
            Authorization: `Bearer ${adminToken}`,
            'X-Session-Token': basketKey,
          },
        });

        if (cancelled) return;

        if (response.status === 401 || response.status === 403) {
          setAdminSession(null, null);
          return;
        }

        if (!response.ok) return;

        const data = await response.json();
        const serverAdmin = data?.admin;

        if (
          !serverAdmin ||
          String(serverAdmin.id) !== String(adminUser.id) ||
          String(serverAdmin.email).toLowerCase() !==
            String(adminUser.email).toLowerCase()
        ) {
          setAdminSession(null, null);
        }
      } catch {
        // Preserve the session during temporary network errors.
      }
    };

    void validateAdminSession();

    return () => {
      cancelled = true;
    };
  }, [adminToken, adminUser, basketKey]);

  // Load public storefront data from MariaDB through the bootstrap API.
  const refreshBootstrap = useCallback(async () => {
    if (bootstrapRequestRef.current) {
      return bootstrapRequestRef.current;
    }

    const request = (async () => {
      try {
        const data = await apiFetch<{
          settings: StoreSettings;
          categories: Category[];
          bestSellers: Product[];
          newArrivals: Product[];
          fragranceFamilies: string[];
          onlinePaymentEnabled: boolean;
          codEnabled?: boolean;
          paymobCurrency?: string;
          paymobExchangeRate?: number;
        }>('/api/storefront/bootstrap');

        setSettings((prev) => ({
          ...prev,
          ...(data.settings || {}),
        }));

        setCategories(data.categories || []);
        setBestSellers(data.bestSellers || []);
        setNewArrivals(data.newArrivals || []);
        setFragranceFamilies(data.fragranceFamilies || []);

        setOnlinePaymentEnabled(Boolean(data.onlinePaymentEnabled));
        setCodEnabled(data.codEnabled !== false);

        if (data.paymobCurrency) {
          setPaymobCurrency(data.paymobCurrency);
        }

        if (
          typeof data.paymobExchangeRate === 'number' &&
          Number.isFinite(data.paymobExchangeRate)
        ) {
          setPaymobExchangeRate(data.paymobExchangeRate);
        }
      } catch {
        // Preserve the last successful data if the API is temporarily unavailable.
      } finally {
        setBootstrapLoading(false);
        bootstrapRequestRef.current = null;
      }
    })();

    bootstrapRequestRef.current = request;

    return request;
  }, [apiFetch]);

  const refreshCart = useCallback(async () => {
    try {
      const data = await apiFetch<CartState>('/api/cart');
      setCart(data);
    } catch {
      // Ignore transient cart errors.
    }
  }, [apiFetch]);

  const refreshWishlist = useCallback(async () => {
    try {
      const data = await apiFetch<{ items: Product[] }>('/api/wishlist');
      setWishlist(data.items || []);
    } catch {
      // Ignore transient wishlist errors.
    }
  }, [apiFetch]);

  // Initial load.
  useEffect(() => {
    void refreshBootstrap();
    void refreshCart();
    void refreshWishlist();
  }, [refreshBootstrap, refreshCart, refreshWishlist]);

  // Automatically refresh public content every 30 seconds.
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshBootstrap();
      }
    }, STOREFRONT_REFRESH_INTERVAL);

    return () => window.clearInterval(intervalId);
  }, [refreshBootstrap]);

  // Refresh immediately when the visitor returns to the website tab.
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void refreshBootstrap();
      }
    };

    window.addEventListener('focus', handleVisibilityChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('focus', handleVisibilityChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [refreshBootstrap]);

  const addToCart = useCallback(
    async (
      productId: number,
      sizeMl = 50,
      quantity = 1,
      openDrawer = true
    ): Promise<boolean> => {
      try {
        const data = await apiFetch<CartState>('/api/cart/items', {
          method: 'POST',
          body: JSON.stringify({ productId, sizeMl, quantity }),
        });

        setCart(data);

        if (openDrawer) {
          setCartDrawerOpen(true);
        } else {
          showToast('Added to your bag.');
        }

        return true;
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to add item.',
          'error'
        );

        return false;
      }
    },
    [apiFetch, showToast]
  );

  const updateCartQty = useCallback(
    async (itemId: number, quantity: number) => {
      try {
        const data = await apiFetch<CartState>(`/api/cart/items/${itemId}`, {
          method: 'PATCH',
          body: JSON.stringify({ quantity }),
        });

        setCart(data);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to update quantity.',
          'error'
        );
      }
    },
    [apiFetch, showToast]
  );

  const removeCartItem = useCallback(
    async (itemId: number) => {
      try {
        const data = await apiFetch<CartState>(`/api/cart/items/${itemId}`, {
          method: 'DELETE',
        });

        setCart(data);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to remove item.',
          'error'
        );
      }
    },
    [apiFetch, showToast]
  );

  const applyCoupon = useCallback(
    async (code: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const data = await apiFetch<CartState>('/api/cart/coupon', {
          method: 'POST',
          body: JSON.stringify({ code }),
        });

        setCart(data);
        showToast(`Privilege code ${code.toUpperCase()} applied.`);

        return { ok: true };
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Invalid coupon code.';

        return { ok: false, error: msg };
      }
    },
    [apiFetch, showToast]
  );

  const removeCoupon = useCallback(async () => {
    try {
      const data = await apiFetch<CartState>('/api/cart/coupon', {
        method: 'DELETE',
      });

      setCart(data);
    } catch {
      // Ignore transient errors.
    }
  }, [apiFetch]);

  const isInWishlist = useCallback(
    (productId: number) => wishlist.some((p) => p.id === productId),
    [wishlist]
  );

  const toggleWishlist = useCallback(
    async (productId: number) => {
      try {
        const data = await apiFetch<{
          items: Product[];
          inWishlist: boolean;
        }>('/api/wishlist/toggle', {
          method: 'POST',
          body: JSON.stringify({ productId }),
        });

        setWishlist(data.items || []);

        showToast(
          data.inWishlist
            ? 'Saved to your wishlist.'
            : 'Removed from wishlist.'
        );
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to update wishlist.',
          'error'
        );
      }
    },
    [apiFetch, showToast]
  );

  const setCustomerSession = useCallback(
    (token: string | null, user: UserProfile | null) => {
      setCustomerToken(token);
      setCustomer(user);
    },
    []
  );

  const setAdminSession = useCallback(
    (token: string | null, admin: AdminUser | null) => {
      setAdminToken(token);
      setAdminUser(admin);

      try {
        if (token && admin) {
          window.localStorage.setItem(
            ADMIN_SESSION_STORAGE_KEY,
            JSON.stringify({ token, admin })
          );
        } else {
          window.localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
        }
      } catch {
        // Keep the session in memory if browser storage is unavailable.
      }
    },
    []
  );

  const value = useMemo<StoreContextValue>(
    () => ({
      currentPath,
      navigate,
      settings,
      categories,
      bestSellers,
      newArrivals,
      fragranceFamilies,
      onlinePaymentEnabled,
      codEnabled,
      paymobCurrency,
      paymobExchangeRate,
      bootstrapLoading,
      refreshBootstrap,
      cart,
      cartDrawerOpen,
      setCartDrawerOpen,
      refreshCart,
      addToCart,
      updateCartQty,
      removeCartItem,
      applyCoupon,
      removeCoupon,
      wishlist,
      isInWishlist,
      toggleWishlist,
      searchOpen,
      setSearchOpen,
      customerToken,
      customer,
      setCustomerSession,
      adminToken,
      adminUser,
      setAdminSession,
      apiFetch,
      toast,
      showToast,
    }),
    [
      currentPath,
      navigate,
      settings,
      categories,
      bestSellers,
      newArrivals,
      fragranceFamilies,
      onlinePaymentEnabled,
      codEnabled,
      paymobCurrency,
      paymobExchangeRate,
      bootstrapLoading,
      refreshBootstrap,
      cart,
      cartDrawerOpen,
      refreshCart,
      addToCart,
      updateCartQty,
      removeCartItem,
      applyCoupon,
      removeCoupon,
      wishlist,
      isInWishlist,
      toggleWishlist,
      searchOpen,
      customerToken,
      customer,
      setCustomerSession,
      adminToken,
      adminUser,
      setAdminSession,
      apiFetch,
      toast,
      showToast,
    ]
  );

  return (
    <StoreContext.Provider value={value}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);

  if (!ctx) {
    throw new Error('useStore must be used inside StoreProvider');
  }

  return ctx;
}
