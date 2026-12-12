import React from 'react';
import { createRoot } from 'react-dom/client';
import SalesHistory from '../../../src/SalesHistory';
import '../../../src/Sales.css';
import './sales-history-supabase-mock';
function App(){return <SalesHistory/>;}
createRoot(document.getElementById('root')).render(<App/>);
