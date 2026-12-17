/**
 * useMyMeasurements — historial clínico paginado (pestaña Historia).
 *
 * Envuelve `useInfiniteQuery` de TanStack alrededor de `getMyMeasurements()`
 * (GET /api/v1/me/measurements, contrato FROZEN): primera página al montar y
 * páginas siguientes con `loadMore()` (cursor opaco del backend, concatenación
 * sin duplicados por `id`). staleTime 5 min: el historial clínico cambia en
 * días, no en segundos.
 *
 * Error contract (R5.2, patrón de useScoresHistory): NUNCA toast en un query;
 * TanStack conserva el cache previo en un refetch fallido; sin cache el query
 * queda en isError y la UI muestra estados honestos (vacío/error + reintento).
 * NO hay mock fallback: el endpoint puede 404 sin perfil — el consumidor
 * degrada a estado honesto, nunca a una pared de error.
 *
 * Sesiones: ante `onSessionInvalid` se descartan las páginas cacheadas para
 * que datos de la sesión A nunca se muestren en la sesión B; el remount tras
 * login recarga con el token nuevo.
 *
 * verbatimModuleSyntax: type imports con `import type`.
 */

import { useEffect, useMemo } from "react";
import {
  useInfiniteQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import { getMyMeasurements } from "../services/measurements/my-measurements-service";
import type {
  CursorPagedResult,
  GetMyMeasurementsOptions,
  MeasurementItemDto,
} from "../services/measurements/types";
import { measurementsKeys } from "./queryKeys";
import { onSessionInvalid } from "../utils/authApi";
import { ApiError } from "../utils/apiClient";

export interface UseMyMeasurementsResult {
  /** Items acumulados de todas las páginas cargadas (sin duplicados). */
  items: MeasurementItemDto[];
  /** Carga inicial (sin páginas en cache). */
  isLoading: boolean;
  /** Cargando una página adicional (`loadMore` en vuelo). */
  isFetchingMore: boolean;
  /** Error de la primera página sin cache (null con datos o cargando). */
  error: ApiError | null;
  /** Quedan páginas por pedir (`nextCursor` del backend). */
  hasNextPage: boolean;
  /** Pide la siguiente página con el cursor opaco (no-op sin más páginas). */
  loadMore: () => Promise<unknown>;
  /** Relee desde la primera página (reintento de error). */
  reload: () => Promise<unknown>;
  /** Páginas ya cargadas. */
  pageCount: number;
  /** `observedAt` más antiguo de la última página (null sin datos). */
  oldestObservedAt: string | null;
}

export interface MeasurementsCoverage {
  /** Tope de páginas (protege de un historial enorme o sin orden). */
  maxPages: number;
  /** Días hacia atrás que hay que cubrir. */
  days: number;
  now: Date;
}

/**
 * ¿Hace falta otra página? Sí mientras queden páginas, no se pase el tope y
 * la última página no llegue aún a `days` atrás (el backend pagina de lo más
 * reciente a lo más antiguo: si la última ya es más vieja, no se pide de más).
 */
export function needsMoreMeasurementPages(
  state: { hasNextPage: boolean; pageCount: number; oldestObservedAt: string | null },
  { maxPages, days, now }: MeasurementsCoverage,
): boolean {
  if (!state.hasNextPage || state.pageCount >= maxPages) return false;
  if (!state.oldestObservedAt) return true;
  const oldest = Date.parse(state.oldestObservedAt);
  if (Number.isNaN(oldest)) return true;
  return oldest >= now.getTime() - days * 86_400_000;
}

export function useMyMeasurements(
  options: GetMyMeasurementsOptions = {},
): UseMyMeasurementsResult {
  const queryClient = useQueryClient();
  const pageSize = options.pageSize;
  const codesKey = options.codes?.join(",") ?? "";

  // Sesión invalidada → se descartan las páginas: la sesión B nunca ve
  // datos de la sesión A (el remount tras login recarga con el token nuevo).
  useEffect(
    () =>
      onSessionInvalid(() => {
        void queryClient.removeQueries({
          queryKey: measurementsKeys.myMeasurements,
        });
      }),
    [queryClient],
  );

  const query = useInfiniteQuery<
    CursorPagedResult<MeasurementItemDto>,
    ApiError,
    InfiniteData<CursorPagedResult<MeasurementItemDto>>,
    readonly unknown[],
    string | null
  >({
    queryKey: [...measurementsKeys.myMeasurements, pageSize ?? null, codesKey],
    queryFn: ({ pageParam }) =>
      getMyMeasurements({
        pageSize,
        cursor: pageParam ?? undefined,
        codes: options.codes,
      }),
    initialPageParam: null,
    getNextPageParam: (lastPage) =>
      lastPage.hasNextPage && lastPage.nextCursor
        ? lastPage.nextCursor
        : undefined,
    staleTime: 5 * 60 * 1000,
  });

  // Concatenación sin duplicados por `id`: si el historial cambia entre
  // páginas (nueva medición del anillo), la ventana keyset puede solapar.
  const items = useMemo(() => {
    const seen = new Set<string>();
    const out: MeasurementItemDto[] = [];
    for (const page of query.data?.pages ?? []) {
      // Una página sin `items` no tumba a quien la lee (Salud, Progreso).
      for (const item of page?.items ?? []) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          out.push(item);
        }
      }
    }
    return out;
  }, [query.data]);

  const lastPage = query.data?.pages.at(-1);
  const oldestObservedAt = useMemo(() => {
    let oldest: string | null = null;
    for (const item of lastPage?.items ?? []) {
      if (oldest === null || Date.parse(item.observedAt) < Date.parse(oldest)) oldest = item.observedAt;
    }
    return oldest;
  }, [lastPage]);

  return {
    items,
    pageCount: query.data?.pages.length ?? 0,
    oldestObservedAt,
    isLoading: query.isLoading,
    isFetchingMore: query.isFetchingNextPage,
    error: query.isError ? (query.error ?? null) : null,
    hasNextPage: query.hasNextPage ?? false,
    loadMore: () => query.fetchNextPage(),
    reload: () => query.refetch(),
  };
}

/**
 * Medidas que cubren `days` hacia atrás: sigue `nextCursor` sola hasta cubrir
 * el periodo o llegar a `maxPages` (Salud y Progreso; misma caché).
 */
export function useMeasurementsCovering(
  options: GetMyMeasurementsOptions,
  { maxPages = 10, days = 365 }: Partial<Omit<MeasurementsCoverage, "now">> = {},
): UseMyMeasurementsResult {
  const result = useMyMeasurements(options);
  const { hasNextPage, pageCount, oldestObservedAt, isFetchingMore, error, loadMore } = result;
  useEffect(() => {
    if (isFetchingMore || error) return;
    if (needsMoreMeasurementPages({ hasNextPage, pageCount, oldestObservedAt }, { maxPages, days, now: new Date() })) {
      void loadMore();
    }
    // loadMore cambia en cada render; el estado de arriba decide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasNextPage, pageCount, oldestObservedAt, isFetchingMore, error, maxPages, days]);
  return result;
}
