import React from 'react';
import { DevSettings, Pressable, ScrollView, Text, View } from 'react-native';

// Release builds hide JavaScript errors, which shows up as a blank teal window. This catches any
// render error and shows it on a branded screen instead, with a retry button and the details.
type State = { error: Error | null; open: boolean };
export default class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { error: null, open: false };
  static getDerivedStateFromError(error: Error) { return { error }; }
  retry = () => { this.setState({ error: null, open: false }); try { DevSettings.reload(); } catch { /* release: re-render instead */ } };
  render() {
    const { error, open } = this.state;
    if (!error) return this.props.children;
    return (
      <View style={{ flex: 1, backgroundColor: '#12333c', padding: 24, paddingTop: 72 }}>
        <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: '#c8ec58', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 26, fontWeight: '800', color: '#18260b' }}>!</Text>
        </View>
        <Text style={{ color: '#f3fbe4', fontSize: 24, fontWeight: '800', marginTop: 20 }}>Something went wrong</Text>
        <Text style={{ color: '#bcd6c8', fontSize: 15, marginTop: 8 }}>The app hit an unexpected error. Try again, and if it keeps happening send a screenshot of the details.</Text>
        <Pressable onPress={this.retry} style={{ marginTop: 24, backgroundColor: '#c8ec58', borderRadius: 14, paddingVertical: 14, alignItems: 'center' }}>
          <Text style={{ color: '#18260b', fontWeight: '800', fontSize: 15 }}>Try again</Text>
        </Pressable>
        <Pressable onPress={() => this.setState({ open: !open })} style={{ marginTop: 14, alignItems: 'center' }}>
          <Text style={{ color: '#c8ec58', fontWeight: '700' }}>{open ? 'Hide details' : 'Show details'}</Text>
        </Pressable>
        {open && (
          <ScrollView style={{ marginTop: 12, backgroundColor: 'rgba(0,0,0,0.25)', borderRadius: 12 }} contentContainerStyle={{ padding: 12 }}>
            <Text selectable style={{ color: '#f3fbe4', fontSize: 12 }}>{String(error.stack || error.message || error)}</Text>
          </ScrollView>
        )}
      </View>
    );
  }
}
