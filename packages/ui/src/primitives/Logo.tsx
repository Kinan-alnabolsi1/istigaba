// Official Istigaba mark (shield, location pin and pulse). The artwork carries its own white
// background, so it sits on a bordered rounded tile that reads the same in light and dark.
import { Image, View } from 'react-native';
import logoMark from '../../assets/logo-mark.png';

export function Logo({ size = 80 }: { size?: number }) {
  return (
    <View
      className="items-center justify-center overflow-hidden rounded-xl border border-border bg-white"
      style={{ width: size, height: size }}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Image source={logoMark} style={{ width: size, height: size }} resizeMode="contain" />
    </View>
  );
}
