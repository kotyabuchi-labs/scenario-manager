type MascotProps = {
  /** 指定しなければ、親の文字の大きさに合わせる */
  size?: number;
};

/** サービスのロゴのマスコット。横か近くに「シナプレ管理くん」と書いて飾りとして置く。色は親の文字色になる */
export const Mascot = ({ size }: MascotProps) => (
  <svg width={size ?? '1em'} height={size ?? '1em'} aria-hidden="true">
    <use href="/mascot.svg#mascot" />
  </svg>
);
