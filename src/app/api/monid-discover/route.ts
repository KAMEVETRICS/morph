import { monidDiscover } from "@/lib/monid";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: { query?: string; freeOnly?: boolean };
  try {
    body = (await request.json()) as { query?: string; freeOnly?: boolean };
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const query = typeof body.query === "string" ? body.query.trim() : "";
  if (query.length < 2) {
    return Response.json({ error: "Enter at least 2 characters to search Monid." }, { status: 400 });
  }

  try {
    const items = await monidDiscover(query, {
      limit: 6,
      tags: body.freeOnly ? ["free"] : undefined,
      signal: request.signal,
    });

    return Response.json({
      query,
      results: items.map((r) => ({
        provider: r.provider,
        endpoint: r.endpoint,
        description: r.description?.slice(0, 140) ?? "",
        priceUsd: r.price?.amount?.value ?? 0,
        tags: r.tags ?? [],
        health: r.metrics?.status ?? "unknown",
        freeAlternative: r.alternatives?.find((a) => a.tags?.includes("free"))?.endpoint ?? null,
      })),
    });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 502 },
    );
  }
}
