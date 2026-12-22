// Old import path. The screens that use it put loading and error straight on the page, with
// no padded parent, so these two bring their own side margin. New code imports from '@/ui'.
import type { ComponentProps } from 'react';
import { ErrorState as UiErrorState, LoadingView as UiLoadingView } from '@/ui/StateViews';

export { EmptyState } from '@/ui/StateViews';
export const LoadingView = (p: ComponentProps<typeof UiLoadingView>) => <UiLoadingView gutter {...p} />;
export const ErrorState = (p: ComponentProps<typeof UiErrorState>) => <UiErrorState gutter {...p} />;
