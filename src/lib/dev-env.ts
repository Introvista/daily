/**
 * Detect if we're running on dev/staging environment
 * 
 * Uses multiple methods to determine if this is a dev environment:
 * 1. NEXT_PUBLIC_SITE_URL not pointing to production
 * 2. DEV_SITE_RESTRICTED environment variable (optional, for explicit control)
 */

const PRODUCTION_SITE_URL = "https://daily.introvista.ai";

/**
 * Check if current environment is dev/staging
 */
export function isDevSite(): boolean {
  // Check explicit env var first (if set)
  const devSiteRestricted = process.env.DEV_SITE_RESTRICTED;
  if (devSiteRestricted !== undefined) {
    return devSiteRestricted === "true" || devSiteRestricted === "1";
  }

  // Check if SITE_URL is different from production
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "";
  
  // Local development
  if (siteUrl.includes("localhost") || siteUrl.includes("127.0.0.1")) {
    return true;
  }

  // Non-production deployment
  if (siteUrl !== PRODUCTION_SITE_URL) {
    return true;
  }

  return false;
}

/**
 * Check if dev whitelist should be enforced
 */
export function shouldEnforceDevWhitelist(): boolean {
  return isDevSite() && !!process.env.DEV_ALLOWLIST_KEY?.trim();
}