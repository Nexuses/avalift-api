const {
  canManageOrgRideTypes,
  assertRatesOnlyUpdate,
  getRateKeySet,
} = require("../pricingAccessHelper");
const { buildChauffeurSummary } = require("../../utils/generateDriverUtilizationPDF");

describe("pricingAccessHelper", () => {
  test("allows Super Admin / Avalift org to manage ride types", () => {
    expect(canManageOrgRideTypes({ organization_id: "*" })).toBe(true);
    expect(canManageOrgRideTypes({ organization_id: 1 })).toBe(true);
    expect(canManageOrgRideTypes({ organization_id: "1" })).toBe(true);
    expect(canManageOrgRideTypes({ organization_id: 2, role_id: 5 })).toBe(true);
  });

  test("blocks other org admins from managing ride types", () => {
    expect(canManageOrgRideTypes({ organization_id: 2 })).toBe(false);
    expect(canManageOrgRideTypes({ organization_id: "3", role_id: 6 })).toBe(false);
  });

  test("assertRatesOnlyUpdate rejects newly added rate keys", () => {
    const err = assertRatesOnlyUpdate({ fixed: 100 }, { fixed: 110, pet_ride: 50 });
    expect(err).toMatch(/not allowed to add ride types/);
  });

  test("assertRatesOnlyUpdate allows value-only updates", () => {
    expect(assertRatesOnlyUpdate({ fixed: 100, pet_ride: 40 }, { fixed: 120 })).toBeNull();
  });

  test("getRateKeySet ignores unknown keys", () => {
    expect(getRateKeySet({ fixed: 1, foo: 2, pet_ride: 3 })).toEqual(["fixed", "pet_ride"]);
  });
});

describe("buildChauffeurSummary", () => {
  test("groups rides by chauffeur and computes totals", () => {
    const summary = buildChauffeurSummary({
      r1: {
        chauffeur_id: 10,
        chauffeur_name: "Alex Driver",
        duration_minutes: 30,
        amount: 100,
        date: "1/1/2026",
        rate_type: "pet_ride",
      },
      r2: {
        chauffeur_id: 10,
        chauffeur_name: "Alex Driver",
        duration_minutes: 15,
        amount: 50,
        date: "1/2/2026",
        rate_type: "fixed",
      },
      r3: {
        chauffeur_id: null,
        chauffeur_name: "Unassigned",
        duration_minutes: 10,
        amount: 20,
        date: "1/3/2026",
        rate_type: "garage_ride",
      },
    });

    expect(summary).toHaveLength(2);
    const alex = summary.find((s) => s.chauffeur_id === 10);
    expect(alex.ride_count).toBe(2);
    expect(alex.total_duration_minutes).toBe(45);
    expect(alex.total_amount).toBe(150);
  });
});
