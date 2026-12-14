import { useCallback, useState } from "react";

export function usePagination(initialPage = 1, pageSize = 20) {
  const [page, setPage] = useState(initialPage);

  const resetPage = useCallback(() => setPage(1), []);
  const nextPage = useCallback(() => setPage((p) => p + 1), []);
  const prevPage = useCallback(() => setPage((p) => Math.max(1, p - 1)), []);

  return {
    page,
    pageSize,
    setPage,
    resetPage,
    nextPage,
    prevPage,
  };
}
