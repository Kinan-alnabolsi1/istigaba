/** TanStack Query keys of the chat feature. The thread lives in the in-memory query cache only. */
export const chatKeys = {
  thread: (reportId: string) => ['chat', 'thread', reportId] as const,
};
