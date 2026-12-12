import React from 'react';
import { createRoot } from 'react-dom/client';
import Finance from '../../../src/Finance';
import './finance-supabase-mock';
function App(){const [notice,setNotice]=React.useState('');window.__lastFinanceNotice=notice;return <><div data-testid="notice">{notice}</div><Finance notify={setNotice}/></>;}
createRoot(document.getElementById('root')).render(<App/>);
