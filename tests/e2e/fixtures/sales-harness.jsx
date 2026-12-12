import React from 'react';
import { createRoot } from 'react-dom/client';
import Sales from '../../../src/Sales';
function Harness(){ return <Sales notify={(message)=>{window.__salesLastNotice=message;}}/>; }
createRoot(document.getElementById('root')).render(<Harness/>);
