/**
 * 通知の送り主を示す公開鍵。ブラウザに登録するときに渡す。
 * 対になる秘密鍵は Bot の secret（VAPID_PRIVATE_KEY）だけに置く。取り替えると、登録済みの届け先には送れなくなる。
 */
export const VAPID_PUBLIC_KEY =
  'BJv1vE1lptQdVVmCJGAUPI9zjl_MUNDVBfZTfodBHFkNS-35PHQzQs6q8Sf5MPNVSO7Vy1vs-VKuquZX5yxPs-Y';
