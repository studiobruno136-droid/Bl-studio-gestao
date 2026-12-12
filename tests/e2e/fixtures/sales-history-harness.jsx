import React from 'react';
import { createRoot } from 'react-dom/client';
import SalesHistory from '../../../src/SalesHistory';
import './sales-history-supabase-mock';
function App(){return <SalesHistory/>;}
createRoot(document.getElementById('root')).render(<App/>);
