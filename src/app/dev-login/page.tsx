import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { isDevSite } from "@/lib/dev-gate";
import { DevLogin } from "./dev-login";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "測試站登入", robots: { index: false, follow: false } };

/** DEV 站的登入頁；正式站是 404 */
export default function DevLoginPage() {
  if (!isDevSite()) notFound();
  return <DevLogin />;
}
