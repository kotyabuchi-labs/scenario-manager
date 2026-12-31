import { Button } from '@/components/elements/button/button';

type CheckVideoListButtonProps = { onClick: () => void };

/** 登録や削除ができたか分からないとき、一覧を読み直して確かめるボタン。 */
export const CheckVideoListButton = ({
  onClick,
}: CheckVideoListButtonProps) => (
  <Button
    type="button"
    variant="outline"
    status="secondary"
    size="sm"
    onClick={onClick}
  >
    一覧を確かめる
  </Button>
);
