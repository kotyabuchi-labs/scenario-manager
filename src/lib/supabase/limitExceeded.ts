/** DB のトリガーが、回数の上限を超えた書き込みを断ったか。 */
export const isLimitExceeded = ({ code }: { code: string }) => code === 'PT429';
