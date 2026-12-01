import { describe, expect, it } from 'vitest';
import {
  activeBpm,
  buildPattern,
  DEFAULT_SHAPE,
  initialTempo,
  leftSong,
  origin,
  startedFrom,
  withFollow,
  withManualBpm,
  withReset,
  withTrack,
} from './tempoState';

const aurora = { songId: 's1', title: 'Aurora', bpm: 120 };

describe('tempo state', () => {
  it('starts following a cifra, with 100 BPM manual while there is none', () => {
    const s = initialTempo();
    expect(activeBpm(s)).toBe(100);
    expect(origin(s)).toBe('manual');
  });

  it('follows the cifra with BPM as soon as one is opened', () => {
    const s = withTrack(initialTempo(), aurora);
    expect(activeBpm(s)).toBe(120);
    expect(origin(s)).toBe('cifra');
  });

  it('a manual BPM leaves the cifra behind and keeps it when the song changes', () => {
    const manual = withManualBpm(withTrack(initialTempo(), aurora), 132);
    expect(origin(manual)).toBe('manual');
    expect(activeBpm(withTrack(manual, { songId: 's2', title: 'Brisa', bpm: 96 }))).toBe(132);
  });

  it('"Usar da cifra" brings the cifra back', () => {
    const manual = withManualBpm(withTrack(initialTempo(), aurora), 132);
    expect(activeBpm(withFollow(manual))).toBe(120);
  });

  it('losing the BPM of the followed cifra keeps the last value as manual, with no jump', () => {
    const lost = withTrack(withTrack(initialTempo(), aurora), null);
    expect(origin(lost)).toBe('manual');
    expect(activeBpm(lost)).toBe(120);
    expect(lost.track).toBeNull();
  });

  it('reset follows the cifra if there is one, else 100 manual', () => {
    expect(activeBpm(withReset(withManualBpm(initialTempo(), 60)))).toBe(100);
    expect(activeBpm(withReset(withManualBpm(withTrack(initialTempo(), aurora), 60)))).toBe(120);
  });

  it('stops only the followed cifra when another song opens or loses its BPM', () => {
    const playing = startedFrom(withTrack(initialTempo(), aurora));
    expect(leftSong(playing, { songId: 's1', bpm: 120 })).toBe(false);
    expect(leftSong(playing, { songId: 's2', bpm: 96 })).toBe(true);
    expect(leftSong(playing, { songId: 's2', bpm: undefined })).toBe(true);
    expect(leftSong(playing, { songId: 's1', bpm: 130 })).toBe(true);
    const manual = startedFrom(withManualBpm(withTrack(initialTempo(), aurora), 132));
    expect(leftSong(manual, { songId: 's2', bpm: 96 })).toBe(false);
    expect(leftSong(null, { songId: 's2', bpm: 96 })).toBe(false);
  });

  it('builds the pattern the engine plays from the BPM and the shape', () => {
    const pattern = buildPattern(withTrack(initialTempo(), aurora), DEFAULT_SHAPE);
    expect(pattern).toEqual({
      bpm: 120,
      numerator: 4,
      denominator: 4,
      accents: [3, 1, 1, 1],
      subdivision: 'quarter',
    });
  });
});
