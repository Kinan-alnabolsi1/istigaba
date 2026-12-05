import { useTokens, type LucideIcon } from '@istigaba/ui';
import { View } from 'react-native';

/** Rounded tinted square holding a decorative icon (report type and home cards). */
export function IconTile({ icon: Icon, size = 40 }: { icon: LucideIcon; size?: number }) {
  const tokens = useTokens();
  return (
    <View
      className="items-center justify-center rounded-md bg-surface-tint"
      style={{ width: size, height: size }}
    >
      <Icon size={Math.round(size / 2)} color={tokens['callout-info-fg']} strokeWidth={2} />
    </View>
  );
}
