import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { HomeCommunityHighlight } from "../../../../graphql/community";
import { HomeCommunitySection } from "../HomeCommunitySection";
import type { HomeCommunityEvent } from "../useHomeCommunityEvents";

vi.mock("../../../../i18n/I18nContext", () => ({
  useI18n: () => ({
    lang: "es",
    t: (key: string, vars?: Record<string, string>) =>
      key.replace(/\{(\w+)\}/g, (_, name: string) => vars?.[name] ?? `{${name}}`),
  }),
}));

const PHOTO = "https://cdn.example.test/community/posts/abc.jpg";
const POST: HomeCommunityHighlight = {
  id: "44444444-4444-4444-8444-444444444444",
  excerpt: "Así quedó la caminata del sábado.",
  authorName: "Equipo de bienestar",
  publishedAt: "2026-12-08T15:00:00Z",
  pinned: false,
  imageUrl: PHOTO,
};

const EVENTS: HomeCommunityEvent[] = [
  { id: "11111111-1111-4111-8111-111111111111", clubId: "22222222-2222-4222-8222-222222222222", clubName: "Club caminantes", title: "Caminata del sábado", startsAt: "2027-01-09T13:00:00Z" },
  { id: "33333333-3333-4333-8333-333333333333", clubId: "22222222-2222-4222-8222-222222222222", clubName: "Club cocina", title: "Taller de desayunos", startsAt: "2027-01-12T14:00:00Z" },
];

const POST_LABEL = "Ver publicación de Equipo de bienestar en Comunidad";

function renderSection(post: HomeCommunityHighlight | null, events: HomeCommunityEvent[] | null = EVENTS) {
  const handlers = { onOpenPost: vi.fn(), onOpenEvent: vi.fn(), onOpenCommunity: vi.fn() };
  const view = render(<HomeCommunitySection post={post} events={events} {...handlers} />);
  const section = within(document.getElementById("hm2-community-title")!.closest("section")!);
  return { ...view, section, ...handlers };
}

afterEach(cleanup);

