import { useEffect, useState } from "react";
import { toast } from "sonner";
import { registerPwa, activateWaitingWorker } from "@/lib/pwa/register";
import { useTranslation } from "react-i18next";

/**
 * Mounts the PWA registrar and shows a toast when an update is ready.
 * Safe in preview / dev — registrar refuses those contexts.
 */
export function PwaProvider() {
  const { t } = useTranslation("features");
  const [online, setOnline] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setOnline(navigator.onLine);
    const goOnline = () => {
      setOnline(true);
      toast.success(t("pwaProvider.toastBackOnline"), { id: "pwa-online" });
    };
    const goOffline = () => {
      setOnline(false);
      toast.warning(t("pwaProvider.toastYouReOfflineSomeFeatures"), {
        id: "pwa-online",
        duration: 4000,
      });
    };
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);

    void registerPwa((reg) => {
      toast(t("pwaProvider.toastANewVersionIsAvailable"), {
        id: "pwa-update",
        duration: Infinity,
        action: {
          label: "Refresh",
          onClick: () => activateWaitingWorker(reg),
        },
      });
    });

    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  // Non-visual — feedback goes through toasts.
  void online;
  return null;
}
