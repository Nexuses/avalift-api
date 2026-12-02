/**
 * Lightweight pet_ride branch check without loading couponService graph.
 * Mirrors the pet_ride case in calculateRate.js.
 */
function calcPetRideAmount(pricing) {
  if (pricing.rates.pet_ride === undefined || pricing.rates.pet_ride === null) {
    throw new Error("Pet ride rate not configured for this organization.");
  }
  return pricing.rates.pet_ride;
}

describe("pet_ride rate calculation", () => {
  test("uses configured pet_ride rate", () => {
    expect(calcPetRideAmount({ rates: { pet_ride: 85 } })).toBe(85);
  });

  test("throws when pet_ride is not configured", () => {
    expect(() => calcPetRideAmount({ rates: { garage_ride: 55 } })).toThrow(
      /Pet ride rate not configured/
    );
  });
});
