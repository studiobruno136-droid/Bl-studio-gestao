const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
export async function shareReceiptPng({title,subtitle,meta=[],sections=[],totals=[],status='',filename='comprovante-bl-studio'}) {
  const width=900, pad=58;
  let y=260;
  const parts=[];
  // Fit long strings to their allotted width instead of clipping their ends.
  const text=(x,yy,value,size=24,color='#f5edff',weight=400,anchor='start',area=null)=>{
    const raw=String(value ?? '');
    const maxWidth=area?.width;
    const estimatedWidth=raw.length*size*0.58;
    const fitAttr=maxWidth && estimatedWidth>maxWidth
      ? ` textLength="${maxWidth}" lengthAdjust="spacingAndGlyphs"`
      : '';
    parts.push(`<text x="${x}" y="${yy}" text-anchor="${anchor}" font-family="Arial,sans-serif" font-size="${size}" fill="${color}" font-weight="${weight}"${fitAttr}>${esc(raw)}</text>`);
  };
  const line=(yy)=>parts.push(`<path d="M${pad} ${yy} H${width-pad}" stroke="#49365f" stroke-width="2"/>`);
  const rect=(x,yy,w,h,fill,stroke='#49365f')=>parts.push(`<rect x="${x}" y="${yy}" width="${w}" height="${h}" rx="14" fill="${fill}" stroke="${stroke}"/>`);

  meta.forEach((m,i)=>{
    const col=i%2,row=Math.floor(i/2),x=pad+col*400,yy=y+row*100;
    rect(x,yy,380,78,'#1a1424');
    text(x+18,yy+29,m.label.toUpperCase(),15,'#bda5d8',700,'start',{x:x+12,y:yy+8,width:356,height:22});
    text(x+18,yy+59,m.value,23,'#fff',700,'start',{x:x+12,y:yy+34,width:356,height:34});
  });
  y+=Math.ceil(meta.length/2)*100+25;
  if(status){
    rect(pad,y,width-pad*2,62,'#332044','#8958c7');
    text(pad+20,y+40,status,20,'#e5ceff',700,'start',{x:pad+12,y:y+8,width:width-pad*2-24,height:48});
    y+=90;
  }
  for(const section of sections){
    text(pad,y,section.title.toUpperCase(),19,'#d5b8ff',700);
    y+=42;
    for(const row of section.rows||[]){
      text(pad,y,row.left,18,'#f5edff',600,'start',{x:pad,y:y-23,width:570,height:29});
      text(width-pad,y,row.right,18,'#d9c8eb',600,'end',{x:650,y:y-23,width:width-pad-650,height:29});
      y+=32;
      if(row.detail){
        text(pad+10,y,row.detail,14,'#a995bd',400,'start',{x:pad+8,y:y-18,width:width-pad*2-16,height:23});
        y+=26;
      }
    }
    y+=12;line(y);y+=28;
  }
  if(totals.length){
    const regularTotals=totals.slice(0,-1);
    const finalTotal=totals[totals.length-1];
    // Give every ordinary total its own row, with generous separation.
    for(const t of regularTotals){
      text(470,y+20,t.label,18,'#bda5d8',400,'start',{x:465,y:y-4,width:235,height:32});
      text(822,y+20,t.value,18,'#fff',700,'end',{x:700,y:y-4,width:142,height:32});
      y+=48;
    }
    // The highlighted balance is a separate block, never overlapping "Total pago".
    if(finalTotal){
      y+=12;
      rect(450,y,392,72,'#332044','#8958c7');
      text(470,y+44,finalTotal.label,21,'#e5ceff',700,'start',{x:465,y:y+10,width:235,height:48});
      text(822,y+44,finalTotal.value,24,'#fff',700,'end',{x:700,y:y+10,width:142,height:48});
      y+=96;
    }
  }
  y+=65;
  text(pad,y,'B&L STUDIO  •  De fã para fãs 💜',20,'#bda5d8',700);
  y+=55;
  const height=y+35;
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#0d0a14"/><stop offset="1" stop-color="#241a32"/></linearGradient><linearGradient id="top" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#241a32"/><stop offset="1" stop-color="#110d19"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#bg)"/><rect x="18" y="18" width="864" height="${height-36}" rx="24" fill="#110d19" stroke="#8958c7" stroke-width="3"/><path d="M20 42 Q20 20 42 20 H858 Q880 20 880 42 V205 H20Z" fill="url(#top)"/><text x="58" y="88" font-family="Arial" font-size="40" font-weight="900" letter-spacing="3" fill="#d5b8ff">B&amp;L STUDIO</text><text x="58" y="126" font-family="Arial" font-size="20" fill="#cdbbe2">De fã para fãs 💜</text><text x="58" y="180" font-family="Arial" font-size="24" font-weight="800" fill="#d5b8ff">${esc(title.toUpperCase())}</text><text x="842" y="126" text-anchor="end" font-family="Arial" font-size="15" fill="#a995bd">${esc(subtitle||'')}</text>${parts.join('')}</svg>`;
  const blob=new Blob([svg],{type:'image/svg+xml;charset=utf-8'}), url=URL.createObjectURL(blob);
  try {
    const img=new Image(); img.src=url; await img.decode();
    const canvas=document.createElement('canvas');canvas.width=width*2;canvas.height=height*2;
    const ctx=canvas.getContext('2d');ctx.scale(2,2);ctx.drawImage(img,0,0,width,height);
    const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!png) throw new Error('Não foi possível gerar a imagem PNG.');
    const file=new File([png],filename+'.png',{type:'image/png'});
    if(navigator.share && navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'Comprovante B&L Studio',text:'Comprovante B&L Studio 💜'});return 'shared';}
    const downloadUrl=URL.createObjectURL(png),a=document.createElement('a');a.href=downloadUrl;a.download=filename+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(downloadUrl),30000);
    return 'downloaded';
  } finally {URL.revokeObjectURL(url);}
}
