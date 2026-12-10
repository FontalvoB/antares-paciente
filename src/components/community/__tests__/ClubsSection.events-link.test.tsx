/** AWA-219: Inicio abre directamente los Eventos del club de una actividad próxima. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import type { Club, ClubEvent } from "../../../graphql/clubs";
import { ClubsSection } from "../ClubsSection";

const api = vi.hoisted(() => ({
  fetchClubs: vi.fn(),
  fetchMyClubs: vi.fn(),
  fetchClub: vi.fn(),
  fetchClubFeed: vi.fn(),
  fetchClubEvents: vi.fn(),
  fetchClubLiveSessions: vi.fn(),
}));

vi.mock("../../../services/clubs-api", () => ({
  ...api,
  joinClubDirect: vi.fn(),
  joinWithInvitation: vi.fn(),
  requestMembership: vi.fn(),
  leaveClub: vi.fn(),
  confirmAttendance: vi.fn(),
  joinWaitlist: vi.fn(),
  checkIn: vi.fn(),
  sendLiveChatMessage: vi.fn(),
  toggleClubPostLike: vi.fn(),
  addClubComment: vi.fn(),
  voteClubPoll: vi.fn(),
}));
vi.mock("../../../services/nutrition/my-nutrition-plan-service", () => ({
  getMyNutritionPlan: vi.fn().mockResolvedValue(null),
}));
vi.mock("urql", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSubscription: () => [{ data: undefined }],
}));
vi.mock("../../../i18n/I18nContext", () => {
  const t = (key: string, params?: Record<string, string>) =>
    Object.entries(params ?? {}).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), key);
  return { useT: () => t, useI18n: () => ({ t, lang: "es" }) };
});

const CLUB_ID = "22222222-2222-4222-8222-222222222222";
const club: Club = {
  id: CLUB_ID, slug: "club-qa", name: "Club QA", description: "Caminatas", rules: [], objectives: [],
  category: "Actividad física", tags: [], coverUrl: null, logoUrl: null, visibility: "PUBLICO",
  maxMembers: null, status: "ACTIVO", memberCount: 4, myMembership: "MIEMBRO", createdAt: "2026-01-01T00:00:00Z",
};
const event: ClubEvent = {
  id: "11111111-1111-4111-8111-111111111111", clubId: CLUB_ID, title: "Caminata del sábado",
  description: "Parque central", type: "PRESENCIAL", startsAt: "2027-01-09T14:00:00Z", endsAt: "2027-01-09T15:00:00Z",
  location: "Parque", meetingUrl: null, maxAttendees: null, confirmedCount: 2, waitlistCount: 0,
  myAttendance: null, status: "ABIERTO",
};

beforeEach(() => {
  api.fetchClubs.mockResolvedValue([club]);
  api.fetchMyClubs.mockResolvedValue([club]);
  api.fetchClub.mockResolvedValue(club);
  api.fetchClubFeed.mockResolvedValue([]);
  api.fetchClubEvents.mockResolvedValue([event]);
  api.fetchClubLiveSessions.mockResolvedValue([]);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ClubsSection — enlace a Eventos desde Inicio", () => {
  it("abre el club pedido directamente en Eventos y avisa al terminar", async () => {
    const done = vi.fn();
    render(<ClubsSection me={null} onToast={vi.fn()} openEventsFor={CLUB_ID} onOpenEventsDone={done} />);
    await waitFor(() => expect(done).toHaveBeenCalledOnce());
    expect(api.fetchClub).toHaveBeenCalledWith(CLUB_ID);
    expect(await screen.findByText("Caminata del sábado")).toBeTruthy();
  });

  it("si el club ya no se puede ver vuelve a la lista con un aviso honesto", async () => {
    api.fetchClub.mockRejectedValueOnce(new Error("forbidden"));
    const done = vi.fn();
    const toast = vi.fn();
    render(<ClubsSection me={null} onToast={toast} openEventsFor={CLUB_ID} onOpenEventsDone={done} />);
    await waitFor(() => expect(done).toHaveBeenCalledOnce());
    expect(toast).toHaveBeenCalledWith("No pudimos abrir los eventos de ese club.", "warn");
    expect(screen.queryByText("Caminata del sábado")).toBeNull();
  });

  it("sin pista no abre ningún club", async () => {
    render(<ClubsSection me={null} onToast={vi.fn()} />);
    await waitFor(() => expect(api.fetchClubs).toHaveBeenCalled());
    expect(api.fetchClub).not.toHaveBeenCalled();
  });
});
