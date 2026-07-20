export type Role = "pc" | "mobile";
export type Connection = "connecting" | "connected" | "offline";

export function getRoomId() { return new URLSearchParams(window.location.search).get("room")?.toUpperCase() || Math.random().toString(36).slice(2, 8).toUpperCase(); }

export function isPhoneLike() {
  return /Android|iPhone|iPad|iPod|Windows Phone/i.test(navigator.userAgent)
    || (navigator.maxTouchPoints > 1 && window.matchMedia("(max-width: 700px)").matches);
}

export function getRole(): Role | null {
  const path = window.location.pathname.toLowerCase();
  if (path.includes("mobile")) return "mobile";
  if (path.includes("pc") || path.includes("teacher")) return "pc";
  return isPhoneLike() && new URLSearchParams(window.location.search).has("room") ? "mobile" : null;
}

export function roomUrl(roomId: string) { return `${window.location.origin}/mobile?room=${roomId}`; }

export async function copyText(value: string) {
  try {
    await navigator.clipboard?.writeText(value);
    return;
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
  }
}

export async function imageFileToDataUrl(file: File) {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file.");
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("The image could not be loaded."));
      element.src = objectUrl;
    });
    const maxDimension = 1600;
    const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function resolveMobileUrl(roomId: string) {
  const fallback = roomUrl(roomId);
  const localHost = ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname);
  if (!localHost) return fallback;

  try {
    const response = await fetch("/api/network-info");
    if (!response.ok) return fallback;
    const data = await response.json() as { addresses?: string[]; serverPort?: number; securePort?: number };
    const address = data.addresses?.[0];
    if (!address) return fallback;
    const url = new URL(`/mobile?room=${encodeURIComponent(roomId)}`, window.location.origin);
    url.hostname = address;
    if (data.securePort) {
      url.protocol = "https:";
      url.port = String(data.securePort);
    } else if (!url.port && data.serverPort) {
      url.port = String(data.serverPort);
    }
    return url.toString();
  } catch {
    return fallback;
  }
}
