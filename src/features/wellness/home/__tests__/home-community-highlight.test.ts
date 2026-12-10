import { describe, expect, it } from "vitest";
import { parseHomeCommunityHighlight } from "../useHomeCommunityHighlight";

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
