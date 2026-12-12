import React from 'react';
import { createRoot } from 'react-dom/client';
import Customers from '../../../src/Customers';

function Harness() {
  return <Customers notify={(message) => { window.__lastCustomerNotice = message; }} />;
}

createRoot(document.getElementById('root')).render(<Harness />);
