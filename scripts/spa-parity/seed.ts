/**
 * 見比べるための手元のデータを、専用のローカル DB に入れる（scripts/spa-parity/up.sh から呼ぶ）。
 * ID は毎回同じになるので、撮る画面（screens/）から SEEDED の値で指せる。
 */
import { createClient } from '@supabase/supabase-js';
import { isNil, range, uniqBy } from 'ramda';

import { MEMBER_PASSWORD, seedId, userEmail } from './seeded';

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

type Value = string | number | boolean | null | string[];
type Row = Record<string, Value>;
type Scenario = {
  name: string;
  author: string | null;
  description: string | null;
  maxPlayer: number | null;
  maxPlaytime: number | null;
};

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const USER_COUNT = 12;
const now = Math.floor(Date.now() / (HOUR / 2)) * (HOUR / 2);
const iso = (time: number) => new Date(time).toISOString();
const pick = <Item>(items: readonly Item[], index: number): Item => {
  const item = items[index % items.length];
  if (isNil(item)) throw new Error('一覧が空です');
  return item;
};

const required = (name: string) => {
  const value = process.env[name];
  if (isNil(value)) throw new Error(`環境変数 ${name} がありません`);
  return value;
};

const url = required('NEXT_PUBLIC_SUPABASE_URL');
if (new URL(url).hostname !== '127.0.0.1')
  throw new Error('手元の DB にだけ入れます');
const admin = createClient(url, required('SERVICE_ROLE_KEY'), {
  auth: { persistSession: false },
});

const createUser = async (index: number): Promise<Row> => {
  const { data, error } = await admin.auth.admin.createUser({
    email: userEmail(index),
    password: MEMBER_PASSWORD,
    email_confirm: true,
  });
  if (!isNil(error)) throw error;
  return {
    user_id: seedId('USER', index),
    user_name: `parity_${index}`,
    nickname: `見比べ利用者${index}`,
    bio: 'よろしくお願いします。クトゥルフとエモクロアをよく遊びます。',
    role: index === USER_COUNT - 1 ? 'MODERATOR' : 'MEMBER',
    auth_user_id: data.user?.id ?? null,
  };
};

const SYSTEMS = [
  'クトゥルフ神話TRPG(6版)',
  'クトゥルフ神話TRPG(7版)',
  'エモクロアTRPG',
  'ソード・ワールド2.5',
  'シノビガミ',
  'インセイン',
  'マーダーミステリー',
];
const TAGS = ['ホラー', '推理', 'シティ', 'クローズド', 'エモ'];
const PHASES = ['RECRUITING', 'RECRUITING', 'PREPARATION', 'COMPLETED'];
const user = (index: number) => seedId('USER', index % USER_COUNT);

const sources: Scenario[] = JSON.parse(
  readFileSync('src/lib/seeds-data/scenarios.json', 'utf8'),
).slice(0, 80);
const scenarios = sources.map((source, index) => ({
  scenario_id: seedId('SCENARIO', index),
  // 名前の重なりは表の制約で入らない
  name: index % 7 === 0 ? `${source.name}（改）` : source.name,
  author: source.author,
  description: source.description,
  min_player: 2,
  max_player: source.maxPlayer ?? 4,
  min_playtime: 180,
  max_playtime: source.maxPlaytime ?? 360,
  scenario_system_id: seedId('SYSTEM', index % SYSTEMS.length),
  handout_type: pick(['NONE', 'PUBLIC', 'SECRET'], index),
  created_by_id: user(index),
  source_type: 'manual',
}));

const sessions = range(0, 48).map((index) => {
  const phase = pick(PHASES, index);
  const isFixed = phase !== 'RECRUITING';
  const startsAt = iso(
    phase === 'COMPLETED'
      ? now - (index + 1) * DAY
      : now + ((index + 1) * DAY) / 2,
  );
  return {
    game_session_id: seedId('SESSION', index),
    scenario_id: seedId('SCENARIO', index),
    session_phase: phase,
    keeper_id: user(index),
    session_name: `第${index + 1}回 ${scenarios[index]?.name} を遊ぶ会`,
    session_description:
      '初心者歓迎です。ゆっくり進めます。\nDiscordとココフォリアを使います。',
    recruited_player_count: 4,
    max_participant_count: 4,
    remaining_seat_count: 1,
    tools: 'ココフォリア, Discord',
    is_beginner_friendly: index % 2 === 0,
    visibility: 'PUBLIC',
    created_by_id: user(index),
    manager_ids: [user(index)],
    schedule_phase: isFixed ? 'CONFIRMED' : 'ADJUSTING',
    schedule_date: isFixed ? startsAt : null,
    schedule_confirmed_at: isFixed ? iso(now - 30 * DAY) : null,
    completed_at: phase === 'COMPLETED' ? startsAt : null,
    scheduled_at: isFixed ? startsAt : null,
  };
});

const participants = sessions.flatMap(({ game_session_id }, index) => {
  const players = [1, 2, 3].map((step) =>
    user(index + step * (1 + (index % 2))),
  );
  // 1人目の利用者が参加しているセッションも作る
  if (index % 3 === 0 && index % USER_COUNT !== 0 && !players.includes(user(0)))
    players[2] = user(0);
  return [
    { user_id: user(index), participant_type: 'KEEPER' },
    ...players.map((user_id) => ({ user_id, participant_type: 'PLAYER' })),
  ].map((participant) => ({
    ...participant,
    session_id: game_session_id,
    participant_status: 'CONFIRMED',
  }));
});

