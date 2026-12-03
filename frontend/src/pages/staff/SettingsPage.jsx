import { Bluetooth } from "lucide-react";

export default function SettingsPage({ printerStatus, onPairPrinter }) {
  return (
    <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-6 max-w-lg space-y-4">
      <div className="flex items-center gap-2 text-[#D4AF37] font-extrabold">
        <Bluetooth className="w-5 h-5" />
        <span>58mm Thermal Printer Settings</span>
      </div>
      <div className="text-xs text-emerald-300 font-semibold">Status: {printerStatus}</div>
      <p className="text-xs text-[#9FB3AC]">
        Pair once here and your 58mm BLE thermal printer stays connected across Counter POS and KOT
        pages for the entire shift.
      </p>
      <button
        type="button"
        onClick={onPairPrinter}
        className="px-4 py-2.5 rounded-xl bg-[#D4AF37] text-[#0B1F19] font-bold text-xs cursor-pointer"
      >
        Pair New Printer (BLE)
      </button>
    </div>
  );
}