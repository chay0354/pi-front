import {Audio} from 'expo-av';

/** Voice notes: recording settings and the file type they produce. */
export const voiceRecordingOptions = () =>
  Audio.RecordingOptionsPresets.HIGH_QUALITY;

export const voiceFileFormat = () => ({
  type: 'audio/m4a',
  name: `voice-${Date.now()}.m4a`,
});
