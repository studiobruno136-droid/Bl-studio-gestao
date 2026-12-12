import React from 'react';
import { createRoot } from 'react-dom/client';
import Reports from '../../../src/Reports';
import './reports-supabase-mock';
function App(){return <Reports notify={()=>{}}/>;}
createRoot(document.getElementById('root')).render(<App/>);
