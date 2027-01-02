import { bodyStyle } from '@/app/styles';
import { toneInitScript } from '@/components/blocks/TonePicker/toneStore';

/**
 * 画面のプログラムより先に効かせるもの。vite.config.ts が、ビルドのときに index.html に書き込む。
 * あとから当てると、地の色と配色が一瞬だけ違って見える。
 */
export const documentHead = { toneInitScript, bodyClass: bodyStyle };
