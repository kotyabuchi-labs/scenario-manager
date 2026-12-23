import { getCloudflareContext } from '@opennextjs/cloudflare';
import { type NextRequest, NextResponse } from 'next/server';
import { isNil } from 'ramda';

import { getAppLogger } from '@/lib/logger';
import { detectImageType, type ImageType } from '@/lib/storage/imageType';
import {
  getScenarioImageBaseUrl,
  SCENARIO_IMAGE_PREFIX,
} from '@/lib/storage/scenarioImages';
import { createClient } from '@/lib/supabase/server';

type CloudflareEnv = {
  SCENARIO_IMAGES?: R2Bucket;
};

/** 保存するファイル名の拡張子。元のファイル名は使わない */
const IMAGE_EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
} as const satisfies Record<ImageType, string>;

/**
 * 画像をCloudflare R2にアップロードするAPI
 *
 * ログイン済みのユーザーだけが使える。未ログインなら 401 を返し、何も保存しない。
 *
 * @example
 * const formData = new FormData()
 * formData.append('file', file)
 * const res = await fetch('/api/upload', { method: 'POST', body: formData })
 * const { url } = await res.json()
 */
export async function POST(request: NextRequest) {
  try {
    // 認証チェック（本文を読む前に弾き、未ログインでは保存先に触れない）
    const supabase = await createClient();
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();

    if (isNil(authUser)) {
      return NextResponse.json(
        { error: 'ログインが必要です' },
        { status: 401 },
      );
    }

    const formData = await request.formData();
    const file = formData.get('file');

    if (isNil(file) || typeof file === 'string') {
      return NextResponse.json(
        { error: 'ファイルが見つかりません' },
        { status: 400 },
      );
    }

    // ファイルサイズの検証（5MB）
    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      return NextResponse.json(
        { error: 'ファイルサイズが大きすぎます。5MB以下にしてください。' },
        { status: 400 },
      );
    }

    // ファイル形式の検証（中身で判定する）
    const arrayBuffer = await file.arrayBuffer();
    const imageType = detectImageType(new Uint8Array(arrayBuffer));
    if (isNil(imageType)) {
      return NextResponse.json(
        {
          error:
            '許可されていないファイル形式です。JPEG, PNG, WebP, GIFのみ対応しています。',
        },
        { status: 400 },
      );
    }

    // ローカル開発環境ではR2が利用できないため、ダミーURLを返す
    if (process.env.NODE_ENV === 'development') {
      getAppLogger(['app', 'upload'])
        .warn`R2 bucket not available in development, returning placeholder URL`;
      return NextResponse.json({
        url: `https://placehold.co/600x600/eee/999?text=${encodeURIComponent('Preview')}`,
        key: `dev/${Date.now()}-${file.name}`,
      });
    }

    // Cloudflare R2バケットを取得（本番環境のみ）
    const { env } = getCloudflareContext();
    const bucket = (env as CloudflareEnv).SCENARIO_IMAGES;

    if (!bucket) {
      return NextResponse.json(
        { error: 'ストレージが設定されていません' },
        { status: 500 },
      );
    }

    // ユニークなキーを生成
    const timestamp = Date.now();
    const key = `${SCENARIO_IMAGE_PREFIX}${timestamp}-${crypto.randomUUID()}.${IMAGE_EXTENSIONS[imageType]}`;

    // R2にアップロード
    await bucket.put(key, arrayBuffer, {
      httpMetadata: {
        contentType: imageType,
      },
    });

    // 公開URLを構築
    const publicUrl = `${getScenarioImageBaseUrl()}/${key}`;

    return NextResponse.json({
      url: publicUrl,
      key,
    });
  } catch (error) {
    getAppLogger(['app', 'upload']).error`Upload error: ${error}`;
    return NextResponse.json(
      { error: 'アップロードに失敗しました' },
      { status: 500 },
    );
  }
}
