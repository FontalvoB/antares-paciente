import { ApiError, apiFetch } from "../../../utils/apiClient";
import { notePilotPlanSubmission, recordPilotEvent, recordPilotSignupCompleted } from "../analytics/pilot-analytics";
import type { ObjectiveDraft } from "../domain";

const base = "/api/v1/wellness/journey";
export type JourneyStatus = "pending" | "running" | "ready" | "failed";

export interface JourneyPlan {
  status: JourneyStatus;
  result?: { version: string; title: string; items: string[] } | null;
}

export interface JourneyGeneration {
  submissionId: string;
  generationId: string;
  status: JourneyStatus;
  attempts: number;
  exercise: JourneyPlan;
  nutrition: JourneyPlan;
  inbox: {
    status: JourneyStatus;
    items: { id: string; title: string; body: string; createdAt: string }[];
  };
}

export interface PaidGeneration {
  job: JourneyGeneration;
  retry: () => void;
  retrying: boolean;
  retryError: boolean;
}

export async function latestJourneyGeneration(userId: string, signal: AbortSignal) {
  try {
    return await apiFetch<JourneyGeneration>(`${base}/latest`, { expectedUserId: userId, signal });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404 && error.code === "no_generation") return null;
    throw error;
  }
}

export async function submitJourneyGoal(userId: string, submissionId: string, draft: ObjectiveDraft) {
  notePilotPlanSubmission(userId, submissionId);
  const generation = await apiFetch<JourneyGeneration>(`${base}/submissions`, {
    expectedUserId: userId,
    body: { submissionId, draft },
  });
  // AWA-170: el objetivo cuenta cuando el servidor acepta el envío; los reintentos comparten el ID.
  recordPilotEvent({ name: "objetivo_elegido" }, `objetivo:${submissionId.toLowerCase()}`, userId);
  // El cuestionario pagado es el final del registro con sesión.
  recordPilotSignupCompleted(userId);
  return generation;
}

export function retryJourneyGeneration(userId: string, generation: JourneyGeneration) {
  return apiFetch<JourneyGeneration>(`${base}/generation/${generation.generationId}/retry`, {
    expectedUserId: userId,
    body: { expectedAttempts: generation.attempts },
  });
}
