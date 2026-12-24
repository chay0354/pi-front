import {Audio} from 'expo-av';

/** AAC first: iPhones can't play the WebM that browsers record by default. */
const FORMATS = [
  {mimeType: 'audio/mp4;codecs=mp4a.40.2', type: 'audio/mp4', extension: 'm4a'},
  {mimeType: 'audio/mp4', type: 'audio/mp4', extension: 'm4a'},
  {mimeType: 'audio/webm;codecs=opus', type: 'audio/webm', extension: 'webm'},
];

const format = () =>
  FORMATS.find(({mimeType}) =>
    window.MediaRecorder?.isTypeSupported?.(mimeType),
  ) || FORMATS[1];

export const voiceRecordingOptions = () => ({
  ...Audio.RecordingOptionsPresets.HIGH_QUALITY,
  web: {mimeType: format().mimeType, bitsPerSecond: 128000},
});

export const voiceFileFormat = () => {
  const {type, extension} = format();
  return {type, name: `voice-${Date.now()}.${extension}`};
};
