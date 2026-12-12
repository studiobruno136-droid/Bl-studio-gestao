import React from 'react';
import { createRoot } from 'react-dom/client';
import Products from '../../../src/Productos';

function Harness() {
  return <Products notify={() => {}} />;
}

createRoot(document.getElementById('root')).render(<Harness />);
