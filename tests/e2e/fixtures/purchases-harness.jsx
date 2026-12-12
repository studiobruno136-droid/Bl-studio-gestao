import React from 'react';
import { createRoot } from 'react-dom/client';
import Purchases from '../../../src/Purchases';
function Harness(){return <Purchases notify={message=>{window.__lastPurchaseNotice=message;}}/>;}
createRoot(document.getElementById('root')).render(<Harness/>);
