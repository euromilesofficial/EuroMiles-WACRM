import * as React from "react";

export type BuilderNodeActions = {
  readOnly: boolean;
  onDuplicateNode: (id: string) => void;
  onDeleteNode: (id: string) => void;
  onQuickAddFromNode: (sourceId: string, branch?: string) => void;
};

export const BuilderActionsContext = React.createContext<BuilderNodeActions | null>(null);

export function useBuilderActions() {
  return React.useContext(BuilderActionsContext);
}
