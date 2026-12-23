import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      // Pro UI: optional max-3 stack cap.
      visibleToasts={3}
      gap={10}
      toastOptions={{
        classNames: {
          toast: "group toast",
          title: "group-[.toast]:text-base group-[.toast]:font-semibold",
          description: "group-[.toast]:!text-muted-foreground group-[.toast]:text-[13px]",
          // Sonner renders these buttons itself (not our <Button>), so its own
          // sizing has to be beaten with `!`. Values mirror Button size "xs" +
          // the shared 12px radius — keep in sync with ui/button.tsx.
          actionButton:
            "btn-dark group-[.toast]:!rounded-[12px] group-[.toast]:!h-7 group-[.toast]:!px-2.5 group-[.toast]:!text-xs",
          cancelButton:
            "btn-light group-[.toast]:!rounded-[12px] group-[.toast]:!h-7 group-[.toast]:!px-2.5 group-[.toast]:!text-xs",
          closeButton:
            "btn-icon group-[.toast]:!bg-[var(--bg-layer-2)] group-[.toast]:!border-[var(--rim-color)]",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
