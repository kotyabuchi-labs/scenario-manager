import { withUtcOffsetFallback } from '@/lib/sessionSchedule';

const appliedAtFormatter = new Intl.DateTimeFormat('ja-JP', {
  month: 'long',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Tokyo',
});

/** 申請日時を日本標準時の「11月28日 22:03」形式にする。 */
export const formatAppliedAt = (isoDateString: string): string =>
  appliedAtFormatter.format(new Date(withUtcOffsetFallback(isoDateString)));
