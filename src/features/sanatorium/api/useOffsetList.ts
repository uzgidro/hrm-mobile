import { useMemo } from 'react';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { offsetInfinite, type OffsetList } from './queries';

/** Rows loaded so far (no repeats) with what a picker needs: the next page, loading and failure. */
export function useOffsetList<T>(list: OffsetList<T>) {
  const q = useInfiniteQuery({ ...offsetInfinite(list), placeholderData: keepPreviousData });
  const { idOf } = list;
  const rows = useMemo(
    () => [...new Map((q.data?.pages.flat() ?? []).map((x) => [idOf(x), x] as const)).values()],
    // `idOf` is a new function on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q.data],
  );
  return {
    rows,
    data: q.data,
    isPending: q.isPending,
    isError: q.isError,
    hasMore: q.hasNextPage,
    loadingMore: q.isFetchingNextPage,
    refetch: q.refetch,
    onEndReached: () => {
      if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage();
    },
  };
}
