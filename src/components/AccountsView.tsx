import { useEffect, useState } from "react";
import type { Account } from "../types";
import { useDashboard } from "../lib/dashboard";
import { formatCurrency } from "../lib/format";
import AccountsTable from "./AccountsTable";
import AccountDrawer from "./AccountDrawer";

interface Props {
  /** When set, opens straight to this account (e.g. clicked from the overview). */
  initial?: Account | null;
}

export default function AccountsView({ initial }: Props) {
  const { accounts } = useDashboard();
  const [selected, setSelected] = useState<Account | null>(initial ?? null);

  // Open the drawer when an account is handed in from another view.
  useEffect(() => {
    if (initial) setSelected(initial);
  }, [initial]);

  const totalArr = accounts.reduce((sum, a) => sum + a.arr, 0);
  const atRisk = accounts.filter((a) => a.health === "at_risk").length;

  return (
    <section>
      <div className="section-head" style={{ marginBottom: 14 }}>
        <h2>Accounts</h2>
        <span className="muted">
          {accounts.length} accounts · {formatCurrency(totalArr)} ARR · {atRisk} at
          risk · click a row for detail
        </span>
      </div>

      <AccountsTable
        accounts={accounts}
        selectedId={selected?.id}
        onSelect={setSelected}
      />

      {selected && (
        <AccountDrawer account={selected} onClose={() => setSelected(null)} />
      )}
    </section>
  );
}
