export const journeyGenerationKey = (userId: string | null, lang: string) =>
  ["wellness-journey", userId, lang] as const;
