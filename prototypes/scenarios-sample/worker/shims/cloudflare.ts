import { requestContext } from '../context';

/** @opennextjs/cloudflare の代わり。Worker の設定（R2 など）を渡す */
export const getCloudflareContext = () => ({ env: requestContext().env });
