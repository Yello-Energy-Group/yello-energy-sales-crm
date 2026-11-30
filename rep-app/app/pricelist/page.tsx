import { notFound } from "next/navigation";
import { getRepPricelist } from "../../../lib/pricing/pricing-service";
import {
  siteTypes,
  systemTypes,
  dwellingTypes,
  businessTypes,
  phaseTypes,
  roofTypes,
  heightTypes,
} from "../../../lib/pricing/prerequisite-rules";
import type {
  PricingPrerequisites,
  RepPricelistResponse,
} from "../../../lib/pricing/public-contracts";
import {
  type Params,
  workspaceSession,
  textParam,
  aud,
  pageNumber,
} from "../../lib/sales-pages";
import { isLeadId } from "../../lib/supabase";
import { deals } from "../../lib/pipeline";
import { Workspace, Pager } from "../workspace";
export default async function Pricelist({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const session = await workspaceSession(),
    p = await searchParams,
    id = textParam(p, "id"),
    page = pageNumber(p);
  if (id && !isLeadId(id)) notFound();
  const rows = await deals(session, id ?? null, id ? 1 : page);
  if (id && rows && !rows.length) notFound();
  const fields = [
    ["siteType", "Site type", siteTypes],
    ["systemType", "System type", systemTypes],
    ["dwellingType", "Building type", [...dwellingTypes, ...businessTypes]],
    ["phaseType", "Phase", phaseTypes],
    ["roofType", "Roof type", roofTypes],
    ["height", "Height", heightTypes],
  ] as const;
  let prices: RepPricelistResponse | undefined, error: string | undefined;
  if (rows?.length && id && p.show === "1") {
    const inputs = Object.fromEntries(
      fields.map(([key]) => [key, textParam(p, key)]),
    );
    try {
      prices = getRepPricelist({
        ...inputs,
        dealId: id,
        checksDone: p.checked === "yes",
      } as PricingPrerequisites);
    } catch (e) {
      error = e instanceof Error ? e.message : "Check the site details.";
    }
  }
  return (
    <Workspace
      active="/pricelist"
      session={session}
      title="Pricelist"
      description={id ? rows?.[0]?.client : "Select a deal to price"}
    >
      {rows === null ? (
        <p role="alert">Pricelist is temporarily unavailable.</p>
      ) : !id ? (
        <>
          {rows.length ? (
            <ul>
              {rows.slice(0, 25).map((d) => (
                <li key={d.lead_id}>
                  <a href={"/pricelist?id=" + d.lead_id}>{d.client}</a>
                </li>
              ))}
            </ul>
          ) : (
            <p>Qualify a lead to start pricing its deal.</p>
          )}
          <Pager path="/pricelist" more={rows.length > 25} page={page} />
        </>
      ) : (
        <>
          <form className="allocation-form" action="/pricelist">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="show" value="1" />
            {fields.map(([key, label, values]) => (
              <label key={key}>
                {label}
                <select
                  aria-label={label}
                  name={key}
                  defaultValue={textParam(p, key) ?? ""}
                  required
                >
                  <option value="">Select</option>
                  {values.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            ))}
            <label>
              <span>
                <input
                  style={{ width: "auto", minHeight: "auto" }}
                  type="checkbox"
                  name="checked"
                  value="yes"
                  defaultChecked={p.checked === "yes"}
                  required
                />{" "}
                Site checks complete
              </span>
            </label>
            <button className="button primary">Show packages</button>
          </form>
          {error && <p role="alert">{error}</p>}
          {prices && (
            <section className="detail-card">
              <h2>Rep pricing</h2>
              <p>Price list dated {prices.asOf}</p>
              {!prices.packages.length ? (
                <p>No approved packages for this selection.</p>
              ) : (
                <div className="register">
                  <table>
                    <thead>
                      <tr>
                        <th>Package</th>
                        <th>Inverter</th>
                        <th>Size</th>
                        <th>Approved price</th>
                      </tr>
                    </thead>
                    <tbody>
                      {prices.packages.map((v) => (
                        <tr key={v.id}>
                          <th>
                            {v.brand} {v.batteryBrand}{" "}
                            {v.batterySizeKwh ? v.batterySizeKwh + " kWh" : ""}
                          </th>
                          <td>{v.inverter}</td>
                          <td>{v.systemSizeKw} kW</td>
                          <td>{aud.format(v.approvedPrice)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </Workspace>
  );
}
