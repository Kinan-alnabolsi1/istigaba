export function parseChatMessage(value: string): string | null {
  const text = value.trim();
  return text && !text.includes('\0') && Array.from(text).length <= 4000 ? text : null;
}
