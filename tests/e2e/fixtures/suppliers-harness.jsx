import React from 'react';
import { createRoot } from 'react-dom/client';
import Suppliers from '../../../src/Suppliers';

function Harness() {
  return <Suppliers notify={(message) => { window.__lastSupplierNotice = message; }} />;
}

createRoot(document.getElementById('root')).render(<Harness />);
