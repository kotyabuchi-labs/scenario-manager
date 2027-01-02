import { PrivacyContent } from './_components/PrivacyContent';

export const Metadata = () => (
  <>
    <title>プライバシーポリシー</title>
    <meta
      name="description"
      content="シナプレ管理くんが集める情報と、その使いみち・削除の求め方"
    />
  </>
);

export default function PrivacyPage() {
  return <PrivacyContent />;
}
