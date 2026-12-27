import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [{
    name: 'bl-isolated-e2e-test-mocks',
    enforce: 'pre',
    resolveId(source, importer) {
      const normalizedImporter = importer?.replaceAll('\\', '/').split('?')[0];

      if (
        process.env.E2E_SALES_HISTORY_HARNESS === '1' &&
        normalizedImporter?.endsWith('/src/SalesHistory.jsx') &&
        source === './supabase'
      ) {
        return path.resolve(root, 'tests/e2e/fixtures/sales-history-supabase-mock.js');
      }

      if (
        process.env.E2E_SALES_HARNESS === '1' &&
        normalizedImporter?.endsWith('/src/Sales.jsx') &&
        source === './supabase'
      ) {
        return path.resolve(root, 'tests/e2e/fixtures/sales-supabase-mock.js');
      }

      if (
        process.env.E2E_DASHBOARD_ATTRIBUTES_HARNESS === '1' &&
        (normalizedImporter?.endsWith('/src/main.jsx') || normalizedImporter?.endsWith('src/main.jsx')) &&
        source === './supabase'
      ) {
        return path.resolve(root, 'tests/e2e/fixtures/dashboard-attributes-supabase-mock.js');
      }

      if (
        process.env.E2E_DASHBOARD_ATTRIBUTES_HARNESS === '1' &&
        normalizedImporter?.endsWith('/src/Sales.jsx') &&
        source === './supabase'
      ) {
        return path.resolve(root, 'tests/e2e/fixtures/dashboard-attributes-supabase-mock.js');
      }

      if (
        process.env.E2E_CONSIGNMENT_HARNESS === '1' &&
        normalizedImporter?.endsWith('/src/Consignment.jsx') &&
        source === './supabase'
      ) {
        return path.resolve(root, 'tests/e2e/fixtures/consignment-supabase-mock.js');
      }

      if (
        process.env.E2E_CONSIGNMENT_HARNESS === '1' &&
        normalizedImporter?.endsWith('/src/ConsignmentSettlement.jsx') &&
        source === './supabase'
      ) {
        return path.resolve(root, 'tests/e2e/fixtures/consignment-supabase-mock.js');
      }

      if (
        process.env.E2E_FINANCE_HARNESS === '1' &&
        normalizedImporter?.endsWith('/src/Finance.jsx') &&
        source === './supabase'
      ) {
        return path.resolve(root, 'tests/e2e/fixtures/finance-supabase-mock.js');
      }

      if (
        process.env.E2E_ADD_VARIANT_HARNESS === '1' &&
        normalizedImporter?.endsWith('/src/AddProductVariant.jsx') &&
        source === './supabase'
      ) {
        return path.resolve(root, 'tests/e2e/fixtures/add-variant-supabase-mock.js');
      }

      if (
        process.env.E2E_PRODUCTS_HARNESS === '1' &&
        normalizedImporter?.endsWith('/src/Productos.jsx')
      ) {
        if (source === './supabase') {
          return path.resolve(root, 'tests/e2e/fixtures/products-supabase-mock.js');
        }
        if (source === './ProductImages') {
          return path.resolve(root, 'tests/e2e/fixtures/product-images-mock.jsx');
        }
      }

      if (
        process.env.E2E_SUPPLIERS_HARNESS === '1' &&
        normalizedImporter?.endsWith('/src/Suppliers.jsx') &&
        source === './supabase'
      ) {
        return path.resolve(root, 'tests/e2e/fixtures/suppliers-supabase-mock.js');
      }

      if (
        process.env.E2E_CUSTOMERS_HARNESS === '1' &&
        normalizedImporter?.endsWith('/src/Customers.jsx') &&
        source === './supabase'
      ) {
        return path.resolve(root, 'tests/e2e/fixtures/customers-supabase-mock.js');
      }

      if (
        process.env.E2E_MATERIALS_HARNESS === '1' &&
        normalizedImporter?.endsWith('/src/Materials.jsx') &&
        source === './supabase'
      ) {
        return path.resolve(root, 'tests/e2e/fixtures/materials-supabase-mock.js');
      }

      if (
        process.env.E2E_STOCK_HARNESS === '1' &&
        normalizedImporter?.endsWith('/src/Stock.jsx') &&
        source === './supabase'
      ) {
        return path.resolve(root, 'tests/e2e/fixtures/stock-supabase-mock.js');
      }

      if (
        process.env.E2E_PURCHASES_HARNESS === '1' &&
        normalizedImporter?.endsWith('/src/Purchases.jsx') &&
        source === './supabase'
      ) {
        return path.resolve(root, 'tests/e2e/fixtures/purchases-supabase-mock.js');
      }

      if (
        process.env.E2E_PRODUCTION_HARNESS === '1' &&
        normalizedImporter?.endsWith('/src/Production.jsx') &&
        source === './supabase'
      ) {
        return path.resolve(root, 'tests/e2e/fixtures/production-supabase-mock.js');
      }


      if (
        process.env.E2E_SETTINGS_HARNESS === '1' &&
        normalizedImporter?.endsWith('/src/Settings.jsx') &&
        source === './supabase'
      ) {
        return path.resolve(root, 'tests/e2e/fixtures/settings-supabase-mock.js');
      }

      if (
        process.env.E2E_ITP_HARNESS === '1' &&
        normalizedImporter?.endsWith('/src/Recipes.jsx') &&
        source === './supabase'
      ) {
        return path.resolve(root, 'tests/e2e/fixtures/itp-supabase-mock.js');
      }

      if (
        process.env.E2E_REPORTS_HARNESS === '1' &&
        normalizedImporter?.endsWith('/src/Reports.jsx') &&
        source === './supabase'
      ) {
        return path.resolve(root, 'tests/e2e/fixtures/reports-supabase-mock.js');
      }


      return null;
    }
  }]
});
