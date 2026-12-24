import { Button } from '@/components/elements/button/button';

import type { Ref } from 'react';
import type { RegisteredUser } from './SignupModal';

type SignupCompletionFooterProps = {
  startRef: Ref<HTMLButtonElement>;
  registeredUser: RegisteredUser | null;
  onComplete: (registeredUser: RegisteredUser | null) => void;
};

/** 登録を終えたことを確かめて、登録した内容でアプリを使い始める。 */
export const SignupCompletionFooter = ({
  startRef,
  registeredUser,
  onComplete,
}: SignupCompletionFooterProps) => (
  <Button
    ref={startRef}
    type="button"
    w="full"
    onClick={() => onComplete(registeredUser)}
  >
    はじめる
  </Button>
);
