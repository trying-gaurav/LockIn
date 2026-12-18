import { EdgeContext, jsonResponse } from "../../../shared/razorpayEdge";

const FALLBACK_SLUGS = [
  "jee-advanced-2024-paper-1.json",
  "jee-main-2025-jan-shift-1.json",
];

export async function onRequestGet(context: EdgeContext): Promise<Response> {
  try {
    if (context.env.ASSETS) {
      const manifestUrl = new URL("/papers/manifest.json", context.request.url);
      const res = await context.env.ASSETS.fetch(manifestUrl);
      if (res.ok) {
        const data = (await res.json()) as {
          papers?: Array<{ slug?: string }>;
        };
        const slugs = Array.isArray(data.papers)
          ? data.papers
              .map((p) => p.slug)
              .filter((s): s is string => typeof s === "string" && s.endsWith(".json"))
              .sort()
          : FALLBACK_SLUGS;
        return jsonResponse({ slugs });
      }
    }
  } catch {
    // Fallback to static bundled starter slugs
  }

  return jsonResponse({ slugs: FALLBACK_SLUGS });
}
