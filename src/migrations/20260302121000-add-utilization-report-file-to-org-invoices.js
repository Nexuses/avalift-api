'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable('OrganizationInvoices');
    if (!table.utilization_report_file) {
      await queryInterface.addColumn('OrganizationInvoices', 'utilization_report_file', {
        type: Sequelize.STRING,
        allowNull: true,
      });
    }
  },

  async down(queryInterface) {
    const table = await queryInterface.describeTable('OrganizationInvoices');
    if (table.utilization_report_file) {
      await queryInterface.removeColumn('OrganizationInvoices', 'utilization_report_file');
    }
  },
};
