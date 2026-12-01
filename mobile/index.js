import { AppRegistry } from 'react-native';
import App from './src/App';
// Required by React Native Firebase for data-bearing pushes in the background; Android itself
// displays the notification block, so there is nothing to do here.
// Guarded: if Firebase is not configured (no google-services.json) the app must still start.
try {
  const messaging = require('@react-native-firebase/messaging').default;
  messaging().setBackgroundMessageHandler(async () => {});
} catch (e) {}
AppRegistry.registerComponent('EduMatrix', () => App);
