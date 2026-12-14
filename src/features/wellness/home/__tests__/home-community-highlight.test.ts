import { describe, expect, it } from "vitest";
import { parseHomeCommunityHighlight, parseHomeCommunityImagePost, pickHomeCommunityPost } from "../useHomeCommunityHighlight";

const post = {
  id: "30303030-3030-4030-8030-303030303030",
  excerpt: "Comparte tu plato favorito.",
  authorName: "Equipo de bienestar",
  publishedAt: "2026-12-09T13:00:00Z",
  pinned: true,
};

describe("Inicio · imagen de Comunidad", () => {
  it("reuses the signed media route without rewriting the signature", () => {
    const imageUrl = "/storage/community/posts/example.webp?sig=abc%2Bdef&exp=123";
    expect(parseHomeCommunityHighlight({ ...post, imageUrl })?.imageUrl)
      .toBe("/api/v1/community/storage/community/posts/example.webp?sig=abc%2Bdef&exp=123");
  });

  it("preserves an HTTPS media URL and omits highlights without a supported image", () => {
    const imageUrl = "https://cdn.example.invalid/cover.jpg?signature=fake";
    expect(parseHomeCommunityHighlight({ ...post, imageUrl })).toEqual({ ...post, imageUrl });
    expect(parseHomeCommunityHighlight(post)).toBeNull();
    expect(parseHomeCommunityHighlight({ ...post, imageUrl: "//other.example.invalid/image" })).toBeNull();
    expect(parseHomeCommunityHighlight({ ...post, imageUrl: "data:image/svg+xml,invalid" })).toBeNull();
  });
});

describe("Inicio · publicación de Comunidad al azar", () => {
  const feedPost = (id: string, overrides: Record<string, unknown> = {}) => ({
    id, body: "Mi desayuno de hoy", pinned: false, mediaType: "IMAGE",
    imageUrl: "https://cdn.example.invalid/" + id + ".jpg", createdAt: "2026-12-12T13:00:00Z",
    profile: { displayName: "Laura" }, ...overrides,
  });
  const ids = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333"];

  it("toma solo publicaciones con foto; el pie de foto es opcional", () => {
    expect(parseHomeCommunityImagePost(feedPost(ids[0]))).toMatchObject({
      id: ids[0], excerpt: "Mi desayuno de hoy", authorName: "Laura", publishedAt: "2026-12-12T13:00:00Z",
    });
    expect(parseHomeCommunityImagePost(feedPost(ids[0], { body: null }))?.excerpt).toBe("");
    expect(parseHomeCommunityImagePost(feedPost(ids[0], { mediaType: "VIDEO" }))).toBeNull();
    expect(parseHomeCommunityImagePost(feedPost(ids[0], { mediaType: null, imageUrl: null }))).toBeNull();
    expect(parseHomeCommunityImagePost(feedPost(ids[0], { imageUrl: "" }))).toBeNull();
    expect(parseHomeCommunityImagePost(feedPost(ids[0], { profile: null }))).toBeNull();
  });

  it("elige al azar y no repite la última que se mostró", () => {
    const posts = ids.map((id) => parseHomeCommunityImagePost(feedPost(id))!);
    expect(pickHomeCommunityPost(posts, null, () => 0)?.id).toBe(ids[0]);
    expect(pickHomeCommunityPost(posts, null, () => 0.99)?.id).toBe(ids[2]);
    for (const r of [0, 0.5, 0.99]) expect(pickHomeCommunityPost(posts, ids[1], () => r)?.id).not.toBe(ids[1]);
    expect(pickHomeCommunityPost([posts[0]], ids[0], () => 0.5)?.id).toBe(ids[0]);
    expect(pickHomeCommunityPost([], null)).toBeNull();
  });
});
