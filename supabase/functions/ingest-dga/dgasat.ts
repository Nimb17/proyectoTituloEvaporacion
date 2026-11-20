// Minimal DGASAT client for the daily "sinóptico" report.
//
// Protocol (server-rendered JSP, session = JSESSIONID cookie):
//   1. GET  dgasat_param.jsp?param=1            -> session cookie
//   2. POST dgasat_param_1.jsp                  -> parameter tokens of the station
//   3. POST dgasat_param_tablas.jsp (302)       -> GET Location -> HTML <table id="datos">
//
// Source quirks handled here:
//   * -99 / -100 are "no data" sentinels: returned as null, never as a number.
//   * More than 6 parameters per request get silently truncated by the origin.
//   * The report silently clamps long ranges (~11 months): callers keep <= 320 days.
//   * Pages may be ISO-8859-1; the body is decoded with the declared charset.

const BASE_URL = "https://snia.mop.gob.cl/dgasat/pages/dgasat_param";
const ORIGIN = "https://snia.mop.gob.cl";
const SESSION_URL = `${BASE_URL}/dgasat_param.jsp?param=1`;
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const REQUEST_TIMEOUT_MS = 75_000;
const RETRY_DELAYS_MS = [1_000, 2_000];

export const MAX_PARAMETERS_PER_REQUEST = 6;
export const MAX_RANGE_DAYS = 320;

export type ParameterToken = { raw: string; id: number; name: string; unit: string | null };
export type DailyValue = { min: number | null; max: number | null; mean: number | null };
export type DailyRow = { date: string; values: Map<number, DailyValue> };
export type DailyReport = { parameters: ParameterToken[]; rows: DailyRow[] };

export class DgaSatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DgaSatError";
  }
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------

function baseHeaders(cookie?: string, post = false): Headers {
  const headers = new Headers({
    "User-Agent": USER_AGENT,
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "es-CL,es;q=0.9",
    Referer: SESSION_URL,
  });
  if (cookie) headers.set("Cookie", cookie);
  if (post) {
    headers.set("Content-Type", "application/x-www-form-urlencoded");
    headers.set("Origin", ORIGIN);
  }
  return headers;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function request(url: string, init: RequestInit): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      const retryable = response.status === 408 || response.status === 429 || response.status >= 500;
      if (!retryable || attempt >= RETRY_DELAYS_MS.length) return response;
      await response.body?.cancel();
    } catch (error) {
      if (attempt >= RETRY_DELAYS_MS.length) throw error;
    }
    await sleep(RETRY_DELAYS_MS[attempt] + Math.random() * 250);
  }
}

async function readHtml(response: Response): Promise<string> {
  const charset = /charset=([^;]+)/i.exec(response.headers.get("content-type") ?? "")?.[1]?.trim();
  const bytes = await response.arrayBuffer();
  try {
    return new TextDecoder(charset || "utf-8").decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

function sessionCookie(response: Response): string {
  const setCookies =
    typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : [response.headers.get("set-cookie") ?? ""];
  for (const value of setCookies) {
    const id = /JSESSIONID=([^;,\s]+)/i.exec(value)?.[1];
    if (id) return `JSESSIONID=${id}`;
  }
  throw new DgaSatError("DGASAT did not return a session cookie");
}

// ---------------------------------------------------------------------------
// Form
// ---------------------------------------------------------------------------

/** "2026-11-19" -> "19/11/2026" */
function toDgaDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}

function buildForm(station: string, from: string, to: string, tokens: string[] = []): URLSearchParams {
  const end = toDgaDate(to);
  const body = new URLSearchParams({
    estacion1: station,
    estacion2: "-1",
    estacion3: "-1",
    accion: "refresca",
    param: "1",
    tipo: "ANO",
    fechaFinGrafico: end,
    hora_fin: "0",
    tiporep: "S",
    period: "rango",
    fechaInicioTabla: toDgaDate(from),
    fechaFinTabla: end,
    UserID: "nobody",
    EsDL1: "0",
    EsDL2: "0",
    EsDL3: "0",
  });
  for (const token of tokens) body.append("parametros", token);
  return body;
}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

const ENTITIES: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&([a-z]+);/gi, (match, name) => ENTITIES[name.toLowerCase()] ?? match);
}

function cellText(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

function parseToken(raw: string): ParameterToken | null {
  const match = /^([\dKkx-]+)_(\d+)_(.+)$/.exec(raw);
  if (!match) return null;
  const label = decodeEntities(match[3]).trim();
  const unit = /\(([^)]*)\)\s*$/.exec(label)?.[1]?.trim() ?? null;
  const name = label.replace(/\s*\([^)]*\)\s*$/, "").trim();
  return { raw, id: Number(match[2]), name, unit };
}

