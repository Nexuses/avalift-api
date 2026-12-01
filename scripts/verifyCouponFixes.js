/**
 * Local verification for coupon usage recording + reporting + Alfred20! groups.
 * Run: node scripts/verifyCouponFixes.js
 */
require('dotenv').config();

const { Op } = require('sequelize');
const {
  recordCouponUsages,
  buildCouponUsageCreatedAtFilter,
} = require('../src/helpers/couponUsageHelper');
const { validateAndCalculateDiscount } = require('../src/utils/couponFunctions');
const paymentsDAO = require('../src/dao/paymentsDAO');
const {
  CouponMaster,
  CouponUsage,
  CouponUserGroup,
  UserGroup,
} = require('../src/dto');

async function main() {
  const alfred = await CouponMaster.findOne({ where: { coupon_code: 'Alfred20!' } });
  const open = await CouponMaster.findOne({ where: { coupon_code: 'OPEN10' } });
  if (!alfred || !open) {
    throw new Error('Seed coupons Alfred20! / OPEN10 not found');
  }

  const groups = await CouponUserGroup.findAll({
    where: { coupon_id: alfred.id },
    raw: true,
  });
  const groupRows = await UserGroup.findAll({
    where: { id: groups.map((g) => g.user_group_id) },
    attributes: ['id', 'group_name'],
    raw: true,
  });
  console.log('Alfred20! restricted groups:', groupRows);

  // Rejection expected when user has no matching group
  let rejected = false;
  try {
    await validateAndCalculateDiscount(
      alfred.toJSON(),
      { organization_id: null, subtotal: 100, customer_id: 1 },
      []
    );
  } catch (err) {
    rejected = /not applicable for this user group/i.test(err.message);
    console.log('Alfred20! reject without group:', err.message);
  }
  if (!rejected) throw new Error('Expected Alfred20! user-group rejection');

  // Allowed when user is in Alfred VIP
  const vipGroupId = groups[0]?.user_group_id;
  const discount = await validateAndCalculateDiscount(
    alfred.toJSON(),
    { organization_id: null, subtotal: 100, customer_id: 1 },
    [vipGroupId]
  );
  console.log('Alfred20! accepted for VIP group, discount=', discount);

  // Usage insert normalizes array coupon_ids
  const beforeCount = await CouponUsage.count({ where: { coupon_id: open.id } });
  await recordCouponUsages(
    CouponUsage,
    { is_coupon_applied: true, coupon_ids: [open.id], user_id: 1 },
    null
  );
  const afterCount = await CouponUsage.count({ where: { coupon_id: open.id } });
  console.log('OPEN10 usage count before/after recordCouponUsages:', beforeCount, afterCount);
  if (afterCount !== beforeCount + 1) {
    throw new Error('recordCouponUsages did not persist usage');
  }

  // Date filter range
  const filter = buildCouponUsageCreatedAtFilter(Op, '2026-01-01', '2026-12-31');
  const ranged = await CouponUsage.count({
    where: { coupon_id: alfred.id, createdAt: filter },
  });
  console.log('Alfred20! usages in 2026 range:', ranged);
  if (ranged < 1) throw new Error('Expected Alfred20! usages in date range');

  const report = await paymentsDAO.getCouponWiseUsageDetails(
    '2026-01-01',
    '2026-12-31',
    1,
    20,
    alfred.id
  );
  console.log('Usage report for Alfred20!:', {
    totalRecords: report.totalRecords,
    rows: report.data?.length,
    sample: report.data?.[0],
  });
  if (!report.data?.length) {
    throw new Error('Usage report returned no rows for Alfred20!');
  }

  // Outside range should be empty
  const emptyReport = await paymentsDAO.getCouponWiseUsageDetails(
    '2024-01-01',
    '2024-01-31',
    1,
    20,
    alfred.id
  );
  console.log('Usage report outside range rows:', emptyReport.data?.length || 0);

  // Apply path must work for personal rides (no organization_id)
  const { applyCouponsToRideByIds } = require('../src/services/couponService');
  const { getApplicableCouponsForUser } = require('../src/dao/couponDAO');

  // Reset per-user usage so repeated local runs do not hit max_usage_per_user
  await CouponUsage.destroy({ where: { coupon_id: open.id, customer_id: 1 } });

  const openApply = await applyCouponsToRideByIds(
    [open.id],
    { organization_id: null, subtotal: 150, customer_id: 1 }
  );
  console.log('OPEN10 apply without org:', openApply);
  if (!openApply.appliedCoupons?.length || openApply.totalDiscount <= 0) {
    throw new Error('OPEN10 should apply on personal rides with no organization_id');
  }

  const listed = await getApplicableCouponsForUser([]);
  const listedCodes = listed.map((c) => c.coupon_code);
  console.log('Applicable coupons for user with no groups:', listedCodes);
  if (!listedCodes.includes('OPEN10')) {
    throw new Error('OPEN10 should appear in unrestricted applicable list');
  }
  if (listedCodes.includes('Alfred20!')) {
    throw new Error('Alfred20! should not appear for users outside Alfred VIP');
  }

  console.log('VERIFY_OK');
  process.exit(0);
}

main().catch(async (err) => {
  console.error('VERIFY_FAIL', err);
  process.exit(1);
});
