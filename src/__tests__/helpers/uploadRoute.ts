import { NextRequest } from 'next/server';
import { onTestFinished, vi } from 'vitest';

import { POST } from '@/app/api/upload/route';

/** jsdom の File には arrayBuffer が無いので足す。 */
const withArrayBuffer = (file: File) =>
  Object.assign(file, {
    arrayBuffer: () => {
      const { promise, resolve, reject } =
        Promise.withResolvers<FileReader['result']>();
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(file);
      return promise;
    },
  });

/**
 * 画面から /api/upload に送った画像を、実際のルートに処理させる。
 * 画面とルートのつなぎ目で、サーバーの文言がそのまま出ることを確かめるために使う。
 */
export const serveUploadRoute = () => {
  const fetchSpy = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (input, init) => {
      const { body } = init ?? {};
      if (input !== '/api/upload' || !(body instanceof FormData))
        throw new Error('画像のアップロード以外の通信です');
      for (const value of body.values())
        if (value instanceof File) withArrayBuffer(value);
      const request = new NextRequest('http://localhost/api/upload', {
        method: 'POST',
      });
      // jsdom の FormData は Request の本文にできないので、読み出す口だけを差し替える。
      return POST(Object.assign(request, { formData: async () => body }));
    });
  onTestFinished(() => fetchSpy.mockRestore());
};
