jest.mock('react-native-keychain', () => {
  const store = {};
  return {
    getGenericPassword: jest.fn(async ({ service }) => (store[service] ? { password: store[service] } : false)),
    setGenericPassword: jest.fn(async (_u, p, { service }) => { store[service] = p; return true; }),
    resetGenericPassword: jest.fn(async ({ service }) => { delete store[service]; return true; }),
  };
});
jest.mock('@react-native-firebase/messaging', () => () => { throw new Error('no firebase'); });
jest.mock('@react-native-firebase/app', () => ({ apps: [] }));
jest.mock('react-native-webview', () => ({ WebView: () => null }));
jest.mock('react-native-linear-gradient', () => { const { View } = require('react-native'); return ({ children, style }) => require('react').createElement(View, { style }, children); });
jest.mock('react-native-vector-icons/Feather', () => () => null);
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

// Real NativeAnimatedHelper + a fake native module, so animations that use the native driver go
// through the same style validation as on a phone (e.g. width/height can't be native-driven).
jest.unmock('react-native/Libraries/Animated/NativeAnimatedHelper');
jest.mock('react-native/Libraries/Animated/NativeAnimatedModule', () => {
  const fns = {};
  const mod = new Proxy({}, { get: (_t, k) => (k === '__esModule' || k === 'then' ? undefined : (fns[k] = fns[k] || jest.fn())) });
  return { __esModule: true, default: mod };
});
jest.mock('react-native/Libraries/Animated/NativeAnimatedTurboModule', () => ({ __esModule: true, default: null }));
// The test renderer has no native view tags; give every view one so native animations can attach.
jest.mock('react-native/Libraries/ReactNative/RendererProxy', () => ({
  ...jest.requireActual('react-native/Libraries/ReactNative/RendererProxy'),
  findNodeHandle: () => 1,
}));
