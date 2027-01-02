import {
  TERMS_CONTACT_LEAD,
  TERMS_ENACTED_ON,
  TERMS_INTRO,
  TERMS_REVISED_ON,
  TERMS_SECTIONS,
} from './content';

import { PolicyDocument } from '@/components/blocks/PolicyDocument';

export const TermsContent = () => (
  <PolicyDocument
    title="利用規約"
    intro={TERMS_INTRO}
    enactedOn={TERMS_ENACTED_ON}
    revisedOn={TERMS_REVISED_ON}
    sections={TERMS_SECTIONS}
    contactLead={TERMS_CONTACT_LEAD}
  />
);
