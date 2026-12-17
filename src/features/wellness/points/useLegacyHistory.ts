import { useCallback, useEffect, useState } from "react";
import { motorPlanUserId } from "../calendar/motor-plan-api";
import { getLegacyRewardHistory, type LegacyRewardEntry } from "../protocol/protocol-rewards-api";
import { needsMoreLegacy } from "./points-model";

export type LegacyHistoryState =
  | { status: "loading" }
  | { status: "ready"; entries: LegacyRewardEntry[] }
  | { status: "failed" };

/**
 * Libro anterior (comidas, hidratación, programa previo) de los últimos 30
 * días. Pide más páginas solo mientras la última siga dentro del periodo.
 * `today` es la fecha local que da `protocol-rewards`; sin ella no se pide nada.
 */
export function useLegacyHistory(account: string | null, today: string | undefined) {
  const [loaded, setLoaded] = useState<{ key: string; state: LegacyHistoryState }>();
  const [epoch, setEpoch] = useState(0);
  const retry = useCallback(() => setEpoch((value) => value + 1), []);
  const key = account && today ? `${account}:${today}:${epoch}` : "";
  useEffect(() => {
    if (!account || !today) return;
    const controller = new AbortController();
    const run = async () => {
      const entries: LegacyRewardEntry[] = [];
      for (let page = 1; ; page += 1) {
        const batch = await getLegacyRewardHistory(account, page, controller.signal);
        const list = Array.isArray(batch) ? batch : [];
        entries.push(...list);
        if (!needsMoreLegacy(list, today, page)) return entries;
      }
    };
    run().then(
      (entries) => {
        if (!controller.signal.aborted && motorPlanUserId() === account) setLoaded({ key, state: { status: "ready", entries } });
      },
      () => {
        if (!controller.signal.aborted && motorPlanUserId() === account) setLoaded({ key, state: { status: "failed" } });
      },
    );
    return () => controller.abort();
  }, [account, today, key]);
  const state: LegacyHistoryState = loaded?.key === key ? loaded.state : { status: "loading" };
  return { state, retry };
}
