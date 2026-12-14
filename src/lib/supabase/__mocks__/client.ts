import type { AuthChangeEvent, Session } from '@supabase/supabase-js';

/** Storybookでは実際の認証や外部サービスへの通信を開始しない。 */
export const createClient = () => ({
  auth: {
    getUser: async () => ({ data: { user: null }, error: null }),
    onAuthStateChange: (
      callback: (event: AuthChangeEvent, session: Session | null) => void,
    ) => {
      let isSubscribed = true;
      queueMicrotask(() => {
        if (isSubscribed) callback('SIGNED_OUT', null);
      });
      return {
        data: {
          subscription: {
            unsubscribe: () => {
              isSubscribed = false;
            },
          },
        },
      };
    },
    signInWithOAuth: async () => ({
      data: { url: null },
      error: new Error('Storybookでは認証を開始しません'),
    }),
    signOut: async () => ({ error: null }),
  },
});
