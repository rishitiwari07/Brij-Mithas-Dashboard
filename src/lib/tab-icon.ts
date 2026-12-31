export const MAX_SVG_BYTES = 100 * 1024;

export type IconSourceKind =
  | "lucide-url"
  | "svg-data-url"
  | "svg-raw"
  | "http-url"
  | "invalid";

export type ValidateResult =
  | { ok: true; value: string; kind: IconSourceKind }
  | { ok: false; error: string };

function byteLengthUtf8(s: string): number {
  return new TextEncoder().encode(s).length;
}

function rejectUnsafeSvg(svg: string): string | null {
  // Namespace decls are not external resource loads — allow standard XMLNS URLs.
  const scrubbed = svg.replace(
    /\sxmlns(?::[A-Za-z0-9._-]+)?\s*=\s*["']https?:\/\/[^"']*["']/gi,
    " "
  );
  if (/<script\b/i.test(scrubbed)) return "SVG contains unsafe content and was rejected.";
  if (/<foreignObject\b/i.test(scrubbed)) return "SVG contains unsafe content and was rejected.";
  if (/<iframe\b|<embed\b|<object\b/i.test(scrubbed)) return "SVG contains unsafe content and was rejected.";
  if (/<meta\b|<link\b/i.test(scrubbed)) return "SVG contains unsafe content and was rejected.";
  if (/\son[a-z]+\s*=/i.test(scrubbed)) return "SVG contains unsafe content and was rejected.";
  if (/javascript:/i.test(scrubbed)) return "SVG contains unsafe content and was rejected.";
  if (/\s(?:href|xlink:href|src)\s*=\s*["']?\s*(?:https?:|\/\/|ftp:)/i.test(scrubbed)) {
    return "SVG contains unsafe content and was rejected.";
  }
  if (/url\s*\(\s*['"]?\s*(?:https?:|\/\/)/i.test(scrubbed)) {
    return "SVG contains unsafe content and was rejected.";
  }
  if (/<!ENTITY/i.test(scrubbed)) return "SVG contains unsafe content and was rejected.";
  if (/<html\b|<body\b/i.test(scrubbed)) return "SVG contains unsafe content and was rejected.";
  return null;
}

export function sanitizeSvgText(text: string): ValidateResult {
  const s = text.trim();
  if (!s) return { ok: false, error: "File is not a valid SVG." };
  if (!/^(?:<\?xml\b[^>]*\?>\s*)?<svg[\s>]/i.test(s)) {
    return { ok: false, error: "File is not a valid SVG." };
  }
  if (byteLengthUtf8(s) > MAX_SVG_BYTES) {
    return { ok: false, error: "SVG must be 100 KB or smaller." };
  }
  const unsafe = rejectUnsafeSvg(s);
  if (unsafe) return { ok: false, error: unsafe };
  return { ok: true, value: s, kind: "svg-raw" };
}

export function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function decodeSvgDataUrl(value: string): string | null {
  const base64Prefix = "data:image/svg+xml;base64,";
  try {
    if (value.startsWith(base64Prefix)) {
      const bin = atob(value.slice(base64Prefix.length).replace(/\s+/g, ""));
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      return new TextDecoder("utf-8").decode(bytes);
    }
    // data:image/svg+xml[,;charset=...]payload
    const match = value.match(/^data:image\/svg\+xml(?:;[^,]*)?,(.*)$/i);
    if (match) {
      return decodeURIComponent(match[1]);
    }
  } catch {
    return null;
  }
  return null;
}

function isLucideHost(hostname: string): boolean {
  return hostname === "lucide.dev" || hostname.endsWith(".lucide.dev");
}

/** Extract icon name from https://lucide.dev/icons/coffee (or ?icon=coffee). */
export function lucideNameFromUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (!isLucideHost(u.hostname)) return null;
    const pathMatch = u.pathname.match(/\/icons\/([a-zA-Z0-9-]+)/);
    if (pathMatch) return pathMatch[1];
    const q = u.searchParams.get("icon");
    return q && /^[a-zA-Z0-9-]+$/.test(q) ? q : null;
  } catch {
    return null;
  }
}

export function validatePastedIcon(raw: string): ValidateResult {
  const v = raw.trim();
  if (!v) {
    return { ok: false, error: "Enter a Lucide icon URL or SVG data URL." };
  }

  if (v.startsWith("data:image/svg+xml")) {
    if (!/^data:image\/svg\+xml(?:;[^,]*)?,/i.test(v)) {
      return { ok: false, error: "Invalid SVG data URL." };
    }
    if (v.length > MAX_SVG_BYTES * 1.4) {
      return { ok: false, error: "SVG must be 100 KB or smaller." };
    }
    const decoded = decodeSvgDataUrl(v);
    if (decoded == null) {
      return { ok: false, error: "Invalid SVG data URL." };
    }
    const sanitized = sanitizeSvgText(decoded);
    if (!sanitized.ok) return sanitized;
    return { ok: true, value: v, kind: "svg-data-url" };
  }

  if (/^https?:\/\//i.test(v)) {
    let url: URL;
    try {
      url = new URL(v);
    } catch {
      return { ok: false, error: "Invalid icon URL." };
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return { ok: false, error: "Invalid icon URL." };
    }
    if (isLucideHost(url.hostname)) {
      if (!lucideNameFromUrl(v)) {
        return { ok: false, error: "Invalid Lucide icon URL." };
      }
      return { ok: true, value: v, kind: "lucide-url" };
    }
    return { ok: true, value: v, kind: "http-url" };
  }

  return {
    ok: false,
    error: "Enter a Lucide icon URL or SVG data URL.",
  };
}

export async function validateSvgFile(file: File): Promise<ValidateResult> {
  if (file.size > MAX_SVG_BYTES) {
    return { ok: false, error: "SVG must be 100 KB or smaller." };
  }
  const name = file.name.toLowerCase();
  const type = file.type;
  const looksSvg =
    name.endsWith(".svg") ||
    type === "image/svg+xml" ||
    type === "image/svg" ||
    type === "text/svg+xml";
  if (!looksSvg) {
    return { ok: false, error: "Only SVG files are allowed." };
  }
  let text: string;
  try {
    text = await file.text();
  } catch {
    return { ok: false, error: "Could not read file." };
  }
  return sanitizeSvgText(text);
}

export function isLikelyIconValue(value: string): boolean {
  if (!value) return false;
  if (value.startsWith("data:image/svg+xml")) return true;
  if (value.startsWith("<svg") || /^(?:<\?xml\b[^>]*\?>\s*)?<svg[\s>]/i.test(value)) return true;
  if (/^https?:\/\//i.test(value)) return true;
  return false;
}
