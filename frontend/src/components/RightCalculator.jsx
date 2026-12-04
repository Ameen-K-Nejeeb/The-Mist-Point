import { useState } from "react";
import { Calculator, ChevronRight, X } from "lucide-react";

export default function RightCalculator({ isOpen, setIsOpen }) {
  const [display, setDisplay] = useState("0");

  const pressKey = (key) => {
    if (key === "C") {
      setDisplay("0");
      return;
    }
    if (key === "⌫") {
      setDisplay((prev) => (prev.length > 1 ? prev.slice(0, -1) : "0"));
      return;
    }
    if (key === "=") {
      try {
        const expr = display
          .replace(/×/g, "*")
          .replace(/÷/g, "/")
          .replace(/[^0-9+\-*/.]/g, "");
        if (!expr) return;
        const val = Function(`"use strict"; return (${expr})`)();
        if (!Number.isFinite(val)) {
          setDisplay("Error");
          return;
        }
        setDisplay(String(Number(val.toFixed(2))));
      } catch {
        setDisplay("Error");
      }
      return;
    }

    setDisplay((prev) => {
      if (prev === "Error") return key;
      if (prev === "0" && /[0-9.]/.test(key)) return key;
      return `${prev}${key}`;
    });
  };

  const buttons = [
    "C", "÷", "×", "⌫",
    "7", "8", "9", "-",
    "4", "5", "6", "+",
    "1", "2", "3", "=",
  ];

  return (
    <aside className="fixed right-0 top-1/2 -translate-y-1/2 z-40 flex items-center select-none">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="bg-[#D4AF37] text-[#0B1F19] font-extrabold px-3 py-4 rounded-l-2xl shadow-2xl text-xs sm:text-sm flex items-center gap-1.5 hover:brightness-110 cursor-pointer border border-[#F3D97B]/60"
      >
        {isOpen ? (
          <>
            <span>Hide</span>
            <ChevronRight className="w-4 h-4" />
          </>
        ) : (
          <>
            <Calculator className="w-4 h-4" />
            <span>Calc</span>
          </>
        )}
      </button>

      {isOpen && (
        <div className="w-[22rem] sm:w-[26rem] max-w-[94vw] bg-gradient-to-b from-[#131B18] to-[#0D1311] border-l-2 border-y-2 border-[#D4AF37]/45 rounded-bl-3xl p-5 sm:p-7 shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="text-[11px] uppercase tracking-widest text-[#D4AF37] font-extrabold">
                Counter Calculator
              </div>
              <div className="text-xs text-[#9FB3AC]">Quick billing & change math</div>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-[#152822] border border-[#D4AF37]/25 text-xs font-mono font-extrabold text-[#D4AF37]">
                INR (₹)
              </span>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg bg-[#152822] hover:bg-[#203b32] text-[#9FB3AC] hover:text-white cursor-pointer"
                aria-label="Close calculator"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="bg-[#081511] border border-[#D4AF37]/35 rounded-2xl px-4 sm:px-5 py-4 sm:py-5 text-right font-mono text-3xl sm:text-4xl font-extrabold text-[#F7F3EB] mb-4 sm:mb-5 overflow-x-auto shadow-inner">
            {display}
          </div>

          <div className="grid grid-cols-4 gap-2.5 sm:gap-3.5">
            {buttons.slice(0, 12).map((btn) => (
              <button
                type="button"
                key={btn}
                onClick={() => pressKey(btn)}
                className={`h-14 sm:h-16 rounded-2xl text-lg sm:text-xl font-extrabold cursor-pointer transition active:scale-95 ${
                  ["÷", "×", "-", "+"].includes(btn)
                    ? "bg-[#19332A] text-[#D4AF37] border border-[#D4AF37]/25 hover:bg-[#224438]"
                    : btn === "C" || btn === "⌫"
                    ? "bg-[#281919] text-red-300 border border-red-500/25 hover:bg-[#382121]"
                    : "bg-[#152822] text-[#F7F3EB] border border-white/5 hover:bg-[#1e3830]"
                }`}
              >
                {btn}
              </button>
            ))}

            <button
              type="button"
              onClick={() => pressKey("1")}
              className="h-14 sm:h-16 rounded-2xl bg-[#152822] border border-white/5 hover:bg-[#1e3830] text-lg sm:text-xl font-extrabold cursor-pointer transition active:scale-95"
            >
              1
            </button>
            <button
              type="button"
              onClick={() => pressKey("2")}
              className="h-14 sm:h-16 rounded-2xl bg-[#152822] border border-white/5 hover:bg-[#1e3830] text-lg sm:text-xl font-extrabold cursor-pointer transition active:scale-95"
            >
              2
            </button>
            <button
              type="button"
              onClick={() => pressKey("3")}
              className="h-14 sm:h-16 rounded-2xl bg-[#152822] border border-white/5 hover:bg-[#1e3830] text-lg sm:text-xl font-extrabold cursor-pointer transition active:scale-95"
            >
              3
            </button>
            <button
              type="button"
              onClick={() => pressKey("=")}
              className="row-span-2 rounded-2xl bg-[#D4AF37] text-[#0B1F19] text-2xl sm:text-3xl font-extrabold hover:brightness-110 cursor-pointer transition active:scale-95 shadow-lg"
            >
              =
            </button>

            <button
              type="button"
              onClick={() => pressKey("0")}
              className="col-span-2 h-14 sm:h-16 rounded-2xl bg-[#152822] border border-white/5 hover:bg-[#1e3830] text-lg sm:text-xl font-extrabold cursor-pointer transition active:scale-95"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => pressKey(".")}
              className="h-14 sm:h-16 rounded-2xl bg-[#152822] border border-white/5 hover:bg-[#1e3830] text-lg sm:text-xl font-extrabold cursor-pointer transition active:scale-95"
            >
              .
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}