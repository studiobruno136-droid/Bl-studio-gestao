import React from 'react';
import { createRoot } from 'react-dom/client';
import AddProductVariant from '../../../src/AddProductVariant';
import {attributes,options} from './add-variant-supabase-mock';
function App(){return <AddProductVariant product={{id:'product-1',name:'Quadro Teste'}} attributes={attributes} options={options} onCreated={value=>{window.__variantCallback=value;}}/>;}
createRoot(document.getElementById('root')).render(<App/>);
