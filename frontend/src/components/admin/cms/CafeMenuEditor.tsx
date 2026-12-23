"use client";
import {staffFetch} from '../staffFetch';

import React, { useMemo, useState } from "react";
import { API_BASE_URL } from "@/lib/api";
import {
  CafeCategory,
  CafeItem,
  CafeItemVariant,
  CafeMediaItem,
  CafeMenuBookCms,
} from "@/types/cafeCms";
import { useToast } from "@/components/shared/ToastContext";
import CafeMediaPicker from "./CafeMediaPicker";

interface CafeMenuEditorProps {
  menuBook: CafeMenuBookCms;
  onChangeMenuBook: (next: CafeMenuBookCms) => void;
  categories: CafeCategory[];
  items: CafeItem[];
  mediaLibrary: CafeMediaItem[];
  onRefresh: () => Promise<void>;
  onRefreshMedia: () => Promise<void>;
  onSaveMenuBookSection: () => Promise<void>;
}

const INPUT_CLS =
  "w-full rounded-xl border border-white/15 bg-[#0B1B14] px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-[#F5C724] focus:outline-none";

export default function CafeMenuEditor({
  menuBook,
  onChangeMenuBook,
  categories,
  items,
  mediaLibrary,
  onRefresh,
  onRefreshMedia,
  onSaveMenuBookSection,
}: CafeMenuEditorProps) {
  const { showToast } = useToast();
  const [selectedCatId, setSelectedCatId] = useState<string>(categories[0]?.id || "");
  const [editingItem, setEditingItem] = useState<CafeItem | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [savingItem, setSavingItem] = useState(false);

  const visibleCategories = useMemo(
    () => categories.filter((c) => (showArchived ? true : !c.is_archived)),
    [categories, showArchived]
  );

  const activeCategoryId = useMemo(() => {
    if (visibleCategories.some((c) => c.id === selectedCatId)) return selectedCatId;
    return visibleCategories[0]?.id || "";
  }, [visibleCategories, selectedCatId]);

  const catItems = useMemo(
    () =>
      items.filter(
        (it) => it.category_id === activeCategoryId && (showArchived ? true : !it.is_archived)
      ),
    [items, activeCategoryId, showArchived]
  );

  const handleCreateCategory = async () => {
    try {
      const res = await staffFetch(`${API_BASE_URL}/api/admin/cafe/categories`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name_en: "New Category",
          subtitle_en: "Freshly prepared daily",
          is_visible: true,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to add category");
      if (json.category?.id) setSelectedCatId(json.category.id);
      await onRefresh();
      showToast("Category added to Draft.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to add category", "error");
    }
  };

  const handleReorderCategory = async (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= visibleCategories.length) return;
    const next = [...visibleCategories];
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    await staffFetch(`${API_BASE_URL}/api/admin/cafe/categories/reorder`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedIds: next.map((c) => c.id) }),
    });
    await onRefresh();
  };

  const handleUpdateCategoryField = async (cat: CafeCategory, patch: Partial<CafeCategory>) => {
    await staffFetch(`${API_BASE_URL}/api/admin/cafe/categories/${cat.id}`, {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    await onRefresh();
  };

  const handleDeleteCategory = async (cat: CafeCategory) => {
    const res = await staffFetch(`${API_BASE_URL}/api/admin/cafe/categories/${cat.id}/impact`, {
      credentials: "include",
    });
    const imp = await res.json().catch(() => ({ itemCount: 0 }));
    if (imp.itemCount > 0) {
      if (!window.confirm(`Archive category "${cat.name_en}" (contains ${imp.itemCount} items)?`)) {
        return;
      }
      await staffFetch(`${API_BASE_URL}/api/admin/cafe/categories/${cat.id}`, {
        method: "DELETE",
        credentials: "include",
      });
    } else {
      if (!window.confirm(`Remove category "${cat.name_en}" from Draft?`)) return;
      await staffFetch(`${API_BASE_URL}/api/admin/cafe/categories/${cat.id}?permanent=1`, {
        method: "DELETE",
        credentials: "include",
      });
    }
    await onRefresh();
  };

  const handleCreateItem = async () => {
    if (!activeCategoryId) {
      showToast("Create or select a category first.", "error");
      return;
    }
    const res = await staffFetch(`${API_BASE_URL}/api/admin/cafe/items`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category_id: activeCategoryId,
        title_en: "New Menu Item",
        description_en: "",
        is_visible: true,
        is_available: true,
        variants: [{ label_en: "Regular", size_code: "REG", price_paise: null, is_free: false }],
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.item) {
      await onRefresh();
      setEditingItem(json.item);
      showToast("Menu item added to Draft.");
    }
  };

  const handleSaveItem = async () => {
    if (!editingItem) return;
    setSavingItem(true);
    try {
      const res = await staffFetch(`${API_BASE_URL}/api/admin/cafe/items/${editingItem.id}`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category_id: editingItem.category_id,
          title_en: editingItem.title_en,
          description_en: editingItem.description_en,
          image_url: editingItem.image_url,
          alt_text_en: editingItem.alt_text_en,
          dietary_tags: editingItem.dietary_tags,
          allergens: editingItem.allergens,
          is_available: editingItem.is_available,
          is_visible: editingItem.is_visible,
          variants: editingItem.variants,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to save item");
      }
      await onRefresh();
      setEditingItem(null);
      showToast("Menu item updated in Draft.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save item", "error");
    } finally {
      setSavingItem(false);
    }
  };

  const handleReorderItem = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= catItems.length) return;
    const next = [...catItems];
    [next[idx], next[target]] = [next[target], next[idx]];
    await staffFetch(`${API_BASE_URL}/api/admin/cafe/items/reorder`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedIds: next.map((x) => x.id) }),
    });
    await onRefresh();
  };

  const handleDuplicateItem = async (item: CafeItem) => {
    await staffFetch(`${API_BASE_URL}/api/admin/cafe/items`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category_id: item.category_id,
        title_en: `${item.title_en} (Copy)`,
        description_en: item.description_en,
        image_url: item.image_url,
        alt_text_en: item.alt_text_en,
        dietary_tags: item.dietary_tags,
        allergens: item.allergens,
        is_available: item.is_available,
        is_visible: false,
        variants: (item.variants || []).map((v) => ({
          label_en: v.label_en,
          size_code: v.size_code,
          price_paise: v.price_paise,
          is_free: v.is_free,
          is_available: v.is_available,
        })),
      }),
    });
    await onRefresh();
    showToast("Duplicated item in Draft.");
  };

  const handleDeleteItem = async (item: CafeItem) => {
    if (!window.confirm(`Remove "${item.title_en}" from Draft?`)) return;
    await staffFetch(`${API_BASE_URL}/api/admin/cafe/items/${item.id}?permanent=1`, {
      method: "DELETE",
      credentials: "include",
    });
    if (editingItem?.id === item.id) setEditingItem(null);
    await onRefresh();
    showToast("Menu item removed from Draft.");
  };

  return (
    <div className="space-y-6">
      {/* Menu Section Settings */}
      <div className="rounded-2xl border border-white/12 bg-[#0B1B14]/70 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#F5C724]">Menu Section Copy &amp; Controls</h3>
          <button
            type="button"
            onClick={() => void onSaveMenuBookSection()}
            className="rounded-xl bg-[#F5C724] px-3.5 py-1.5 text-xs font-bold text-[#122B21] cursor-pointer"
          >
            Save Menu Copy
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-[11px] text-white/75">Section Heading (H2)</span>
            <input
              className={INPUT_CLS}
              value={menuBook.heading}
              onChange={(e) => onChangeMenuBook({ ...menuBook, heading: e.target.value })}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-white/75">Subheading</span>
            <input
              className={INPUT_CLS}
              value={menuBook.subheading}
              onChange={(e) => onChangeMenuBook({ ...menuBook, subheading: e.target.value })}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-white/75">Book View Label</span>
            <input
              className={INPUT_CLS}
              value={menuBook.bookViewLabel}
              onChange={(e) => onChangeMenuBook({ ...menuBook, bookViewLabel: e.target.value })}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-white/75">List View Label</span>
            <input
              className={INPUT_CLS}
              value={menuBook.listViewLabel}
              onChange={(e) => onChangeMenuBook({ ...menuBook, listViewLabel: e.target.value })}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-white/75">Unpriced Fallback Label</span>
            <input
              className={INPUT_CLS}
              value={menuBook.unpricedLabel}
              onChange={(e) => onChangeMenuBook({ ...menuBook, unpricedLabel: e.target.value })}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-white/75">Complimentary Label</span>
            <input
              className={INPUT_CLS}
              value={menuBook.freeLabel}
              onChange={(e) => onChangeMenuBook({ ...menuBook, freeLabel: e.target.value })}
            />
          </label>
          <label className="space-y-1 md:col-span-2">
            <span className="text-[11px] text-white/75">Empty Menu State</span>
            <input
              className={INPUT_CLS}
              value={menuBook.emptyState}
              onChange={(e) => onChangeMenuBook({ ...menuBook, emptyState: e.target.value })}
            />
          </label>
          <label className="space-y-1 md:col-span-2">
            <span className="text-[11px] text-white/75">Footer Note</span>
            <input
              className={INPUT_CLS}
              value={menuBook.footerNote}
              onChange={(e) => onChangeMenuBook({ ...menuBook, footerNote: e.target.value })}
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-white/85 cursor-pointer">
            <input
              type="checkbox"
              checked={menuBook.pageTurnEnabled !== false}
              onChange={(e) => onChangeMenuBook({ ...menuBook, pageTurnEnabled: e.target.checked })}
              className="accent-[#F5C724]"
            />
            <span>Animate page turns on phones and desktops</span>
          </label>
        </div>
      </div>

      <div className="rounded-xl border border-white/15 p-4 space-y-4">
        <h4 className="font-semibold">Book cover and page turns</h4>
        <label className="text-sm"><input type="checkbox" checked={menuBook.coverEnabled!==false}
          onChange={e=>onChangeMenuBook({...menuBook,coverEnabled:e.target.checked})}/> Start with the book closed</label>
        <div className="grid gap-3 sm:grid-cols-2">
          {([["coverBrand","Café name","Porunai Café",28],["coverTitle","Cover title","Menu",14],["openLabel","Opening hint","Scroll or tap to open",42]] as const).map(([key,label,fallback,limit])=>
            <label key={key} className="text-xs">{label}
              <input className={INPUT_CLS} maxLength={limit} placeholder={fallback} value={menuBook[key]||""}
                onChange={e=>onChangeMenuBook({...menuBook,[key]:e.target.value})}/>
            </label>)}
          <label className="text-xs grid gap-2">Scroll per turn · {menuBook.scrollDistance??340}px
            <input type="range" min="200" max="550" step="10" value={menuBook.scrollDistance??340}
              onChange={e=>onChangeMenuBook({...menuBook,scrollDistance:Number(e.target.value)})}/>
          </label>
        </div>
        <p className="text-xs text-white/75">Leave an image empty to use the original café artwork.</p>
        <div className="grid gap-3 md:grid-cols-2">
          {([["coverImageUrl","Front cover"],["woodTableImageUrl","Tabletop"],["openBookImageUrl","Open book"],["pageTextureUrl","Mobile paper"]] as const).map(([key,label])=>
            <CafeMediaPicker key={key} label={label} sectionTag="cafe/menu" value={menuBook[key]||""}
              mediaLibrary={mediaLibrary} onMediaChanged={onRefreshMedia}
              onChange={url=>onChangeMenuBook({...menuBook,[key]:url})}/>)}
        </div>
      </div>
      {/* Categories & Items */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCreateCategory()}
            className="rounded-xl bg-[#F5C724] px-3.5 py-2 text-xs font-bold text-[#122B21] cursor-pointer"
          >
            Add Category
          </button>
          <button
            type="button"
            onClick={() => void handleCreateItem()}
            className="rounded-xl border border-[#F5C724]/50 bg-[#122B21] px-3.5 py-2 text-xs font-semibold text-[#F5C724] cursor-pointer"
          >
            Add Item
          </button>
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-white/75 cursor-pointer">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="accent-[#F5C724]"
          />
          <span>Show archived</span>
        </label>
      </div>

      {/* Category List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 space-y-2">
          {visibleCategories.map((cat, idx) => {
            const active = cat.id === activeCategoryId;
            return (
              <div
                key={cat.id}
                className={`rounded-xl border p-3 space-y-2 ${
                  active ? "border-[#F5C724] bg-[#122B21]" : "border-white/12 bg-[#0B1B14]/70"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedCatId(cat.id)}
                    className="text-left text-xs font-bold text-white cursor-pointer flex-1 truncate"
                  >
                    {cat.name_en}
                  </button>
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleReorderCategory(idx, -1)}
                      className="rounded border border-white/15 px-2 py-0.5 text-[10px] text-white/80 cursor-pointer"
                    >
                      Move up
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReorderCategory(idx, 1)}
                      className="rounded border border-white/15 px-2 py-0.5 text-[10px] text-white/80 cursor-pointer"
                    >
                      Move down
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleUpdateCategoryField(cat, { is_visible: !cat.is_visible })}
                      className="rounded border border-white/15 px-2 py-0.5 text-[10px] text-white/80 cursor-pointer"
                    >
                      {cat.is_visible ? "Hide" : "Show"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCategory(cat)}
                      className="rounded border border-red-400/35 px-2 py-0.5 text-[10px] text-red-200 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
                {active && (
                  <div className="grid grid-cols-1 gap-2 pt-1">
                    <input
                      className={INPUT_CLS}
                      defaultValue={cat.name_en}
                      onBlur={(e) => {
                        if (e.target.value !== cat.name_en) {
                          void handleUpdateCategoryField(cat, { name_en: e.target.value });
                        }
                      }}
                      placeholder="Category name"
                    />
                    <input
                      className={INPUT_CLS}
                      defaultValue={cat.subtitle_en}
                      onBlur={(e) => {
                        if (e.target.value !== cat.subtitle_en) {
                          void handleUpdateCategoryField(cat, { subtitle_en: e.target.value });
                        }
                      }}
                      placeholder="Category subtitle"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Category Items */}
        <div className="lg:col-span-7 space-y-2.5">
          {catItems.map((item, idx) => (
            <div
              key={item.id}
              className="rounded-xl border border-white/12 bg-[#0B1B14]/70 p-3 flex flex-wrap items-center justify-between gap-2"
            >
              <div className="flex items-center gap-3 min-w-0">
                {item.image_url && (
                  <img src={item.image_url} alt={item.title_en} className="h-10 w-10 rounded-lg object-contain bg-white/5 p-0.5" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">{item.title_en}</div>
                  <div className="text-[11px] text-white/65">
                    {item.is_visible ? "Visible" : "Hidden"} · {item.is_available ? "Available" : "Unavailable"}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleReorderItem(idx, -1)}
                  className="rounded border border-white/15 px-2 py-1 text-[10px] text-white/80 cursor-pointer"
                >
                  Move up
                </button>
                <button
                  type="button"
                  onClick={() => void handleReorderItem(idx, 1)}
                  className="rounded border border-white/15 px-2 py-1 text-[10px] text-white/80 cursor-pointer"
                >
                  Move down
                </button>
                <button
                  type="button"
                  onClick={() => setEditingItem({ ...item, variants: [...(item.variants || [])] })}
                  className="rounded border border-[#F5C724]/50 px-2.5 py-1 text-[10px] font-semibold text-[#F5C724] cursor-pointer"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleDuplicateItem(item)}
                  className="rounded border border-white/15 px-2 py-1 text-[10px] text-white/80 cursor-pointer"
                >
                  Duplicate
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteItem(item)}
                  className="rounded border border-red-400/35 px-2 py-1 text-[10px] text-red-200 cursor-pointer"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Item Editor Panel */}
      {editingItem && (
        <div className="rounded-2xl border border-[#F5C724]/45 bg-[#122B21] p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-[#F5C724]">Edit Item: {editingItem.title_en}</h4>
            <button
              type="button"
              onClick={() => setEditingItem(null)}
              className="rounded-lg border border-white/20 px-3 py-1 text-xs text-white/80 cursor-pointer"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[11px] text-white/75">Item Title</span>
              <input
                className={INPUT_CLS}
                value={editingItem.title_en}
                onChange={(e) => setEditingItem({ ...editingItem, title_en: e.target.value })}
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-white/75">Category</span>
              <select
                className={INPUT_CLS}
                value={editingItem.category_id}
                onChange={(e) => setEditingItem({ ...editingItem, category_id: e.target.value })}
              >
                {visibleCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name_en}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 md:col-span-2">
              <span className="text-[11px] text-white/75">Description</span>
              <textarea
                rows={2}
                className={INPUT_CLS}
                value={editingItem.description_en}
                onChange={(e) => setEditingItem({ ...editingItem, description_en: e.target.value })}
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-white/75">Dietary Tags (comma separated)</span>
              <input
                className={INPUT_CLS}
                value={(editingItem.dietary_tags || []).join(", ")}
                onChange={(e) =>
                  setEditingItem({
                    ...editingItem,
                    dietary_tags: e.target.value
                      .split(",")
                      .map((x) => x.trim())
                      .filter(Boolean),
                  })
                }
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-white/75">Allergens (comma separated)</span>
              <input
                className={INPUT_CLS}
                value={(editingItem.allergens || []).join(", ")}
                onChange={(e) =>
                  setEditingItem({
                    ...editingItem,
                    allergens: e.target.value
                      .split(",")
                      .map((x) => x.trim())
                      .filter(Boolean),
                  })
                }
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-4">
            <label className="inline-flex items-center gap-2 text-xs text-white/85 cursor-pointer">
              <input
                type="checkbox"
                checked={editingItem.is_visible}
                onChange={(e) => setEditingItem({ ...editingItem, is_visible: e.target.checked })}
                className="accent-[#F5C724]"
              />
              <span>Visible on public menu</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-white/85 cursor-pointer">
              <input
                type="checkbox"
                checked={editingItem.is_available}
                onChange={(e) => setEditingItem({ ...editingItem, is_available: e.target.checked })}
                className="accent-[#F5C724]"
              />
              <span>Available at counter</span>
            </label>
          </div>

          <CafeMediaPicker
            label="Item Image"
            sectionTag="cafe/menu"
            value={editingItem.image_url}
            onChange={(url) => setEditingItem({ ...editingItem, image_url: url })}
            altValue={editingItem.alt_text_en}
            onAltChange={(alt) => setEditingItem({ ...editingItem, alt_text_en: alt })}
            mediaLibrary={mediaLibrary}
            onMediaChanged={onRefreshMedia}
          />

          {/* Variants & INR Pricing */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">Sizes / Variants (INR)</span>
              <button
                type="button"
                onClick={() =>
                  setEditingItem({
                    ...editingItem,
                    variants: [
                      ...(editingItem.variants || []),
                      {
                        id: `new-${Date.now()}`,
                        item_id: editingItem.id,
                        label_en: "Large",
                        size_code: "LG",
                        price_paise: null,
                        is_free: false,
                        is_available: true,
                        sort_order: (editingItem.variants || []).length + 1,
                      } as CafeItemVariant,
                    ],
                  })
                }
                className="rounded-lg border border-white/20 px-2.5 py-1 text-[11px] text-white cursor-pointer"
              >
                Add Variant
              </button>
            </div>
            {(editingItem.variants || []).map((v, vi) => (
              <div key={v.id || vi} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <input
                  className={`${INPUT_CLS} sm:col-span-4`}
                  value={v.label_en}
                  onChange={(e) => {
                    const next = [...editingItem.variants];
                    next[vi] = { ...v, label_en: e.target.value };
                    setEditingItem({ ...editingItem, variants: next });
                  }}
                  placeholder="Variant label (e.g. Regular)"
                />
                <input
                  type="number"
                  min={0}
                  step="1"
                  className={`${INPUT_CLS} sm:col-span-4`}
                  value={v.price_paise === null || v.price_paise === undefined ? "" : String(v.price_paise / 100)}
                  onChange={(e) => {
                    const next = [...editingItem.variants];
                    const raw = e.target.value.trim();
                    next[vi] = {
                      ...v,
                      price_paise: raw === "" ? null : Math.round(Number(raw) * 100),
                    };
                    setEditingItem({ ...editingItem, variants: next });
                  }}
                  placeholder="Price INR (blank = at counter)"
                />
                <label className="sm:col-span-2 inline-flex items-center gap-1.5 text-[11px] text-white/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(v.is_free)}
                    onChange={(e) => {
                      const next = [...editingItem.variants];
                      next[vi] = { ...v, is_free: e.target.checked };
                      setEditingItem({ ...editingItem, variants: next });
                    }}
                    className="accent-[#F5C724]"
                  />
                  <span>Free</span>
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setEditingItem({
                      ...editingItem,
                      variants: editingItem.variants.filter((_, idx) => idx !== vi),
                    })
                  }
                  className="sm:col-span-2 rounded-lg border border-red-400/35 px-2 py-1.5 text-[11px] text-red-200 cursor-pointer"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => void handleSaveItem()}
              disabled={savingItem}
              className="rounded-xl bg-[#F5C724] px-4 py-2 text-xs font-bold text-[#122B21] cursor-pointer"
            >
              {savingItem ? "Saving..." : "Save Item to Draft"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
