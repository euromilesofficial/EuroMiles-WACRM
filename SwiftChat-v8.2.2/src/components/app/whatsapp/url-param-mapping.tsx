/**
 * Shows how each part of a URL-button link maps to a template variable.
 *
 * Meta only substitutes the trailing `{{n}}` of a URL button, but that suffix
 * can live in a path segment, a query parameter or a fragment. Admins need to
 * see *which* key receives the value before they submit, so this renders one
 * row per param: key → {{n}} (or the static value it always sends).
 */

import { Link2, Variable } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  analyzeTemplateButtonUrl,
  describeTemplateUrlParam,
  type TemplateUrlParamLocation,
} from "@/lib/messaging/template-url-validation";
import { useTranslation } from "react-i18next";

const LOCATION_LABEL: Record<TemplateUrlParamLocation, string> = {
  path: "Path",
  query: "Query",
  fragment: "Fragment",
};

export function UrlParamMapping({ url }: { url: string | undefined | null }) {
  const { t } = useTranslation("whatsapp");
  const analysis = analyzeTemplateButtonUrl(url);
  if (!analysis.url || analysis.params.length === 0) return null;

  return (
    <div className=" rounded-[12px] bg-card border p-2 space-y-1.5">
      <div className="flex items-center gap-1.5 font-medium text-muted-foreground uppercase text-[11px]">
        <Link2 className="h-3 w-3" />
        {t("urlParamMapping.parameterMapping")}
      </div>
      <ul className="space-y-1">
        {analysis.params.map((param, index) => (
          <li
            key={`${param.location}-${param.key}-${index}`}
            className="flex flex-wrap items-center gap-1.5 text-xs"
            title={describeTemplateUrlParam(param)}
          >
            <Badge variant="neutral" className="font-normal">
              {LOCATION_LABEL[param.location]}
            </Badge>
            <code className="rounded bg-background px-1 py-0.5 font-mono text-xs">{param.key}</code>
            <span className="text-muted-foreground">→</span>
            {param.variable ? (
              <span className="inline-flex items-center gap-1 font-mono text-xs text-primary">
                <Variable className="h-3 w-3" />
                {`{{${param.variable}}}`}
              </span>
            ) : (
              <span className="font-mono text-xs text-muted-foreground">
                {param.value === "" ? "(empty)" : param.value}
              </span>
            )}
            {param.encoded && (
              <span className="text-xs text-muted-foreground">
                {t("urlParamMapping.decodedFrom7b7b7d")}
              </span>
            )}
          </li>
        ))}
      </ul>
      {analysis.variable ? (
        <p className="text-xs text-muted-foreground">
          {t("urlParamMapping.metaFills")}{" "}
          <code className="font-mono">{`{{${analysis.variable}}}`}</code>{" "}
          {t("urlParamMapping.into")} <code className="font-mono">{analysis.variableKey}</code>{" "}
          {t("urlParamMapping.atSendTimeEverythingElse")}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          {t("urlParamMapping.staticLinkNoVariableAdd")}{" "}
          <code className="font-mono">?order_id={"{{1}}"}</code>.
        </p>
      )}
    </div>
  );
}
