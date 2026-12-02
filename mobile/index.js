import React from 'react';
import { AppRegistry, Text, View } from 'react-native';
import ErrorBoundary from './src/components/ErrorBoundary';

// If the app code itself fails to load, show the error instead of a blank window.
let App;
try {
  App = require('./src/App').default;
} catch (e) {
  const msg = String((e && e.stack) || e);
  App = () => React.createElement(View, { style: { flex: 1, backgroundColor: '#12333c', padding: 24, paddingTop: 72 } },
    React.createElement(Text, { selectable: true, style: { color: '#f3fbe4', fontSize: 12 } }, 'LOAD ERROR\n' + msg));
}

// Required by React Native Firebase for data-bearing pushes in the background; Android itself
// displays the notification block, so there is nothing to do here.
// Guarded: if Firebase is not configured (no google-services.json) the app must still start.
try {
  const messaging = require('@react-native-firebase/messaging').default;
  messaging().setBackgroundMessageHandler(async () => {});
} catch (e) {}

const Root = () => React.createElement(ErrorBoundary, null, React.createElement(App));
AppRegistry.registerComponent('EduMatrix', () => Root);
