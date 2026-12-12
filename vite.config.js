import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [{
    name: 'bl-products-readonly-test-mocks',
    enforce: 'pre',
    resolveId(source, importer) {
      if (
        process.env.E2E_PRODUCTS_HARNESS !== '1' ||
        !importer?.replaceAll('\\\\', '/').endsWith('/src/Productos.jsx')
      ) {
        return null;
      }

      if (source === './supabase') {
        return path.resolve(root, 'tests/e2e/fixtures/products-supabase-mock.js');
      }

      if (source === './ProductImages') {
        return path.resolve(root, 'tests/e2e/fixtures/product-images-mock.jsx');
      }

      return null;
    }
  }]
});
