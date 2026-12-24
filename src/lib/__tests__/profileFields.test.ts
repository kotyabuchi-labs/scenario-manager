import { describe, expect, it } from 'vitest';

import { profileFormSchema } from '@/app/(main)/profile/_components/schema';
import { registerUserSchema } from '@/components/blocks/SignupModal/schema';

const VALUES = {
  userName: 'taro',
  nickname: '太郎',
  bio: '',
  favoriteScenarios: '',
  discordDmEnabled: false,
};

type Field = 'userName' | 'nickname' | 'bio' | 'favoriteScenarios';

const CASES: readonly (readonly [Field, string, string | null])[] = [
  ['userName', '', 'ユーザーIDは2文字以上で入力してください'],
  ['userName', 'a', 'ユーザーIDは2文字以上で入力してください'],
  ['userName', 'ab', null],
  ['userName', 'a'.repeat(32), null],
  ['userName', 'a'.repeat(33), 'ユーザーIDは32文字以内で入力してください'],
  ['userName', 'Taro_1.2', null],
  ...['たろう', 'ta-ro', 'ta ro', '@taro', 'ｔａｒｏ', 'taro\n'].map(
    (value) =>
      [
        'userName',
        value,
        'ユーザーIDは英数字・アンダースコア・ドットのみ使用できます',
      ] as const,
  ),
  ['nickname', '', '表示名を入力してください'],
  ['nickname', 'あ', null],
  ['nickname', 'あ'.repeat(50), null],
  ['nickname', 'あ'.repeat(51), '表示名は50文字以内で入力してください'],
  ['bio', '', null],
  ['bio', 'あ'.repeat(500), null],
  ['bio', 'あ'.repeat(501), '自己紹介は500文字以内で入力してください'],
];

describe.each([
  ['プロフィール設定', profileFormSchema, CASES],
  [
    '初回の登録',
    registerUserSchema,
    [
      ...CASES,
      ['favoriteScenarios', '', null],
      ['favoriteScenarios', 'あ'.repeat(500), null],
      ['favoriteScenarios', 'あ'.repeat(501), '500文字以内で入力してください'],
    ] satisfies typeof CASES,
  ],
] as const)('%sの入力の規則', (_, schema, cases) => {
  it.each(cases)('%s に %j を入れると %s', (field, value, message) => {
    const result = schema.safeParse({ ...VALUES, [field]: value });
    expect(result.error?.issues.map((issue) => issue.message) ?? []).toEqual(
      message === null ? [] : [message],
    );
  });
});
