import {
  PRIVACY_CONTACT_LEAD,
  PRIVACY_ENACTED_ON,
  PRIVACY_INTRO,
  PRIVACY_REVISED_ON,
  PRIVACY_SECTIONS,
} from './content';

import { PolicyDocument } from '@/components/blocks/PolicyDocument';

export const PrivacyContent = () => (
  <PolicyDocument
    title="プライバシーポリシー"
    intro={PRIVACY_INTRO}
    enactedOn={PRIVACY_ENACTED_ON}
    revisedOn={PRIVACY_REVISED_ON}
    sections={PRIVACY_SECTIONS}
    contactLead={PRIVACY_CONTACT_LEAD}
  />
);
