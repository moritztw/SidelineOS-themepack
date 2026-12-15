import dns from 'node:dns/promises';
import net from 'node:net';

export class UnsichereUrlFehler extends Error {
  readonly status = 400;
  readonly code = 'UNSAFE_URL';

  constructor(nachricht: string) {
    super(nachricht);
    this.name = 'UnsichereUrlFehler';
  }
}

export type DnsLookupFn = (
  hostname: string
) => Promise<Array<{ address: string; family: number }>>;

const STANDARD_TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;

export function istPrivateOderReservierteIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const ipTyp = net.isIP(ip);

  if (ipTyp === 4) {
    const teile = ip.split('.').map(Number);
    const [a, b] = teile;
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // CGNAT
      (a === 169 && b === 254) || // Link-Local / Cloud-Metadata
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) || // Benchmarking
      a >= 224 // Multicast / Reserved
    );
  }

  if (ipTyp === 6) {
    if (ip === '::' || ip === '::1') return true;
    if (
      ip.startsWith('fc') ||
      ip.startsWith('fd') ||
      ip.startsWith('fe8') ||
      ip.startsWith('fe9') ||
      ip.startsWith('fea') ||
      ip.startsWith('feb')
    ) {
      return true;
    }
    // IPv4-mapped IPv6 (::ffff:127.0.0.1 oder ::ffff:7f00:1)
    if (ip.startsWith('::ffff:')) {
      const rest = ip.slice('::ffff:'.length);
      if (net.isIP(rest) === 4) {
        return istPrivateOderReservierteIp(rest);
      }
      const hexTeile = rest.split(':');
      if (hexTeile.length === 2) {
        const hi = Number.parseInt(hexTeile[0], 16);
        const lo = Number.parseInt(hexTeile[1], 16);
        if (Number.isFinite(hi) && Number.isFinite(lo)) {
          const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
          return istPrivateOderReservierteIp(ipv4);
        }
      }
      return true;
    }
    return false;
  }

  return false;
}

/**
 * Validiert eine externe Katalog-URL strikt (nur https:, keine Credentials,
 * keine lokalen/internen Hosts oder privaten/Link-Local-IPs).
 */
export function pruefeSichereHttpsUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new UnsichereUrlFehler('Ungültige Katalog-URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw new UnsichereUrlFehler(
      'Externe Theme-Kataloge dürfen ausschließlich über https:// geladen werden.'
    );
  }

  if (parsed.username || parsed.password) {
    throw new UnsichereUrlFehler('Zugangsdaten in der Katalog-URL sind nicht zulässig.');
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa') ||
    host === 'metadata.google.internal'
  ) {
    throw new UnsichereUrlFehler('Lokale oder interne Zielhosts sind gesperrt.');
  }

  if (net.isIP(host) !== 0 && istPrivateOderReservierteIp(host)) {
    throw new UnsichereUrlFehler('Private oder reservierte IP-Adressen sind gesperrt.');
  }

  return parsed;
}

async function pruefeAufgeloesteIps(hostname: string, dnsLookup?: DnsLookupFn): Promise<void> {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (net.isIP(host) !== 0) {
    if (istPrivateOderReservierteIp(host)) {
      throw new UnsichereUrlFehler('Private oder reservierte IP-Adressen sind gesperrt.');
    }
    return;
  }

  const lookup: DnsLookupFn = dnsLookup ?? ((h) => dns.lookup(h, { all: true }));
  let eintraege: Array<{ address: string; family: number }>;
  try {
    eintraege = await lookup(host);
  } catch {
    throw new UnsichereUrlFehler(`Host "${host}" konnte nicht per DNS aufgelöst werden.`);
  }

  if (!Array.isArray(eintraege) || eintraege.length === 0) {
    throw new UnsichereUrlFehler(`Keine DNS-Einträge für "${host}" gefunden.`);
  }

  for (const eintrag of eintraege) {
    if (istPrivateOderReservierteIp(eintrag.address)) {
      throw new UnsichereUrlFehler(
        `Zielhost "${host}" löst auf eine private oder reservierte IP-Adresse auf.`
      );
    }
  }
}

export interface SichererAbrufErgebnis {
  status: number;
  notModified: boolean;
  etag: string | null;
  buffer: Buffer;
}

/**
 * Führt einen SSRF-geschützten HTTPS-GET-Abruf mit DNS-IP-Prüfung, Redirect-Validierung,
 * Timeout, Größenlimit und optionalem `If-None-Match` (ETag / HTTP 304) aus.
 */
export async function sichererHttpsAbruf(
  rawUrl: string,
  optionen: {
    etag?: string | null;
    maxBytes: number;
    timeoutMs?: number;
    fetchFn?: typeof fetch;
    dnsLookup?: DnsLookupFn;
  }
): Promise<SichererAbrufErgebnis> {
  const fetchFn = optionen.fetchFn ?? fetch;
  const timeoutMs = optionen.timeoutMs ?? STANDARD_TIMEOUT_MS;
  let aktuelleUrl = pruefeSichereHttpsUrl(rawUrl).toString();

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const parsed = pruefeSichereHttpsUrl(aktuelleUrl);
    await pruefeAufgeloesteIps(parsed.hostname, optionen.dnsLookup);

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'SidelineOS-themepack/0.5.0',
    };
    if (optionen.etag) {
      headers['If-None-Match'] = optionen.etag;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let res: Response;
    try {
      res = await fetchFn(parsed.toString(), {
        method: 'GET',
        headers,
        redirect: 'manual',
        signal: controller.signal,
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error(`Zeitüberschreitung beim Abruf von ${parsed.hostname}.`);
      }
      throw new Error(
        `Netzwerkfehler beim Abruf von ${parsed.hostname}: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      clearTimeout(timer);
    }

    if (
      res.status === 301 ||
      res.status === 302 ||
      res.status === 303 ||
      res.status === 307 ||
      res.status === 308
    ) {
      const location = res.headers.get('location');
      if (!location) {
        throw new UnsichereUrlFehler('Weiterleitung ohne Ziel-Header abgelehnt.');
      }
      if (hop >= MAX_REDIRECTS) {
        throw new UnsichereUrlFehler('Weiterleitungsgrenze beim Katalog-Abruf überschritten.');
      }
      aktuelleUrl = new URL(location, parsed).toString();
      continue;
    }

    const neuesEtag = res.headers.get('etag') ?? optionen.etag ?? null;

    if (res.status === 304) {
      return {
        status: 304,
        notModified: true,
        etag: neuesEtag,
        buffer: Buffer.alloc(0),
      };
    }

    if (!res.ok) {
      throw new Error(`Abruf fehlgeschlagen (HTTP ${res.status}).`);
    }

    const contentLengthHeader = res.headers.get('content-length');
    if (contentLengthHeader) {
      const angegeben = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(angegeben) && angegeben > optionen.maxBytes) {
        throw new Error(
          `Antwort überschreitet das zulässige Limit von ${optionen.maxBytes} Bytes.`
        );
      }
    }

    const arrayBuf = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    if (buffer.length > optionen.maxBytes) {
      throw new Error(
        `Antwort überschreitet das zulässige Limit von ${optionen.maxBytes} Bytes.`
      );
    }

    return {
      status: res.status,
      notModified: false,
      etag: neuesEtag,
      buffer,
    };
  }

  throw new UnsichereUrlFehler('Weiterleitungsgrenze beim Katalog-Abruf überschritten.');
}
