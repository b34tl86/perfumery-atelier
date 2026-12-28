import { aiChoices, savedKeys } from "@/lib/aiWrapper";
import { isOwner, permissionsOf, requireSession } from "@/lib/auth";
import { allows } from "@/lib/permissions";
import { getFormula, getSettings, listAccords, listBatches, listBrandAssets, listIngredients, toClientSettings } from "@/db/queries";
import { CURRENCY_COOKIE, LOOK_COOKIE, currencyOf, lookOf, BASE, CURRENCIES, FALLBACK_RATES } from "@/lib/currency";
import { getRates, listRates } from "@/lib/fx";
import { batchCosting } from "@/lib/batchRecord";
import { isPriced } from "@/lib/material-costing";
import { LIST_KEYS, listRows, parseLists, type ListKey, type ListRow } from "@/lib/materialLists";
import { listOpenInvites } from "@/lib/invites";
import { listUsers } from "@/lib/users";
import { DEFAULT_LOOKUP, parseLookup } from "@/lib/lookupSettings";
import { parseSuppliers, supplierRows } from "@/lib/suppliers";
import { cookies } from "next/headers";
import type { MoneyExample } from "@/components/ValuationPanel";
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

  // Real figures to try a currency on, of what this person may see.
  const may = permissionsOf(account);
  const [batch] = await (allows(may, "production", "view") ? listBatches() : []);
  const material = ingredients.find((i) => isPriced(i) && i.stockG > 0) ?? ingredients.find((i) => isPriced(i));
  const examples: MoneyExample[] = [];
  if (material && allows(may, "materials", "view")) examples.push({ label: `${material.name}, 1 g`, aed: material.pricePerG });
  if (batch) {
    // Deleted rows too, or an old batch's estimate would leave a line out.
    const [formula, all, allAccords] = batch.made ? [] : await Promise.all([getFormula(batch.formulaId), listIngredients(true), listAccords(true)]);
    const { costing, unpriced } = batchCosting(batch, formula?.components, all ?? [], allAccords ?? [], settings.alcoholPricePerG);
    examples.push({ label: `Batch ${batch.code}`, aed: costing.totalCost, unpriced, rates: batch.made?.rates });
  }
  if (allows(may, "materials", "view"))
    examples.push({ label: "Total stock value", aed: ingredients.reduce((s, i) => s + i.stockG * i.pricePerG, 0), unpriced: ingredients.filter((i) => i.stockG > 0 && !isPriced(i)).length });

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
      look={lookOf(jar.get(LOOK_COOKIE)?.value)}
      examples={examples}
      accent={accentOf(jar.get(ACCENT_COOKIE)?.value)}
    />
  );
}
