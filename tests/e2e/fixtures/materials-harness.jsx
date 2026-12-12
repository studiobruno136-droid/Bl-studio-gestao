import React from 'react';
import { createRoot } from 'react-dom/client';
import Materials from '../../../src/Materials';

function Harness() {
  return <Materials notify={(message) => { window.__materialsLastNotice = message; }} />;
}

createRoot(document.getElementById('root')).render(<Harness />);
