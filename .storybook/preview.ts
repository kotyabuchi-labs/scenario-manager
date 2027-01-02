import '../src/app/globals.css';

import { createElement, Fragment } from 'react';
import { sb } from 'storybook/test';
import { MINIMAL_VIEWPORTS } from 'storybook/viewport';

import { InteractionModalityTracker } from '../src/app/_components/InteractionModalityTracker';
import { AgentationCanvas } from './AgentationCanvas';
import { StoryQueryProvider } from './components/StoryQueryProvider';
import { holdNotificationSummary } from './mocks/notificationSummary';

import type { Preview } from '@storybook/react';

// 部品テストでは Storybook のビルド時変換が働かない。
// import() の評価を避け、各テストの vi.mock に差し替えを任せる。
if (typeof process === 'undefined' || process.env.VITEST !== 'true') {
  sb.mock(import('../src/app/(auth)/logout/actions.ts'));
  sb.mock(import('../src/app/(main)/_components/DiscordDmPrompt/actions.ts'));
  sb.mock(import('../src/app/(main)/feedback/actions.ts'));
  sb.mock(import('../src/app/(main)/notifications/actions.ts'));
  sb.mock(import('../src/app/(main)/profile/actions.ts'));
  sb.mock(import('../src/app/(main)/settings/actions.ts'));
  sb.mock(import('../src/app/(main)/settings/pushActions.ts'));
  sb.mock(import('../src/app/(main)/settings/withdrawalActions.ts'));
  sb.mock(import('../src/app/(main)/settings/channel-templates/actions.ts'));
  sb.mock(import('../src/app/(main)/scenarios/[id]/actions.ts'));
  sb.mock(import('../src/app/(main)/scenarios/[id]/edit/actions.ts'));
  sb.mock(import('../src/app/(main)/scenarios/new/actions.ts'));
  sb.mock(import('../src/app/(main)/sessions/[id]/actions.ts'));
  sb.mock(import('../src/app/(main)/sessions/[id]/applications/actions.ts'));
  sb.mock(
    import('../src/app/(main)/sessions/[id]/schedule/availability/actions.ts'),
  );
  sb.mock(
    import('../src/app/(main)/sessions/[id]/schedule/confirm/actions.ts'),
  );
  sb.mock(import('../src/app/(main)/sessions/[id]/invite/actions.ts'));
  sb.mock(import('../src/app/(main)/sessions/memberSearch/actions.ts'));
  sb.mock(import('../src/app/(main)/sessions/history/[id]/actions.ts'));
  sb.mock(import('../src/app/(main)/sessions/new/actions.ts'));
  sb.mock(import('../src/components/blocks/FeedbackModal/actions.ts'));
  sb.mock(import('../src/components/blocks/SignupModal/actions.ts'));
  sb.mock(import('../src/app/(main)/users/[id]/follow/actions.ts'));
  // 画面からの API の呼び出しを、本物の登録にその場でつなぐ。処理は上の actions.ts のモックが受ける
  sb.mock(import('../src/lib/api/client.ts'));
  // 未ログインの画面でも、本物の Supabase クライアントを作らない（接続先の環境変数が無くても描画できる）
  sb.mock(import('../src/lib/supabase/client.ts'));
}

// アプリのルートレイアウトと同じ言語にする。文節での折り返し（globals.css）は日本語の文書でだけ働く
if (typeof document !== 'undefined') document.documentElement.lang = 'ja';

// globals.css でアプリと同じフォントと CSS 変数を読み込む。
const preview: Preview = {
  beforeEach: holdNotificationSummary,
  // 部品テストでは loaders が動かない。各テストの vi.mock より先に読み込まないよう、ここで import する
  loaders: [
    async () => ({
      AuthProvider: (await import('../src/context')).AuthProvider,
    }),
  ],
  decorators: [
    (Story, context) =>
      createElement(
        'div',
        {
          style: { fontFamily: 'var(--font-noto-sans-jp), sans-serif' },
        },
        // アプリのルートレイアウトと同じく、直前の操作がマウスかキーボードかを html に記録する
        createElement(InteractionModalityTracker),
        // key で Story ごとに作り直し、取得結果のキャッシュを Story 間で共有しない
        createElement(
          StoryQueryProvider,
          {
            key: context.id,
            // Story の parameters.queryData（StoryQueryData の形）
            initialData: context.parameters.queryData,
          },
          // ログインしている人が要る Story は、自分の AuthProvider で上書きする
          createElement(
            context.loaded.AuthProvider ?? Fragment,
            null,
            createElement(Story),
          ),
        ),
        process.env.NODE_ENV === 'development' &&
          context.viewMode === 'story' &&
          createElement(AgentationCanvas, {
            key: context.id,
            storyId: context.id,
          }),
      ),
  ],
  parameters: {
    options: {
      storySort: {
        order: [
          'Pages',
          ['Home', 'Scenarios', 'Recruitments', 'Sessions', 'Feedback'],
          'Components',
          '*',
        ],
      },
    },
    nextjs: {
      appDirectory: true,
    },

    viewport: {
      options: {
        ...MINIMAL_VIEWPORTS,
        desktop1920: {
          name: 'PC 1920 × 1080',
          styles: { width: '1920px', height: '1080px' },
          type: 'desktop',
        },
        smartphone390: {
          name: 'スマホ 390 × 844',
          styles: { width: '390px', height: '844px' },
          type: 'mobile',
        },
        // パネル幅の検証用プリセット。
        // 高さを控えめ(700px)にしてキャンバスに収め、外側スクロールを防ぐ
        // （端末プリセットは実機サイズ再現が目的のため、画面より背が高いと外側スクロールが出るのは仕様）
        panelNarrow: {
          name: '2ペイン詳細（狭 600px）',
          styles: { width: '600px', height: '700px' },
          type: 'desktop',
        },
        panelWide: {
          name: '2ペイン詳細（広 1100px）',
          styles: { width: '1100px', height: '700px' },
          type: 'desktop',
        },
      },
    },

    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },

    backgrounds: {
      default: 'app',
      values: [
        { name: 'app', value: '#f6f8f7' },
        { name: 'white', value: '#ffffff' },
      ],
    },

    a11y: {
      // 'todo' - show a11y violations in the test UI only
      // 'error' - fail CI on a11y violations
      // 'off' - skip a11y checks entirely
      test: 'todo',
    },
  },
};

export default preview;
