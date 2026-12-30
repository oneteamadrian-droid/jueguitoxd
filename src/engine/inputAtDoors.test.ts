import assert from 'node:assert/strict';
import test from 'node:test';
import { InputManager } from './InputManager';

type KeyHandler = (e: Pick<KeyboardEvent, 'code' | 'repeat'> & { target: null; preventDefault(): void }) => void;

function press(input: InputManager, code: string, repeat = false): void {
  const { handleKeyDown } = input as unknown as { handleKeyDown: KeyHandler };
  handleKeyDown({ code, repeat, target: null, preventDefault: () => undefined });
}

test('walking through a door keeps the keys that are still held and forgets the taps', () => {
  const input = new InputManager();
  press(input, 'KeyD');
  press(input, 'KeyS');
  press(input, 'KeyJ');
  press(input, 'Space');
  input.clearTaps();
  const intent = input.getSnapshot();
  assert.ok(intent.moveX > 0 && intent.moveY > 0, 'still walking diagonally');
  assert.equal(intent.primaryHeld, true, 'still shooting');
  assert.equal(input.consumeDashBuffer(), false, 'the dash of the previous room is gone');
});

test('a key held while a menu opens does not count as a new press when the keyboard repeats it', () => {
  const input = new InputManager();
  const shortcuts: string[] = [];
  (input as unknown as { onKeyShortcut: (code: string) => void }).onKeyShortcut = (code) => shortcuts.push(code);
  press(input, 'KeyE');
  input.clearAll();
  press(input, 'KeyE', true);
  press(input, 'KeyE', true);
  assert.deepEqual(shortcuts, ['KeyE']);
});
