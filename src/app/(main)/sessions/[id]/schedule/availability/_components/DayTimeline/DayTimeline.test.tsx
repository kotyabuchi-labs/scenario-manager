import { composeStories } from '@storybook/react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import * as stories from './DayTimeline.stories';

const {
  CommonAvailability,
  NoCommonAvailability,
  WithUnsubmittedMember,
  WithSpectator,
  WithoutRequiredMembers,
  ExpandedWindow,
} = composeStories(stories);

describe('DayTimeline', () => {
  it('選んだ日付の見出しと共通の帯についての補足を表示する', () => {
    render(<CommonAvailability />);

    expect(
      screen.getByRole('heading', {
        level: 2,
        name: '12月12日（土）の参加できる時間',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('濃い帯は全員がそろう時間')).toBeInTheDocument();
  });

  it('共通の帯と参加者の帯に名前と時間帯を読み上げるラベルを付ける', () => {
    render(<CommonAvailability />);

    expect(screen.getByText('全員（必須）')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: '全員（必須） 20:00から23:00' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: '佐藤 19:00から23:00' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: '田中 20:00から23:30' }),
    ).toBeInTheDocument();
  });

  it('その日に時間帯がない人と共通部分がない状態を表示する', () => {
    render(<NoCommonAvailability />);

    expect(screen.getByText('この日は参加できません')).toBeInTheDocument();
    expect(
      screen.getByText('全員がそろう時間はありません'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /全員（必須）/ })).toBeNull();
  });

  it('必須参加者がいないときはその旨を表示する', () => {
    render(<WithoutRequiredMembers />);

    expect(screen.getByText('必須参加者がいません')).toBeInTheDocument();
    expect(
      screen.queryByText('全員がそろう時間はありません'),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: '鈴木 観戦 18:00から20:00' }),
    ).toBeInTheDocument();
  });

  it('未提出者の行に提出状況を表示する', () => {
    render(<WithUnsubmittedMember />);

    expect(screen.getByText('まだ提出していません')).toBeInTheDocument();
    expect(screen.queryByText('この日は参加できません')).toBeNull();
  });

  it('観戦者の行名と帯の読み上げで観戦の表記を揃える', () => {
    render(<WithSpectator />);

    // 行名は名前の文字と観戦のチップを並べた要素
    expect(screen.getByText('鈴木').parentElement).toHaveTextContent(
      '鈴木 観戦',
    );
    expect(
      screen.getByRole('img', { name: '鈴木 観戦 18:00から20:00' }),
    ).toBeInTheDocument();
  });

  it('拡張された目盛りを表示して読み上げ対象から外す', () => {
    render(<ExpandedWindow />);

    expect(screen.getByText('8:00').closest('[aria-hidden]')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    expect(screen.getByText('翌4:00').closest('[aria-hidden]')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });
});
