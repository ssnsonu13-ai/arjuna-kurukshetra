import { describe, expect, it, vi } from 'vitest';
import { Emitter } from '../src/core/events';

interface Events {
  hit: { damage: number };
  fell: string;
}

describe('Emitter', () => {
  it('delivers a payload to every listener of that event only', () => {
    const e = new Emitter<Events>();
    const a = vi.fn();
    const b = vi.fn();
    const other = vi.fn();
    e.on('hit', a);
    e.on('hit', b);
    e.on('fell', other);
    e.emit('hit', { damage: 12 });
    expect(a).toHaveBeenCalledWith({ damage: 12 });
    expect(b).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
  });

  it('stops delivering after off, or after the returned unsubscribe', () => {
    const e = new Emitter<Events>();
    const a = vi.fn();
    const b = vi.fn();
    e.on('fell', a);
    const stop = e.on('fell', b);
    e.off('fell', a);
    stop();
    stop();
    e.emit('fell', 'Bhishma');
    expect(a).not.toHaveBeenCalled();
    expect(b).not.toHaveBeenCalled();
  });

  it('does not call a listener twice for being added twice', () => {
    const e = new Emitter<Events>();
    const a = vi.fn();
    e.on('fell', a);
    e.on('fell', a);
    e.emit('fell', 'Karna');
    expect(a).toHaveBeenCalledTimes(1);
  });

  it('lets a listener remove itself while it is being called', () => {
    const e = new Emitter<Events>();
    const calls: string[] = [];
    const once = (who: string): void => {
      calls.push(`once:${who}`);
      e.off('fell', once);
    };
    e.on('fell', once);
    e.on('fell', (who) => calls.push(`always:${who}`));
    e.emit('fell', 'a');
    e.emit('fell', 'b');
    expect(calls).toEqual(['once:a', 'always:a', 'always:b']);
  });

  it('is silent with no listeners, and after clear', () => {
    const e = new Emitter<Events>();
    expect(() => e.emit('hit', { damage: 1 })).not.toThrow();
    const a = vi.fn();
    e.on('hit', a);
    e.clear();
    e.emit('hit', { damage: 1 });
    expect(a).not.toHaveBeenCalled();
  });
});
