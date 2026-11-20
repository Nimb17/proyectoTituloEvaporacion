// Helpers shared by the scheduled Edge Functions.

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** Constant-time check of the x-ingest-secret header against INGEST_SECRET. */
export function authorized(request: Request): boolean {
  const expected = Deno.env.get("INGEST_SECRET");
  const received = request.headers.get("x-ingest-secret");
  if (!expected || !received || expected.length !== received.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ received.charCodeAt(i);
  return diff === 0;
}
