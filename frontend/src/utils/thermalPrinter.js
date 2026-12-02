const LINE_WIDTH = 32;

function padColumns(left, right) {
  const safeLeft = String(left);
  const safeRight = String(right);
  const spaces = Math.max(1, LINE_WIDTH - safeLeft.length - safeRight.length);
  return `${safeLeft}${" ".repeat(spaces)}${safeRight}`;
}

export function format58mmSlip(order, type = "BILL", shopInfo = {}) {
  const shopName = shopInfo.name || "PARUNTHUMPARA JUICE & BAKE";
  const location = shopInfo.location || "Hilltop Main Rd, Parunthumpara";
  const nowStr = new Date().toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

  const lines = [
    shopName.slice(0, LINE_WIDTH).padStart(Math.floor((LINE_WIDTH + shopName.length) / 2)),
    location.slice(0, LINE_WIDTH).padStart(Math.floor((LINE_WIDTH + location.length) / 2)),
    "--------------------------------",
    type === "KOT"
      ? `*** KOT #${order.bill_number || "049"} ***`
      : `BILL #${order.bill_number || "PJB-1049"}`,
    `Time: ${nowStr}`,
    `Mode: ${order.payment_mode || "CASH"}`,
    "--------------------------------",
  ];

  (order.items || []).forEach((item) => {
    const qty = Number(item.quantity || 1);
    const unit = Number(item.unit_price ?? item.price ?? 0);
    const left = `${qty}x ${item.name}`.slice(0, 22);
    const right = type === "KOT" ? "PREP" : `Rs.${(qty * unit).toFixed(0)}`;
    lines.push(padColumns(left, right));
  });

  if (order.note) {
    lines.push("--------------------------------");
    lines.push(`NOTE: ${order.note.slice(0, 26)}`);
  }

  lines.push("--------------------------------");
  if (type === "BILL") {
    const total = Number(order.total_amount || 0);
    lines.push(padColumns("TOTAL PAID", `Rs.${total.toFixed(2)}`));
    if (order.payment_mode === "CASH" && order.cash_tendered) {
      const tendered = Number(order.cash_tendered);
      const change = Math.max(0, tendered - total);
      lines.push(padColumns("CASH TEND.", `Rs.${tendered.toFixed(2)}`));
      lines.push(padColumns("CHANGE", `Rs.${change.toFixed(2)}`));
    }
    lines.push(`PAYMENT: ${order.payment_mode === "ONLINE" ? "ONLINE (UPI)" : "CASH"}`);
  } else {
    lines.push("     *** KITCHEN COPY ***     ");
  }

  lines.push("    Thank you! Visit again.    \n\n\n");
  return lines.join("\n");
}

export async function connectBle58mmPrinter() {
  if (!navigator.bluetooth) {
    throw new Error("Web Bluetooth is not supported in this browser. Use Chrome/Edge or Virtual Preview.");
  }
  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: ["000018f0-0000-1000-8000-00805f9b34fb"],
  });
  const server = await device.gatt.connect();
  const services = await server.getPrimaryServices();
  for (const service of services) {
    const chars = await service.getCharacteristics();
    const writable = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
    if (writable) {
      return { deviceName: device.name || "58mm BT Printer", characteristic: writable };
    }
  }
  throw new Error("No writable thermal characteristic found on Bluetooth device.");
}

export async function writeEscPosText(characteristic, text) {
  const encoder = new TextEncoder();
  const initCmd = new Uint8Array([0x1b, 0x40]); // ESC @
  const body = encoder.encode(text);
  const buffer = new Uint8Array(initCmd.length + body.length);
  buffer.set(initCmd, 0);
  buffer.set(body, initCmd.length);

  const chunkSize = 64;
  for (let i = 0; i < buffer.length; i += chunkSize) {
    const slice = buffer.slice(i, i + chunkSize);
    if (characteristic.properties.writeWithoutResponse) {
      await characteristic.writeValueWithoutResponse(slice);
    } else {
      await characteristic.writeValue(slice);
    }
    await new Promise((r) => setTimeout(r, 25));
  }
}