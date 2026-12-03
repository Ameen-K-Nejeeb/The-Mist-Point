import { useEffect, useState } from "react";
import { Edit3, Trash2, X } from "lucide-react";
import api from "../../api";
import { formatApiError } from "../../utils/helpers";

export default function VoidsPage() {
  const [voids, setVoids] = useState([]);
  const [editingVoid, setEditingVoid] = useState(null);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const loadVoids = async () => {
    const res = await api.get("/voids/");
    setVoids(res.data || []);
  };

  useEffect(() => {
    loadVoids().catch(() => {});
  }, []);

  const decideVoid = async (id, decision) => {
    setFeedback({ type: "", text: "" });
    try {
      await api.post(`/voids/${id}/decide/`, { decision });
      setFeedback({ type: "success", text: `Void request marked ${decision}.` });
      await loadVoids();
    } catch (err) {
      setFeedback({ type: "error", text: formatApiError(err, "Action failed.") });
    }
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editingVoid) return;
    try {
      await api.patch(`/voids/${editingVoid.id}/`, {
        reason: editingVoid.reason.trim(),
        status: editingVoid.status,
      });
      setEditingVoid(null);
      setFeedback({ type: "success", text: "Void request updated." });
      await loadVoids();
    } catch (err) {
      setFeedback({ type: "error", text: formatApiError(err, "Update failed.") });
    }
  };

  const handleDelete = async (v) => {
    if (!window.confirm(`Delete void request #${v.id}?`)) return;
    try {
      await api.delete(`/voids/${v.id}/`);
      setFeedback({ type: "success", text: `Deleted void #${v.id}.` });
      await loadVoids();
    } catch (err) {
      setFeedback({ type: "error", text: formatApiError(err, "Delete failed.") });
    }
  };

  return (
    <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-3">
      <h2 className="font-extrabold text-base">Void Requests ({voids.length})</h2>
      {feedback.text && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold ${
            feedback.type === "error"
              ? "bg-red-950/70 border-red-500/40 text-red-200"
              : "bg-emerald-500/15 border-emerald-500/35 text-emerald-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {voids.map((v) => (
        <div
          key={v.id}
          className="flex flex-wrap items-center justify-between gap-2 bg-[#0B1F19] border border-[#D4AF37]/20 rounded-xl p-3.5 text-xs"
        >
          <div>
            <span className="font-bold text-[#D4AF37]">Order #{v.order}</span> — {v.reason}{" "}
            <span className="text-[#9FB3AC]">({v.status})</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {v.status === "PENDING" && (
              <>
                <button
                  type="button"
                  onClick={() => decideVoid(v.id, "APPROVED")}
                  className="px-3 py-1 rounded-lg bg-emerald-500 text-[#0B1F19] font-bold cursor-pointer"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => decideVoid(v.id, "REJECTED")}
                  className="px-3 py-1 rounded-lg bg-red-800 text-white font-bold cursor-pointer"
                >
                  Reject
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setEditingVoid({ ...v })}
              className="px-2.5 py-1 rounded-lg bg-[#152822] text-[#F7F3EB] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Edit3 className="w-3 h-3 text-[#D4AF37]" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => handleDelete(v)}
              className="px-2.5 py-1 rounded-lg bg-red-950/70 text-red-200 border border-red-800/40 font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Delete
            </button>
          </div>
        </div>
      ))}

      {editingVoid && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleUpdate}
            className="bg-[#111615] border border-[#D4AF37]/40 rounded-2xl p-6 max-w-md w-full space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base">Edit Void #{editingVoid.id}</h3>
              <button type="button" onClick={() => setEditingVoid(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <select
              value={editingVoid.status}
              onChange={(e) => setEditingVoid({ ...editingVoid, status: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
            >
              <option value="PENDING">PENDING</option>
              <option value="APPROVED">APPROVED</option>
              <option value="REJECTED">REJECTED</option>
            </select>
            <textarea
              rows={3}
              required
              value={editingVoid.reason}
              onChange={(e) => setEditingVoid({ ...editingVoid, reason: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingVoid(null)}
                className="px-4 py-2 rounded-xl bg-[#152822] text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0B1F19] text-xs font-extrabold cursor-pointer"
              >
                Save Void
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}