import type { Metadata } from "next";

import { LedgerScreen } from "./ledger-screen";

export const metadata: Metadata = {
  title: "記帳",
  description: "記錄每日收支的流水帳，並查看花費曲線與年度報表。",
};

export default function Page() {
  return <LedgerScreen />;
}
