module.exports = {
  rootDir: '..',
  preset: 'react-native',
  testMatch: ['<rootDir>/__smoke__/*.test.tsx'],
  setupFiles: ['<rootDir>/__smoke__/setup.js'],
  transformIgnorePatterns: ['node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation|react-native-.*|@react-native-firebase)/)'],
};
