/**
 * iOS plays Web Audio in the "ambient" session category by default, which the Ring/Silent
 * switch mutes. Phones are often silenced during a service, so ask for "playback" (Audio
 * Session API, recent Safari). Synchronous, inside the tap; absent or failing is harmless.
 */
export function requestPlaybackAudioSession(): void {
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'playback';
  } catch {
    // unsupported or refused: the audio just follows the default session
  }
}
