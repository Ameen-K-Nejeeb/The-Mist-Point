import { useEffect, useMemo, useState } from "react";
import { Edit3, ImagePlus, Tag, Trash2, X } from "lucide-react";
import api from "../../api";
import { BASE_CATEGORIES, formatApiError, resolveMenuImage } from "../../utils/helpers";

export default function MenuPage() {
  const [menuItems, setMenuItems] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const [newForm, setNewForm] = useState({
    name: "",
    category: "BAKERY",
    customCategory: "",
    price: "",
    est_unit_cost: "0",
    track_batch_stock: true,
    current_stock: "45",
  });
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [saving, setSaving] = useState(false);

  const [editingMenu, setEditingMenu] = useState(null);
  const [editImageFile, setEditImageFile] = useState(null);
  const [editImagePreview, setEditImagePreview] = useState("");
  const [updating, setUpdating] = useState(false);

  const [renamingCategory, setRenamingCategory] = useState(null);
  const [renamingLoading, setRenamingLoading] = useState(false);
  const [deletingCategory, setDeletingCategory] = useState(null);
  const [deletingLoading, setDeletingLoading] = useState(false);

  const loadMenu = async () => {
    const res = await api.get("/menu/");
    if (Array.isArray(res.data)) {
      setMenuItems(
        res.data.map((m) => ({
          ...m,
          category: (m.category || "BAKERY").toUpperCase(),
          price: Number(m.price),
          est_unit_cost: Number(m.est_unit_cost || 0),
          imageUrl: resolveMenuImage(m),
        }))
      );
    }
  };

  useEffect(() => {
    loadMenu().catch(() => {});
  }, []);

  const availableCategories = useMemo(() => {
    const set = new Set();
    menuItems.forEach((m) => {
      if (m.category) set.add(String(m.category).trim().toUpperCase());
    });
    if (set.size === 0) {
      BASE_CATEGORIES.forEach((c) => set.add(c));
    }
    return Array.from(set);
  }, [menuItems]);

  const categoryCounts = useMemo(() => {
    const counts = { ALL: menuItems.length };
    availableCategories.forEach((cat) => {
      counts[cat] = menuItems.filter((i) => i.category === cat).length;
    });
    return counts;
  }, [menuItems, availableCategories]);

  const filteredMenu = useMemo(() => {
    if (selectedCategory === "ALL") return menuItems;
    return menuItems.filter((m) => m.category === selectedCategory);
  }, [menuItems, selectedCategory]);

  const handleAdd = async (e) => {
    e.preventDefault();
    const resolvedCategory =
      newForm.category === "__CUSTOM__"
        ? newForm.customCategory.trim().toUpperCase()
        : newForm.category.trim().toUpperCase();

    if (!newForm.name.trim() || !newForm.price || !resolvedCategory) {
      setFeedback({ type: "error", text: "Name, price, and category are required." });
      return;
    }

    setSaving(true);
    setFeedback({ type: "", text: "" });
    try {
      const qty = newForm.track_batch_stock ? Number(newForm.current_stock || 0) : 0;
      const formData = new FormData();
      formData.append("name", newForm.name.trim());
      formData.append("category", resolvedCategory);
      formData.append("price", String(Number(newForm.price)));
      formData.append("est_unit_cost", String(Number(newForm.est_unit_cost || 0)));
      formData.append("track_batch_stock", newForm.track_batch_stock ? "true" : "false");
      formData.append("current_stock", String(qty));
      formData.append("is_active", "true");
      if (imageFile) formData.append("image", imageFile);

      await api.post("/menu/", formData);
      setNewForm({
        name: "",
        category: resolvedCategory,
        customCategory: "",
        price: "",
        est_unit_cost: "0",
        track_batch_stock: true,
        current_stock: "45",
      });
      setImageFile(null);
      setImagePreview("");
      setFeedback({ type: "success", text: `Added "${newForm.name.trim()}" under ${resolvedCategory}.` });
      await loadMenu();
    } catch (err) {
      setFeedback({ type: "error", text: formatApiError(err, "Could not add menu item.") });
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (item) => {
    setEditingMenu({
      id: item.id,
      name: item.name,
      category: item.category,
      customCategory: "",
      price: String(item.price),
      est_unit_cost: String(item.est_unit_cost || 0),
      track_batch_stock: Boolean(item.track_batch_stock),
      current_stock: String(item.current_stock ?? 0),
    });
    setEditImageFile(null);
    setEditImagePreview(item.imageUrl || "");
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editingMenu) return;
    const resolvedCategory =
      editingMenu.category === "__CUSTOM__"
        ? editingMenu.customCategory.trim().toUpperCase()
        : editingMenu.category.trim().toUpperCase();

    if (!resolvedCategory) {
      setFeedback({ type: "error", text: "Category cannot be empty." });
      return;
    }

    setUpdating(true);
    setFeedback({ type: "", text: "" });
    try {
      const qty = editingMenu.track_batch_stock ? Number(editingMenu.current_stock || 0) : 0;
      const formData = new FormData();
      formData.append("name", editingMenu.name.trim());
      formData.append("category", resolvedCategory);
      formData.append("price", String(Number(editingMenu.price)));
      formData.append("est_unit_cost", String(Number(editingMenu.est_unit_cost || 0)));
      formData.append("track_batch_stock", editingMenu.track_batch_stock ? "true" : "false");
      formData.append("current_stock", String(qty));
      if (editImageFile) formData.append("image", editImageFile);

      await api.patch(`/menu/${editingMenu.id}/`, formData);
      setEditingMenu(null);
      setEditImageFile(null);
      setEditImagePreview("");
      setFeedback({ type: "success", text: "Menu item & batch stock updated." });
      await loadMenu();
    } catch (err) {
      setFeedback({ type: "error", text: formatApiError(err, "Failed to update menu item.") });
    } finally {
      setUpdating(false);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete "${item.name}" from Menu & Batch Stock?`)) return;
    setFeedback({ type: "", text: "" });
    try {
      await api.delete(`/menu/${item.id}/`);
      setFeedback({ type: "success", text: `Deleted "${item.name}".` });
      await loadMenu();
    } catch (err) {
      setFeedback({ type: "error", text: formatApiError(err, "Could not delete menu item.") });
    }
  };

  const handleRenameCategory = async (e) => {
    e.preventDefault();
    if (!renamingCategory) return;
    const oldCat = renamingCategory.oldName.trim().toUpperCase();
    const newCat = renamingCategory.newName.trim().toUpperCase();
    if (!newCat || oldCat === newCat) {
      setRenamingCategory(null);
      return;
    }

    setRenamingLoading(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await api.post("/menu/rename_category/", {
        old_category: oldCat,
        new_category: newCat,
      });
      setRenamingCategory(null);
      setSelectedCategory(newCat);
      setFeedback({
        type: "success",
        text: `Renamed "${oldCat}" to "${newCat}" (${res.data?.updated_count ?? 0} items updated).`,
      });
      await loadMenu();
    } catch (err) {
      setFeedback({ type: "error", text: formatApiError(err, "Could not rename category.") });
    } finally {
      setRenamingLoading(false);
    }
  };

  const openDeleteCategoryModal = (cat) => {
    const count = categoryCounts[cat] ?? 0;
    const otherCats = availableCategories.filter((c) => c !== cat);
    setDeletingCategory({
      name: cat,
      count,
      mode: count > 0 && otherCats.length > 0 ? "MOVE" : "DELETE",
      reassignTo: otherCats[0] || "",
    });
  };

  const handleDeleteCategory = async (e) => {
    e.preventDefault();
    if (!deletingCategory) return;
    setDeletingLoading(true);
    setFeedback({ type: "", text: "" });
    try {
      const payload = { category: deletingCategory.name };
      if (deletingCategory.mode === "MOVE" && deletingCategory.reassignTo) {
        payload.reassign_to = deletingCategory.reassignTo;
      }
      const res = await api.post("/menu/delete_category/", payload);
      const removedCat = deletingCategory.name;
      setDeletingCategory(null);
      if (selectedCategory === removedCat) setSelectedCategory("ALL");
      setFeedback({
        type: "success",
        text:
          res.data?.action === "reassigned"
            ? `Moved ${res.data.affected_count} item(s) to "${res.data.reassign_to}".`
            : `Deleted category "${removedCat}".`,
      });
      await loadMenu();
    } catch (err) {
      setFeedback({ type: "error", text: formatApiError(err, "Could not delete category.") });
    } finally {
      setDeletingLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {feedback.text && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold ${
            feedback.type === "error"
              ? "bg-red-950/70 border-red-500/40 text-red-200"
              : "bg-emerald-500/15 border-emerald-500/35 text-emerald-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleAdd}
          className="lg:col-span-4 bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-3.5 h-fit"
        >
          <h2 className="font-extrabold text-base">Add Menu Item / Cake Batch</h2>

          <div>
            <label className="block text-xs text-[#9FB3AC] mb-1">Product Image</label>
            <label className="flex flex-col items-center justify-center w-full h-28 rounded-xl bg-[#0B1F19] border border-dashed border-[#D4AF37]/40 hover:border-[#D4AF37] cursor-pointer overflow-hidden">
              {imagePreview ? (
                <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
              ) : (
                <div className="flex flex-col items-center text-[#9FB3AC] text-xs gap-1">
                  <ImagePlus className="w-5 h-5 text-[#D4AF37]" />
                  <span>Upload Juice / Shake / Cake Image</span>
                </div>
              )}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  setImageFile(f || null);
                  setImagePreview(f ? URL.createObjectURL(f) : "");
                }}
                className="hidden"
              />
            </label>
          </div>

          <input
            type="text"
            required
            placeholder="Item Name (e.g., Mint Mojito or Plum Cake)"
            value={newForm.name}
            onChange={(e) => setNewForm({ ...newForm, name: e.target.value })}
            className="w-full px-3 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-[#9FB3AC] mb-1">Category</label>
              <select
                value={newForm.category}
                onChange={(e) => setNewForm({ ...newForm, category: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
              >
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
                <option value="__CUSTOM__">+ Custom Category...</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[#9FB3AC] mb-1">Price (₹)</label>
              <input
                type="number"
                required
                placeholder="Price (₹)"
                value={newForm.price}
                onChange={(e) => setNewForm({ ...newForm, price: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
              />
            </div>
          </div>

          {newForm.category === "__CUSTOM__" && (
            <input
              type="text"
              required
              placeholder="New Category Name (e.g., MOJITO, BROWNIE)"
              value={newForm.customCategory}
              onChange={(e) => setNewForm({ ...newForm, customCategory: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/50 text-xs text-[#F7F3EB]"
            />
          )}

          <input
            type="number"
            placeholder="Est. Cost per Unit (₹)"
            value={newForm.est_unit_cost}
            onChange={(e) => setNewForm({ ...newForm, est_unit_cost: e.target.value })}
            className="w-full px-3 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
          />

          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={newForm.track_batch_stock}
              onChange={(e) => setNewForm({ ...newForm, track_batch_stock: e.target.checked })}
            />
            <span>Track Baked Batch Stock</span>
          </label>

          {newForm.track_batch_stock && (
            <input
              type="number"
              placeholder="Batch Qty (e.g., 45)"
              value={newForm.current_stock}
              onChange={(e) => setNewForm({ ...newForm, current_stock: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
            />
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-xl bg-[#D4AF37] text-[#0B1F19] font-extrabold text-xs disabled:opacity-50 cursor-pointer"
          >
            {saving ? "Saving..." : "Save Menu Item"}
          </button>
        </form>

        <div className="lg:col-span-8 bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-4 overflow-x-auto">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-extrabold text-base">
              Menu &amp; Batch Stock ({filteredMenu.length})
            </h2>
            {selectedCategory !== "ALL" && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setRenamingCategory({ oldName: selectedCategory, newName: selectedCategory })
                  }
                  className="px-3 py-1.5 rounded-xl bg-[#152822] border border-[#D4AF37]/40 text-xs font-bold text-[#D4AF37] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Tag className="w-3.5 h-3.5" />
                  Edit &ldquo;{selectedCategory}&rdquo;
                </button>
                <button
                  type="button"
                  onClick={() => openDeleteCategoryModal(selectedCategory)}
                  className="px-3 py-1.5 rounded-xl bg-red-950/70 border border-red-800/40 text-xs font-bold text-red-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete &ldquo;{selectedCategory}&rdquo;
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-[#D4AF37]/15">
            <button
              type="button"
              onClick={() => setSelectedCategory("ALL")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                selectedCategory === "ALL"
                  ? "bg-[#D4AF37] text-[#0B1F19]"
                  : "bg-[#152822] text-[#F7F3EB]"
              }`}
            >
              All ({categoryCounts.ALL ?? 0})
            </button>
            {availableCategories.map((cat) => (
              <div key={cat} className="inline-flex items-center">
                <button
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-l-xl text-xs font-bold cursor-pointer ${
                    selectedCategory === cat
                      ? "bg-[#D4AF37] text-[#0B1F19]"
                      : "bg-[#152822] text-[#F7F3EB]"
                  }`}
                >
                  {cat} ({categoryCounts[cat] ?? 0})
                </button>
                <button
                  type="button"
                  title={`Rename ${cat}`}
                  onClick={() => setRenamingCategory({ oldName: cat, newName: cat })}
                  className="px-2 py-1.5 bg-[#10201b] text-[#D4AF37] border-l border-[#0B1F19]/40 cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  title={`Delete ${cat}`}
                  onClick={() => openDeleteCategoryModal(cat)}
                  className="px-2 py-1.5 rounded-r-xl bg-red-950/70 text-red-300 border-l border-[#0B1F19]/40 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>

          <table className="w-full text-xs text-left">
            <thead className="text-[#9FB3AC] border-b border-[#D4AF37]/20">
              <tr>
                <th className="py-2">Photo</th>
                <th>Item</th>
                <th>Category</th>
                <th>Price</th>
                <th>Batch Stock</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D4AF37]/10">
              {filteredMenu.map((m) => (
                <tr key={m.id}>
                  <td className="py-2">
                    {m.imageUrl ? (
                      <img
                        src={m.imageUrl}
                        alt={m.name}
                        className="w-11 h-11 rounded-lg object-cover border border-[#D4AF37]/25"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-lg bg-[#0B1F19] border border-[#D4AF37]/15 flex items-center justify-center text-[9px] text-[#9FB3AC]">
                        NO IMG
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 font-bold">{m.name}</td>
                  <td>
                    <span className="px-2 py-0.5 rounded bg-[#152822] text-[#D4AF37] font-semibold text-[10px]">
                      {m.category}
                    </span>
                  </td>
                  <td className="text-[#D4AF37] font-bold">₹{m.price}</td>
                  <td>{m.track_batch_stock ? `${m.current_stock} left` : "Prep / Juice"}</td>
                  <td className="text-right space-x-1.5 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openEditModal(m)}
                      className="px-2.5 py-1 rounded bg-[#152822] text-[#F7F3EB] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3 text-[#D4AF37]" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(m)}
                      className="px-2.5 py-1 rounded bg-red-950/70 text-red-200 border border-red-800/40 font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Menu Modal */}
      {editingMenu && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleUpdate}
            className="bg-[#111615] border border-[#D4AF37]/40 rounded-2xl p-6 max-w-md w-full space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base">Edit Menu Item</h3>
              <button type="button" onClick={() => setEditingMenu(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="flex flex-col items-center justify-center w-full h-24 rounded-xl bg-[#0B1F19] border border-dashed border-[#D4AF37]/40 cursor-pointer overflow-hidden">
              {editImagePreview ? (
                <img src={editImagePreview} alt="Edit" className="w-full h-full object-cover" />
              ) : (
                <span className="text-xs text-[#9FB3AC]">Click to choose image</span>
              )}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setEditImageFile(f);
                    setEditImagePreview(URL.createObjectURL(f));
                  }
                }}
                className="hidden"
              />
            </label>
            <input
              type="text"
              required
              value={editingMenu.name}
              onChange={(e) => setEditingMenu({ ...editingMenu, name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={editingMenu.category}
                onChange={(e) => setEditingMenu({ ...editingMenu, category: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
              >
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
                <option value="__CUSTOM__">+ Custom...</option>
              </select>
              <input
                type="number"
                required
                value={editingMenu.price}
                onChange={(e) => setEditingMenu({ ...editingMenu, price: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
              />
            </div>
            {editingMenu.category === "__CUSTOM__" && (
              <input
                type="text"
                required
                placeholder="Custom Category"
                value={editingMenu.customCategory}
                onChange={(e) => setEditingMenu({ ...editingMenu, customCategory: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/50 text-xs text-[#F7F3EB]"
              />
            )}
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={editingMenu.track_batch_stock}
                onChange={(e) =>
                  setEditingMenu({ ...editingMenu, track_batch_stock: e.target.checked })
                }
              />
              <span>Track Baked Batch Stock</span>
            </label>
            {editingMenu.track_batch_stock && (
              <input
                type="number"
                value={editingMenu.current_stock}
                onChange={(e) => setEditingMenu({ ...editingMenu, current_stock: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
              />
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingMenu(null)}
                className="px-4 py-2 rounded-xl bg-[#152822] text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updating}
                className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0B1F19] text-xs font-extrabold cursor-pointer"
              >
                {updating ? "Saving..." : "Update"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rename Category Modal */}
      {renamingCategory && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleRenameCategory}
            className="bg-[#111615] border border-[#D4AF37]/40 rounded-2xl p-6 max-w-sm w-full space-y-4"
          >
            <h3 className="font-extrabold text-base">Rename Category</h3>
            <input
              type="text"
              required
              value={renamingCategory.newName}
              onChange={(e) =>
                setRenamingCategory({ ...renamingCategory, newName: e.target.value })
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/40 text-xs text-[#F7F3EB]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenamingCategory(null)}
                className="px-4 py-2 rounded-xl bg-[#152822] text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={renamingLoading}
                className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0B1F19] text-xs font-extrabold cursor-pointer"
              >
                {renamingLoading ? "Saving..." : "Save"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Category Modal */}
      {deletingCategory && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleDeleteCategory}
            className="bg-[#111615] border border-red-500/40 rounded-2xl p-6 max-w-sm w-full space-y-4"
          >
            <h3 className="font-extrabold text-base text-red-200">
              Delete &ldquo;{deletingCategory.name}&rdquo;
            </h3>
            {deletingCategory.count > 0 && (
              <div className="space-y-2 text-xs">
                {availableCategories.filter((c) => c !== deletingCategory.name).length > 0 && (
                  <label className="flex items-start gap-2 p-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 cursor-pointer">
                    <input
                      type="radio"
                      checked={deletingCategory.mode === "MOVE"}
                      onChange={() => setDeletingCategory({ ...deletingCategory, mode: "MOVE" })}
                    />
                    <div className="flex-1 space-y-1.5">
                      <span className="font-bold">Move items to another category</span>
                      {deletingCategory.mode === "MOVE" && (
                        <select
                          value={deletingCategory.reassignTo}
                          onChange={(e) =>
                            setDeletingCategory({ ...deletingCategory, reassignTo: e.target.value })
                          }
                          className="w-full px-2 py-1 rounded bg-[#111615] border border-[#D4AF37]/30 text-xs"
                        >
                          {availableCategories
                            .filter((c) => c !== deletingCategory.name)
                            .map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                        </select>
                      )}
                    </div>
                  </label>
                )}
                <label className="flex items-start gap-2 p-2.5 rounded-xl bg-red-950/30 border border-red-500/30 cursor-pointer">
                  <input
                    type="radio"
                    checked={deletingCategory.mode === "DELETE"}
                    onChange={() => setDeletingCategory({ ...deletingCategory, mode: "DELETE" })}
                  />
                  <span className="font-bold text-red-200">Delete category and all its items</span>
                </label>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingCategory(null)}
                className="px-4 py-2 rounded-xl bg-[#152822] text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={deletingLoading}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-extrabold cursor-pointer"
              >
                {deletingLoading ? "Deleting..." : "Confirm"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}