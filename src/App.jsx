import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Upload, FileImage, FileText, Download, ScanText, Sparkles, Settings2, Trash2, RotateCcw, Eye, CheckCircle2, AlertCircle, LoaderCircle, ChevronDown, PanelLeftClose, Languages, ShieldCheck, Image as ImageIcon, FilePlus2, X, ZoomIn, ZoomOut, Copy, WandSparkles } from 'lucide-react';
import { createWorker } from 'tesseract.js';
import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, ImageRun, PageBreak, Header, HorizontalPositionRelativeFrom, VerticalPositionRelativeFrom, TextWrappingType } from 'docx';
import { ShapeRun } from 'docx/shapes';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

const LANGUAGES = [{code:'fra',label:'Français'},{code:'eng',label:'Anglais'},{code:'spa',label:'Espagnol'},{code:'fra+eng',label:'Français + Anglais'},{code:'ara',label:'Arabe'},{code:'deu',label:'Allemand'},{code:'por',label:'Portugais'}];
const uid = () => Math.random().toString(36).slice(2,10);
const formatSize = n => n < 1024*1024 ? (n/1024).toFixed(0)+' Ko' : (n/1024/1024).toFixed(1)+' Mo';

export default function App(){
  const [files,setFiles]=useState([]);
  const [activeId,setActiveId]=useState(null);
  const [language,setLanguage]=useState('fra');
  const [mode,setMode]=useState('faithful');
  const [status,setStatus]=useState('idle');
  const [progress,setProgress]=useState(0);
  const [message,setMessage]=useState('');
  const [zoom,setZoom]=useState(100);
  const [showBoxes,setShowBoxes]=useState(true);
  const [includeImage,setIncludeImage]=useState(true);
  const [enhanceImage,setEnhanceImage]=useState(true);
  const [exportType,setExportType]=useState('docx');
  const [isDragging,setIsDragging]=useState(false);
  const [worker,setWorker]=useState(null);
  const inputRef=useRef(null);
  const active=files.find(f=>f.id===activeId)||files[0]||null;
  const completed=files.filter(f=>f.text!==undefined).length;
  const allText=files.map(f=>f.text||'').filter(Boolean).join('\n\n');
  const updateFile=(id,patch)=>setFiles(prev=>prev.map(f=>f.id===id?{...f,...patch}:f));

  useEffect(()=>()=>{ if(worker) worker.terminate(); },[worker]);
  const addFiles=useCallback(async(list)=>{
    const accepted=Array.from(list).filter(f=>/image\/(png|jpeg|jpg|webp|bmp)|application\/pdf/.test(f.type)||/\.(png|jpe?g|webp|bmp|pdf)$/i.test(f.name));
    if(!accepted.length){setMessage('Choisissez une image (PNG, JPG, WEBP) ou un fichier PDF.');return;}
    const additions=[];
    for(const file of accepted){
      const isPdf=file.type==='application/pdf'||file.name.toLowerCase().endsWith('.pdf');
      const url=URL.createObjectURL(file);
      additions.push({id:uid(),file,url,name:file.name,size:file.size,isPdf,pages:[],text:undefined,blocks:[],pageIndex:0});
    }
    setFiles(prev=>[...prev,...additions]);
    if(!activeId&&additions[0])setActiveId(additions[0].id);
    setMessage(accepted.length+' fichier(s) ajouté(s).');
  },[activeId]);

  const getPageImages=async(item)=>{
    if(!item.isPdf){
      const image=new Image();
      image.src=item.url;
      await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;});
      return [{url:item.url,width:image.naturalWidth,height:image.naturalHeight}];
    }
    const bytes=await item.file.arrayBuffer();
    const pdf=await pdfjsLib.getDocument({data:bytes}).promise;
    const pages=[];
    for(let p=1;p<=pdf.numPages;p++){
      const page=await pdf.getPage(p); const viewport=page.getViewport({scale:2});
      const canvas=document.createElement('canvas');canvas.width=viewport.width;canvas.height=viewport.height;
      await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
      pages.push({url:canvas.toDataURL('image/png'),width:canvas.width,height:canvas.height});
    }
    return pages;
  };

  const prepareOCRImage=(source)=>new Promise((resolve)=>{
    if(!enhanceImage){resolve(source);return;}
    const img=new Image();img.onload=()=>{
      const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);
      const frame=ctx.getImageData(0,0,canvas.width,canvas.height);const pixels=frame.data;
      for(let p=0;p<pixels.length;p+=4){const gray=0.299*pixels[p]+0.587*pixels[p+1]+0.114*pixels[p+2];const value=Math.max(0,Math.min(255,(gray-128)*1.22+128));pixels[p]=pixels[p+1]=pixels[p+2]=value;}
      ctx.putImageData(frame,0,0);resolve(canvas.toDataURL('image/png'));
    };img.onerror=()=>resolve(source);img.src=source;
  });

  const runOCR=async()=>{
    if(!files.length){inputRef.current?.click();return;}
    setStatus('processing');setProgress(1);setMessage('Préparation du moteur de reconnaissance…');
    let ocrWorker=worker;
    try{
      if(!ocrWorker){ocrWorker=await createWorker(language,1,{logger:m=>{if(m.status==='recognizing text')setProgress(Math.round(m.progress*100));}});setWorker(ocrWorker);}
      for(const item of files){
        if(item.text!==undefined)continue;
        setMessage('Analyse de '+item.name+'…');
        const pages=await getPageImages(item);const pageResults=[];
        for(let i=0;i<pages.length;i++){
          const ocrImage=await prepareOCRImage(pages[i].url);
          const result=await ocrWorker.recognize(ocrImage);
          const data=result.data;
          pageResults.push({text:data.text,confidence:Math.round(data.confidence||0),lines:(data.lines||[]).map(line=>({text:line.text,confidence:Math.round(line.confidence||0),bbox:line.bbox})),blocks:(data.words||[]).map(w=>({text:w.text,confidence:Math.round(w.confidence),bbox:w.bbox})).filter(w=>w.text.trim())});
          setProgress(Math.round(((i+1)/pages.length)*100));
        }
        updateFile(item.id,{pages,text:pageResults.map(p=>p.text).join('\n\n'),blocks:pageResults,pageIndex:0});
      }
      setStatus('done');setProgress(100);setMessage('Reconnaissance terminée. Vous pouvez corriger le texte avant export.');
    }catch(e){console.error(e);setStatus('error');setMessage('La reconnaissance a échoué : '+(e.message||'erreur inconnue'));}
  };

  const updateText=(id,value)=>{const target=files.find(f=>f.id===id);if(!target)return;const pageIndex=target.pageIndex||0;const nextBlocks=(target.blocks||[]).map((page,index)=>index===pageIndex?{...page,text:value}:page);const nextText=nextBlocks.length?nextBlocks.map(page=>page.text||'').join('\n\n'):value;updateFile(id,{text:nextText,blocks:nextBlocks});};
  const removeFile=id=>{setFiles(prev=>{const target=prev.find(f=>f.id===id);if(target)URL.revokeObjectURL(target.url);return prev.filter(f=>f.id!==id)});if(activeId===id)setActiveId(files.find(f=>f.id!==id)?.id||null);};
  const exportDocx=async()=>{
    if(!files.length||!allText.trim()){setMessage('Lancez d’abord la reconnaissance de texte.');return;}
    setMessage('Reconstruction de la mise en page et création du Word…');
    try{
      const sections=[];
      let pageNumber=0;
      for(const item of files){
        const pageImages=item.pages?.length?item.pages:[{url:item.url,width:0,height:0}];
        const pageResults=item.blocks?.length===pageImages.length?item.blocks:[{text:item.text||'',lines:[],blocks:[]}];
        for(let pageIndex=0;pageIndex<pageImages.length;pageIndex++){
          const source=pageImages[pageIndex];
          const result=pageResults[pageIndex]||{text:'',lines:[],blocks:[]};
          const image=new Image();
          image.src=source.url;
          await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;});
          const sourceWidth=source.width||image.naturalWidth||1;
          const sourceHeight=source.height||image.naturalHeight||1;

          // Keep the source page's aspect ratio and use a 96-DPI Word page coordinate system.
          const pageScale=1123/Math.max(sourceWidth,sourceHeight);
          const pageWidthPx=Math.max(1,Math.round(sourceWidth*pageScale));
          const pageHeightPx=Math.max(1,Math.round(sourceHeight*pageScale));
          const pageWidthTwips=Math.round(pageWidthPx*15);
          const pageHeightTwips=Math.round(pageHeightPx*15);
          const emuPerPixel=9525;
          const pageText=(result.text??'').trim();
          const editedLines=pageText.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
          const detectedLines=(result.lines||[]).filter(line=>line.text?.trim()&&line.bbox);
          const positionedLines=[];

          if(detectedLines.length){
            const lineHeight=Math.max(8,detectedLines[detectedLines.length-1].bbox.y1-detectedLines[detectedLines.length-1].bbox.y0);
            for(let index=0;index<editedLines.length;index++){
              const detected=detectedLines[index];
              if(detected){
                positionedLines.push({text:editedLines[index],bbox:detected.bbox});
              }else{
                const previous=positionedLines[positionedLines.length-1];
                const priorBox=previous?.bbox||detectedLines[detectedLines.length-1].bbox;
                const y=priorBox.y1+Math.max(lineHeight,12);
                positionedLines.push({text:editedLines[index],bbox:{x0:priorBox.x0,y0:y,x1:priorBox.x1,y1:y+lineHeight}});
              }
            }
          }

          const children=[];
          if(positionedLines.length){
            positionedLines.forEach((line,index)=>{
              const box=line.bbox;
              const left=Math.max(0,Math.min(pageWidthPx-1,box.x0*pageScale));
              const top=Math.max(0,Math.min(pageHeightPx-1,box.y0*pageScale));
              const width=Math.max(8,Math.min(pageWidthPx-left,Math.max(8,(box.x1-box.x0)*pageScale)));
              const height=Math.max(9,Math.min(pageHeightPx-top,Math.max(9,(box.y1-box.y0)*pageScale*1.12)));
              const fontHalfPoints=Math.max(10,Math.min(64,Math.round(height*1.28)));
              children.push(new Paragraph({
                children:[new ShapeRun({
                  type:'rectangle',
                  transformation:{width,height},
                  fill:'FFFFFF',
                  line:'none',
                  children:[new Paragraph({children:[new TextRun({text:line.text,size:fontHalfPoints})],spacing:{before:0,after:0,line:1}})],
                  textOptions:{margins:{top:0,right:0,bottom:0,left:0},verticalAlignment:'center',wrap:false,shrinkTextOnOverflow:true},
                  floating:{
                    horizontalPosition:{relative:HorizontalPositionRelativeFrom.PAGE,offset:Math.round(left*emuPerPixel)},
                    verticalPosition:{relative:VerticalPositionRelativeFrom.PAGE,offset:Math.round(top*emuPerPixel)},
                    allowOverlap:true,
                    lockAnchor:true,
                    wrap:{type:TextWrappingType.NONE},
                    zIndex:100+index
                  }
                })],
                spacing:{before:0,after:0,line:1}
              }));
            });
          }else if(pageText){
            children.push(new Paragraph({children:[new TextRun({text:pageText,size:22})]}));
          }else{
            children.push(new Paragraph({children:[new TextRun({text:'Aucun texte détecté sur cette page.',italics:true,color:'888888',size:20})]}));
          }

          const headers={};
          if(mode==='faithful'&&includeImage){
            // Normalize source images to PNG so JPG/WEBP/BMP/PDF pages share one reliable path.
            const canvas=document.createElement('canvas');
            canvas.width=image.naturalWidth;
            canvas.height=image.naturalHeight;
            canvas.getContext('2d').drawImage(image,0,0);
            const pngUrl=canvas.toDataURL('image/png');
            const imageBytes=await (await fetch(pngUrl)).arrayBuffer();
            headers.default=new Header({children:[new Paragraph({children:[new ImageRun({
              type:'png',
              data:imageBytes,
              transformation:{width:pageWidthPx,height:pageHeightPx},
              floating:{
                horizontalPosition:{relative:HorizontalPositionRelativeFrom.PAGE,offset:0},
                verticalPosition:{relative:VerticalPositionRelativeFrom.PAGE,offset:0},
                behindDocument:true,
                allowOverlap:true,
                wrap:{type:TextWrappingType.NONE}
              }
            })]})]});
          }

          sections.push({
            properties:{page:{size:{width:pageWidthTwips,height:pageHeightTwips},margin:{top:0,right:0,bottom:0,left:0},header:0,footer:0}},
            ...(Object.keys(headers).length?{headers}:{}),
            children:[new Paragraph({children:[new TextRun({text:' ',size:1})],spacing:{before:0,after:0,line:1}),...children]
          });
          pageNumber++;
        }
      }
      const doc=new Document({
        creator:'Image2Word Pro',
        title:'Document reconstruit avec Image2Word Pro',
        description:'Pages originales avec blocs OCR éditables positionnés selon leurs coordonnées de reconnaissance.',
        sections
      });
      const blob=await Packer.toBlob(doc);
      downloadBlob(blob,'Image2Word-reconstruit-'+Date.now()+'.docx');
      setMessage('Document Word reconstruit : blocs OCR éditables replacés à leurs coordonnées d’origine.');
    }catch(e){console.error(e);setMessage('Erreur pendant la reconstruction Word : '+(e.message||'erreur inconnue'));}
  };
  const downloadBlob=(blob,name)=>{const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  const exportText=()=>{if(!allText.trim()){setMessage('Aucun texte à exporter.');return;}downloadBlob(new Blob([allText],{type:'text/plain;charset=utf-8'}),'transcription.txt');setMessage('Fichier texte téléchargé.');};
  const exportImage=async()=>{if(!active?.url)return;const img=new Image();img.src=active.url;await new Promise(r=>img.onload=r);const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;canvas.getContext('2d').drawImage(img,0,0);canvas.toBlob(b=>downloadBlob(b,'image-export.png'));};
  const confidence=useMemo(()=>{const words=files.flatMap(f=>f.blocks||[]).flatMap(p=>p.blocks||[]);return words.length?Math.round(words.reduce((a,b)=>a+b.confidence,0)/words.length):0;},[files]);
  const activePage=active?.pages?.[active.pageIndex||0];
  const previewUrl=activePage?.url||active?.url;
  const onDrop=e=>{e.preventDefault();setIsDragging(false);addFiles(e.dataTransfer.files);};

  return <div className="app" onDragOver={e=>{e.preventDefault();setIsDragging(true)}} onDragLeave={e=>{if(e.target===e.currentTarget)setIsDragging(false)}} onDrop={onDrop}>
    <header className="topbar">
      <a className="brand" href="#"><span className="brand-icon"><ScanText size={22}/></span><span>Image2Word <b>Pro</b><small>DOCUMENT INTELLIGENCE</small></span></a>
      <div className="top-actions"><span className="secure"><ShieldCheck size={15}/> Traitement dans votre navigateur</span><button className="btn btn-light" onClick={()=>inputRef.current?.click()}><FilePlus2 size={16}/> Ajouter des fichiers</button><input ref={inputRef} type="file" accept="image/*,.pdf" multiple hidden onChange={e=>{addFiles(e.target.files);e.target.value='';}}/></div>
    </header>
    <main className="workspace">
      <aside className="sidebar">
        <div className="side-head"><span>ESPACE DE TRAVAIL</span><button className="icon-btn" title="Ajouter" onClick={()=>inputRef.current?.click()}><FilePlus2 size={17}/></button></div>
        <div className="file-list">
          {files.length===0?<div className="empty-files"><div className="empty-icon"><FileImage size={22}/></div><b>Aucun document</b><p>Importez une photo ou un PDF pour commencer.</p></div>:files.map(f=><button key={f.id} className={'file-row '+(active?.id===f.id?'selected':'')} onClick={()=>setActiveId(f.id)}><span className="file-type">{f.isPdf?<FileText size={18}/>:<FileImage size={18}/>}</span><span className="file-meta"><b>{f.name}</b><small>{formatSize(f.size)} · {f.text!==undefined?'Analysé':'En attente'}</small></span>{f.text!==undefined&&<CheckCircle2 className="file-check" size={15}/>}<span className="remove-file" onClick={e=>{e.stopPropagation();removeFile(f.id)}}><X size={14}/></span></button>)}
        </div>
        <div className="side-bottom"><div className="side-tip"><Sparkles size={16}/><div><b>Astuce Pro</b><p>Une image nette et bien éclairée améliore la précision de la reconnaissance.</p></div></div><div className="version">IMAGE2WORD PRO <span>v1.0.0</span></div></div>
      </aside>
      <section className="main-panel">
        <div className="page-heading"><div><div className="eyebrow">CONVERSION INTELLIGENTE</div><h1>Transformez vos images en Word.</h1><p>Importez, reconnaissez, corrigez et exportez vos documents en quelques clics.</p></div><div className="heading-mark"><WandSparkles size={26}/></div></div>
        <div className="steps"><div className="step active"><span>1</span> Importer</div><i/><div className={'step '+(completed?'active':'')}><span>2</span> Reconnaître</div><i/><div className={'step '+(completed?'active':'')}><span>3</span> Exporter</div></div>
        {!files.length?<div className={'upload-zone '+(isDragging?'dragging':'')} onClick={()=>inputRef.current?.click()}><div className="upload-illustration"><div className="upload-file"><FileImage size={30}/></div><span className="upload-plus">+</span></div><h2>Déposez vos fichiers ici</h2><p>ou <button className="text-button" onClick={e=>{e.stopPropagation();inputRef.current?.click()}}>parcourir votre ordinateur</button></p><div className="file-formats"><span>JPG</span><span>PNG</span><span>WEBP</span><span>PDF</span><small>Jusqu’à 25 Mo par fichier</small></div></div>:<div className="editor-grid">
          <section className="panel preview-panel"><div className="panel-head"><div><Eye size={17}/><b>Aperçu du document</b></div><div className="preview-controls"><button className="icon-btn" onClick={()=>setZoom(z=>Math.max(50,z-10))}><ZoomOut size={16}/></button><span>{zoom}%</span><button className="icon-btn" onClick={()=>setZoom(z=>Math.min(160,z+10))}><ZoomIn size={16}/></button><button className={'icon-btn '+(showBoxes?'active-icon':'')} title="Afficher les zones détectées" onClick={()=>setShowBoxes(v=>!v)}><ScanText size={16}/></button></div></div>
            <div className="preview-canvas"><div className="paper" style={{transform:'scale('+zoom/100+')'}}>{previewUrl?<img src={previewUrl} alt="Aperçu du document importé"/>:<div className="no-preview"><FileImage size={34}/><span>Aperçu indisponible</span></div>}{showBoxes&&active?.blocks?.[active.pageIndex||0]?.blocks?.length>0&&<div className="ocr-overlay">{active.blocks[active.pageIndex||0].blocks.map((w,i)=><span key={i} title={w.text+' · '+w.confidence+'%'} style={{left:(w.bbox.x0/(active.pages[active.pageIndex||0]?.width||1000))*100+'%',top:(w.bbox.y0/(active.pages[active.pageIndex||0]?.height||1400))*100+'%',width:((w.bbox.x1-w.bbox.x0)/(active.pages[active.pageIndex||0]?.width||1000))*100+'%',height:((w.bbox.y1-w.bbox.y0)/(active.pages[active.pageIndex||0]?.height||1400))*100+'%'}}/> )}</div>}</div></div>
            <div className="preview-footer"><span><ImageIcon size={14}/>{active?.name||'Document'}</span>{active?.isPdf&&active.pages?.length>0&&<div className="page-switch"><button disabled={active.pageIndex===0} onClick={()=>updateFile(active.id,{pageIndex:active.pageIndex-1})}>Précédent</button><span>Page {(active.pageIndex||0)+1} / {active.pages.length}</span><button disabled={active.pageIndex===active.pages.length-1} onClick={()=>updateFile(active.id,{pageIndex:active.pageIndex+1})}>Suivant</button></div>}</div>
          </section>
          <section className="panel text-panel"><div className="panel-head"><div><ScanText size={17}/><b>Texte reconnu</b></div><span className={'state-pill '+(active?.text!==undefined?'success':'pending')}>{active?.text!==undefined?'Modifiable':'En attente'}</span></div>
            {active?.text===undefined?<div className="text-empty"><div className="empty-scan"><ScanText size={26}/></div><b>Prêt pour la reconnaissance</b><p>Le texte détecté apparaîtra ici. Vous pourrez le corriger directement avant l’export.</p></div>:<textarea className="recognized-text" value={active.blocks?.[active.pageIndex||0]?.text??active.text} onChange={e=>updateText(active.id,e.target.value)} spellCheck="false" placeholder="Le texte reconnu apparaîtra ici…"/>}
            <div className="text-footer"><span>{(active?.blocks?.[active.pageIndex||0]?.text??active?.text??'').length} caractères {active?.blocks?.[active.pageIndex||0]?.confidence!==undefined&&' · Confiance OCR : '+active.blocks[active.pageIndex||0].confidence+'%'}</span>{active?.text!==undefined&&<button className="subtle-action" onClick={()=>navigator.clipboard?.writeText(active.text)}><Copy size={14}/> Copier</button>}</div>
          </section>
        </div>}
        {files.length>0&&<section className="settings-panel"><div className="settings-title"><Settings2 size={17}/><b>Paramètres de conversion</b></div><div className="settings-grid"><label className="setting"><span>Langue du document</span><div className="select-wrap"><Languages size={15}/><select value={language} onChange={e=>{setLanguage(e.target.value);setWorker(null);setFiles(prev=>prev.map(f=>({...f,text:undefined,blocks:[],pages:[]})))}}>{LANGUAGES.map(l=><option key={l.code} value={l.code}>{l.label}</option>)}</select><ChevronDown size={14}/></div></label><label className="setting"><span>Mode de reconstruction</span><div className="select-wrap"><Sparkles size={15}/><select value={mode} onChange={e=>setMode(e.target.value)}><option value="faithful">Fidélité visuelle + texte modifiable</option><option value="text">Texte modifiable uniquement</option></select><ChevronDown size={14}/></div></label><label className="setting check-setting"><input type="checkbox" checked={includeImage} onChange={e=>setIncludeImage(e.target.checked)}/><span>Inclure l’image originale dans Word</span></label><label className="setting check-setting"><input type="checkbox" checked={enhanceImage} onChange={e=>setEnhanceImage(e.target.checked)}/><span>Améliorer le contraste avant OCR</span></label></div><div className="settings-note"><AlertCircle size={14}/> Le mode fidélité utilise la page originale comme fond et replace chaque ligne OCR dans une zone Word modifiable à ses coordonnées détectées. La police et les dimensions restent estimées par OCR.</div></section>}
        <div className="action-bar">{files.length>0&&<button className="btn btn-outline" onClick={()=>{files.forEach(f=>URL.revokeObjectURL(f.url));setFiles([]);setActiveId(null);setStatus('idle');setMessage('Espace de travail vidé.')}}><Trash2 size={16}/> Tout effacer</button>}<div className="action-right">{files.length>0&&<button className="btn btn-secondary" onClick={runOCR} disabled={status==='processing'}>{status==='processing'?<><LoaderCircle className="spin" size={17}/> Analyse…</>:<><Sparkles size={16}/> {completed?'Relancer l’analyse':'Reconnaître le texte'}</>}</button>}<button className="btn btn-primary" onClick={exportDocx} disabled={!completed||status==='processing'}><Download size={17}/> Exporter en Word <span className="btn-tag">.DOCX</span></button></div></div>
        {status==='processing'&&<div className="progress-wrap"><div className="progress-label"><span>{message}</span><b>{progress}%</b></div><div className="progress-track"><div style={{width:progress+'%'}}/></div></div>}
        {message&&status!=='processing'&&<div className={'message '+(status==='error'?'error':'')}><CheckCircle2 size={15}/>{message}<button onClick={()=>setMessage('')}><X size={14}/></button></div>}
        <footer className="footer"><span>© 2026 Image2Word Pro</span><span>Simple · Rapide · Modifiable</span></footer>
      </section>
    </main>
    {isDragging&&<div className="drop-overlay"><div><Upload size={38}/><b>Déposez vos fichiers pour les importer</b></div></div>}
  </div>;
}