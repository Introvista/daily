"use client";

/**
 * Google OAuth helpers for Supabase authentication
 * Used primarily for dev site whitelisted access
 */

import { getSupabaseBrowser } from "@/lib/supabase-browser";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Sign in with Google OAuth
 */
export async function signInWithGoogle(redirectTo?: string): Promise<void> {
  const supabase = getSupabaseBrowser();
  if (!supabase) {
    throw new Error("Supabase client not available");
  }

  // Construct the redirect URL
  let redirectUrl = window.location.origin + "/auth/callback";
  if (redirectTo) {
    const url = new URL(redirectUrl);
    redirectUrl += `?next=${encodeURIComponent(url.pathname + url.search)}`;
  }

  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: redirectUrl,
      queryParams: {
        access_type: "offline",
        prompt: "consent",
      },
    },
  });

  if (error) {
    console.error("Google sign-in error:", error);
    throw error;
  }
}

/**
 * Extract user profile from Supabase session for Google user
 */
export function googleProfileFromSession(supabase: SupabaseClient): {
  name: string | null;
  picture: string | null;
  email: string | null;
} | null {
  const session = supabase.auth.session();
  if (!session?.user) return null;

  const provider = session.user.app_metadata?.provider;
  if (provider !== "google") return null;

  // For Google, the identity data comes from the user metadata
  const identity = session.user.identities?.find((i: { provider: string }) => i.provider === "google");
  if (!identity) return null;

  return {
    name: session.user.user_metadata?.name || session.user.user_metadata?.full_name || null,
    picture: session.user.user_metadata?.picture || session.user.user_metadata?.avatar_url || null,
    email: session.user.email || null,
  };
}

/**
 * Get current Google user profile if authenticated with Google
 */
export async function getCurrentGoogleProfile(): Promise<{
  name: string | null;
  picture: string | null;
  email: string | null;
} | null> {
  const supabase = getSupabaseBrowser();
  if (!supabase) return null;

  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return null;

  const provider = session.user.app_metadata?.provider;
  if (provider !== "google") return null;

  return {
    name: session.user.user_metadata?.name || session.user.user_metadata?.full_name || null,
    picture: session.user.user_metadata?.picture || session.user.user_metadata?.avatar_url || null,
    email: session.user.email || null,
  };
}