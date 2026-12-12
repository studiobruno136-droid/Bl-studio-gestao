import React from 'react';
import { createRoot } from 'react-dom/client';
import Production from '../../../src/Production';

function Harness() {
  return <Production notify={(message) => { window.__productionLastNotice = message; }} />;
}

createRoot(document.getElementById('root')).render(<Harness />);
