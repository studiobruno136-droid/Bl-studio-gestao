import React from 'react';
import { createRoot } from 'react-dom/client';
import Recipes from '../../../src/Recipes';
function Harness() {
  return <Recipes notify={(message) => { window.__itpLastNotice = message; }} />;
}
createRoot(document.getElementById('root')).render(<Harness />);
