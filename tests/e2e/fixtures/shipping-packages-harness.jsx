import React from 'react';
import { createRoot } from 'react-dom/client';
import ShippingPackages from '../../../src/ShippingPackages';
import '../../../src/style.css';

function Harness() {
  return <ShippingPackages notify={message => { window.__shippingNotice = message; }} />;
}

createRoot(document.getElementById('root')).render(<Harness />);
