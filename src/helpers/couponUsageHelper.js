/**
 * Normalize coupon id(s) from payment/order payloads and create CouponUsage rows.
 * Payment flows may pass coupon_ids as a number or an array of numbers.
 */
const recordCouponUsages = async (CouponUsage, orderInfo, transaction) => {
  if (!orderInfo?.is_coupon_applied || orderInfo.coupon_ids == null) {
    return [];
  }

  const rawIds = Array.isArray(orderInfo.coupon_ids)
    ? orderInfo.coupon_ids
    : [orderInfo.coupon_ids];

  const couponIds = [
    ...new Set(
      rawIds
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0)
    ),
  ];

  if (couponIds.length === 0) {
    return [];
  }

  const created = [];
  for (const couponId of couponIds) {
    const row = await CouponUsage.create(
      {
        coupon_id: couponId,
        customer_id: orderInfo.user_id,
      },
      { transaction }
    );
    created.push(row);
  }
  return created;
};

/**
 * Build an inclusive UTC day range for CouponUsage.createdAt filters.
 */
const buildCouponUsageCreatedAtFilter = (Op, start_date, end_date) => {
  if (!start_date || !end_date) {
    return null;
  }

  const start = new Date(`${start_date}T00:00:00.000Z`);
  const end = new Date(`${end_date}T23:59:59.999Z`);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return null;
  }

  return {
    [Op.between]: [start, end],
  };
};

module.exports = {
  recordCouponUsages,
  buildCouponUsageCreatedAtFilter,
};
