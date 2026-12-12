import React from 'react';
import { createRoot } from 'react-dom/client';
import Stock from '../../../src/Stock';

function Harness() {
  return <Stock notify={(message) => { window.__lastStockNotice = message; }} />;
}

createRoot(document.getElementById('root')).render(<Harness />);
