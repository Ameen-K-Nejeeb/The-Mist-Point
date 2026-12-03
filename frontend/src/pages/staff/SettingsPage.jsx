import { useState } from "react";
import { Bluetooth } from "lucide-react";
import { connectBle58mmPrinter } from "../../utils/thermalPrinter";

export default function SettingsPage() {
  const [status, setStatus] = useState("Virtual 58mm Ready");

  const handlePair = async () => {
    try {
      const connected = await connectBle58mmPrinter();
      setStatus(`${connected.deviceName} Connected`);
    } catch (err) {
      setStatus("Virtual 58mm Ready");
      window.alert(err.message);
    }
  };

  return (
    <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-6 max-w-lg space-y-4">
      <div className="flex items-center gap-2 text-[#D4AF37] font-extrabold">
        <Bluetooth className="w-5 h-5" />
        <span>58mm Thermal Printer Settings</span>
      </div>
      <div className="text-xs text-emerald-300 font-semibold">Status: {status}</div>
      <p className="text-xs text-[#9FB3AC]">
        Preview 58mm receipts on screen without a printer, or connect a 58mm BLE thermal printer.
      </p>
      <button
        type="button"
        onClick={handlePair}
        className="px-4 py-2.5 rounded-xl bg-[#D4AF37] text-[#0B1F19] font-bold text-xs cursor-pointer"
      >
        Pair New Printer (BLE)
      </button>
    </div>
  );
}