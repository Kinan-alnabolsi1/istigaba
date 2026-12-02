// Jest (jest-expo) for the field unit app. pnpm keeps packages under node_modules/.pnpm/<name>/node_modules,
// so the transform allowlist must match through that prefix as well.
const transformed = [
  '(jest-)?react-native',
  '@react-native(-community)?',
  'expo(nent)?',
  '@expo(nent)?/.*',
  '@expo-google-fonts/.*',
  'expo-router',
  'react-navigation',
  '@react-navigation/.*',
  'nativewind',
  'react-native-css-interop',
  'lucide-react-native',
  '@istigaba/.*',
].join('|');

// lucide-react-native resolves to an .mjs file under the react-native condition, which jest-expo
// does not transform; Jest uses its CommonJS build instead.
const lucide = require.resolve('lucide-react-native', {
  paths: [require('path').join(__dirname, '../../packages/ui')],
});

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  setupFiles: ['./test/setup.ts'],
  // The first render of a screen suite (fonts, NativeWind, i18n) is slow on cold Windows runs.
  testTimeout: 30000,
  moduleNameMapper: { '^lucide-react-native$': lucide },
  transformIgnorePatterns: [`node_modules/(?!(\\.pnpm/[^/]+/node_modules/)?(${transformed}))`],
};
