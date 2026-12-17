import Script from 'next/script';
import { NuqsAdapter } from 'nuqs/adapters/next/app';

import { DevTools } from './_components/DevTools';
import { InteractionModalityTracker } from './_components/InteractionModalityTracker';

import { SystemMessage } from '@/components/blocks/SystemMessage';
import { toneInitScript } from '@/components/blocks/ToneToggle';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { QueryProvider } from '@/components/providers/QueryProvider';

import type { Metadata } from 'next';
import './globals.css';

import { bodyStyle } from './styles';

export const metadata: Metadata = {
  title: 'シナプレ管理くん',
  description: 'TRPGセッションを、もっと快適に。',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // 保存済みの配色を描画前に data-panda-theme で当てるため、html の属性はサーバーとずれてよい
    <html lang="ja" suppressHydrationWarning>
      <head>
        <Script id="tone-init" strategy="beforeInteractive">
          {toneInitScript}
        </Script>
      </head>
      <body className={bodyStyle}>
        <JotaiProvider>
          <QueryProvider>
            <NuqsAdapter>
              <SystemMessage />
              {children}
            </NuqsAdapter>
          </QueryProvider>
        </JotaiProvider>
        <InteractionModalityTracker />
        <DevTools />
      </body>
    </html>
  );
}
