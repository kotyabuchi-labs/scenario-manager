/** 共有の操作の名前。PC とスマホの入口で、結果の知らせを1つにする */
export const SHARE_OPERATION = 'share';
export const SHARE_FAILED_MESSAGE = 'リンクをシェアできませんでした';

export const shareCurrentPage = async (): Promise<'share' | 'clipboard'> => {
  if (navigator.share) {
    try {
      await navigator.share({
        title: document.title,
        url: location.href,
      });
      return 'share';
    } catch {
      // Fall through to clipboard
    }
  }

  await navigator.clipboard.writeText(location.href);
  return 'clipboard';
};
