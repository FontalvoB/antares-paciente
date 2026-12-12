import { useQuery } from "@tanstack/react-query";
import { fetchMyAssignments } from "../../../utils/healthTestsApi";
import type { WellnessHomeData } from "../state/wellness-home-store";

/** La misma cohorte inicial visible en TestsPage. En caché solo quedan los dos recuentos. */
export function useAssessmentProgress(
  account: string | null,
  local: Pick<WellnessHomeData, "batteriesCompleted" | "batteriesTotal">,
  enabled = true,
) {
  const query = useQuery({
    queryKey: ["health-tests", "overview", account],
    enabled: Boolean(account) && enabled,
    retry: false,
    gcTime: 0,
    queryFn: async () => {
      const assignments = await fetchMyAssignments();
      const listed = assignments.filter(({ status }) =>
        status === "pending" || status === "in_progress" || status === "completed"
      );
      return {
        batteriesTotal: listed.length,
        batteriesCompleted: listed.filter(({ status }) => status === "completed").length,
      };
    },
  });
  return {
    counts: account ? query.data : local,
    loading: Boolean(account) && query.isLoading,
    error: Boolean(account) && query.isError && !query.data,
    retry: query.refetch,
  };
}
