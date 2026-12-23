import * as React from "react";

export type ChatbotBuilderActions = {
  onDuplicateNode: (id: string) => void;
  onDeleteNode: (id: string) => void;
};

const ChatbotActionsContext = React.createContext<ChatbotBuilderActions | null>(null);

export const ChatbotActionsProvider = ChatbotActionsContext.Provider;

export function useChatbotBuilderActions(): ChatbotBuilderActions | null {
  return React.useContext(ChatbotActionsContext);
}
