import { composeStories } from '@storybook/react';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Skeleton } from './skeleton';
import * as stories from './skeleton.stories';
import { skeletonStatus_label } from './styles';

const {
  Default,
  TextLines,
  Circle,
  Rectangle,
  NoAnimation,
  PresetText,
  PresetAvatar,
  PresetCard,
} = composeStories(stories);

describe('Skeleton', () => {
  describe('レンダリング', () => {
    // SKL-01: デフォルト状態で正しくレンダリングされる
    it('デフォルト状態でレンダリングできる', () => {
      render(<Default />);

      expect(screen.getByRole('status')).toBeInTheDocument();
    });

    // SKL-02: テキストバリアントがレンダリングできる
    it('テキストバリアントがレンダリングできる', () => {
      render(<TextLines />);

      expect(screen.getByRole('status')).toBeInTheDocument();
    });

    // SKL-03: 円形バリアントがレンダリングできる
    it('円形バリアントがレンダリングできる', () => {
      render(<Circle />);

      expect(screen.getByRole('status')).toBeInTheDocument();
    });

    // SKL-04: 長方形バリアントがレンダリングできる
    it('長方形バリアントがレンダリングできる', () => {
      render(<Rectangle />);

      expect(screen.getByRole('status')).toBeInTheDocument();
    });
  });

  describe('複数行テキスト', () => {
    // SKL-05: lines指定で複数行が表示される
    it('lines指定で複数行が表示される', () => {
      render(<TextLines />);

      // 3行分のスケルトンが表示される
      const status = screen.getByRole('status');
      const lines = status.querySelector('[aria-hidden="true"] > div');
      expect(lines?.children).toHaveLength(3);
    });
  });

  describe('アニメーション', () => {
    // SKL-06: animate=falseでもレンダリングできる
    it('animate=falseでもレンダリングできる', () => {
      render(<NoAnimation />);

      expect(screen.getByRole('status')).toBeInTheDocument();
    });
  });

  describe('プリセット', () => {
    // SKL-07: SkeletonTextプリセットがレンダリングできる
    it('SkeletonTextプリセットがレンダリングできる', () => {
      render(<PresetText />);

      expect(screen.getByRole('status')).toBeInTheDocument();
    });

    // SKL-08: SkeletonAvatarプリセットがレンダリングできる
    it('SkeletonAvatarプリセットがレンダリングできる', () => {
      render(<PresetAvatar />);

      expect(screen.getByRole('status')).toBeInTheDocument();
    });

    // SKL-09: SkeletonCardプリセットがレンダリングできる
    it('SkeletonCardプリセットがレンダリングできる', () => {
      render(<PresetCard />);

      expect(screen.getByRole('status')).toBeInTheDocument();
    });
  });

  describe('アクセシビリティ', () => {
    it.each([
      Default,
      TextLines,
      PresetAvatar,
      PresetCard,
    ])('読み込み状態を一度だけ文で通知する', (Story) => {
      render(<Story />);

      const label = '読み込み中';
      const status = screen.getByRole('status', { name: label });
      const announcement = within(status).getByText(label);
      expect(screen.getAllByRole('status', { hidden: true })).toEqual([status]);
      expect(status).not.toHaveAttribute('aria-busy');
      expect(announcement).toHaveClass(skeletonStatus_label);
      expect(announcement.closest('[aria-hidden="true"]')).toBeNull();
    });

    it('withA11y=false のときは読み込み状態を通知しない', () => {
      render(<Skeleton withA11y={false} />);

      expect(
        screen.queryByRole('status', { hidden: true }),
      ).not.toBeInTheDocument();
    });
  });
});
