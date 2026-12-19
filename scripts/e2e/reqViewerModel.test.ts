import { describe, expect, it } from 'vitest';

import {
  alignFeatures,
  buildCoverage,
  buildFeatures,
  featureOfDoc,
  linkDecisions,
  matchIssues,
  testStateOf,
} from '../req-viewer/model';

import type { BlockItem } from '../req-viewer/model';

const item = (id: string, extra: Record<string, unknown> = {}): BlockItem => ({
  id,
  section: '',
  line: 1,
  ...extra,
});
const doc = (
  file: string,
  criteria: BlockItem[] = [],
  decisions: BlockItem[] = [],
) => ({ file: `.claude/requirements/${file}`, criteria, decisions });

describe('featureOfDoc', () => {
  it('新形式の文書は ID の先頭を機能にする', () => {
    expect(
      featureOfDoc(
        doc('requirements-sessions-list.md', [item('sessions.list.a')]),
      ),
    ).toBe('sessions');
  });

  it('旧形式の文書はファイル名の先頭の語を機能にする', () => {
    expect(featureOfDoc(doc('requirements-session-flow.md'))).toBe('session');
  });
});

describe('alignFeatures', () => {
  it('旧形式の単数形の機能を、新形式にある複数形に寄せる', () => {
    const docs = alignFeatures([
      { feature: 'sessions', format: 'new' as const },
      { feature: 'session', format: 'old' as const },
      { feature: 'auth', format: 'old' as const },
    ]);
    expect(docs.map((d) => d.feature)).toEqual([
      'sessions',
      'sessions',
      'auth',
    ]);
  });
});

describe('buildFeatures', () => {
  it('機能ごとに束ね、機能の文書（話題なし）を先に並べる', () => {
    const features = buildFeatures([
      { file: 'x/requirements-sessions-schedule.md', feature: 'sessions' },
      { file: 'x/requirements-feedback.md', feature: 'feedback' },
      { file: 'x/requirements-sessions.md', feature: 'sessions' },
      { file: 'x/requirements-sessions-list.md', feature: 'sessions' },
    ]);
    expect(features).toEqual([
      { id: 'feedback', docs: ['x/requirements-feedback.md'] },
      {
        id: 'sessions',
        docs: [
          'x/requirements-sessions.md',
          'x/requirements-sessions-list.md',
          'x/requirements-sessions-schedule.md',
        ],
      },
    ]);
  });
});

describe('testStateOf', () => {
  const sources = {
    counted: new Set(['a.b.counted', 'a.b.stale']),
    pending: new Set(['a.b.pending', 'a.b.stale']),
  };

  it('ゲートが数える結び付けがあり、不足に載っていなければ結び付け済みにする', () => {
    expect(testStateOf({ id: 'a.b.counted', status: 'active' }, sources)).toBe(
      'linked',
    );
  });

  it('数える結び付けが無く、不足に載っていれば不足にする', () => {
    expect(testStateOf({ id: 'a.b.pending', status: 'active' }, sources)).toBe(
      'pending',
    );
  });

  it('数える結び付けが無いのに不足に載っていなければ食い違いにする', () => {
    expect(testStateOf({ id: 'a.b.lost', status: 'active' }, sources)).toBe(
      'gap',
    );
  });

  it('数える結び付けがあるのに不足に載ったままなら食い違いにする', () => {
    expect(testStateOf({ id: 'a.b.stale', status: 'active' }, sources)).toBe(
      'gap',
    );
  });

  it('active でなければ、結び付けや不足に関係なく対象外にする', () => {
    expect(testStateOf({ id: 'a.b.pending', status: 'planned' }, sources)).toBe(
      'none',
    );
  });
});

describe('matchIssues', () => {
  const docs = [
    doc(
      'requirements-sessions-list.md',
      [
        item('sessions.list.access.anon-read'),
        item('sessions.list.access.anon-write'),
        item('sessions.list.access.owner'),
        item('sessions.list.group.today'),
      ],
      [item('sessions.decision.list-order')],
    ),
  ];

  it('本文に ID をそのまま書いた Issue を、その criteria と判断に結ぶ', () => {
    const { byCriterion } = matchIssues(
      [
        {
          number: 5,
          body: '`sessions.list.group.today` と sessions.decision.list-order。',
        },
      ],
      docs,
    );
    expect(byCriterion).toEqual({
      'sessions.list.group.today': [5],
      'sessions.decision.list-order': [5],
    });
  });

  it('末尾の * は前方一致で展開する', () => {
    const { byCriterion } = matchIssues(
      [{ number: 7, body: '（`sessions.list.access.anon-*`）' }],
      docs,
    );
    expect(Object.keys(byCriterion).sort()).toEqual([
      'sessions.list.access.anon-read',
      'sessions.list.access.anon-write',
    ]);
  });

  it('機能と話題だけのような広すぎる * は展開しない', () => {
    const { byCriterion } = matchIssues(
      [{ number: 8, body: 'sessions.list.*' }],
      docs,
    );
    expect(byCriterion).toEqual({});
  });

  it('要件定義書に無い ID や、ID の一部だけが一致する語は結ばない', () => {
    const { byCriterion } = matchIssues(
      [
        {
          number: 9,
          body: 'sessions.list.group と sessions.list.group.tomorrow',
        },
      ],
      docs,
    );
    expect(byCriterion).toEqual({});
  });

  it('文書のファイル名を書いた Issue は文書に結ぶ', () => {
    const { byDoc } = matchIssues(
      [
        {
          number: 3,
          body: '`.claude/requirements/requirements-sessions-list.md` の 118件',
        },
      ],
      docs,
    );
    expect(byDoc).toEqual({
      '.claude/requirements/requirements-sessions-list.md': [3],
    });
  });

  it('同じ Issue が同じ ID を何度書いても1回だけ結び、番号順に並べる', () => {
    const { byCriterion } = matchIssues(
      [
        {
          number: 12,
          body: 'sessions.list.group.today sessions.list.group.today',
        },
        { number: 4, body: 'sessions.list.group.today' },
      ],
      docs,
    );
    expect(byCriterion).toEqual({ 'sessions.list.group.today': [4, 12] });
  });
});

