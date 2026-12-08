// Public surface of the reports feature (S3: FR-007, FR-008, FR-009).
export { NewReportScreen } from './screens/NewReportScreen';
// S8 AI voice message: the same D-24 voice limits and microphone flow as the voice note.
export { ATTACHMENT_LIMITS, VOICE_NOTE_AUTO_STOP_MS } from './attachment-limits';
export { useMicrophoneAccess, type MicrophoneAccess } from './hooks/useMicrophoneAccess';