const buildTables = (users: Row[]): [string, Row[]][] => [
  ['users', users],
  [
    'scenario_systems',
    SYSTEMS.map((name, index) => ({
      system_id: seedId('SYSTEM', index),
      name,
      color: 'oklch(0.7 0.1 200)',
    })),
  ],
  [
    'tags',
    range(0, 30).map((index) => ({
      tag_id: seedId('TAG', index),
      name: `タグ${index}${pick(TAGS, index)}`,
      color: 'oklch(0.7 0.1 120)',
    })),
  ],
  ['scenarios', scenarios],
  [
    'scenario_tags',
    uniqBy(
      ({ scenario_id, tag_id }) => `${scenario_id}:${tag_id}`,
      scenarios.flatMap(({ scenario_id }, index) =>
        [0, 7, 14].map((step) => ({
          scenario_id,
          tag_id: seedId('TAG', (index * 3 + step) % 30),
        })),
      ),
    ),
  ],
  ['game_sessions', sessions],
  ['session_participants', participants],
  [
    'game_schedule_time_blocks',
    sessions.flatMap(({ game_session_id, schedule_date, keeper_id }, index) =>
      isNil(schedule_date)
        ? []
        : [0, 1].map((day) => ({
            game_schedule_time_block_id: seedId('BLOCK', index * 2 + day),
            session_id: game_session_id,
            start_at: iso(Date.parse(schedule_date) + day * DAY),
            end_at: iso(Date.parse(schedule_date) + day * DAY + 3 * HOUR),
            block_order: day + 1,
            created_by: keeper_id,
          })),
    ),
  ],
  [
    'user_reviews',
    range(0, 30).flatMap((scenario) =>
      range(1, 6).map((step) => ({
        user_review_id: seedId('REVIEW', scenario * 10 + step),
        user_id: user(scenario + step),
        scenario_id: seedId('SCENARIO', scenario),
        open_comment:
          'とても楽しいシナリオでした。導入から結末までの流れがよく、初心者にもすすめやすいです。',
        rating: 3 + (step % 3),
      })),
    ),
  ],
  [
    'user_scenario_preferences',
    range(0, 20).map((index) => ({
      scenario_id: seedId('SCENARIO', index),
      user_id: user(0),
      is_played: index % 2 === 0,
      is_watched: false,
      can_keeper: index % 3 === 0,
      had_scenario: index % 4 === 0,
      is_like: index % 2 === 1,
    })),
  ],
  [
    'feedbacks',
    range(0, 30).map((index) => ({
      feedback_id: seedId('FEEDBACK', index),
      user_id: user(index),
      category: pick(['BUG', 'FEATURE', 'UI_UX'], index),
      title: `要望その${index}: 一覧の並び替えを増やしてほしい`,
      description:
        '一覧をもっと見やすくしたいです。並び替えの種類を増やしてください。',
      status: pick(['NEW', 'PLANNED', 'DONE'], index),
      vote_count: index % 9,
      created_at: iso(now - index * DAY),
    })),
  ],
  [
    'notifications',
    range(0, 24).map((index) => ({
      recipient_id: user(0),
      actor_id: user(1 + (index % (USER_COUNT - 1))),
      type: pick(
        [
          'SESSION_INVITED',
          'APPLICATION_APPROVED',
          'DATE_CONFIRMED',
          'SCENARIO_DECIDED',
        ],
        index,
      ),
      session_id: seedId('SESSION', index),
      is_read: index % 2 === 0,
      created_at: iso(now - index * HOUR),
    })),
  ],
  [
    'user_follows',
    range(1, 6).map((index) => ({
      follower_id: user(0),
      followee_id: user(index),
    })),
  ],
];

const toSql = (value: Value): string => {
  if (isNil(value)) return 'NULL';
  if (Array.isArray(value))
    return `ARRAY[${value.map(toSql).join(',')}]::varchar[]`;
  return typeof value === 'string'
    ? `'${value.replaceAll("'", "''")}'`
    : String(value);
};

const users: Row[] = [];
for (const index of range(0, USER_COUNT)) users.push(await createUser(index));
const statements = buildTables(users).flatMap(([table, rows]) =>
  rows.map(
    (row) =>
      `INSERT INTO public.${table} (${Object.keys(row).join(',')}) VALUES (${Object.values(row).map(toSql).join(',')});`,
  ),
);
execFileSync(
  'docker',
  [
    'exec',
    '-i',
    // 手元の Supabase の既定のパスワード
    ...['-e', 'PGPASSWORD=postgres'],
    required('DB_CONTAINER'),
    ...['psql', '-U', 'supabase_admin', '-d', 'postgres'],
    ...['-v', 'ON_ERROR_STOP=1', '-q'],
  ],
  {
    // 回数の制限などのトリガーを動かさずに、まとめて入れる
    input: [
      'BEGIN;',
      'SET session_replication_role = replica;',
      'DELETE FROM public.scenario_systems;',
      ...statements,
      'COMMIT;',
    ].join('\n'),
    stdio: ['pipe', 'inherit', 'inherit'],
  },
);
