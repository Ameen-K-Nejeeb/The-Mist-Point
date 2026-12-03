import { useEffect, useState } from "react";
import { Edit3, KeyRound, Shield, UserPlus, Users, X } from "lucide-react";
import api from "../../api";
import { formatApiError } from "../../utils/helpers";

export default function StaffPage({ currentUser }) {
  const [accounts, setAccounts] = useState([]);
  const [newForm, setNewForm] = useState({
    role: "USER",
    username: "",
    full_name: "",
    counter_pin: "",
    password: "",
  });
  const [creating, setCreating] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const loadAccounts = async () => {
    const res = await api.get("/staff/");
    setAccounts(res.data || []);
  };

  useEffect(() => {
    loadAccounts().catch(() => {});
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    setFeedback({ type: "", text: "" });
    try {
      await api.post("/staff/", {
        role: newForm.role,
        username: newForm.username.trim(),
        full_name: newForm.full_name.trim(),
        counter_pin: newForm.counter_pin.trim(),
        password: newForm.password.trim() || newForm.counter_pin.trim(),
        is_active: true,
      });
      setNewForm({ role: newForm.role, username: "", full_name: "", counter_pin: "", password: "" });
      setFeedback({ type: "success", text: "Account created." });
      await loadAccounts();
    } catch (err) {
      setFeedback({ type: "error", text: formatApiError(err, "Could not create account.") });
    } finally {
      setCreating(false);
    }
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editingAccount) return;
    try {
      const payload = {
        username: editingAccount.username.trim(),
        full_name: editingAccount.full_name.trim(),
        role: editingAccount.role,
        counter_pin: editingAccount.counter_pin.trim(),
        is_active: editingAccount.is_active,
      };
      if (editingAccount.password?.trim()) payload.password = editingAccount.password.trim();
      await api.patch(`/staff/${editingAccount.id}/`, payload);
      setEditingAccount(null);
      setFeedback({ type: "success", text: "Account updated." });
      await loadAccounts();
    } catch (err) {
      setFeedback({ type: "error", text: formatApiError(err, "Update failed.") });
    }
  };

  const handleResetPin = async (acc) => {
    const nextPin = window.prompt(`New PIN for ${acc.username}:`, acc.counter_pin || "");
    if (!nextPin?.trim()) return;
    try {
      await api.patch(`/staff/${acc.id}/`, {
        counter_pin: nextPin.trim(),
        password: nextPin.trim(),
      });
      setFeedback({ type: "success", text: `PIN reset for ${acc.username}.` });
      await loadAccounts();
    } catch (err) {
      setFeedback({ type: "error", text: formatApiError(err, "PIN reset failed.") });
    }
  };

  const handleToggleActive = async (acc) => {
    try {
      await api.patch(`/staff/${acc.id}/`, { is_active: !acc.is_active });
      setFeedback({
        type: "success",
        text: `${acc.username} ${!acc.is_active ? "enabled" : "disabled"}.`,
      });
      await loadAccounts();
    } catch (err) {
      setFeedback({ type: "error", text: formatApiError(err, "Status change failed.") });
    }
  };

  const staffAccounts = accounts.filter((a) => a.role === "USER");
  const adminAccounts = accounts.filter((a) => a.role === "ADMIN");

  return (
    <div className="space-y-6">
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
          onSubmit={handleCreate}
          className="lg:col-span-4 bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-3.5 h-fit"
        >
          <div className="flex items-center gap-2 text-[#D4AF37] font-extrabold text-base">
            <UserPlus className="w-4 h-4" />
            <span>Create Staff or Admin</span>
          </div>
          <select
            value={newForm.role}
            onChange={(e) => setNewForm({ ...newForm, role: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
          >
            <option value="USER">Counter Staff (USER)</option>
            <option value="ADMIN">Admin (ADMIN)</option>
          </select>
          <input
            type="text"
            required
            placeholder="Username"
            value={newForm.username}
            onChange={(e) => setNewForm({ ...newForm, username: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
          />
          <input
            type="text"
            required
            placeholder="Full Name"
            value={newForm.full_name}
            onChange={(e) => setNewForm({ ...newForm, full_name: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Counter PIN"
              value={newForm.counter_pin}
              onChange={(e) => setNewForm({ ...newForm, counter_pin: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
            />
            <input
              type="password"
              placeholder="Password (opt)"
              value={newForm.password}
              onChange={(e) => setNewForm({ ...newForm, password: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
            />
          </div>
          <button
            type="submit"
            disabled={creating}
            className="w-full py-3 rounded-xl bg-[#D4AF37] text-[#0B1F19] font-extrabold text-xs cursor-pointer"
          >
            {creating ? "Creating..." : "Create Account"}
          </button>
        </form>

        <div className="lg:col-span-8 space-y-6">
          {[
            { title: "Manage Counter Staff", icon: Users, list: staffAccounts },
            { title: "Manage Admin Accounts", icon: Shield, list: adminAccounts },
          ].map(({ title, icon: Icon, list }) => (
            <div
              key={title}
              className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-3 overflow-x-auto"
            >
              <div className="flex items-center gap-2 font-extrabold text-base">
                <Icon className="w-4 h-4 text-[#D4AF37]" />
                <span>
                  {title} ({list.length})
                </span>
              </div>
              <table className="w-full text-xs text-left">
                <thead className="text-[#9FB3AC] border-b border-[#D4AF37]/20">
                  <tr>
                    <th className="py-2">Username</th>
                    <th>Name</th>
                    <th>PIN</th>
                    <th>Status</th>
                    <th className="text-right">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D4AF37]/10">
                  {list.map((acc) => {
                    const isSelf = acc.id === currentUser?.id;
                    return (
                      <tr key={acc.id}>
                        <td className="py-2.5 font-mono font-bold">
                          {acc.username}{" "}
                          {isSelf && <span className="text-[10px] text-[#D4AF37]">(You)</span>}
                        </td>
                        <td>{acc.full_name || "—"}</td>
                        <td className="font-mono text-[#D4AF37]">{acc.counter_pin || "••••"}</td>
                        <td>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              acc.is_active
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-red-500/20 text-red-300"
                            }`}
                          >
                            {acc.is_active ? "ACTIVE" : "DISABLED"}
                          </span>
                        </td>
                        <td className="text-right space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setEditingAccount({ ...acc, password: "" })}
                            className="px-2.5 py-1 rounded bg-[#152822] text-[#F7F3EB] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3 text-[#D4AF37]" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResetPin(acc)}
                            className="px-2.5 py-1 rounded bg-[#152822] text-[#D4AF37] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <KeyRound className="w-3 h-3" />
                            Reset PIN
                          </button>
                          <button
                            type="button"
                            disabled={isSelf && acc.is_active}
                            onClick={() => handleToggleActive(acc)}
                            className={`px-2.5 py-1 rounded font-semibold disabled:opacity-40 cursor-pointer ${
                              acc.is_active
                                ? "bg-red-950/70 text-red-200 border border-red-800/40"
                                : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                            }`}
                          >
                            {acc.is_active ? "Disable" : "Enable"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      </div>

      {editingAccount && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleUpdate}
            className="bg-[#111615] border border-[#D4AF37]/40 rounded-2xl p-6 max-w-md w-full space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base">Edit Account</h3>
              <button type="button" onClick={() => setEditingAccount(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <select
              value={editingAccount.role}
              onChange={(e) => setEditingAccount({ ...editingAccount, role: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
            >
              <option value="USER">Counter Staff (USER)</option>
              <option value="ADMIN">Admin (ADMIN)</option>
            </select>
            <input
              type="text"
              required
              value={editingAccount.username}
              onChange={(e) => setEditingAccount({ ...editingAccount, username: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
            />
            <input
              type="text"
              value={editingAccount.full_name || ""}
              onChange={(e) => setEditingAccount({ ...editingAccount, full_name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={editingAccount.counter_pin || ""}
                onChange={(e) =>
                  setEditingAccount({ ...editingAccount, counter_pin: e.target.value })
                }
                className="px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
              />
              <input
                type="password"
                placeholder="New Password (opt)"
                value={editingAccount.password || ""}
                onChange={(e) => setEditingAccount({ ...editingAccount, password: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingAccount(null)}
                className="px-4 py-2 rounded-xl bg-[#152822] text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0B1F19] text-xs font-extrabold cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}