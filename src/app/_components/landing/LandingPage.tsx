import { AuthPopupListener } from '../../(main)/_components/MainLayoutContent/AuthPopupListener';
import { ClosingCta } from './ClosingCta';
import { FeatureShowcase } from './FeatureShowcase';
import { HowToSteps } from './HowToSteps';
import { LandingFooter } from './LandingFooter';
import { LandingHeader } from './LandingHeader';
import { LandingHero } from './LandingHero';
import { SupportedSystems } from './SupportedSystems';
import * as styles from './styles';

type LandingPageProps = {
  isAuthenticated: boolean;
};

export const LandingPage = ({ isAuthenticated }: LandingPageProps) => (
  <div className={styles.page}>
    {isAuthenticated ? null : <AuthPopupListener />}
    <LandingHeader isAuthenticated={isAuthenticated} />
    <main>
      <LandingHero isAuthenticated={isAuthenticated} />
      <FeatureShowcase />
      <HowToSteps />
      <SupportedSystems />
      <ClosingCta isAuthenticated={isAuthenticated} />
    </main>
    <LandingFooter />
  </div>
);
