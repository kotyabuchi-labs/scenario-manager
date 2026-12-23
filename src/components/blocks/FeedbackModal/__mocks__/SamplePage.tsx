import { useState } from 'react';
import { HandsClapping } from '@phosphor-icons/react/ssr';

import * as styles from './samplePageStyles';

import { Button } from '@/components/elements/button/button';
import { FormField } from '@/components/elements/form-field';
import { Input } from '@/components/elements/input';
import { Select } from '@/components/elements/select/select';

/** 要素を選ぶ操作を確かめるための画面。いろいろな種類の要素を並べる。 */
export const SamplePage = () => {
  const [applyCount, setApplyCount] = useState(0);
  const [keyword, setKeyword] = useState('');

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>募集</h1>
      <article className={styles.card}>
        {/* biome-ignore lint/performance/noImgElement: 要素の画像化で、img の写り方を確かめるため */}
        <img
          className={styles.image}
          src="/storybook/scenario-umibe.jpg"
          alt="海辺の町の絵"
        />
        <p>
          海辺の町で起きた小さな事件を、4人で追いかけるシナリオです。初めての方も歓迎します。遊んだことのない人には、始める前にキャラクターの作り方から順に説明します。途中で休憩を2回はさみます。
        </p>
        <div className={styles.actions}>
          <Button
            prefix={<HandsClapping size={16} data-testid="apply-icon" />}
            onClick={() => setApplyCount((count) => count + 1)}
          >
            参加を申し込む
          </Button>
          <Button status="secondary" disabled>
            締め切りました
          </Button>
          <a href="#moved">
            <span data-testid="detail-text">募集の詳細を見る</span>
          </a>
        </div>
        <output>申し込みの回数: {applyCount}</output>
      </article>
      <form aria-label="絞り込み" className={styles.card}>
        <FormField id="sample-keyword" label="キーワード">
          <Input
            id="sample-keyword"
            placeholder="題名で探す"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
          />
        </FormField>
        <p data-user-value>{keyword || '書いた文字の見え方'}</p>
        <Select
          aria-label="システム"
          placeholder="システムを選ぶ"
          items={[
            { value: 'coc', label: 'クトゥルフ神話TRPG' },
            { value: 'emoklore', label: 'エモクロアTRPG' },
          ]}
        />
      </form>
      <HandsClapping
        size={48}
        className={styles.icon}
        data-testid="lone-icon"
      />
      <div className={styles.emptyArea} data-testid="empty-area" />
      <section aria-label="募集の一覧" className={styles.scrollArea}>
        {Array.from({ length: 20 }, (_, index) => `募集 ${index + 1}`).map(
          (name) => (
            <p key={name} className={styles.row}>
              {name}
            </p>
          ),
        )}
      </section>
    </main>
  );
};
