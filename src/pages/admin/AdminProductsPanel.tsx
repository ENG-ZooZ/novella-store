import React, { useState } from 'react';
import { upload } from '@vercel/blob/client';
import { Archive, ArchiveRestore, Edit2, Plus, Trash2, Upload, X, Search, Package, ImagePlus, Sparkles } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { Category, Product } from '../../types';

interface Props {
  products: Product[];
  categories: Category[];
  onRefresh: () => Promise<void>;
}

interface SizeInput {
  size_ml: number;
  price: string;
  sale_price: string;
  stock_quantity: string;
  enabled: boolean;
}

const formatEGP = (value: unknown) => {
  const amount = typeof value === 'number'
    ? value
    : Number(String(value ?? '0').replace(/,/g, '').trim());

  if (!Number.isFinite(amount)) return '—';

  return `${new Intl.NumberFormat('en-EG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)} EGP`;
};

const getProductPrice = (product: Product) => {
  const salePrice = Number(product.sale_price ?? 0);
  const regularPrice = Number(product.price ?? 0);
  const productPrice = salePrice > 0 ? salePrice : regularPrice;
  if (Number.isFinite(productPrice) && productPrice > 0) return productPrice;

  const variantPrices = (product.sizes ?? [])
    .map((size) => {
      const variantSale = Number(size.sale_price ?? 0);
      const variantRegular = Number(size.price ?? 0);
      return variantSale > 0 ? variantSale : variantRegular;
    })
    .filter((value) => Number.isFinite(value) && value > 0);

  return variantPrices.length ? Math.min(...variantPrices) : 0;
};

const getProductStock = (product: Product) => {
  if (product.stock_quantity !== null && product.stock_quantity !== undefined && String(product.stock_quantity).trim() !== '') {
    const stock = Number(product.stock_quantity);
    if (Number.isFinite(stock)) return stock;
  }

  return (product.sizes ?? []).reduce((total, size) => {
    const quantity = Number(size.stock_quantity ?? 0);
    return total + (Number.isFinite(quantity) ? quantity : 0);
  }, 0);
};

const FALLBACK_IMAGE = '';

