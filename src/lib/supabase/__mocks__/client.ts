/** Storybookでは実際の認証や外部サービスへの通信を開始しない。 */
export const createClient = () => ({
  auth: {
    getUser: async () => ({ data: { user: null }, error: null }),
    onAuthStateChange: () => ({
      data: { subscription: { unsubscribe: () => {} } },
    }),
    signInWithOAuth: async () => ({
      data: { url: null },
      error: new Error('Storybookでは認証を開始しません'),
    }),
    linkIdentity: async () => ({
      data: { url: null },
      error: new Error('Storybookでは認証を開始しません'),
    }),
    signOut: async () => ({ error: null }),
  },
});
