import { useCallback, useMemo, useState } from "react";

export interface ClientPaginationResult<T> {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  pageItems: T[];
  onPage: (nextPage: number) => void;
  onPageSize: (nextSize: number) => void;
}

/**
 * Computes pure page metrics and slices `items` without mutating state.
 */
export function paginateItems<T>(
  items: readonly T[],
  page: number,
  pageSize: number,
): { page: number; pageSize: number; total: number; totalPages: number; pageItems: T[] } {
  const safeSize = Math.max(1, pageSize);
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / safeSize));
  const safePage = Math.max(1, Math.min(page, totalPages));
  const pageItems = items.slice((safePage - 1) * safeSize, safePage * safeSize);
  return { page: safePage, pageSize: safeSize, total, totalPages, pageItems };
}

/**
 * Slices a client-side array across pages and clamps `page` whenever the
 * backing list shrinks (for example after filtering or revoking a session).
 */
export function useClientPagination<T>(
  items: readonly T[],
  initialPageSize = 10,
): ClientPaginationResult<T> {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const {
    page: safePage,
    pageSize: safeSize,
    total,
    totalPages,
    pageItems,
  } = useMemo(() => paginateItems(items, page, pageSize), [items, page, pageSize]);

  const onPage = useCallback(
    (nextPage: number) => {
      setPage(Math.max(1, Math.min(totalPages, nextPage)));
    },
    [totalPages],
  );

  const onPageSize = useCallback((nextSize: number) => {
    setPageSize(Math.max(1, nextSize));
    setPage(1);
  }, []);

  return {
    page: safePage,
    pageSize: safeSize,
    total,
    totalPages,
    pageItems,
    onPage,
    onPageSize,
  };
}
