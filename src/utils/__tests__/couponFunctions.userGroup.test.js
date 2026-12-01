jest.mock('../../dao/couponDAO', () => ({
  getCouponUsageForUser: jest.fn().mockResolvedValue(0),
  getTotalCouponUsage: jest.fn().mockResolvedValue(0),
  getApplicableUserGroupIds: jest.fn(),
}));
jest.mock('../../dao/ridesDAO', () => ({
  canApplyFirstRideCoupon: jest.fn().mockResolvedValue(true),
}));

const { getApplicableUserGroupIds } = require('../../dao/couponDAO');
const { validateAndCalculateDiscount } = require('../couponFunctions');

const baseCoupon = {
  id: 9101,
  coupon_code: 'Alfred20!',
  is_active: true,
  valid_from: '2026-01-01',
  valid_to: '2026-12-31',
  organization_id: null,
  first_order_only: false,
  max_usage_per_user: null,
  usage_limit: null,
  min_subtotal: null,
  max_subtotal: null,
  discount_type: 'percentage',
  discount_value: 20,
  max_discount_amount: 50,
};

describe('validateAndCalculateDiscount user groups', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('rejects when coupon is restricted and user has no matching group', async () => {
    getApplicableUserGroupIds.mockResolvedValue([9001]);
    await expect(
      validateAndCalculateDiscount(baseCoupon, { subtotal: 100, customer_id: 1 }, [])
    ).rejects.toThrow(/not applicable for this user group/i);
  });

  test('accepts when user group ids match as strings or numbers', async () => {
    getApplicableUserGroupIds.mockResolvedValue(['9001']);
    const discount = await validateAndCalculateDiscount(
      baseCoupon,
      { subtotal: 100, customer_id: 1 },
      [9001]
    );
    expect(discount).toBe(20);
  });

  test('allows unrestricted coupons for any user', async () => {
    getApplicableUserGroupIds.mockResolvedValue([]);
    const discount = await validateAndCalculateDiscount(
      baseCoupon,
      { subtotal: 100, customer_id: 1 },
      []
    );
    expect(discount).toBe(20);
  });

  test('keeps date-only valid_to usable through end of that day', async () => {
    getApplicableUserGroupIds.mockResolvedValue([]);
    const today = new Date();
    const yyyy = today.getUTCFullYear();
    const mm = String(today.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(today.getUTCDate()).padStart(2, '0');
    const coupon = {
      ...baseCoupon,
      coupon_code: 'TODAYEND',
      valid_from: `${yyyy}-${mm}-${dd}`,
      valid_to: `${yyyy}-${mm}-${dd}`,
    };
    const discount = await validateAndCalculateDiscount(
      coupon,
      { subtotal: 100, customer_id: 1 },
      []
    );
    expect(discount).toBe(20);
  });
});