export function AdminProductsPanel({ products, categories, onRefresh }: Props) {
  const { apiFetch, showToast, adminToken } = useStore();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived'>('active');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Product | null>(null);

  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('185');
  const [salePrice, setSalePrice] = useState('');
  const [gender, setGender] = useState<'men' | 'women' | 'unisex'>('men');
  const [season, setSeason] = useState<'summer' | 'winter' | 'all_season'>('summer');
  const [collections, setCollections] = useState<string[]>([]);
  const [fragranceFamily, setFragranceFamily] = useState('Woody Amber');
  const [topNotes, setTopNotes] = useState('');
  const [heartNotes, setHeartNotes] = useState('');
  const [baseNotes, setBaseNotes] = useState('');
  const [sku, setSku] = useState('');
  const [imageUrl, setImageUrl] = useState(FALLBACK_IMAGE);
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [isFeatured, setIsFeatured] = useState(false);
  const [isBestSeller, setIsBestSeller] = useState(false);
  const [isNewArrival, setIsNewArrival] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [sizes, setSizes] = useState<SizeInput[]>([
    { size_ml: 30, price: '125', sale_price: '', stock_quantity: '15', enabled: true },
    { size_ml: 50, price: '185', sale_price: '', stock_quantity: '20', enabled: true },
    { size_ml: 100, price: '260', sale_price: '', stock_quantity: '10', enabled: true },
  ]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [processingProductId, setProcessingProductId] = useState<number | null>(null);

  const openNew = () => {
    setEditing(null);
    setName('');
    setCategoryId(categories[0]?.id ? String(categories[0].id) : '');
    setDescription('');
    setPrice('185');
    setSalePrice('');
    setGender('men');
    setSeason('summer');
    setCollections([]);
    setFragranceFamily('Woody Amber');
    // Notes are entered per fragrance; never prefill invented sample notes.
    setTopNotes('');
    setHeartNotes('');
    setBaseNotes('');
    setSku('');
    setImageUrl(FALLBACK_IMAGE);
    setImageUrls([]);
    setIsFeatured(false);
    setIsBestSeller(false);
    setIsNewArrival(true);
    setIsActive(true);
    setSizes([
      { size_ml: 30, price: '125', sale_price: '', stock_quantity: '15', enabled: true },
      { size_ml: 50, price: '185', sale_price: '', stock_quantity: '20', enabled: true },
      { size_ml: 100, price: '260', sale_price: '', stock_quantity: '10', enabled: true },
    ]);
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setName(p.name);
    setCategoryId(p.category_id ? String(p.category_id) : '');
    setDescription(p.description);
    // Keep the regular catalog price separate from the discounted display price.
    setPrice(String(p.price ?? getProductPrice(p) ?? ''));
    const existingSale = Number(p.sale_price ?? 0);
    const existingBase = Number(p.price ?? 0);
    setSalePrice(existingSale > 0 && existingBase > 0 && existingSale < existingBase ? String(existingSale) : '');
    setGender(p.gender);
    setSeason(p.season);
    const productCollections = (p as Product & { collections?: string[] }).collections;
    setCollections(Array.isArray(productCollections) ? productCollections : [
      p.gender === 'men' ? (p.season === 'winter' ? 'men_winter' : 'men_summer')
        : p.gender === 'women' ? 'women' : 'unisex'
    ]);
    setFragranceFamily(p.fragrance_family);
    setTopNotes((p.fragrance_notes?.top || []).join(', '));
    setHeartNotes((p.fragrance_notes?.heart || []).join(', '));
    setBaseNotes((p.fragrance_notes?.base || []).join(', '));
    setSku(p.sku);
    const existingImages = (p.images ?? []).map((image) => image.image_url).filter(Boolean);
    setImageUrl('');
    setImageUrls(existingImages);
    setIsFeatured(Boolean(p.is_featured));
    setIsBestSeller(Boolean(p.is_best_seller));
    setIsNewArrival(Boolean(p.is_new_arrival));
    setIsActive(Boolean(p.is_active));
    setSizes(
      [30, 50, 100].map((ml) => {
        const found = (p.sizes ?? []).find((s) => s.size_ml === ml);
        return {
          size_ml: ml,
          price: found ? String(found.price) : String(p.price),
          sale_price: found && found.sale_price !== null ? String(found.sale_price) : '',
          stock_quantity: found ? String(found.stock_quantity) : '0',
          enabled: Boolean(found),
        };
      })
    );
    setModalOpen(true);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length) return;

    const validFiles = files.filter((file) => {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
        showToast(`${file.name}: only PNG, JPEG, and WEBP images are allowed.`, 'error');
        return false;
      }
      if (file.size > 5 * 1024 * 1024) {
        showToast(`${file.name}: image must be smaller than 5 MB.`, 'error');
        return false;
      }
      return true;
    });
    if (!validFiles.length) return;

    setUploading(true);
    try {
      const uploaded: string[] = [];
      for (const file of validFiles) {
        if (!adminToken) {
          throw new Error('Your admin session has expired. Please sign in again.');
        }

        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-');
        const pathname = `products/product-${Date.now()}-${crypto.randomUUID()}-${safeName}`;

        const blob = await upload(pathname, file, {
          access: 'public',
          handleUploadUrl: '/api/admin/upload',
          contentType: file.type,
          headers: {
            Authorization: `Bearer ${adminToken}`,
          },
        });

        if (!blob.url) {
          throw new Error(`Upload returned no URL for ${file.name}.`);
        }

        uploaded.push(blob.url);
      }

      setImageUrls((current) => [...current, ...uploaded].filter((url, index, all) => Boolean(url) && all.indexOf(url) === index));
      setImageUrl((current) => current || uploaded[0] || '');
      showToast(`${uploaded.length} image${uploaded.length === 1 ? '' : 's'} uploaded successfully.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanDescription = description.trim();
    const cleanFamily = fragranceFamily.trim();
    const basePriceNum = Number(price);
    const salePriceNum = salePrice.trim() ? Number(salePrice) : null;

    if (!cleanName) {
      showToast('Please enter a fragrance name.', 'error');
      return;
    }
    if (!cleanDescription) {
      showToast('Please enter a product description.', 'error');
      return;
    }
    if (!cleanFamily) {
      showToast('Please enter a fragrance family.', 'error');
      return;
    }

    if (!Number.isFinite(basePriceNum) || basePriceNum <= 0) {
      showToast('Base price must be greater than zero.', 'error');
      return;
    }
    if (salePriceNum !== null && (!Number.isFinite(salePriceNum) || salePriceNum <= 0 || salePriceNum >= basePriceNum)) {
      showToast('Sale price must be positive and strictly lower than regular base price.', 'error');
      return;
    }

    const enabledSizes = sizes.filter((size) => size.enabled);
    if (!enabledSizes.length) {
      showToast('Select at least one bottle size before saving.', 'error');
      return;
    }

    for (const s of enabledSizes) {
      const szPrice = Number(s.price);
      const szSale = s.sale_price.trim() ? Number(s.sale_price) : null;
      const szQty = Number(s.stock_quantity);
      if (!Number.isFinite(szPrice) || szPrice <= 0) {
        showToast(`Price for ${s.size_ml}ml bottle must be greater than zero.`, 'error');
        return;
      }
      if (szSale !== null && (!Number.isFinite(szSale) || szSale <= 0 || szSale >= szPrice)) {
        showToast(`Sale price for ${s.size_ml}ml bottle must be lower than its price.`, 'error');
        return;
      }
      if (!Number.isInteger(szQty) || szQty < 0) {
        showToast(`Stock quantity for ${s.size_ml}ml cannot be negative.`, 'error');
        return;
      }
    }

    setSaving(true);
    const splitNotes = (str: string) =>
      str
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

    const payload = {
      categoryId: categoryId ? Number(categoryId) : null,
      name: cleanName,
      description: cleanDescription,
      price: basePriceNum,
      salePrice: salePriceNum,
      gender: collections[0] === 'men_summer' || collections[0] === 'men_winter' ? 'men'
        : collections[0] === 'women' ? 'women'
        : collections[0] === 'unisex' ? 'unisex' : gender,
      season: collections[0] === 'men_winter' ? 'winter'
        : collections[0] === 'men_summer' ? 'summer' : 'all_season',
      collections,
      fragranceFamily: cleanFamily,
      fragranceNotes: {
        top: splitNotes(topNotes),
        heart: splitNotes(heartNotes),
        base: splitNotes(baseNotes),
      },
      sku,
      images: [...imageUrls, imageUrl].map((url) => url.trim()).filter((url, index, all) => Boolean(url) && all.indexOf(url) === index),
      isFeatured,
      isBestSeller,
      isNewArrival,
      isActive,
      sizes: enabledSizes.map((s) => ({
        size_ml: s.size_ml,
        price: Number(s.price),
        sale_price: s.sale_price.trim() ? Number(s.sale_price) : null,
        stock_quantity: Number(s.stock_quantity),
      })),
    };

    try {
      if (editing) {
        await apiFetch(`/api/admin/products/${editing.id}`, {
          method: 'PUT',
          useAdminAuth: true,
          body: JSON.stringify(payload),
        });
        showToast('Fragrance updated.');
      } else {
        await apiFetch('/api/admin/products', {
          method: 'POST',
          useAdminAuth: true,
          body: JSON.stringify(payload),
        });
        showToast('New fragrance added to catalog.');
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save fragrance.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveToggle = async (product: Product) => {
    const isRestoring = !product.is_active;
    setProcessingProductId(Number(product.id));
    try {
      await apiFetch(`/api/admin/products/${product.id}/${isRestoring ? 'restore' : 'archive'}`, {
        method: 'POST',
        useAdminAuth: true,
      });
      showToast(isRestoring
        ? `${product.name} restored and is visible in the storefront.`
        : `${product.name} archived and moved to the Archive tab.`);
      setStatusFilter('active');
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update product status.', 'error');
    } finally {
      setProcessingProductId(null);
    }
  };

const handleConfirmDelete = async () => {
  if (!confirmDelete) return;

  setDeleting(true);

  try {
    const res = await apiFetch<{
      deleted: boolean;
      archived?: boolean;
      message?: string;
    }>(
      `/api/admin/products/${confirmDelete.id}`,
      {
        method: 'DELETE',
        useAdminAuth: true,
      }
    );

    showToast(
      res.message ||
        (res.deleted
          ? `${confirmDelete.name} permanently deleted.`
          : `${confirmDelete.name} archived to preserve order records.`)
    );

    setConfirmDelete(null);
    await onRefresh();
  } catch (err) {
    showToast(
      err instanceof Error ? err.message : 'Unable to delete product.',
      'error'
    );
  } finally {
    setDeleting(false);
  }
};

  const filtered = products.filter((p) => {
    const matchesSearch =
      String(p.name ?? '').toLowerCase().includes(search.toLowerCase()) ||
      String(p.sku ?? '').toLowerCase().includes(search.toLowerCase()) ||
      String(p.fragrance_family ?? '').toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (statusFilter === 'active') return Boolean(p.is_active);
    if (statusFilter === 'archived') return !p.is_active;
    return true;
  });

  const activeCount = products.filter((product) => Boolean(product.is_active)).length;
  const archivedCount = products.length - activeCount;

  return (
    <div className="space-y-5 sm:space-y-6">
      <section className="rounded-2xl border border-[#E8E0D4] bg-gradient-to-br from-white to-[#FAF8F4] p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[#A78345] text-[10px] font-semibold uppercase tracking-[0.2em]">
              <Sparkles className="w-3.5 h-3.5" /> NOVELLA Catalogue
            </div>
            <h2 className="mt-1 text-lg sm:text-xl font-semibold text-[#211D19]">Product Management</h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-500">Create, edit and control the fragrances displayed in your storefront.</p>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div className="rounded-xl bg-white border border-[#E8E0D4] px-3 py-2 text-center"><div className="text-lg font-semibold text-[#211D19]">{products.length}</div><div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-500">Products</div></div>
            <div className="rounded-xl bg-white border border-[#E8E0D4] px-3 py-2 text-center"><div className="text-lg font-semibold text-emerald-700">{activeCount}</div><div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-500">Visible</div></div>
            <div className="rounded-xl bg-white border border-[#E8E0D4] px-3 py-2 text-center"><div className="text-lg font-semibold text-slate-500">{archivedCount}</div><div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-500">Archived</div></div>
          </div>
        </div>
      </section>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative w-full sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products by name, SKU, or family..."
              className="w-full min-h-[44px] pl-10 pr-3.5 py-2 bg-white border border-[#D9D0C3] rounded-xl text-base sm:text-sm text-[#211D19] focus:outline-none focus:border-[#A78345]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'archived')}
            aria-label="Filter products by status"
            className="min-h-[44px] px-3 py-2 bg-white border border-[#D9D0C3] rounded-xl text-base sm:text-sm text-slate-800"
          >
            <option value="all">All Statuses ({products.length})</option>
            <option value="active">Active Products ({products.filter((p) => p.is_active).length})</option>
            <option value="archived">Archive ({products.filter((p) => !p.is_active).length})</option>
          </select>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-[#211D19] text-[#F5F0E8] text-xs font-semibold uppercase tracking-wider hover:bg-[#3A332C] active:scale-[.99] transition whitespace-nowrap shrink-0 shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Add Fragrance</span>
        </button>
      </div>

      <div className="hidden md:block bg-white border border-[#E8E0D4] rounded-2xl overflow-x-auto shadow-sm">
        <table className="w-full min-w-[760px] text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#E8E0D4] bg-[#FAF8F4] text-xs uppercase tracking-wider text-slate-500">
              <th className="py-3 px-4 font-medium">Product</th>
              <th className="py-3 px-4 font-medium">House / Season</th>
              <th className="py-3 px-4 font-medium text-right">Price</th>
              <th className="py-3 px-4 font-medium text-right">Stock</th>
              <th className="py-3 px-4 font-medium">Status</th>
              <th className="py-3 px-4 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-500 text-xs">
                  No fragrances match the current filter.
                </td>
              </tr>
            ) : (
              filtered.map((p) => (
                <tr key={p.id} className="hover:bg-[#FAF8F4]">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      {p.images?.[0]?.image_url ? (
                        <img
                          src={p.images[0].image_url}
                          alt={p.name}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-lg object-cover bg-[#F5F0E8] border border-[#E8E0D4] shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-lg flex items-center justify-center bg-[#F5F0E8] border border-[#E8E0D4] text-[#A78345] shrink-0">
                          <Package className="w-5 h-5" />
                        </div>
                      )}
                      <div>
                        <div className="font-medium text-[#211D19]">{p.name}</div>
                        <div className="text-xs text-slate-500 font-mono-tabular">{p.sku}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    {p.gender} · {String(p.season ?? 'all_season').replace(/_/g, ' ')} · {p.fragrance_family}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular text-[#211D19]">
                    {formatEGP(getProductPrice(p))}
                    {Number(p.sale_price) > 0 && (
                      <div className="text-[11px] line-through text-slate-400">{formatEGP(p.price ?? 0)}</div>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular">
                    <span className={getProductStock(p) <= 15 ? 'text-amber-700 font-semibold' : 'text-slate-800'}>
                      {getProductStock(p)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <span className={p.is_active ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                      {p.is_active ? 'Active' : 'Archived'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        aria-label={`Edit ${p.name}`}
                        title="Edit product"
                        className="h-9 w-9 rounded-xl border border-transparent flex items-center justify-center text-slate-600 hover:text-[#211D19] hover:bg-[#F5F0E8] hover:border-[#E8E0D4] transition"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={processingProductId === Number(p.id)}
                        onClick={() => void handleArchiveToggle(p)}
                        aria-label={p.is_active ? `Archive ${p.name}` : `Restore ${p.name}`}
                        title={p.is_active ? 'Move to archive' : 'Restore to active products'}
                        className="h-9 w-9 rounded-xl border border-transparent flex items-center justify-center text-[#A78345] hover:bg-[#F5F0E8] hover:border-[#E8E0D4] transition disabled:opacity-40"
                      >
                        {p.is_active ? <Archive className="w-4 h-4" /> : <ArchiveRestore className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(p)}
                        aria-label={`Permanently delete ${p.name}`}
                        title="Delete permanently"
                        className="h-9 w-9 rounded-xl border border-transparent flex items-center justify-center text-slate-400 hover:text-red-700 hover:bg-red-50 hover:border-red-100 transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile product cards */}
      <div className="md:hidden grid grid-cols-1 sm:grid-cols-2 gap-3">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D9D0C3] bg-white p-8 text-center text-sm text-slate-500">
            <Package className="mx-auto mb-2 h-8 w-8 text-[#A78345]" />
            No fragrances match the current filter.
          </div>
        ) : filtered.map((p) => {
          const productPrice = getProductPrice(p);
          const stock = getProductStock(p);
          return (
            <article key={p.id} className="overflow-hidden rounded-2xl border border-[#E8E0D4] bg-white shadow-sm">
              <div className="flex gap-3 p-3">
                {p.images?.[0]?.image_url ? (
                  <img src={p.images[0].image_url} alt={p.name} loading="lazy" className="h-24 w-20 shrink-0 rounded-xl border border-[#E8E0D4] bg-[#F5F0E8] object-cover" />
                ) : (
                  <div className="flex h-24 w-20 shrink-0 items-center justify-center rounded-xl border border-[#E8E0D4] bg-[#F5F0E8] text-[#A78345]"><Package className="h-7 w-7" /></div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-[#211D19]">{p.name}</h3>
                      <p className="mt-1 truncate text-[11px] text-slate-500">{p.sku || 'No SKU'} · {p.fragrance_family || 'Fragrance'}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-semibold ${p.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                      {p.is_active ? 'Visible' : 'Archived'}
                    </span>
                  </div>
                  <p className="mt-2 text-base font-semibold text-[#211D19]">{formatEGP(productPrice)}</p>
                  <p className="mt-1 text-[10px] text-slate-500">{p.gender} · {String(p.season ?? 'all_season').replace(/_/g, ' ')}</p>
                  <p className={`mt-1 text-[11px] ${stock <= 15 ? 'font-semibold text-amber-700' : 'text-slate-500'}`}>Stock: {stock}</p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 border-t border-[#F0EBE3] bg-[#FAF8F4] p-2">
                <button type="button" onClick={() => openEdit(p)} title="Edit product" aria-label={`Edit ${p.name}`} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 hover:bg-white hover:text-[#211D19]">
                  <Edit2 className="h-4 w-4" />
                </button>
                <button type="button" disabled={processingProductId === Number(p.id)} onClick={() => void handleArchiveToggle(p)} title={p.is_active ? 'Move to archive' : 'Restore product'} aria-label={p.is_active ? `Archive ${p.name}` : `Restore ${p.name}`} className="flex h-10 w-10 items-center justify-center rounded-xl text-[#A78345] hover:bg-white disabled:opacity-40">
                  {p.is_active ? <Archive className="h-4 w-4" /> : <ArchiveRestore className="h-4 w-4" />}
                </button>
                <button type="button" onClick={() => setConfirmDelete(p)} title="Delete permanently" aria-label={`Permanently delete ${p.name}`} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-700">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Delete / Archive Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setConfirmDelete(null)} />
          <div className="relative z-10 w-full max-w-md rounded-2xl bg-white border border-[#D9D0C3] shadow-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-semibold text-[#211D19]">Delete Fragrance Permanently</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to permanently delete <strong>{confirmDelete.name}</strong> ({confirmDelete.sku})? Products referenced by previous orders or customer activity cannot be permanently deleted. Archive them instead to preserve records.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="min-h-[42px] px-4 py-2 border border-[#D9D0C3] text-xs text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="min-h-[42px] px-4 py-2 bg-red-700 text-white text-xs font-medium hover:bg-red-800 disabled:opacity-50"
              >
                {deleting ? 'Processing...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setModalOpen(false)} />
          <div className="relative z-10 w-full max-w-3xl max-h-[94dvh] sm:max-h-[90dvh] overflow-y-auto rounded-2xl bg-white border border-[#D9D0C3] shadow-2xl p-4 sm:p-8 pb-safe space-y-5 sm:space-y-6">
            <div className="flex items-center justify-between border-b border-[#E8E0D4] pb-4 gap-3">
              <h2 className="text-lg sm:text-xl font-semibold text-[#211D19] truncate">
                {editing ? `Edit ${editing.name}` : 'Add New Fragrance'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-slate-500 hover:text-[#211D19] shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-5 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Perfume Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 border border-[#D9D0C3] text-base sm:text-sm text-[#211D19]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Short product note / description *</label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-[#D9D0C3] text-base sm:text-sm text-[#211D19]"
                />
              </div>

              {/* Fragrance note pyramid */}
              <section className="space-y-4 rounded-2xl border border-[#E8E0D4] bg-[#FAF8F4] p-4 sm:p-5">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#211D19] text-[#C6A15B]">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[#211D19]">Olfactory Architecture</h3>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                      Add the authentic fragrance notes for this product. Separate multiple notes with commas. These details appear on the product page.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#211D19]">Top Notes <span className="font-normal text-slate-400">· مقدمة العطر</span></label>
                    <textarea rows={3} value={topNotes} onChange={(e) => setTopNotes(e.target.value)} placeholder="e.g. Bergamot, Pink Pepper" className="w-full rounded-xl border border-[#D9D0C3] bg-white px-3 py-2.5 text-base sm:text-sm text-[#211D19] placeholder:text-slate-400 focus:border-[#A78345] focus:outline-none" />
                    <p className="text-[10px] text-slate-400">The first impression</p>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#211D19]">Heart Notes <span className="font-normal text-slate-400">· قلب العطر</span></label>
                    <textarea rows={3} value={heartNotes} onChange={(e) => setHeartNotes(e.target.value)} placeholder="e.g. Rose, Jasmine, Iris" className="w-full rounded-xl border border-[#D9D0C3] bg-white px-3 py-2.5 text-base sm:text-sm text-[#211D19] placeholder:text-slate-400 focus:border-[#A78345] focus:outline-none" />
                    <p className="text-[10px] text-slate-400">The character of the fragrance</p>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#211D19]">Base Notes <span className="font-normal text-slate-400">· قاعدة العطر</span></label>
                    <textarea rows={3} value={baseNotes} onChange={(e) => setBaseNotes(e.target.value)} placeholder="e.g. Amber, Sandalwood, Musk" className="w-full rounded-xl border border-[#D9D0C3] bg-white px-3 py-2.5 text-base sm:text-sm text-[#211D19] placeholder:text-slate-400 focus:border-[#A78345] focus:outline-none" />
                    <p className="text-[10px] text-slate-400">The lasting foundation</p>
                  </div>
                </div>
              </section>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-2">Store Collections <span className="font-normal text-slate-400">(Optional · choose multiple)</span></label>
                  <div className="grid grid-cols-1 gap-2 rounded-xl border border-[#D9D0C3] bg-[#FAF8F4] p-3">
                    {[
                      { value: 'men_summer', label: "Men's Summer Collection" },
                      { value: 'men_winter', label: "Men's Winter Collection" },
                      { value: 'women', label: 'For Her' },
                      { value: 'unisex', label: 'All Season & Unisex' },
                    ].map((collection) => (
                      <label key={collection.value} className="flex min-h-[38px] cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-white">
                        <input
                          type="checkbox"
                          checked={collections.includes(collection.value)}
                          onChange={(event) => setCollections((current) =>
                            event.target.checked
                              ? [...current, collection.value]
                              : current.filter((item) => item !== collection.value)
                          )}
                          className="h-4 w-4 accent-[#A78345]"
                        />
                        <span className="text-xs text-[#211D19]">{collection.label}</span>
                      </label>
                    ))}
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    Select every collection where this fragrance should appear. Leave all unchecked to keep it out of collection pages.
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Base Price (EGP) *</label>
                  <input
                    type="number"
                    required
                    min={0.01}
                    step="0.01"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 border border-[#D9D0C3] text-base sm:text-sm text-[#211D19] font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Sale Price (EGP)</label>
                  <input
                    type="number"
                    min={0.01}
                    step="0.01"
                    value={salePrice}
                    onChange={(e) => setSalePrice(e.target.value)}
                    placeholder="Optional"
                    className="w-full min-h-[44px] px-3 py-2 border border-[#D9D0C3] text-base sm:text-sm text-[#211D19] font-mono-tabular"
                  />
                </div>
              </div>
              {/* Ordered multi-image gallery */}
              <section className="space-y-3 rounded-2xl border border-[#E8E0D4] bg-[#FAF8F4] p-4 sm:p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#211D19]">Product Gallery</h3>
                    <p className="mt-1 text-[11px] text-slate-500">Upload several photos together. The first photo is the main storefront image.</p>
                  </div>
                  <span className="w-fit rounded-full border border-[#E8E0D4] bg-white px-3 py-1 text-[10px] font-semibold text-[#A78345]">{imageUrls.length} photo{imageUrls.length === 1 ? '' : 's'}</span>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={imageUrl}
                    placeholder="Paste an image URL, then add it"
                    onChange={(e) => setImageUrl(e.target.value)}
                    className="min-h-[44px] flex-1 rounded-lg border border-[#D9D0C3] bg-white px-3 py-2 text-base sm:text-sm text-[#211D19]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const url = imageUrl.trim();
                      if (!url) return;
                      if (imageUrls.includes(url)) { showToast('This image is already in the gallery.', 'error'); return; }
                      setImageUrls((current) => [...current, url]);
                      setImageUrl('');
                    }}
                    className="min-h-[44px] rounded-lg border border-[#D9D0C3] bg-white px-4 text-xs font-semibold text-[#211D19] hover:bg-[#F5F0E8]"
                  >Add URL</button>
                  <label className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#211D19] px-4 text-xs font-semibold text-[#F5F0E8] hover:bg-[#3A332C] ${uploading ? 'pointer-events-none opacity-60' : ''}`}>
                    <Upload className="h-4 w-4" />
                    <span>{uploading ? 'Uploading...' : 'Upload photos'}</span>
                    <input type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={handleFileUpload} disabled={uploading} className="hidden" />
                  </label>
                </div>

                {imageUrls.length > 0 ? (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                    {imageUrls.map((url, index) => (
                      <div key={`${url}-${index}`} className="overflow-hidden rounded-xl border border-[#E8E0D4] bg-white">
                        <div className="relative aspect-square bg-[#F5F0E8]">
                          <img src={url} alt={`Product gallery image ${index + 1}`} className="h-full w-full object-cover" onError={(event) => { event.currentTarget.style.opacity = '0.25'; }} />
                          <span className="absolute left-2 top-2 rounded-full bg-[#211D19]/90 px-2 py-1 text-[9px] font-semibold text-white">{index === 0 ? 'MAIN PHOTO' : `PHOTO ${index + 1}`}</span>
                        </div>
                        <div className="flex items-center justify-between gap-1 p-2">
                          <div className="flex items-center gap-1">
                            <button type="button" disabled={index === 0} onClick={() => setImageUrls((current) => { const next = [...current]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return next; })} className="rounded-md border border-[#E8E0D4] px-2 py-1 text-[10px] text-slate-600 disabled:opacity-30" aria-label="Move image left">←</button>
                            <button type="button" disabled={index === imageUrls.length - 1} onClick={() => setImageUrls((current) => { const next = [...current]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; return next; })} className="rounded-md border border-[#E8E0D4] px-2 py-1 text-[10px] text-slate-600 disabled:opacity-30" aria-label="Move image right">→</button>
                          </div>
                          <button type="button" onClick={() => setImageUrls((current) => current.filter((_, imageIndex) => imageIndex !== index))} className="rounded-md px-2 py-1 text-[10px] font-medium text-red-700 hover:bg-red-50">Remove</button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D9D0C3] bg-white px-4 py-7 text-center">
                    <ImagePlus className="mb-2 h-7 w-7 text-[#A78345]" />
                    <p className="text-xs font-medium text-[#211D19]">No product photos added yet</p>
                    <p className="mt-1 text-[11px] text-slate-500">Select multiple files at once or add image URLs.</p>
                  </div>
                )}
              </section>

              {/* Bottle variants */}
              <section className="space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#211D19]">Bottle Sizes & Inventory</h3>
                  <p className="mt-1 text-[11px] text-slate-500">Enable only the bottle sizes you currently sell. Each size has its own price, discount and stock.</p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {sizes.map((s, idx) => (
                    <div key={s.size_ml} className={`rounded-xl border p-3 space-y-3 transition ${s.enabled ? 'border-[#C6A15B] bg-[#FAF8F4]' : 'border-[#E8E0D4] bg-white opacity-75'}`}>
                      <label className="flex min-h-[36px] cursor-pointer items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#211D19]">{s.size_ml} ml bottle</span>
                        <input type="checkbox" checked={s.enabled} onChange={(e) => setSizes((current) => current.map((item, itemIndex) => itemIndex === idx ? { ...item, enabled: e.target.checked } : item))} className="h-4 w-4 accent-[#A78345]" />
                      </label>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-slate-500">Regular price (EGP)</label>
                        <input type="number" min={0.01} step="0.01" value={s.price} disabled={!s.enabled} onChange={(e) => setSizes((current) => current.map((item, itemIndex) => itemIndex === idx ? { ...item, price: e.target.value } : item))} className="min-h-[40px] w-full rounded-lg border border-[#D9D0C3] bg-white px-2.5 text-base sm:text-sm font-mono-tabular disabled:bg-slate-100" />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-slate-500">Discounted price (optional)</label>
                        <input type="number" min={0.01} step="0.01" value={s.sale_price} disabled={!s.enabled} placeholder="No discount" onChange={(e) => setSizes((current) => current.map((item, itemIndex) => itemIndex === idx ? { ...item, sale_price: e.target.value } : item))} className="min-h-[40px] w-full rounded-lg border border-[#D9D0C3] bg-white px-2.5 text-base sm:text-sm font-mono-tabular disabled:bg-slate-100" />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-slate-500">Available bottles</label>
                        <input type="number" min={0} step={1} value={s.stock_quantity} disabled={!s.enabled} onChange={(e) => setSizes((current) => current.map((item, itemIndex) => itemIndex === idx ? { ...item, stock_quantity: e.target.value } : item))} className="min-h-[40px] w-full rounded-lg border border-[#D9D0C3] bg-white px-2.5 text-base sm:text-sm font-mono-tabular disabled:bg-slate-100" />
                      </div>
                      {s.enabled && Number(s.sale_price) > 0 && Number(s.price) > 0 && Number(s.sale_price) < Number(s.price) && (
                        <p className="rounded-lg bg-white px-2.5 py-2 text-[10px] text-emerald-700">Discount: {Math.round((1 - Number(s.sale_price) / Number(s.price)) * 100)}% · {formatEGP(Number(s.price) - Number(s.sale_price))} saved</p>
                      )}
                    </div>
                  ))}
                </div>
              </section>



              <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-4 border-t border-[#E8E0D4]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] px-5 py-2.5 border border-[#D9D0C3] text-xs uppercase tracking-wider text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="min-h-[44px] px-6 py-2.5 bg-[#211D19] text-[#F5F0E8] text-xs uppercase tracking-wider font-medium hover:bg-[#3A332C] disabled:opacity-50"
                >
                  {saving ? 'Saving...' : uploading ? 'Finish image upload...' : editing ? 'Save Product' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
