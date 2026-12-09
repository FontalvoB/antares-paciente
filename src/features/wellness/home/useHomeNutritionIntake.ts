import { useQuery } from "@tanstack/react-query";
import { programKeys } from "../../../hooks/queryKeys";
import { readProgramSnapshot } from "../../../services/program/program-service";
import type { NutritionIntakeLogDto, ProgramSnapshotDto } from "../../../services/program/types";

export interface HomeNutritionIntake {
  account: string;
  date: string;
  kcal: number | null;
  waterMl: number | null;
}

function sumIntake(logs: NutritionIntakeLogDto[], field: "calories" | "waterMl") {
  let total = 0;
  for (const log of logs) {
    if ((log.mealCode === "agua") !== (field === "waterMl")) continue;
    const value = log[field];
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
    total += value;
  }
  return total;
}

/** An explicit empty list confirms zero entries. Older servers may omit the field. */
export function homeNutritionIntake(
  snapshot: Pick<ProgramSnapshotDto, "todayTasks" | "todayLocalDate">, account: string, date: string,
): HomeNutritionIntake | null {
  if (snapshot.todayLocalDate !== date) return null;
  const logs = snapshot.todayTasks.find(task => task.taskCode === "nut")?.content?.nutritionIntakeLogs;
  if (!Array.isArray(logs)) return null;
  const today = logs.filter(log => log.localDate === date);
  if (logs.length && !today.length) return null;
  const kcal = sumIntake(today, "calories");
  return { account, date, kcal: kcal === null ? null : Math.round(kcal), waterMl: sumIntake(today, "waterMl") };
}

export function useHomeNutritionIntake(account: string | null, date: string | null) {
  const query = useQuery({
    queryKey: [...programKeys.snapshot, "home-intake", account, date],
    enabled: !!account && !!date,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      if (!account || !date) return null;
      const snapshot = await readProgramSnapshot({ expectedUserId: account, signal });
      return homeNutritionIntake(snapshot, account, date);
    },
  });
  return query.isSuccess ? query.data : null;
}
