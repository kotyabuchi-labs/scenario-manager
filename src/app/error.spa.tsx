import { RouteError } from '@/components/blocks/RouteError';

type RootErrorProps = {
  retry: () => Promise<void>;
};

/** どの画面の error.spa.tsx も受けなかった失敗。外枠を読み込めないときもここに出る。 */
export default function RootError({ retry }: RootErrorProps) {
  return <RouteError message="画面を読み込めませんでした" onRetry={retry} />;
}
