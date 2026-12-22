// Blocks drawn from the shared day of the branch (one pair of requests between them). A failure
// is shown once for all of them by HomeBlocks.
import React from 'react';
import { TodayStatusCard } from './TodayStatusCard';
import { TodayTiles } from './TodayTiles';
import { LiveFeedCard } from './LiveFeedCard';
import { useBoardDay } from './useBoardDay';

type Branch = { branchId: number | undefined };

export function TilesBlock({ branchId, columns }: Branch & { columns: 2 | 4 }) {
  return <TodayTiles counts={useBoardDay(branchId).counts} columns={columns} />;
}
export function LiveBlock({ branchId }: Branch) {
  const day = useBoardDay(branchId);
  return <LiveFeedCard board={day.hydrated} loading={day.isPending} />;
}
export function StatusBlock({ branchId }: Branch) {
  return <TodayStatusCard counts={useBoardDay(branchId).counts} />;
}
