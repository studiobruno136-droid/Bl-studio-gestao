import React from 'react';
import { createRoot } from 'react-dom/client';
import Consignment from '../../../src/Consignment';
function Harness(){return <Consignment notify={message=>{window.__consignmentLastNotice=message;}}/>;}
createRoot(document.getElementById('root')).render(<Harness/>);