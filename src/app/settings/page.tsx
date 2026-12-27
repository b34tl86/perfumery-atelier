import { aiChoices, savedKeys } from "@/lib/aiWrapper";
import { isOwner, permissionsOf, requireSession } from "@/lib/auth";
import { allows } from "@/lib/permissions";
import { getSettings, listAccords, listBrandAssets, listIngredients, toClientSettings } from "@/db/queries";
import { CURRENCY_COOKIE, currencyOf, BASE, CURRENCIES, FALLBACK_RATES } from "@/lib/currency";
import { getRates, listRates } from "@/lib/fx";
import { LIST_KEYS, listRows, parseLists, type ListKey, type ListRow } from "@/lib/materialLists";
import { listOpenInvites } from "@/lib/invites";
import { listUsers } from "@/lib/users";
import { DEFAULT_LOOKUP, parseLookup } from "@/lib/lookupSettings";
import { parseSuppliers, supplierRows } from "@/lib/suppliers";
import { cookies } from "next/headers";
import { SettingsClient } from "@/components/SettingsClient";
import { ACCENT_COOKIE, accentOf, schemeOf, THEME_COOKIE } from "@/lib/theme";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings — Atelier" };

export default async function SettingsPage() {
  const account = await requireSession();
  const owner = isOwner(account);
  const mine = { email: account.email, name: account.name, twoStep: account.twoStep, twoStepRequired: account.twoStepRequired };
  // Without Settings access there is only My account, so nothing else is read or sent.
  if (!allows(permissionsOf(account), "settings", "view")) {
    return (
      <SettingsClient
        settings={{}}
        account={mine}
        entries={[]}
        lists={{ maker: [], origin: [], type: [], family: [], sub: [] }}
        lookup={DEFAULT_LOOKUP}
      />
    );
  }
  const jar = await cookies();
  const [settings, rates, rows, ingredients, brandAssets, accords, users, invites] = await Promise.all([
    getSettings(), getRates(), listRates(), listIngredients(), listBrandAssets(), listAccords(),
    owner ? listUsers() : [],
    owner ? listOpenInvites() : [],
  ]);
  const kept = parseLists(settings.materialLists);
  const lists = Object.fromEntries(LIST_KEYS.map((key) => [key, listRows(key, ingredients, accords, kept)])) as Record<ListKey, ListRow[]>;
  const cached = new Map(rows.map((r) => [r.code, r]));
  const entries = CURRENCIES.filter((c) => c.code !== BASE).map((c) => {
    const row = cached.get(c.code);
    return {
      ...c,
      rate: rates[c.code] ?? FALLBACK_RATES[c.code] ?? 0,
      manual: row?.manual ?? false,
      source: row ? (row.manual ? "set by hand" : "feed") : "estimate",
      updatedAt: row?.updatedAt ?? null,
    };
  });

  const aiGatewayConnected = owner && !!(
    process.env.OMNIROUTE_API_KEY ||
    aiChoices(savedKeys(settings)).length
  );

  return (
    <SettingsClient 
      settings={{ ...toClientSettings(settings), aiModel: owner ? settings.aiModel : null }}
      isOwner={owner}
      hasGoogleKey={owner && !!settings.googleApiKey}
      hasOpenaiKey={owner && !!settings.openaiApiKey}
      hasAnthropicKey={owner && !!settings.anthropicApiKey}
      account={mine}
      users={users}
      invites={invites.map(({ id, email, expiresAt }) => ({ id, email, expiresAt }))}
      entries={entries} 
      aiGatewayConnected={aiGatewayConnected}
      suppliers={supplierRows(ingredients, parseSuppliers(settings.supplierShops))}
      lists={lists}
      lookup={parseLookup(settings.lookupOrder)}
      ingredients={ingredients.map(({ id, name }) => ({ id, name }))}
      brandAssets={brandAssets}
      scheme={schemeOf(jar.get(THEME_COOKIE)?.value)}
      currency={currencyOf(jar.get(CURRENCY_COOKIE)?.value)}
      accent={accentOf(jar.get(ACCENT_COOKIE)?.value)}
    />
  );
}
