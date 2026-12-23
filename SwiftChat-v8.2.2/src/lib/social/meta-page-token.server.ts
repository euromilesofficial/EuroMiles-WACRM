const META_GRAPH = "https://graph.facebook.com/v21.0";

export interface MetaPageProbe {
  ok: boolean;
  name?: string;
  username?: string;
  avatar?: string;
  error?: string;
  /** Present when a pasted User Token was auto-exchanged for the matching Page Access Token. */
  upgradedToken?: string;
}

interface GraphErrorPayload {
  message?: string;
  code?: number;
}

async function fetchGraphJson(url: string): Promise<{
  ok: boolean;
  status: number;
  json: Record<string, unknown>;
}> {
  const res = await fetch(url);
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    json = { raw: text };
  }
  return { ok: res.ok && !json.error, status: res.status, json };
}

function formatGraphError(json: Record<string, unknown>, status: number): string {
  const err = json.error as GraphErrorPayload | string | undefined;
  if (typeof err === "string") return err;
  if (err?.message) {
    if (
      err.code === 100 &&
      /nonexisting field \(category\).*node type \(User\)/i.test(err.message)
    ) {
      return "The ID entered belongs to a Meta User profile, not a Facebook Page. Copy your numeric Facebook Page ID and a Page Access Token instead.";
    }
    return err.message;
  }
  return `Request failed with status ${status}`;
}

async function lookupManagedPageToken(
  token: string,
  platform: "facebook" | "instagram",
  targetId: string,
): Promise<{
  id: string;
  name?: string;
  username?: string;
  access_token: string;
  avatar?: string;
} | null> {
  const fields =
    platform === "instagram"
      ? "id,name,username,access_token,instagram_business_account{id,username,profile_picture_url}"
      : "id,name,username,access_token,picture{url}";
  const r = await fetchGraphJson(
    `${META_GRAPH}/me/accounts?fields=${encodeURIComponent(fields)}&limit=100&access_token=${encodeURIComponent(token)}`,
  );
  if (!r.ok || !Array.isArray(r.json.data)) return null;

  for (const raw of r.json.data) {
    const page = raw as {
      id?: string;
      name?: string;
      username?: string;
      access_token?: string;
      picture?: { data?: { url?: string } };
      instagram_business_account?: {
        id?: string;
        username?: string;
        profile_picture_url?: string;
      };
    };
    if (!page.access_token) continue;
    if (platform === "facebook" && String(page.id) === String(targetId)) {
      return {
        id: String(page.id),
        name: page.name,
        username: page.username,
        access_token: page.access_token,
        avatar: page.picture?.data?.url,
      };
    }
    if (
      platform === "instagram" &&
      page.instagram_business_account?.id &&
      String(page.instagram_business_account.id) === String(targetId)
    ) {
      return {
        id: page.instagram_business_account.id,
        username: page.instagram_business_account.username,
        access_token: page.access_token,
        avatar: page.instagram_business_account.profile_picture_url,
      };
    }
  }
  return null;
}

/**
 * Verifies a Facebook Page connection and rejects bare User Access Tokens unless
 * `/me/accounts` can automatically exchange them for the Page Access Token.
 */
export async function verifyFacebookPageConnection(
  externalId: string | null,
  token: string,
): Promise<MetaPageProbe> {
  if (!externalId) return { ok: false, error: "Page ID is required" };

  const pageRes = await fetchGraphJson(
    `${META_GRAPH}/${encodeURIComponent(externalId)}?fields=id,name,username,category,picture{url}&access_token=${encodeURIComponent(token)}`,
  );
  if (!pageRes.ok) {
    return { ok: false, error: formatGraphError(pageRes.json, pageRes.status) };
  }

  const pageId = String(pageRes.json.id ?? externalId);
  const pageName = pageRes.json.name as string | undefined;
  const pageUsername = pageRes.json.username as string | undefined;
  const pagePic = (pageRes.json.picture as { data?: { url?: string } } | undefined)?.data?.url;

  const meRes = await fetchGraphJson(
    `${META_GRAPH}/me?fields=id&access_token=${encodeURIComponent(token)}`,
  );
  if (meRes.ok && meRes.json.id && String(meRes.json.id) !== pageId) {
    const upgraded = await lookupManagedPageToken(token, "facebook", pageId);
    if (upgraded) {
      return {
        ok: true,
        name: upgraded.name ?? pageName,
        username: upgraded.username ?? pageUsername,
        avatar: upgraded.avatar ?? pagePic,
        upgradedToken: upgraded.access_token,
      };
    }
    return {
      ok: false,
      error:
        "This is a Meta User Access Token, not a Page Access Token. In Graph API Explorer, switch 'User or Page' from 'User Token' to your Facebook Page (with pages_show_list, pages_manage_posts, and pages_read_engagement) and copy the Page token, or use Continue with Facebook.",
    };
  }

  return {
    ok: true,
    name: pageName,
    username: pageUsername,
    avatar: pagePic,
  };
}

/**
 * Best-effort upgrade of a manually pasted Meta User Access Token to the managed
 * Page Access Token before persisting it. Returns the original token untouched
 * if it is already a Page/IG token or `/me/accounts` is unavailable.
 */
export async function tryUpgradeMetaPageToken(
  platform: "facebook" | "instagram",
  externalId: string,
  token: string,
): Promise<string> {
  try {
    const meRes = await fetchGraphJson(
      `${META_GRAPH}/me?fields=id&access_token=${encodeURIComponent(token)}`,
    );
    if (!meRes.ok || !meRes.json.id) return token;
    if (platform === "facebook" && String(meRes.json.id) === String(externalId)) {
      return token;
    }
    const upgraded = await lookupManagedPageToken(token, platform, externalId);
    return upgraded?.access_token ?? token;
  } catch {
    return token;
  }
}
