import React from 'react';
import renderer, { act } from 'react-test-renderer';

// Kept in its own file: it uses fake timers, and Jest runs each test file in a fresh,
// separate environment, so those timers can never leak into the screen tests.
jest.useFakeTimers();

test('opening animation plays and hands over to the app', async () => {
  const IntroAnimation = require('../src/components/IntroAnimation').default;
  const onDone = jest.fn();
  let tree!: renderer.ReactTestRenderer;
  await act(async () => { tree = renderer.create(<IntroAnimation ready={false} onDone={onDone} />); });
  await act(async () => { jest.advanceTimersByTime(6000); });
  expect(onDone).not.toHaveBeenCalled(); // waits for the app behind it to be ready
  await act(async () => { tree.update(<IntroAnimation ready onDone={onDone} />); });
  await act(async () => { jest.advanceTimersByTime(3000); });
  expect(onDone).toHaveBeenCalledTimes(1);
  await act(async () => { tree.unmount(); });
});
