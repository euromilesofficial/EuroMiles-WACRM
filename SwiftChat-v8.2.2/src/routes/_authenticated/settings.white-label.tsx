import { createFileRoute, redirect } from "@tanstack/react-router";

// "Brand & Theme" was split into two Customization pages: Brand
// (/settings/brand) and Themes (/settings/themes). Old links land on Brand.
export const Route = createFileRoute("/_authenticated/settings/white-label")({
  beforeLoad: () => {
    throw redirect({ to: "/settings/brand" });
  },
});
