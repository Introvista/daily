import { cache } from "react";
import { shouldEnforceDevWhitelist } from "@/lib/dev-env";

// Export shouldEnforceDevWhitelist for use in other server modules
export { shouldEnforceDevWhitelist } from "@/lib/dev-env";

// Cache whitelist checks for up to 10 minutes
const WHITELIST_CACHE_TTL = 10 * 60 * 1000; // 10 minutes in ms
type CacheEntry = { allowed: boolean; timestamp: number };
const whitelistCache = new Map<string, CacheEntry>();

/**
 * Check if email is allowed via SYNTRA API
 */
async function checkSyntraAllowlist(email: string): Promise<boolean> {
  const key = process.env.DEV_ALLOWLIST_KEY?.trim();
  
  if (!key) {
    console.error("DEV_ALLOWLIST_KEY not configured");
    return false;
  }

  try {
    const response = await fetch("https://syntra.introvista.ai/api/dev-allowlist/check", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-syntra-allowlist-key": key,
      },
      body: JSON.stringify({ email }),
      // Signal to allow timeout control
      signal: AbortSignal.timeout(5000), // 5 second timeout
    });

    if (!response.ok) {
      console.error(`SYNTRA API error: ${response.status} ${response.statusText}`);
      return false;
    }

    const data = await response.json();
    return data.allowed === true;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      console.error("SYNTRA API request timeout");
    } else {
      console.error("SYNTRA API request failed:", error);
    }
    return false;
  }
}

/**
 * Check if user email is in the dev whitelist
 * Caches results for up to 10 minutes
 */
export const checkDevWhitelist = cache(async (email: string | null): Promise<boolean> => {
  // Skip check if not enforcing whitelist
  if (!shouldEnforceDevWhitelist()) {
    return true; // Allow all if not enforcing
  }

  // Skip check if no email provided
  if (!email) {
    return false;
  }

  // Return cached result if still valid
  const cached = whitelistCache.get(email);
  if (cached && Date.now() - cached.timestamp < WHITELIST_CACHE_TTL) {
    return cached.allowed;
  }

  // Check against SYNTRA API
  const allowed = await checkSyntraAllowlist(email);
  
  // Cache the result
  whitelistCache.set(email, {
    allowed,
    timestamp: Date.now(),
  });

  return allowed;
});

/**
 * Clear expired cache entries (optional, for cleanup)
 */
export function cleanupWhitelistCache(): void {
  const now = Date.now();
  for (const [email, entry] of whitelistCache.entries()) {
    if (now - entry.timestamp > WHITELIST_CACHE_TTL) {
      whitelistCache.delete(email);
    }
  }
}