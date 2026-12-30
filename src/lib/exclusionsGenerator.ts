import type { AnalysisResult, ExclusionItem } from "../types/brief.ts";

/**
 * Generates domain-aware, explicit "Not Included in This Quote" exclusions
 * strictly targeting common unstated scope traps relevant to the brief.
 */
export function generateExplicitExclusions(
  rawText: string,
  analysis: AnalysisResult
): ExclusionItem[] {
  const combined = [
    rawText,
    analysis.brief.projectGoal,
    ...analysis.requirements.map((r) => `${r.title} ${r.detail}`),
  ]
    .join(" ")
    .toLowerCase();

  const items: Array<Omit<ExclusionItem, "id">> = [];
  const add = (text: string, reason: string, included = true) => {
    if (!items.some((i) => i.text.toLowerCase() === text.toLowerCase())) {
      items.push({ text, reason, included });
    }
  };

  const isWebsite = /\b(website|landing page|web app|site|pages)\b/i.test(combined);
  const isShopify = /\b(shopify|e-?commerce|store|checkout|product page)\b/i.test(
    combined
  );
  const isMobileApp = /\b(android|ios|mobile app|play store|app store)\b/i.test(
    combined
  );
  const isTracking = /\b(track|gps|real[- ]time|map|driver)\b/i.test(combined);

  // Universal scope-protection exclusions
  add(
    "Final copywriting, brand logo design, and custom photography unless separately quoted",
    "Content ownership is rarely included by default and is the #1 source of launch delays."
  );
  add(
    "Design or development revisions beyond 2 consolidated feedback rounds per milestone",
    "Prevents open-ended revision loops on subjective requests."
  );
  add(
    "Third-party software subscriptions, paid plugins, premium fonts, and API usage fees",
    "Ongoing vendor costs must be billed directly to the client's account."
  );
  add(
    "Ongoing post-launch maintenance, feature additions, or support beyond a 14-day bug-fix window",
    "Separates project delivery from ongoing retainer work."
  );

  if (isWebsite || isShopify) {
    add(
      "Additional pages, custom templates, or multi-language translations outside the confirmed list",
      "Page count drives design, responsive layout, and QA time directly."
    );
    add(
      "Domain registration, web hosting fees, and ongoing SEO / ad campaign management",
      "Prevents confusion between building a site and operating marketing."
    );
  }

  if (isShopify) {
    add(
      "Shopify Plus checkout extensions or custom payment gateway integrations",
      "Standard Shopify plans restrict checkout code modifications."
    );
    add(
      "Bulk product data entry, SKU migration, or product photography retouching beyond agreed count",
      "Manual catalog entry can quickly exceed build effort."
    );
    add(
      "WhatsApp Business API automation, Meta approval fees, or chatbot workflows",
      "Distinguishes a simple click-to-chat button from full API automation."
    );
  }

  if (isMobileApp) {
    add(
      "iOS App Store version or separate web admin/dispatch dashboard unless explicitly added",
      "Each extra platform or admin portal effectively doubles build scope."
    );
    add(
      "Google Play / Apple Developer account fees, legal privacy policies, and store review delays",
      "Store fees and external review timelines are controlled by the client/platforms."
    );
  }

  if (isTracking) {
    add(
      "GPS mapping API billing (e.g., Google Maps Platform) and backend/server hosting costs",
      "Live location tracking incurs usage-based map and realtime infrastructure costs."
    );
  }

  add(
    "Legacy browser support (Internet Explorer) or untested devices outside modern desktop/mobile releases",
    "Keeps QA testing bounded to a realistic device matrix."
  );

  return items.map((item, idx) => ({
    id: `exc-${idx + 1}`,
    ...item,
  }));
}
