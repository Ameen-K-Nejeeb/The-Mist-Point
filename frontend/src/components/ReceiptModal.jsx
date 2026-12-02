import { Printer, X } from "lucide-react";
import { format58mmSlip } from "../utils/thermalPrinter";

export default function ReceiptModal({ order, type = "BILL", blePrinter, onBlePrint, onClose }) {
  if (!order) return null;
  const slipText = format58mmSlip(order, type);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#111615] border border-[#D4AF37]/40 rounded-2xl max-w-sm w-full p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-3">
          <div>
            <div className="text-[11px] uppercase tracking-widest text-[#D4AF37] font-semibold">
              58mm Thermal Print Preview
            </div>
            <div className="text-xs text-[#9FB3AC]">
              {blePrinter ? `Connected: ${blePrinter.deviceName}` : "Virtual 58mm Roll (No Printer Required)"}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#152822] text-[#9FB3AC] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <pre className="bg-[#FAF7F0] text-[#141414] font-mono text-[11px] leading-snug p-4 rounded-xl border-y-4 border-dashed border-stone-400 overflow-x-auto whitespace-pre">
          {slipText}
        </pre>

        <div className="mt-4 flex gap-2">
          {blePrinter && onBlePrint && (
            <button
              type="button"
              onClick={() => onBlePrint(slipText)}
              className="flex-1 py-2.5 rounded-xl bg-emerald-500 text-[#0B1F19] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print via BT
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 py-2.5 rounded-xl bg-[#152822] hover:bg-[#1f3b32] text-[#F7F3EB] text-xs font-semibold border border-[#D4AF37]/30 cursor-pointer"
          >
            Browser Print
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl bg-[#D4AF37] text-[#0B1F19] text-xs font-bold hover:brightness-110 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}