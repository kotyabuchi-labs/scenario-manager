import { AboutContent } from './_components/AboutContent';

const START_YEAR = 2026;

export const Metadata = () => (
  <>
    <title>サービスについて</title>
    <meta name="description" content="シナプレ管理くんの概要と権利表記" />
  </>
);

export default function AboutPage() {
  const currentYear = new Date().getFullYear();
  const years =
    currentYear <= START_YEAR
      ? `${START_YEAR}`
      : `${START_YEAR}-${currentYear}`;

  return <AboutContent years={years} />;
}
