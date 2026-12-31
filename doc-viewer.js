/* 포트폴리오 사이트의 뷰어를 옮겨 왔다.
   A link with data-doc-view opens the document in our own viewer: PDF.js draws each page when it scrolls near,
   a page list on the left jumps between pages, and the arrow keys move a page at a time.
   If the library cannot load, the browser opens the document itself. */
(()=>{
 // 5.x draws Figma's gradient soft masks faintly, as designed; 3.11 filled them solid (Floletter summary, page 10).
 const LIB='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/5.4.296/';
 let library=null,box=null,current=null;
 const load=()=>library||(library=import(LIB+'pdf.min.mjs').then(lib=>{lib.GlobalWorkerOptions.workerSrc=LIB+'pdf.worker.min.mjs';return lib;},error=>{library=null;throw error;}));
 const build=()=>{
  box=document.createElement('dialog');box.className='doc-viewer';box.setAttribute('aria-label','문서 보기');
  box.innerHTML='<header><h2></h2><span class="doc-viewer-count" aria-live="polite"></span><div class="doc-viewer-actions"><a class="doc-viewer-save">받기</a><button type="button" class="doc-viewer-close" aria-label="닫기">×</button></div></header>'
   +'<div class="doc-viewer-body"><ol class="doc-viewer-thumbs" aria-label="쪽 목록"></ol><div class="doc-viewer-pages" tabindex="-1"></div></div>';
  box.addEventListener('click',event=>{if(event.target===box||event.target.closest('.doc-viewer-close'))box.close();});
  box.addEventListener('close',()=>{current?.stop();current=null;guide?.remove();guide=null;box.querySelector('.doc-viewer-save')?.removeAttribute('data-hint');});
  // Left and right step a page; up, down, space and page keys scroll as usual inside the focused page column.
  // The first key press after the guide only closes it, so the reader does not lose their place.
  box.addEventListener('keydown',event=>{if(guideUp()){event.preventDefault();hideGuide();event.stopImmediatePropagation();}},true);
  box.addEventListener('keydown',event=>{
   if(!current||event.target.closest('a,button'))return;
   const step={ArrowRight:1,ArrowLeft:-1,Home:-Infinity,End:Infinity}[event.key];
   if(step===undefined)return;
   event.preventDefault();current.go(Math.max(0,Math.min(current.count-1,current.page+step)));
  });
  document.body.append(box);
 };
 // Shown to each visitor once; storage can be blocked, in which case it is simply shown each page load.
 const SEEN='doc-viewer-guide-seen';
 let guide=null,shownThisLoad=false;
 const seen=()=>{try{return localStorage.getItem(SEEN)==='1'}catch{return shownThisLoad}};
 const guideUp=()=>!!guide?.isConnected;
 const hideGuide=()=>{
  if(!guide)return;const g=guide;guide=null;
  box.querySelector('.doc-viewer-save')?.removeAttribute('data-hint');
  delete g.dataset.shown;setTimeout(()=>g.remove(),450);
  box.querySelector('.doc-viewer-pages')?.focus({preventScroll:true});
 };
 const showGuide=()=>{
  if(seen()||guideUp())return;
  shownThisLoad=true;try{localStorage.setItem(SEEN,'1')}catch{}
  guide=document.createElement('div');guide.className='doc-viewer-guide';guide.setAttribute('role','note');
  guide.innerHTML='<span class="doc-viewer-hint" data-at="up"><span class="doc-viewer-key">↑</span>위 스크롤</span>'
   +'<span class="doc-viewer-hint" data-at="down"><span class="doc-viewer-key">↓</span>아래 스크롤</span>'
   +'<span class="doc-viewer-hint" data-at="left"><span class="doc-viewer-key">←</span>이전 장</span>'
   +'<span class="doc-viewer-hint" data-at="right"><span class="doc-viewer-key">→</span>다음 장</span>'
   +'<span class="doc-viewer-hint" data-at="save">받기로 파일 저장</span>';
  const auto=setTimeout(hideGuide,4500);
  const leave=()=>{clearTimeout(auto);hideGuide();box.removeEventListener('pointerdown',leave,true);box.removeEventListener('wheel',leave,true);};
  box.addEventListener('pointerdown',leave,true);box.addEventListener('wheel',leave,{capture:true,passive:true});
  box.querySelector('.doc-viewer-body').append(guide);
  box.querySelector('.doc-viewer-save').dataset.hint='';
  requestAnimationFrame(()=>requestAnimationFrame(()=>{if(guide)guide.dataset.shown='';}));
 };
 const open=async link=>{
  if(!box)build();
  const pages=box.querySelector('.doc-viewer-pages'),thumbs=box.querySelector('.doc-viewer-thumbs'),count=box.querySelector('.doc-viewer-count');
  box.querySelector('h2').textContent=link.dataset.docTitle||'';
  const save=box.querySelector('.doc-viewer-save');save.href=link.href;save.download=link.dataset.docFile||'';
  pages.replaceChildren();thumbs.replaceChildren();count.textContent='';
  const note=document.createElement('div');note.setAttribute('role','status');
  note.innerHTML='<p class="doc-viewer-note">문서를 불러오는 중입니다</p>'+'<div class="doc-viewer-page skel skel-doc skel-doc--cover" aria-hidden="true">'+'<i></i>'.repeat(6)+'</div><div class="doc-viewer-page skel skel-doc skel-doc--section" aria-hidden="true">'+'<i></i>'.repeat(7)+'</div>';pages.append(note);
  const thumbNote=document.createElement('li');thumbNote.setAttribute('aria-hidden','true');thumbNote.innerHTML='<span class="skel-thumb"></span>'.repeat(5);thumbs.append(thumbNote);
  box.showModal();pages.scrollTop=thumbs.scrollTop=0;pages.focus({preventScroll:true});
  const session={stop(){this.stopped=true;this.watch?.disconnect();this.doc?.destroy();},page:0,count:0};
  current?.stop();current=session;
  let pdf;
  try{pdf=await(await load()).getDocument(link.href).promise;}
  catch{if(current===session){box.close();location.assign(link.href);}return;}
  if(session.stopped){pdf.destroy();return;}
  session.doc=pdf;session.count=pdf.numPages;
  const first=(await pdf.getPage(1)).getViewport({scale:1}),ratio=first.height/first.width;
  note.remove();thumbNote.remove();
  showGuide();
  const sheets=[],marks=[];
  for(let i=0;i<pdf.numPages;i++){
   const sheet=document.createElement('div');sheet.className='doc-viewer-page';sheet.style.aspectRatio=String(1/ratio);sheet.dataset.index=i;
   sheet.setAttribute('role','img');sheet.setAttribute('aria-label',(i+1)+'쪽');
   pages.append(sheet);sheets.push(sheet);
   const item=document.createElement('li'),button=document.createElement('button');
   button.type='button';button.innerHTML='<canvas aria-hidden="true"></canvas><span>'+(i+1)+'</span>';
   button.setAttribute('aria-label',(i+1)+'쪽으로 이동');button.addEventListener('click',()=>session.go(i));
   item.append(button);thumbs.append(item);marks.push(button);
  }
  const draw=async(index,canvas,width)=>{
   if(canvas.dataset.drawn||canvas.dataset.busy||session.stopped)return;
   canvas.dataset.busy='';
   const page=await pdf.getPage(index+1),base=page.getViewport({scale:1});
   const viewport=page.getViewport({scale:width*Math.min(3,devicePixelRatio||1)/base.width});
   canvas.width=Math.round(viewport.width);canvas.height=Math.round(viewport.height);
   await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise.catch(()=>{});
   delete canvas.dataset.busy;
   if(!session.stopped)canvas.dataset.drawn='';
  };
  const show=index=>{
   session.page=index;count.textContent=(index+1)+' / '+session.count;
   marks.forEach((mark,i)=>mark.setAttribute('aria-current',String(i===index)));
   marks[index].scrollIntoView({block:'nearest'});
  };
  session.go=index=>{sheets[index].scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});show(index);};
  // Pages are drawn as they come near, and the counter follows the page being read.
  session.watch=new IntersectionObserver(entries=>{
   for(const entry of entries){
    if(!entry.isIntersecting){const old=entry.target.firstChild;if(old&&!old.dataset.busy){old.width=0;old.height=0;delete old.dataset.drawn;delete old.dataset.was;}continue;}
    const sheet=entry.target;
    if(!sheet.firstChild)sheet.append(document.createElement('canvas'));
    draw(+sheet.dataset.index,sheet.firstChild,sheet.clientWidth);
   }
  },{root:pages,rootMargin:'100% 0px'});
  sheets.forEach(sheet=>session.watch.observe(sheet));
  let resized=0;
  const recheck=()=>{clearTimeout(resized);resized=setTimeout(()=>{
   if(session.stopped){sharpen.disconnect();removeEventListener('resize',recheck);return;}
   for(const sheet of sheets){
    const canvas=sheet.firstChild;
    if(!canvas||!('drawn' in canvas.dataset)||canvas.width>=sheet.clientWidth*(devicePixelRatio||1)*.95)continue;
    canvas.dataset.was='';delete canvas.dataset.drawn;
    const r=sheet.getBoundingClientRect(),view=pages.getBoundingClientRect();
    if(r.bottom>view.top-view.height&&r.top<view.bottom+view.height)draw(+sheet.dataset.index,canvas,sheet.clientWidth);
    else{session.watch.unobserve(sheet);session.watch.observe(sheet);}
   }
  },300);};
  const sharpen=new ResizeObserver(recheck);
  sharpen.observe(pages);addEventListener('resize',recheck);
  pages.addEventListener('scroll',()=>{
   if(session!==current)return;
   // On tall screens several pages fit, so the top one counts; at the very end it is the last page.
   const middle=pages.scrollTop+Math.min(pages.clientHeight,sheets[0].offsetHeight)/2,end=pages.scrollTop+pages.clientHeight>=pages.scrollHeight-2;
   const index=end?sheets.length-1:sheets.findIndex(sheet=>sheet.offsetTop+sheet.offsetHeight>middle);
   if(index>=0&&index!==session.page)show(index);
  },{passive:true});
  show(0);
  // Page list pictures, a few at a time so the first page is not held up.
  for(let i=0;i<marks.length&&!session.stopped;i++)await draw(i,marks[i].querySelector('canvas'),116);
 };
 document.addEventListener('click',event=>{
  const link=event.target.closest?.('a[data-doc-view]');
  if(!link||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey)return;
  event.preventDefault();open(link);
 });
})();
