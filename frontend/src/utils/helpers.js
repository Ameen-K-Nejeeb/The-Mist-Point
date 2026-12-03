export const BACKEND_ORIGIN = (
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

export const BASE_CATEGORIES = ["BAKERY", "JUICE", "SHAKE", "COMBO"];

export function resolveMenuImage(item) {
  const raw = item?.image_url || item?.image;
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://") || raw.startsWith("blob:")) {
    return raw;
  }
  return `${BACKEND_ORIGIN}${raw.startsWith("/") ? "" : "/"}${raw}`;
}

export function formatApiError(err, fallback = "Something went wrong.") {
  const data = err?.response?.data;
  if (!data) return fallback;
  if (typeof data === "string") return data;
  if (data.detail) return data.detail;
  if (data.error) return data.error;
  const firstKey = Object.keys(data)[0];
  if (firstKey && Array.isArray(data[firstKey])) {
    return `${firstKey}: ${data[firstKey][0]}`;
  }
  return fallback;
}