import { describe, expect, it, vi } from 'vitest';
import { StoryState } from '../../src/story/StoryState';

describe('StoryState', () => {
  it('derives objectives, barriers, shortcuts, lamps, and Wick target monotonically', () => {
    const state = new StoryState();
    const listener = vi.fn();
    state.subscribe(listener);

    let view = state.derive();
    expect(view.chapter).toBe(1);
    expect(view.openBarriers).toEqual(['dock']);
    expect(view.litLamps).toEqual([]);
    expect(view.staffVisible).toBe(false);
    expect(view.elianVisible).toBe(false);

    state.setFlags({ met_bram: true, gate_B2_open: true });
    expect(listener).toHaveBeenCalledTimes(1);
    view = state.derive();
    expect(view.openBarriers).toContain('village');
    expect(view.objective).toContain('Nila');

    state.setFlags({ met_nila: true, has_lamp_pole: true, lit_L1: true, seen_mem_1: true });
    view = state.derive();
    expect(view.chapter).toBe(2);
    expect(view.staffVisible).toBe(true);
    expect(view.litLamps).toEqual(['L1']);
    expect(view.openBarriers).toContain('orchard');

    state.jumpToChapter(4);
    view = state.derive();
    expect(view.chapter).toBe(4);
    expect(view.openShortcuts).toEqual(['S1']);
    expect(view.openBarriers).toContain('chapel');

    state.jumpToChapter(5);
    state.setFlags({ lit_L5: true });
    view = state.derive();
    expect(view.chapter).toBe(5);
    expect(view.openShortcuts).toEqual(['S1', 'S2']);
    expect(view.elianVisible).toBe(true);
  });

  it('resets cleanly back to Chapter 1 dock start', () => {
    const state = new StoryState();
    state.jumpToChapter(5);
    state.setFlags({ lit_L5: true, ending_chosen: 'rest' });
    state.reset();
    const view = state.derive();
    expect(view.chapter).toBe(1);
    expect(view.openBarriers).toEqual(['dock']);
    expect(view.litLamps).toEqual([]);
    expect(state.getEnding()).toBe('none');
  });
});
