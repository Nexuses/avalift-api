const {
  recordCouponUsages,
  buildCouponUsageCreatedAtFilter,
} = require('../couponUsageHelper');

describe('couponUsageHelper', () => {
  describe('buildCouponUsageCreatedAtFilter', () => {
    const Op = { between: Symbol('between') };

    test('builds inclusive UTC day range', () => {
      const filter = buildCouponUsageCreatedAtFilter(Op, '2026-01-15', '2026-01-20');
      expect(filter).toBeTruthy();
      expect(filter[Op.between][0].toISOString()).toBe('2026-01-15T00:00:00.000Z');
      expect(filter[Op.between][1].toISOString()).toBe('2026-01-20T23:59:59.999Z');
    });

    test('returns null for missing dates', () => {
      expect(buildCouponUsageCreatedAtFilter(Op, null, '2026-01-20')).toBeNull();
      expect(buildCouponUsageCreatedAtFilter(Op, '2026-01-15', undefined)).toBeNull();
    });
  });

  describe('recordCouponUsages', () => {
    test('skips when coupon not applied', async () => {
      const CouponUsage = { create: jest.fn() };
      const created = await recordCouponUsages(
        CouponUsage,
        { is_coupon_applied: false, coupon_ids: [1], user_id: 9 },
        {}
      );
      expect(created).toEqual([]);
      expect(CouponUsage.create).not.toHaveBeenCalled();
    });

    test('normalizes array coupon_ids to integer rows', async () => {
      const CouponUsage = {
        create: jest.fn(async (payload) => ({ id: payload.coupon_id, ...payload })),
      };
      const created = await recordCouponUsages(
        CouponUsage,
        { is_coupon_applied: true, coupon_ids: [12, '12', 15], user_id: 42 },
        { tx: true }
      );

      expect(CouponUsage.create).toHaveBeenCalledTimes(2);
      expect(CouponUsage.create).toHaveBeenNthCalledWith(
        1,
        { coupon_id: 12, customer_id: 42 },
        { transaction: { tx: true } }
      );
      expect(CouponUsage.create).toHaveBeenNthCalledWith(
        2,
        { coupon_id: 15, customer_id: 42 },
        { transaction: { tx: true } }
      );
      expect(created).toHaveLength(2);
    });

    test('accepts a single numeric coupon_ids value', async () => {
      const CouponUsage = {
        create: jest.fn(async (payload) => payload),
      };
      await recordCouponUsages(
        CouponUsage,
        { is_coupon_applied: true, coupon_ids: 7, user_id: 3 },
        null
      );
      expect(CouponUsage.create).toHaveBeenCalledWith(
        { coupon_id: 7, customer_id: 3 },
        { transaction: null }
      );
    });

    test('ignores invalid coupon ids', async () => {
      const CouponUsage = { create: jest.fn() };
      const created = await recordCouponUsages(
        CouponUsage,
        { is_coupon_applied: true, coupon_ids: [0, -1, 'abc', null], user_id: 1 },
        {}
      );
      expect(created).toEqual([]);
      expect(CouponUsage.create).not.toHaveBeenCalled();
    });
  });
});
