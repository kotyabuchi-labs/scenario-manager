export const FEATURES = [
  {
    id: 'search',
    title: 'シナリオ検索',
    description:
      'システム・人数・時間・タグで、次に遊ぶシナリオを効率的に見つける',
    label: 'シナリオ',
    heading: 'クトゥルフ神話TRPG ・ 2〜3人 ・ 5時間以内',
    items: [
      {
        badge: 'CoC',
        tint: 'blue',
        title: '深海より還る声',
        meta: '2〜3人 ・ 4〜5時間',
      },
      {
        badge: 'CoC',
        tint: 'blue',
        title: '鏡写しの終電',
        meta: '1〜2人 ・ 2時間',
      },
      {
        badge: 'CoC',
        tint: 'blue',
        title: '月蝕の灯台守',
        meta: '2〜3人 ・ 4時間',
      },
      {
        badge: 'CoC',
        tint: 'blue',
        title: '雨音のアーカイブ',
        meta: '2人 ・ 3時間',
      },
    ],
    note: '条件を重ねて絞り込み、気になったシナリオはブックマークしておけます。',
  },
  {
    id: 'session',
    title: 'セッション管理',
    description: '日程調整・参加者管理の煩雑さを解消して、快適に計画',
    label: 'セッション',
    heading: '募集から日程の確定まで',
    items: [
      {
        badge: '募集',
        tint: 'pink',
        title: '参加の申請を受ける',
        meta: '承認すると参加予定に入る',
      },
      {
        badge: '提出',
        tint: 'blue',
        title: 'スケジュールを集める',
        meta: '4人中3人が提出済み',
      },
      {
        badge: '候補',
        tint: 'green',
        title: 'おすすめ候補',
        meta: '全員がそろう時間を表示',
      },
      {
        badge: '確定',
        tint: 'neutral',
        title: '日程を確定',
        meta: '参加者に通知が届く',
      },
    ],
    note: '参加者のスケジュールを重ねて、全員がそろう時間をおすすめ候補として出します。',
  },
  {
    id: 'memory',
    title: '思い出の記録',
    description: 'プレイ履歴・動画・レビューを一元管理して、いつでも振り返れる',
    label: '過去のセッション',
    heading: '2026年の記録 12卓',
    items: [
      {
        badge: '11月',
        tint: 'sand',
        title: '琥珀色の遺言状',
        meta: 'マダミス ・ レビュー済み',
      },
      {
        badge: '10月',
        tint: 'blue',
        title: '廃線ラストトレイン',
        meta: 'CoC ・ 動画あり',
      },
      {
        badge: '9月',
        tint: 'purple',
        title: '夜明けのない図書館',
        meta: 'エモクロア ・ タイマン',
      },
      {
        badge: '8月',
        tint: 'green',
        title: '星喰みの庭',
        meta: 'シノビガミ ・ 4人',
      },
    ],
    note: '遊んだシナリオを一覧で振り返り、感想や配信のリンクも残せます。',
  },
  {
    id: 'spoiler',
    title: 'ネタバレ保護',
    description: '未プレイの人への配慮を徹底して、安心・安全に使える',
    label: 'レビュー',
    heading: 'ネタバレを含むレビューは折りたたみ',
    items: [
      {
        badge: '安全',
        tint: 'green',
        title: 'ネタバレなしの感想',
        meta: 'そのまま表示',
      },
      {
        badge: '注意',
        tint: 'yellow',
        title: 'ネタバレありの感想',
        meta: '押すまで本文を隠す',
      },
      {
        badge: '済',
        tint: 'neutral',
        title: '通過済みのシナリオ',
        meta: '自分には全文を表示',
      },
      {
        badge: '設定',
        tint: 'blue',
        title: '表示の切り替え',
        meta: 'いつでも変えられる',
      },
    ],
    note: 'ネタバレを含む感想は、未通過の人には押すまで見えません。',
  },
] as const;

export const STEPS = [
  {
    number: 1,
    title: 'シナリオを探す',
    description:
      'ログイン不要で、シナリオを検索・閲覧できます。まずは気軽に見てみましょう。',
  },
  {
    number: 2,
    title: 'ログイン',
    description:
      'セッションを立てたり、ブックマークしたいときは、DiscordかGoogleのアカウントでログインします。',
  },
  {
    number: 3,
    title: 'セッションを立てる',
    description: 'セッションを作って参加者を募集。日程調整もかんたんです。',
  },
] as const;

export const SYSTEMS = [
  { name: 'CoC6版', tint: 'blue' },
  { name: 'CoC7版', tint: 'blueDeep' },
  { name: 'SW2.5', tint: 'sand' },
  { name: 'インセイン', tint: 'pink' },
  { name: 'シノビガミ', tint: 'green' },
  { name: 'エモクロア', tint: 'purple' },
] as const;

export const CALENDAR_WEEKDAYS = ['月', '火', '水', '木', '金', '土', '日'];

const SESSION_DAYS = new Set([5, 6, 12, 19]);

export const CALENDAR_DAYS = [
  { date: '2026-11-30', day: 30, isOutsideMonth: true, hasSession: false },
  ...Array.from({ length: 31 }, (_, index) => {
    const day = index + 1;
    return {
      date: `2026-12-${String(day).padStart(2, '0')}`,
      day,
      isOutsideMonth: false,
      hasSession: SESSION_DAYS.has(day),
    };
  }),
  { date: '2027-01-01', day: 1, isOutsideMonth: true, hasSession: false },
  { date: '2027-01-02', day: 2, isOutsideMonth: true, hasSession: false },
  { date: '2027-01-03', day: 3, isOutsideMonth: true, hasSession: false },
];
