import { describe, expect, it } from 'vitest';

import { describeVideo, toVideoUrl } from './videoUrl';

const YOUTUBE = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const NICONICO = 'https://www.nicovideo.jp/watch/sm9';

describe('toVideoUrl', () => {
  it.each([
    [YOUTUBE],
    ['http://youtube.com/watch?v=dQw4w9WgXcQ'],
    ['https://m.youtube.com/watch?app=desktop&v=dQw4w9WgXcQ&t=10'],
    ['https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=RD'],
    ['https://youtu.be/dQw4w9WgXcQ?si=abc&t=10'],
    ['https://www.youtube.com/shorts/dQw4w9WgXcQ'],
    ['https://www.youtube.com/live/dQw4w9WgXcQ?feature=share'],
    ['https://www.youtube.com/embed/dQw4w9WgXcQ'],
    ['https://WWW.YouTube.com/watch/?v=dQw4w9WgXcQ#top'],
    [`  ${YOUTUBE}\n`],
  ])('%j は、YouTube の1つの書き方にそろえる', (input) => {
    expect(toVideoUrl(input)).toBe(YOUTUBE);
  });

  it.each([
    [NICONICO, NICONICO],
    ['http://nicovideo.jp/watch/sm9?from=10', NICONICO],
    ['https://sp.nicovideo.jp/watch/sm9', NICONICO],
    ['https://nico.ms/sm9?ref=share', NICONICO],
    [
      'https://www.nicovideo.jp/watch/nm123',
      'https://www.nicovideo.jp/watch/nm123',
    ],
    ['https://nico.ms/so456', 'https://www.nicovideo.jp/watch/so456'],
  ])('%j は、ニコニコ動画の1つの書き方にそろえる', (input, expected) => {
    expect(toVideoUrl(input)).toBe(expected);
  });

  it.each([
    [''],
    ['dQw4w9WgXcQ'],
    ['www.youtube.com/watch?v=dQw4w9WgXcQ'],
    ['ftp://www.youtube.com/watch?v=dQw4w9WgXcQ'],
    ['https://www.youtube.com/watch'],
    ['https://www.youtube.com/watch?v=short'],
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQQ'],
    ['https://www.youtube.com/playlist?list=PL123456789&v=dQw4w9WgXcQ'],
    ['https://www.youtube.com/dQw4w9WgXcQ'],
    ['https://www.youtube.com/shorts/dQw4w9WgXcQ/comments'],
    ['https://youtu.be/watch?v=dQw4w9WgXcQ'],
    ['https://www.youtube.com.example.com/watch?v=dQw4w9WgXcQ'],
    ['https://notyoutube.com/watch?v=dQw4w9WgXcQ'],
    ['https://example.com/?url=https://youtu.be/dQw4w9WgXcQ'],
    ['https://www.nicovideo.jp/user/9'],
    ['https://www.nicovideo.jp/watch/9'],
    ['https://www.nicovideo.jp/watch/sm09'],
    ['https://live.nicovideo.jp/watch/lv9'],
    ['https://nicovideo.jp.example.com/watch/sm9'],
    ['https://nico.ms/watch/sm9'],
  ])('%j は、動画の URL として受け付けない', (input) => {
    expect(toVideoUrl(input)).toBeNull();
  });
});

describe('describeVideo', () => {
  it('YouTube の動画は、サイトの名前とその動画のサムネイルを返す', () => {
    expect(describeVideo(YOUTUBE)).toEqual({
      siteName: 'YouTube',
      thumbnailUrl: 'https://img.youtube.com/vi/dQw4w9WgXcQ/mqdefault.jpg',
    });
  });

  it('ニコニコ動画は、サイトの名前だけを返す', () => {
    expect(describeVideo(NICONICO)).toEqual({
      siteName: 'ニコニコ動画',
      thumbnailUrl: null,
    });
  });
});
