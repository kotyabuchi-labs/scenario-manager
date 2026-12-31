import { isNil } from 'ramda';

const YOUTUBE_WATCH_URL = 'https://www.youtube.com/watch?v=';
const NICONICO_WATCH_URL = 'https://www.nicovideo.jp/watch/';

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
]);
const NICONICO_HOSTS = new Set([
  'nicovideo.jp',
  'www.nicovideo.jp',
  'sp.nicovideo.jp',
]);

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const NICONICO_ID = /^(?:sm|nm|so)[1-9][0-9]*$/;

/** YouTube の URL のうち、動画の ID が入りうる部分。無ければ undefined */
const findYouTubeId = ({ hostname, pathname, searchParams }: URL) => {
  const [first, second, ...rest] = pathname.split('/').filter(Boolean);
  if (hostname === 'youtu.be') return isNil(second) ? first : undefined;
  if (!YOUTUBE_HOSTS.has(hostname) || rest.length > 0) return undefined;
  if (first === 'watch' && isNil(second)) return searchParams.get('v');
  return ['shorts', 'live', 'embed'].includes(first ?? '') ? second : undefined;
};

/** ニコニコ動画の URL のうち、動画の ID が入りうる部分。無ければ undefined */
const findNiconicoId = ({ hostname, pathname }: URL) => {
  const [first, second, ...rest] = pathname.split('/').filter(Boolean);
  if (hostname === 'nico.ms') return isNil(second) ? first : undefined;
  if (!NICONICO_HOSTS.has(hostname) || rest.length > 0) return undefined;
  return first === 'watch' ? second : undefined;
};

/**
 * 貼り付けられた動画の URL を、サイトごとに1つの書き方へそろえる。
 * 同じ動画かどうかを保存する URL だけで比べられるようにするため、video_links.video_url の CHECK と同じ形にする。
 * YouTube とニコニコ動画の、動画を1件指す URL でなければ null を返す。
 */
export const toVideoUrl = (input: string): string | null => {
  const text = input.trim();
  if (!URL.canParse(text)) return null;
  const url = new URL(text);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

  const youtubeId = findYouTubeId(url);
  if (!isNil(youtubeId) && YOUTUBE_ID.test(youtubeId))
    return `${YOUTUBE_WATCH_URL}${youtubeId}`;
  const niconicoId = findNiconicoId(url);
  if (!isNil(niconicoId) && NICONICO_ID.test(niconicoId))
    return `${NICONICO_WATCH_URL}${niconicoId}`;
  return null;
};

/** 保存した動画の URL から、サイトの名前とサムネイルを求める。ニコニコ動画のサムネイルは URL から作れない。 */
export const describeVideo = (videoUrl: string) =>
  videoUrl.startsWith(YOUTUBE_WATCH_URL)
    ? {
        siteName: 'YouTube',
        thumbnailUrl: `https://img.youtube.com/vi/${videoUrl.slice(YOUTUBE_WATCH_URL.length)}/mqdefault.jpg`,
      }
    : { siteName: 'ニコニコ動画', thumbnailUrl: null };
