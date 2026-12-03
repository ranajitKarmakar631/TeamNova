export const personalKeys = {
  all: ["personal"] as const,
  overview: () => [...personalKeys.all, "overview"] as const,
};
