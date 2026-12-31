import { useEffect } from 'react';
import { useSetAtom } from 'jotai';
import { fn } from 'storybook/test';

import { SystemMessage } from './SystemMessage';

import { Button } from '@/components/elements/button/button';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { type MessageLevel, systemMessagesAtom } from '@/store/systemMessage';
import { css } from '@/styled-system/css';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/SystemMessage',
  component: SystemMessage,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <JotaiProvider>
        <Story />
      </JotaiProvider>
    ),
  ],
  parameters: {
    layout: 'padded',
  },
} satisfies Meta<typeof SystemMessage>;

export default meta;

type Story = StoryObj<typeof meta>;

/**
 * 初期状態（メッセージなし）
 */
export const Default: Story = { name: '既定' };

/**
 * 複数メッセージが表示された状態
 */
const WithMessagesWrapper = () => {
  const setMessages = useSetAtom(systemMessagesAtom);

  useEffect(() => {
    setMessages([
      {
        id: '1',
        level: 'success',
        message: '保存が完了しました',
        createdAt: Date.now(),
        operation: undefined,
      },
      {
        id: '2',
        level: 'danger',
        message:
          'セッションを作成できませんでした。時間をおいてもう一度お試しください',
        createdAt: Date.now(),
        operation: undefined,
      },
      {
        id: '3',
        level: 'warning',
        message: 'セッションの有効期限が近づいています',
        createdAt: Date.now(),
        operation: undefined,
      },
      {
        id: '4',
        level: 'info',
        message: '新しいバージョンが利用可能です',
        createdAt: Date.now(),
        operation: undefined,
      },
    ]);
  }, [setMessages]);

  return <SystemMessage />;
};

export const WithMessages: Story = {
  name: 'メッセージあり',
  render: () => <WithMessagesWrapper />,
};

const WithNextStepWrapper = () => {
  const setMessages = useSetAtom(systemMessagesAtom);

  useEffect(() => {
    setMessages([
      {
        id: '1',
        level: 'danger',
        message: '動画を削除できたか確認できませんでした',
        createdAt: Date.now(),
        operation: undefined,
        nextStep: (
          <Button
            type="button"
            variant="outline"
            status="secondary"
            size="sm"
            onClick={fn()}
          >
            一覧を確かめる
          </Button>
        ),
      },
    ]);
  }, [setMessages]);

  return <SystemMessage />;
};

export const WithNextStep: Story = {
  name: '次の行動のボタン',
  render: () => <WithNextStepWrapper />,
};

export const WithNextStepMobile: Story = {
  ...WithNextStep,
  name: '次の行動のボタン（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

/**
 * インタラクティブ - ボタンでメッセージを追加/削除できる
 */
const InteractiveWrapper = () => {
  const { addMessage } = useSystemMessageActions();

  const handleAddMessage = (level: MessageLevel) => {
    const messages: Record<MessageLevel, string> = {
      success: '操作が正常に完了しました',
      danger: 'リンクをシェアできませんでした',
      warning: '警告: 入力内容を確認してください',
      info: 'お知らせ: 新機能が追加されました',
    };
    addMessage(level, messages[level]);
  };

  return (
    <div
      className={css({ display: 'flex', flexDirection: 'column', gap: '4' })}
    >
      <div className={css({ display: 'flex', gap: '2', flexWrap: 'wrap' })}>
        <Button
          variant="solid"
          size="sm"
          onClick={() => handleAddMessage('success')}
        >
          Success を追加
        </Button>
        <Button
          variant="solid"
          size="sm"
          onClick={() => handleAddMessage('danger')}
        >
          Danger を追加
        </Button>
        <Button
          variant="solid"
          size="sm"
          onClick={() => handleAddMessage('warning')}
        >
          Warning を追加
        </Button>
        <Button
          variant="solid"
          size="sm"
          onClick={() => handleAddMessage('info')}
        >
          Info を追加
        </Button>
      </div>
      <SystemMessage />
    </div>
  );
};

export const Interactive: Story = {
  name: '操作できる',
  render: () => <InteractiveWrapper />,
};
