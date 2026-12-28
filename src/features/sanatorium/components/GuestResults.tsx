// Guests found for the text in a search box above. The registrar sees the recent ones before typing;
// the other roles type two characters (the server refuses them a bare list).
import React, { useEffect, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { Button, Text } from '@/ui';
import { guestsInfinite } from '../api/queries';
import type { GuestLite } from '../types';
import { useSanAccess } from './common';

/** Pages fetched unasked while the filter leaves nothing to show. */
const AUTO_PAGES = 5;

export function GuestResults({ term, step = 6, filter, emptyText, emptyTestID = 'guest-none', children }: {
  term: string;
  /** Rows shown at once. */
  step?: number;
  filter?: (g: GuestLite) => boolean;
  emptyText?: string;
  emptyTestID?: string;
  children: (g: GuestLite) => React.ReactNode;
}) {
  const { t } = useTranslation();
  const registrar = useSanAccess('registrar');
  const text = useDebouncedValue(term).trim();
  const enough = text.length >= 2 || (registrar && text.length === 0);
  const q = useInfiniteQuery(guestsInfinite(text, enough));
  const [more, setMore] = useState({ text, limit: step });
  const limit = more.text === text ? more.limit : step;
  const all = q.data?.pages.flatMap((p) => p.items) ?? [];
  const rows = filter ? all.filter(filter) : all;
  const { hasNextPage, isFetching, isError, fetchNextPage } = q;
  const seek = enough && rows.length === 0 && !!hasNextPage && !isError && (q.data?.pages.length ?? 0) < AUTO_PAGES;
  useEffect(() => {
    if (seek && !isFetching) void fetchNextPage();
  }, [seek, isFetching, fetchNextPage]);

  if (!enough) return <Text variant="caption" tone="muted" testID="guest-hint">{t('sanatorium.guestSearchHint')}</Text>;
  if (q.isPending || (seek && rows.length === 0)) return <Text variant="caption" tone="muted" testID="guest-loading">{t('sanatorium.loading')}</Text>;
  if (isError && !q.data) {
    return (
      <>
        <Text variant="caption" tone="danger" testID="guest-failed">{t('errors.generic')}</Text>
        <Button label={t('common.retry')} variant="soft" size="sm" onPress={() => void q.refetch()} />
      </>
    );
  }
  return (
    <>
      {rows.slice(0, limit).map(children)}
      {rows.length === 0 && !hasNextPage && <Text variant="caption" tone="muted" testID={emptyTestID}>{emptyText ?? t('sanatorium.noGuests')}</Text>}
      {(rows.length > limit || hasNextPage) && (
        <Button
          testID="guest-more"
          label={t('sanatorium.showMore')}
          variant="link"
          size="sm"
          loading={q.isFetchingNextPage}
          onPress={() => {
            setMore({ text, limit: limit + step });
            if (rows.length < limit + step && hasNextPage) void fetchNextPage();
          }}
        />
      )}
    </>
  );
}
