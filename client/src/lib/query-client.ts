import { QueryClient } from "@tanstack/react-query";

/** Shared singleton React Query client so auth/API interceptors can clear stale caches. */
export const appQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 30 * 1000,
      retry: (failureCount, error) => {
        if (failureCount < 2 && error?.message === "Network Error") {
          return true;
        }
        return false;
      },
      retryDelay: 0,
    },
  },
});

export function clearAppQueryCache(): void {
  appQueryClient.clear();
}

