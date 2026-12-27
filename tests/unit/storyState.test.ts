import { describe, expect, it, vi } from 'vitest';
import { StoryState } from '../../src/story/StoryState';

describe('StoryState', () => {
  it('derives objectives, barriers, shortcuts, lamps, carried items, and Jugnu target monotonically', () => {
    const state = new StoryState();
    const listener = vi.fn();
    state.subscribe(listener);

    let view = state.derive();
    expect(view.chapter).toBe(1);
    expect(view.chapterTitle).toContain('The Darkened Harbour');
    expect(view.openBarriers).toEqual(['dock']);
    expect(view.litLamps).toEqual([]);
    expect(view.staffVisible).toBe(false);
    expect(view.hariVisible).toBe(false);
    expect(view.carriedItems).toEqual([]);
    expect(view.objective).toContain('Govind Kaka');

    state.setFlags({ met_govind: true, gate_B2_open: true });
    expect(listener).toHaveBeenCalledTimes(1);
    view = state.derive();
    expect(view.openBarriers).toContain('village');
    expect(view.objective).toContain('Kavita Didi');

    state.setFlags({
      met_kavita: true,
      has_lamp_pole: true,
      has_hearth_ember: true,
    });
    view = state.derive();
    expect(view.carriedItems.map((i) => i.id)).toEqual(['pole', 'ember']);
    expect(view.objective).toContain('Aangan Lamp');

    state.setFlags({ lit_L1: true, seen_mem_1: true });
    view = state.derive();
    expect(view.chapter).toBe(2);
    expect(view.staffVisible).toBe(true);
    expect(view.litLamps).toEqual(['L1']);
    expect(view.openBarriers).toContain('orchard');
    // Ember consumed once L1 ignites
    expect(view.carriedItems.map((i) => i.id)).toEqual(['pole']);

    state.jumpToChapter(4);
    view = state.derive();
    expect(view.chapter).toBe(4);
    expect(view.openShortcuts).toEqual(['S1']);
    expect(view.openBarriers).toContain('chapel');

    state.jumpToChapter(5);
    state.setFlags({ turned_L5_valve: true, lit_L5: true });
    view = state.derive();
    expect(view.chapter).toBe(5);
    expect(view.openShortcuts).toEqual(['S1', 'S2']);
    expect(view.hariVisible).toBe(true);
    expect(view.objective).toContain('Hari Dada');

    // Once Hari Dada's soul is freed, he ascends and leaves the summit
    state.setFlags({ soul_freed: true });
    view = state.derive();
    expect(view.hariVisible).toBe(false);

    state.setFlags({ sunrise_complete: true, ending_chosen: 'dawn' });
    view = state.derive();
    expect(view.objective).toContain('Sagar Deep');
    expect(state.getEnding()).toBe('dawn');
  });

  it('resets cleanly back to Chapter 1 dock start', () => {
    const state = new StoryState();
    state.jumpToChapter(5);
    state.setFlags({ lit_L5: true, soul_freed: true, sunrise_complete: true, ending_chosen: 'dawn' });
    state.reset();
    const view = state.derive();
    expect(view.chapter).toBe(1);
    expect(view.openBarriers).toEqual(['dock']);
    expect(view.litLamps).toEqual([]);
    expect(state.getEnding()).toBe('none');
  });
});