/** Number or null. Sentinels (-99, -100) and blanks are null. */
export function parseDgaNumber(text: string): number | null {
  const value = text.trim();
  if (!/^-?\d+(?:[.,]\d+)?$/.test(value)) return null;
  const number = Number(value.replace(",", "."));
  if (!Number.isFinite(number) || number === -99 || number === -100) return null;
  return number;
}

/** Parses the rows of <table id="datos"> for the given parameter order. */
export function parseDailyTable(html: string, parameters: ParameterToken[]): DailyRow[] {
  const table = /<table[^>]*id=["']?datos["']?[^>]*>([\s\S]*?)<\/table>/i.exec(html)?.[1];
  if (!table) throw new DgaSatError("DGASAT response has no data table");

  const rows: DailyRow[] = [];
  for (const rowHtml of table.split(/<tr[\s>]/i).slice(1)) {
    const cells = [...rowHtml.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => cellText(m[1]));
    const date = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(cells[1] ?? "");
    if (!date) continue; // header or footer row
    const expected = 2 + parameters.length * 3;
    if (cells.length < expected) {
      throw new DgaSatError(`Row ${cells[1]} has ${cells.length} cells, expected ${expected}`);
    }
    const values = new Map<number, DailyValue>();
    parameters.forEach((parameter, index) => {
      const [min, max, mean] = cells.slice(2 + index * 3, 5 + index * 3).map(parseDgaNumber);
      const raw = cells.slice(2 + index * 3, 5 + index * 3).map((c) => c.trim());
      // A sentinel in any statistic invalidates the whole parameter for that day.
      const hasSentinel = raw.some((c) => /^-(99|100)(?:[.,]0+)?$/.test(c));
      values.set(
        parameter.id,
        hasSentinel ? { min: null, max: null, mean: null } : { min, max, mean },
      );
    });
    rows.push({ date: `${date[3]}-${date[2]}-${date[1]}`, values });
  }
  return rows;
}

/** Checks that the table header lists the parameters in the requested order. */
function assertHeaderOrder(html: string, parameters: ParameterToken[]): void {
  const table = /<table[^>]*id=["']?datos["']?[^>]*>([\s\S]*?)<\/table>/i.exec(html)?.[1] ?? "";
  const header = cellText([...table.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi)].map((m) => m[1]).join(" | "));
  let cursor = 0;
  for (const parameter of parameters) {
    const at = header.indexOf(parameter.name, cursor);
    if (at < 0) throw new DgaSatError(`Header does not list "${parameter.name}" in the expected order`);
    cursor = at + parameter.name.length;
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function openSession(): Promise<string> {
  const response = await request(SESSION_URL, { headers: baseHeaders(), redirect: "follow" });
  if (!response.ok) throw new DgaSatError(`Session request failed with HTTP ${response.status}`);
  const cookie = sessionCookie(response);
  await response.body?.cancel();
  return cookie;
}

export async function listParameters(
  cookie: string,
  station: string,
  from: string,
  to: string,
): Promise<ParameterToken[]> {
  const response = await request(`${BASE_URL}/dgasat_param_1.jsp`, {
    method: "POST",
    headers: baseHeaders(cookie, true),
    body: buildForm(station, from, to),
  });
  if (!response.ok) throw new DgaSatError(`Parameter list failed with HTTP ${response.status}`);
  const html = await readHtml(response);
  const tokens = [...html.matchAll(/name="parametros"\s+[^>]*value="([^"]+)"/gi)]
    .map((m) => parseToken(m[1]))
    .filter((t): t is ParameterToken => t !== null && t.raw.startsWith(`${station}_`));
  if (tokens.length === 0) throw new DgaSatError(`No parameters found for station ${station}`);
  return tokens;
}

export async function fetchDailyReport(
  cookie: string,
  station: string,
  parameters: ParameterToken[],
  from: string,
  to: string,
): Promise<DailyReport> {
  if (parameters.length === 0 || parameters.length > MAX_PARAMETERS_PER_REQUEST) {
    throw new DgaSatError(`Request between 1 and ${MAX_PARAMETERS_PER_REQUEST} parameters`);
  }
  const redirect = await request(`${BASE_URL}/dgasat_param_tablas.jsp`, {
    method: "POST",
    headers: baseHeaders(cookie, true),
    body: buildForm(station, from, to, parameters.map((p) => p.raw)),
    redirect: "manual",
  });
  const location = redirect.headers.get("location");
  await redirect.body?.cancel();
  if (redirect.status < 300 || redirect.status >= 400 || !location) {
    throw new DgaSatError(`Report request did not redirect (HTTP ${redirect.status})`);
  }
  const tableUrl = new URL(location, `${BASE_URL}/`);
  tableUrl.protocol = "https:";

  const response = await request(tableUrl.toString(), { headers: baseHeaders(cookie) });
  if (!response.ok) throw new DgaSatError(`Report table failed with HTTP ${response.status}`);
  const html = await readHtml(response);
  assertHeaderOrder(html, parameters);
  return { parameters, rows: parseDailyTable(html, parameters) };
}
