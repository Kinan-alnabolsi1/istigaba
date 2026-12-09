// Public surface of the chat feature (S9: FR-025). Other features import only from this file.
// Entry buttons push `{ pathname: '/chat/[reportId]', params: { reportId } }` (typed route) instead of
// importing from here: my-reports is imported by this feature, so the reverse import would be a cycle.
export { ChatScreen } from './screens/ChatScreen';