describe('linkDecisions', () => {
  const docs = [
    doc(
      'requirements-feedback.md',
      [
        item('feedback.vote.toggle', { status: 'retired' }),
        item('feedback.vote.toggle-twice', { status: 'retired' }),
        item('feedback.vote.count', { status: 'active' }),
      ],
      [
        item('feedback.decision.vote-old', {
          status: 'superseded',
          supersededBy: 'feedback.decision.vote-new',
        }),
        item('feedback.decision.vote-new', {
          status: 'accepted',
          decision: '投票は押すたびに切り替える',
          reason: 'feedback.vote.toggle をやめ、feedback.vote.count に寄せる',
        }),
      ],
    ),
  ];

  it('置き換え先の判断から、置き換え元をたどれる', () => {
    expect(linkDecisions(docs).replaces).toEqual({
      'feedback.decision.vote-new': ['feedback.decision.vote-old'],
    });
  });

  it('retired の criteria を、文にその ID を書いた判断に結ぶ', () => {
    const { retiredBy, retires } = linkDecisions(docs);
    expect(retiredBy).toEqual({
      'feedback.vote.toggle': ['feedback.decision.vote-new'],
    });
    expect(retires).toEqual({
      'feedback.decision.vote-new': ['feedback.vote.toggle'],
    });
  });

  it('複数行の文で、行の頭に書いた ID も拾う', () => {
    const { retiredBy } = linkDecisions([
      doc(
        'requirements-a.md',
        [item('a.vote.toggle', { status: 'retired' })],
        [item('a.decision.x', { reason: '次の約束をやめる。\na.vote.toggle' })],
      ),
    ]);
    expect(retiredBy).toEqual({ 'a.vote.toggle': ['a.decision.x'] });
  });

  it('retired の ID を前に含む、長い別の ID とは結ばない', () => {
    const { retiredBy } = linkDecisions([
      doc(
        'requirements-a.md',
        [item('a.vote.toggle', { status: 'retired' })],
        [item('a.decision.x', { reason: 'a.vote.toggle.add に寄せる' })],
      ),
    ]);
    expect(retiredBy).toEqual({});
  });
});

describe('buildCoverage', () => {
  it('criteria ごとの状態と、文書・機能ごとの active の件数を出す', () => {
    const coverage = buildCoverage(
      [
        {
          file: 'a-1.md',
          feature: 'a',
          criteria: [
            item('a.one.x', { status: 'active' }),
            item('a.one.y', { status: 'active' }),
          ],
        },
        {
          file: 'a-2.md',
          feature: 'a',
          criteria: [
            item('a.two.x', { status: 'active' }),
            item('a.two.y', { status: 'planned' }),
          ],
        },
      ],
      { counted: new Set(['a.one.x']), pending: new Set(['a.one.y']) },
    );
    expect(coverage.states).toEqual({
      'a.one.x': 'linked',
      'a.one.y': 'pending',
      'a.two.x': 'gap',
      'a.two.y': 'none',
    });
    expect(coverage.byDoc['a-2.md']).toEqual({
      active: 1,
      linked: 0,
      pending: 0,
      gap: 1,
    });
    expect(coverage.byFeature.a).toEqual({
      active: 3,
      linked: 1,
      pending: 1,
      gap: 1,
    });
  });
});

describe('matchIssues の語の境界', () => {
  it('ID より長い語（続きのある語・前に続きのある語）の一部では結ばない', () => {
    const { byCriterion } = matchIssues(
      [
        {
          number: 1,
          body: 'sessions.list.group.today.extra と x.sessions.list.group.today',
        },
      ],
      [
        doc('requirements-sessions-list.md', [
          item('sessions.list.group.today'),
        ]),
      ],
    );
    expect(byCriterion).toEqual({});
  });

  it('文の終わりの句点や読点の前の ID は結ぶ', () => {
    const { byCriterion } = matchIssues(
      [
        {
          number: 2,
          body: 'sessions.list.group.today. と sessions.list.group.today、',
        },
      ],
      [
        doc('requirements-sessions-list.md', [
          item('sessions.list.group.today'),
        ]),
      ],
    );
    expect(byCriterion).toEqual({ 'sessions.list.group.today': [2] });
  });
});
