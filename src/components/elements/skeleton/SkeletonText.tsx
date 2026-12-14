import { Skeleton } from './skeleton';

/** テキストスケルトンプリセット。 */
export const SkeletonText = ({ lines = 3 }: { lines?: number }) => (
  <Skeleton variant="text" lines={lines} width={200} />
);
