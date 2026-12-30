/*!
 * The sound of gecam (engine/src/sound in the repository my-gecam). Copyright 2026 the gecam authors.
 * Licensed under the Apache License, Version 2.0: http://www.apache.org/licenses/LICENSE-2.0
 * Changed for Night Tape: every file says at its beginning what is different in it.
 */
// Out of machines.ts and camera/models.ts, the two recorders this game has, without types and with their parts put together. Two of the
// numbers are changed: the hum of the mains is 50 Hz, as it is in Tokyo, and the camcorder's level control stops at 55 dB instead of 46,
// or a switch in a quiet garage is as loud on the tape as a crash. `ears` are new: what you hear with no camera in between.

/** Numbers from data sheets of the time. "S/N x dB" is measured from the 3 % distortion level, about 2 dB under the clip level here,
 *  so hiss = -(S/N) - 2. Gain controls work between two sound levels: below `lo` and above `hi` the gain stands still. */
export const MACHINES = {
  /** A Hi8 camcorder. Electret pair behind a plastic grille: most camcorders after 1988. Consumer chip: fast down, slow up. Loud sounds
   *  clip first and then duck everything. Sound under the picture, frequency modulated: up to 15 kHz, buzz at the field rate. */
  tape: {
    mic: {
      noise: 31,
      pattern: 0.6,
      shadow: -9,
      lowCut: 120,
      highCut: 12000,
      presence: 4,
      clip: 116,
      windSize: 0.028,
      windScreen: 5,
      stereo: 48,
    },
    agc: { lo: 55, hi: 92, target: -18, attack: 0.018, hold: 0.06, release: 1.6 },
    medium: {
      kind: 'fm',
      lo: 30,
      hi: 15000,
      hiss: -64,
      hum: -82,
      mains: 50,
      speed: [[1.3, 0.005]],
      flutter: 0.003,
      drive: 0,
      emphasis: 0,
      flicker: 0,
      dropouts: 1.5,
      headSwitch: -60,
      field: 59.94,
      breathing: 52,
      crackle: 0,
      channels: 2,
    },
    motor: { level: 32, drum: 30, whine: 875 },
  },
  /** A 16 mm film camera. Boom in a wind shield, or a good film microphone. Automatic of a one-man documentary recorder. The optical
   *  track on a worn print: 90 Hz to 6 kHz, dust crackle, sprockets. 24 pictures a second, pulled down one by one. */
  film: {
    mic: {
      noise: 14,
      pattern: 0.36,
      shadow: -13,
      lowCut: 60,
      highCut: 18000,
      presence: 1.5,
      clip: 130,
      windSize: 0.15,
      windScreen: 26,
      stereo: 30,
    },
    agc: { lo: 55, hi: 96, target: -20, attack: 0.008, hold: 0.2, release: 2.5 },
    medium: {
      kind: 'optical',
      lo: 80,
      hi: 6200,
      hiss: -43,
      hum: -64,
      mains: 50,
      speed: [
        [0.9, 0.08],
        [2.4, 0.07],
        [24, 0.1],
      ],
      flutter: 0.07,
      drive: 4,
      emphasis: 7,
      flicker: 0.5,
      dropouts: 1.2,
      headSwitch: -90,
      field: 0,
      breathing: 0,
      crackle: 6,
      channels: 2,
    },
    motor: { level: 33, drum: 24, whine: 610, chop: 0.9 },
  },
  /** Your own ears: no hiss, no tape, no motor. They get used to a quiet garage as well as to a loud road, only not all the way. */
  ears: {
    mic: {
      noise: -20,
      pattern: 0.75,
      shadow: -3,
      lowCut: 28,
      highCut: 17000,
      presence: 0,
      clip: 140,
      windSize: 0.18,
      windScreen: 40,
      stereo: 70,
    },
    agc: { lo: 42, hi: 104, target: -33, even: 0.62, attack: 0.03, hold: 0.25, release: 2.4 },
    medium: {
      kind: 'fm',
      lo: 24,
      hi: 18000,
      hiss: -130,
      hum: -130,
      mains: 50,
      speed: [],
      flutter: 0,
      drive: 0,
      emphasis: 0,
      flicker: 0,
      dropouts: 0,
      headSwitch: -130,
      field: 0,
      breathing: 0,
      crackle: 0,
      channels: 2,
    },
    motor: { level: -60, drum: 30, whine: 900 },
  },
}
