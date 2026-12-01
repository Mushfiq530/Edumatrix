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
jest.mock('react-native-screens', () => ({ ...jest.requireActual('react-native-screens'), enableScreens: jest.fn() }));
