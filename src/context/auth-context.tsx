'use client';

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { isNil } from 'ramda';

import { selectCurrentUser } from '@/db/helpers';
import { isAuthUnavailable } from '@/lib/authError';
import { createClient } from '@/lib/supabase/client';
import { getSignupAccount } from '@/lib/supabase/signupAccount';

import type { Database } from '@/db/types';
import type { SignupAccount } from '@/lib/supabase/signupAccount';

type UserRole = Database['public']['Enums']['role'];

interface AuthUser {
  userId: string;
  userName: string;
  discordId: string | null;
  nickname: string;
  avatar: string | null;
  role: UserRole;
}

type AuthContextType = {
  user: AuthUser | null;
  /** 認証を終え、まだ登録していない人のアカウント */
  signupAccount: SignupAccount | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isNewUser: boolean;
  /** 認証か利用者情報の問い合わせに失敗し、ログインしているか・登録済みかが分からない */
  isUnavailable: boolean;
  setUser: (user: AuthUser) => void;
  clearUser: () => void;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

type AuthProviderProps = {
  children: ReactNode;
  initialUser?: AuthUser | null;
  initialSignupAccount?: SignupAccount | null;
  initialIsUnavailable?: boolean;
};

export const AuthProvider = ({
  children,
  initialUser = null,
  initialSignupAccount = null,
  initialIsUnavailable = false,
}: AuthProviderProps) => {
  const [user, setUserState] = useState<AuthUser | null>(initialUser);
  const [signupAccount, setSignupAccount] = useState<SignupAccount | null>(
    initialSignupAccount,
  );
  const [isLoading, setIsLoading] = useState(
    isNil(initialUser) && isNil(initialSignupAccount),
  );

  const [isLookupFailed, setIsLookupFailed] = useState(initialIsUnavailable);
  // 画面を取り直した結果は、中身の部品の effect（ログインの案内を開くなど）より先に反映する
  const [syncedIsUnavailable, setSyncedIsUnavailable] =
    useState(initialIsUnavailable);
  if (syncedIsUnavailable !== initialIsUnavailable) {
    setSyncedIsUnavailable(initialIsUnavailable);
    setIsLookupFailed(initialIsUnavailable);
  }

  // 認証状態からユーザー情報を取得する関数
  const fetchUserFromAuth = useCallback(async () => {
    const supabase = createClient();
    const {
      data: { user: authUser },
      error: authError,
    } = await supabase.auth.getUser();

    // 未ログインとも未登録とも確認できていないので、分かっていた利用者の表示は変えない。
    // ログの出力先はサーバー側だけなので（instrumentation.ts）、ここでは記録しない
    if (isAuthUnavailable(authError)) {
      setIsLookupFailed(true);
      setIsLoading(false);
      return;
    }

    if (!authUser) {
      setUserState(null);
      setSignupAccount(null);
      setIsLookupFailed(false);
      setIsLoading(false);
      return;
    }

    // 本人の行を取得
    const { data: dbUser, error } = await selectCurrentUser(supabase)
      .select('user_id, user_name, discord_account_id, nickname, image, role')
      .maybeSingle();

    if (!isNil(error)) {
      setIsLookupFailed(true);
      setIsLoading(false);
      return;
    }

    if (dbUser) {
      // 既存ユーザー
      setUserState({
        userId: dbUser.user_id,
        userName: dbUser.user_name,
        discordId: dbUser.discord_account_id,
        nickname: dbUser.nickname,
        avatar: dbUser.image,
        role: dbUser.role,
      });
      setSignupAccount(null);
    } else {
      // 新規ユーザー（認証済みだがusersテーブルに未登録）
      setUserState(null);
      setSignupAccount(getSignupAccount(authUser));
    }
    setIsLookupFailed(false);
    setIsLoading(false);
  }, []);

  // 初期値がある場合は設定、ない場合は認証状態を監視
  useEffect(() => {
    setIsLookupFailed(initialIsUnavailable);
    if (!isNil(initialUser) || !isNil(initialSignupAccount)) {
      setUserState(initialUser);
      setSignupAccount(initialSignupAccount);
      setIsLoading(false);
      return;
    }

    // 認証状態の変更を監視
    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        fetchUserFromAuth();
      } else if (event === 'SIGNED_OUT') {
        setUserState(null);
        setSignupAccount(null);
        setIsLookupFailed(false);
        setIsLoading(false);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [
    initialUser,
    initialSignupAccount,
    initialIsUnavailable,
    fetchUserFromAuth,
  ]);

  const setUser = (newUser: AuthUser) => {
    setUserState(newUser);
    setSignupAccount(null);
  };

  const clearUser = () => {
    setUserState(null);
    setSignupAccount(null);
  };

  const value: AuthContextType = {
    user,
    signupAccount,
    isLoading,
    isAuthenticated: !isNil(user),
    isNewUser: isNil(user) && !isNil(signupAccount),
    isUnavailable: isLookupFailed && isNil(user) && isNil(signupAccount),
    setUser,
    clearUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (isNil(context)) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export type { AuthUser, AuthContextType, SignupAccount, UserRole };
