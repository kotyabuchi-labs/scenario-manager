import { ark } from '@ark-ui/react';

import { styled } from '@/styled-system/jsx';
import { card } from '@/styled-system/recipes';

/** asChild で既存のリンクやセクションにカードのスタイルを適用する。 */
export const Card = styled(ark.div, card);

Card.displayName = 'Card';
