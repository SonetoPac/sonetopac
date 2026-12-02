'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { HttpClientError } from '@/lib/http/client';

export const queryKeys = {
  me: () => ['me'] as const,
  packages: {
    all: (scope: string) => ['packages', scope] as const,
    lists: (scope: string) => ['packages', scope, 'list'] as const,
    list: (scope: string, filters: Record<string, unknown>) =>
      ['packages', scope, 'list', filters] as const,
    detail: (scope: string, id: string) => ['packages', scope, 'detail', id] as const,
  },
  apartments: {
    all: (scope: string) => ['apartments', scope] as const,
    list: (scope: string, search?: string) => ['apartments', scope, 'list', search ?? ''] as const,
  },
  residents: {
    all: (scope: string) => ['residents', scope] as const,
    byApartment: (scope: string, apartmentId: string) =>
      ['residents', scope, 'apt', apartmentId] as const,
  },
  storageLocations: {
    all: (scope: string) => ['storage-locations', scope] as const,
  },
  notifications: {
    all: (scope: string) => ['notifications', scope] as const,
  },
  dashboard: {
    summary: (scope: string, range: string) => ['dashboard', scope, range] as const,
  },
};

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => {
          if (error instanceof HttpClientError) {
            if ([400, 401, 403, 404, 409, 422].includes(error.status)) {
              return false;
            }
          }
          return failureCount < 2;
        },
      },
      mutations: {
        retry: false,
      },
    },
  });
}

export function QueryProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => makeQueryClient());

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
