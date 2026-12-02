'use strict';

module.exports = {
  up: async (queryInterface) => {
    const [existing] = await queryInterface.sequelize.query(
      `SELECT id FROM "RateTypes" WHERE type_name = 'pet_ride' LIMIT 1;`
    );
    if (existing && existing.length > 0) {
      return;
    }
    await queryInterface.bulkInsert('RateTypes', [
      {
        type_category: 'rate_type',
        type_name: 'pet_ride',
        display_name: 'Pet Ride',
        duration_hours: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
  },

  down: async (queryInterface) => {
    await queryInterface.bulkDelete('RateTypes', { type_name: 'pet_ride' }, {});
  },
};
