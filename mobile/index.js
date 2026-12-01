import React from 'react';
import { AppRegistry, ScrollView, Text } from 'react-native';

function Fail({ msg }) {
  return React.createElement(
    ScrollView,
    { style: { flex: 1, backgroundColor: '#ffffff' }, contentContainerStyle: { padding: 20, paddingTop: 60 } },
    React.createElement(Text, { selectable: true, style: { color: '#b00020', fontSize: 12 } }, msg),
  );
}

class Boundary extends React.Component {
  state = { err: null };
  static getDerivedStateFromError(err) { return { err }; }
  render() {
    return this.state.err
      ? React.createElement(Fail, { msg: 'RENDER ERROR\n' + String((this.state.err && this.state.err.stack) || this.state.err) })
      : this.props.children;
  }
}

let App;
try {
  App = require('./src/App').default;
} catch (e) {
  App = () => React.createElement(Fail, { msg: 'LOAD ERROR\n' + String((e && e.stack) || e) });
}

try {
  const messaging = require('@react-native-firebase/messaging').default;
  messaging().setBackgroundMessageHandler(async () => {});
} catch (e) {}

AppRegistry.registerComponent('EduMatrix', () => () =>
  React.createElement(Boundary, null, React.createElement(App)),
);