import { useEffect, useState } from 'react';
import { getRouter } from '@storybook/nextjs-vite/navigation.mock';

import { PermissionCheckError } from './PermissionCheckError';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/共通/Components/PermissionCheckError',
  component: PermissionCheckError,
  parameters: { nextjs: { appDirectory: true } },
} satisfies Meta<typeof PermissionCheckError>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

/** 再試行のたびにページを読み直した回数を、テストから見えるようにする。 */
const RefreshCounter = () => {
  const [count, setCount] = useState(0);

  useEffect(() => {
    getRouter().refresh.mockImplementation(() =>
      setCount((current) => current + 1),
    );
  }, []);

  return (
    <section aria-label="権限の確認" data-refresh-count={count}>
      <PermissionCheckError />
    </section>
  );
};

/** 再試行を押すと、ページを読み直す。 */
export const Retry: Story = {
  name: '再試行',
  render: () => <RefreshCounter />,
};
