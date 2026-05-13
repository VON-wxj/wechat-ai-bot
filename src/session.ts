type Role = "user" | "assistant";

interface Message {
  role: Role;
  content: string;
}

const MAX_ROUNDS = 10;
const store = new Map<string, Message[]>();

export function getHistory(conversationId: string): Message[] {
  return store.get(conversationId) || [];
}

export function addMessage(
  conversationId: string,
  role: Role,
  content: string
): void {
  const history = getHistory(conversationId);
  history.push({ role, content });

  // Keep only the last N rounds (N*2 messages)
  const maxMessages = MAX_ROUNDS * 2;
  if (history.length > maxMessages) {
    history.splice(0, history.length - maxMessages);
  }

  store.set(conversationId, history);
}
