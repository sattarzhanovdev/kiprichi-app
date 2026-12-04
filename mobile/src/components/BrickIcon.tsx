import { BrickWall } from 'lucide-react-native';
import React from 'react';

import { colors } from '@/theme/tokens';

export function BrickIcon({ color = colors.ink, size = 22 }: { color?: string; size?: number }) {
  return <BrickWall color={color} size={size} strokeWidth={1.75} />;
}
