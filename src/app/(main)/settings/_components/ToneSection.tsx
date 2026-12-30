import { SETTINGS_SECTIONS } from './sections';

import { TonePicker } from '@/components/blocks/TonePicker';
import { settings_section, settings_sectionTitle } from '@/styles/settingsPage';

const { id, label } = SETTINGS_SECTIONS.tone;
const TITLE_ID = `${id}-title`;

/** 画面の配色を選ぶ欄。選んだ配色は、アカウントではなくこのブラウザに残る。 */
export const ToneSection = () => (
  <section id={id} className={settings_section} aria-labelledby={TITLE_ID}>
    <h2 id={TITLE_ID} className={settings_sectionTitle}>
      {label}
    </h2>
    <TonePicker labelId={TITLE_ID} />
  </section>
);