describe("HomeCommunitySection", () => {
  it("without an eligible post keeps events and the Community entry, and renders no image", () => {
    const { section, onOpenCommunity, onOpenEvent } = renderSection(null);
    expect(section.queryByLabelText(POST_LABEL)).toBeNull();
    expect(document.querySelector(".hm2-community img")).toBeNull();
    expect(section.getByText("Caminata del sábado")).toBeTruthy();
    expect(section.getByText("Taller de desayunos")).toBeTruthy();
    fireEvent.click(section.getByText("Taller de desayunos").closest("ion-item")!);
    expect(onOpenEvent).toHaveBeenCalledWith(EVENTS[1]);
    fireEvent.click(section.getByText("Ir a Comunidad"));
    expect(onOpenCommunity).toHaveBeenCalledTimes(1);
  });

  it("with no post and no events still offers the Community entry", () => {
    const { section } = renderSection(null, []);
    expect(section.queryByText("Próximos eventos de clubes")).toBeNull();
    expect(section.getByText("Ir a Comunidad")).toBeTruthy();
  });

  it("shows a feed-style post (author, date, caption, then the real photo); one tap opens the exact post", () => {
    const { section, onOpenPost } = renderSection(POST);
    const card = section.getByRole("button", { name: POST_LABEL });
    const img = card.querySelector("img")!;
    expect(img.getAttribute("src")).toBe(PHOTO);
    expect(img.getAttribute("alt")).toBe("");
    expect(within(card).getByText("Equipo de bienestar")).toBeTruthy();
    expect(within(card).getByText("08/12/2026")).toBeTruthy();
    expect(within(card).getByText(POST.excerpt)).toBeTruthy();
    expect(within(card).queryByText("Fijado")).toBeNull();
    expect(within(card).getByText("EB").getAttribute("aria-hidden")).toBe("true");
    expect(within(card).getByText("Ver publicación")).toBeTruthy();
    // Orden de feed: cabecera de autor, pie de foto y después la foto.
    const parts = [...card.children].map((el) => el.className);
    expect(parts).toEqual(["hm2-community-post-head", "hm2-community-excerpt", "hm2-community-media", "hm2-community-read"]);
    // Sin conteos ni acciones inventadas.
    expect(card.textContent).not.toMatch(/\d+\s*(me gusta|comentarios|likes|comments)/i);
    // Un único control para la publicación: nada interactivo anidado.
    expect(card.querySelector("button, a, ion-button, ion-item")).toBeNull();
    fireEvent.load(img);
    expect(card.querySelector(".hm2-community-media")?.getAttribute("data-loaded")).toBe("true");
    fireEvent.click(card);
    expect(onOpenPost).toHaveBeenCalledTimes(1);
    expect(onOpenPost).toHaveBeenCalledWith(POST.id);
  });

  it("marks a pinned post with a subtle badge in the author header", () => {
    const { section } = renderSection({ ...POST, pinned: true });
    const card = section.getByRole("button", { name: POST_LABEL });
    const badge = within(card).getByText("Fijado").closest("ion-chip")!;
    expect(badge.closest(".hm2-community-post-head")).toBeTruthy();
    expect(within(card).getAllByText("Fijado")).toHaveLength(1);
  });

  it("hides the whole photo post when the real photo fails to load, keeping events and the entry", () => {
    const { section, rerender, onOpenPost, onOpenEvent, onOpenCommunity } = renderSection({ ...POST, pinned: true });
    const card = section.getByRole("button", { name: POST_LABEL });
    fireEvent.error(card.querySelector("img")!);
    expect(section.queryByLabelText(POST_LABEL)).toBeNull();
    expect(document.querySelector(".hm2-community img")).toBeNull();
    expect(section.queryByText(POST.excerpt)).toBeNull();
    expect(section.queryByText("Fijado")).toBeNull();
    expect(section.getByText("Caminata del sábado")).toBeTruthy();
    fireEvent.click(section.getByText("Ir a Comunidad"));
    expect(onOpenCommunity).toHaveBeenCalledTimes(1);
    expect(onOpenPost).not.toHaveBeenCalled();

    // Otra publicación con otra foto vuelve a intentarlo.
    const next = { ...POST, id: "55555555-5555-4555-8555-555555555555", imageUrl: `${PHOTO}?v=2` };
    rerender(<HomeCommunitySection post={next} events={EVENTS} onOpenPost={onOpenPost} onOpenEvent={onOpenEvent} onOpenCommunity={onOpenCommunity} />);
    expect(document.querySelector(".hm2-community img")?.getAttribute("src")).toBe(`${PHOTO}?v=2`);
  });

  it("never renders a post card or a broken image for an empty photo URL", () => {
    const { section } = renderSection({ ...POST, imageUrl: "  " });
    expect(section.queryByLabelText(POST_LABEL)).toBeNull();
    expect(document.querySelector(".hm2-community img")).toBeNull();
    expect(section.getByText("Caminata del sábado")).toBeTruthy();
    expect(section.getByText("Ir a Comunidad")).toBeTruthy();
  });

  it("keeps the events and photo post in separate sibling cards under one Community heading", () => {
    const { section } = renderSection(POST);
    const events = section.getByRole("region", { name: "Próximos eventos de clubes" });
    const card = section.getByRole("button", { name: POST_LABEL });
    const community = section.getByRole("heading", { name: "Comunidad" }).closest("section");
    expect(section.getAllByRole("heading", { name: "Comunidad" })).toHaveLength(1);
    expect(events.parentElement).toBe(community);
    expect(card.parentElement).toBe(community);
    expect(events.nextElementSibling).toBe(card);
  });

  it("does not render an empty events card when only the photo post is available", () => {
    const { section } = renderSection(POST, []);
    expect(section.queryByRole("region", { name: "Próximos eventos de clubes" })).toBeNull();
    expect(section.getByRole("button", { name: POST_LABEL })).toBeTruthy();
    expect(section.getByText("Ir a Comunidad")).toBeTruthy();
  });

  it("keeps pinned state, author, date and excerpt in the card's accessible description", () => {
    const { section } = renderSection({ ...POST, pinned: true });
    const card = section.getByRole("button", { name: POST_LABEL });
    const described = card.getAttribute("aria-describedby")!.split(" ")
      .map((id) => document.getElementById(id)?.textContent ?? "").join(" | ");
    expect(described).toBe(`Fijado | Equipo de bienestar · 08/12/2026 | ${POST.excerpt}`);
  });
});
