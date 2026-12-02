/**
 * Super Admin / Avalift team may enable/disable ride types on org pricing.
 * JWT organization_id comes from allowed_organization (* or 1 for Avalift-wide;
 * numeric org id for org-scoped admins). role_id 5 = admin.zeizzu.super.
 */
const canManageOrgRideTypes = (user = {}) => {
  const org = user.organization_id;
  const roleId = Number(user.role_id);
  return (
    org === "*" ||
    org === 1 ||
    org === "1" ||
    roleId === 5
  );
};

const KNOWN_RATE_KEYS = [
  "base_fare",
  "per_min",
  "per_hour_tiers",
  "half_day",
  "full_day",
  "rta_test",
  "garage_ride",
  "pet_ride",
  "fixed",
];

const SIMPLE_RATE_KEYS = KNOWN_RATE_KEYS.filter((k) => k !== "per_hour_tiers");

/**
 * Returns sorted list of top-level rate keys present on a rates object.
 */
const getRateKeySet = (rates = {}) =>
  Object.keys(rates || {})
    .filter((k) => KNOWN_RATE_KEYS.includes(k) && rates[k] !== undefined && rates[k] !== null)
    .sort();

/**
 * Non–type-managers may only change numeric values of existing keys.
 * Partial updates are OK (merge keeps omitted keys). Reject newly introduced keys.
 * Type removal requires canManageOrgRideTypes + replace_rates on the service.
 * Returns an error message string or null if allowed.
 */
const assertRatesOnlyUpdate = (existingRates = {}, incomingRates = {}) => {
  if (!incomingRates || typeof incomingRates !== "object") {
    return null;
  }
  const existingKeys = getRateKeySet(existingRates);
  const incomingKeys = getRateKeySet(incomingRates);
  const added = incomingKeys.filter((k) => !existingKeys.includes(k));

  if (added.length > 0) {
    return `You are not allowed to add ride types (${added.join(", ")}). Only Super Admin / Avalift team can manage ride types.`;
  }

  return null;
};

module.exports = {
  canManageOrgRideTypes,
  KNOWN_RATE_KEYS,
  SIMPLE_RATE_KEYS,
  getRateKeySet,
  assertRatesOnlyUpdate,
};
