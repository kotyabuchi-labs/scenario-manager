import { TermsContent } from './_components/TermsContent';

export const Metadata = () => (
  <>
    <title>利用規約</title>
    <meta
      name="description"
      content="シナプレ管理くんを利用するときの条件と、禁止していること"
    />
  </>
);

export default function TermsPage() {
  return <TermsContent />;
}
