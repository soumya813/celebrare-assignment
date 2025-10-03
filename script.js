// Simple client-only wedding-invite editor (single-file)
// -----------------------------------------------------
// Model: project -> pages -> elements
// Elements supported: text, image

// Utility
const uid = (p='id') => p + '-' + Math.random().toString(36).slice(2,9)

// Default project
const project = {
  projectId: uid('proj'), title: 'Untitled', width:1080, height:1920,
  pages: [], metadata: {createdAt: new Date().toISOString(), lastModified: null}
}

// State
let currentPageIndex = 0
let selectedElementId = null
const undoStack = [], redoStack = []

// Image cache to prevent flickering
const imageCache = new Map()
// Thumbnail cache to prevent unnecessary re-renders
let thumbnailsNeedUpdate = true

// DOM refs
const thumbList = document.getElementById('thumbList')
const addPageBtn = document.getElementById('addPageBtn')
const canvasSwiperWrapper = document.getElementById('canvasSwiperWrapper')
const overlay = document.getElementById('overlay')

const addTextBtn = document.getElementById('addTextBtn')
const addHeadingBtn = document.getElementById('addHeadingBtn')
const textInput = document.getElementById('textInput')
const imageFile = document.getElementById('imageFile')

const downloadBtn = document.getElementById('downloadBtn')
const shareBtn = document.getElementById('shareBtn')

const layersList = document.getElementById('layersList')
const selLabel = document.getElementById('selLabel')
const fontSizeInput = document.getElementById('fontSize')
const fontSizeValue = document.getElementById('fontSizeValue')
const fontFamilyInput = document.getElementById('fontFamily')
const opacityInput = document.getElementById('opacity')
const opacityValue = document.getElementById('opacityValue')
const textColorInput = document.getElementById('textColor')
const textColorHex = document.getElementById('textColorHex')
const lineHeightInput = document.getElementById('lineHeight')
const lineHeightValue = document.getElementById('lineHeightValue')
const alignLeftBtn = document.getElementById('alignLeft')
const alignCenterBtn = document.getElementById('alignCenter')
const alignRightBtn = document.getElementById('alignRight')
const pageIndicator = document.getElementById('pageIndicator')

const undoBtn = document.getElementById('undoBtn')
const redoBtn = document.getElementById('redoBtn')
const duplicatePageBtn = document.getElementById('duplicatePageBtn')
const deletePageBtn = document.getElementById('deletePageBtn')
const snapToggle = document.getElementById('snapToggle')

// Initialize with 3 pages with background images
function init(){
  // Preload background images to prevent flickering
  preloadBackgroundImages();
  
  // Add 3 pages with background images from assets folder
  project.pages.push(newPageWithBackground('./assets/1.png'));
  project.pages.push(newPageWithBackground('./assets/2.png'));
  project.pages.push(newPageWithBackground('./assets/3.png'));
  
  // Initialize swipers
  initializeSwipers();
  
  // Now render everything
  renderCanvasSlides();
  renderThumbs(); 
  selectPage(0)
  render()
  attachNavEvents()
}

function preloadBackgroundImages(){
  const imagePaths = ['./assets/1.png', './assets/2.png', './assets/3.png'];
  imagePaths.forEach(path => {
    const img = new Image();
    img.onload = () => {
      imageCache.set(path, img);
    };
    img.src = path;
  });
}

function initializeSwipers(){
  // Thumbnail swiper (vertical, for mini map)
  const thumbSwiper = new Swiper('#thumbSwiper', {
    direction: 'vertical',
    slidesPerView: 'auto',
    spaceBetween: 8,
    freeMode: true,
    mousewheel: true,
  });
  window.thumbSwiper = thumbSwiper;

  // Canvas swiper (horizontal, for main canvas with swipe effect)
  const canvasSwiper = new Swiper('#canvasSwiper', {
    direction: 'horizontal',
    slidesPerView: 1,
    spaceBetween: 0, // No space between slides to hide inactive ones
    effect: 'slide', // Use slide effect for smooth transitions
    speed: 500, // Slower for more visible animation
    allowTouchMove: true,
    simulateTouch: true, // Enable mouse drag to simulate touch
    grabCursor: true, // Show grab cursor when hovering
    allowSlideNext: true,
    allowSlidePrev: true,
    resistanceRatio: 0.85, // Resistance when reaching edges
    threshold: 10, // Minimum drag distance to trigger slide
    longSwipesRatio: 0.3, // Ratio for long swipes
    watchSlidesProgress: true, // Track slide progress
    centeredSlides: true, // Center slides for consistent positioning
    loop: false, // Disable loop to prevent positioning issues
    on: {
      slideChange: function() {
        const newIndex = this.activeIndex;
        if(newIndex !== currentPageIndex) {
          currentPageIndex = newIndex;
          selectedElementId = null;
          render();
          highlightThumbs();
          renderPageIndicator();
          thumbSwiper.slideTo(currentPageIndex);
        }
      },
      setTransition: function(swiper, transition) {
        // Smooth transitions for visibility changes
        for (let i = 0; i < swiper.slides.length; i++) {
          swiper.slides[i].style.transition = `${transition}ms`;
        }
      }
    }
  });
  window.canvasSwiper = canvasSwiper;
}

function renderCanvasSlides(){
  canvasSwiperWrapper.innerHTML = '';
  project.pages.forEach((p, i) => {
    const slide = document.createElement('div');
    slide.className = 'swiper-slide';
    slide.innerHTML = `
      <div class="stage" id="stage-${i}">
        <canvas id="stageCanvas-${i}" width="1080" height="1920"></canvas>
        <div class="overlay" style="position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none"></div>
      </div>
    `;
    canvasSwiperWrapper.appendChild(slide);
  });
  
  // Update swiper if it exists
  if(window.canvasSwiper && typeof window.canvasSwiper.update === 'function') {
    window.canvasSwiper.update();
  }
  // Attach canvas click handlers for editing/selecting elements
  setTimeout(() => {
    attachCanvasClickHandlers();
    renderAllCanvases();
    attachDragDrop();
    attachCanvasClickHandlers();
    renderPageIndicator();
  }, 50);
}

function attachNavEvents(){
  const prevPageBtn = document.getElementById('prevPageBtn');
  const nextPageBtn = document.getElementById('nextPageBtn');
  prevPageBtn.addEventListener('click', () => {
    if(window.canvasSwiper) {
      window.canvasSwiper.slidePrev();
    }
  });
  nextPageBtn.addEventListener('click', () => {
    if(window.canvasSwiper) {
      window.canvasSwiper.slideNext();
    }
  });
  window.addEventListener('keydown', e => {
    if(e.key === 'ArrowLeft'){
      e.preventDefault();
      if(window.canvasSwiper) {
        window.canvasSwiper.slidePrev();
      }
    }
    if(e.key === 'ArrowRight'){
      e.preventDefault();
      if(window.canvasSwiper) {
        window.canvasSwiper.slideNext();
      }
    }
  });
}

// Page & element helpers
function newPage(){
  return {
    pageId: uid('page'), background: {type:'color', value:'#ffffff'}, elements:[]
  }
}

function newPageWithBackground(imageSrc){
  return {
    pageId: uid('page'), background: {type:'image', src: imageSrc}, elements:[]
  }
}
function addPage(afterIndex=null){
  const p = newPage();
  if(afterIndex===null) project.pages.push(p); else project.pages.splice(afterIndex+1,0,p)
  thumbnailsNeedUpdate = true;
  pushSnapshot()
  renderCanvasSlides()
  renderThumbs()
  return p
}

function duplicatePage(idx){
  const copy = JSON.parse(JSON.stringify(project.pages[idx])); copy.pageId = uid('page')
  project.pages.splice(idx+1,0,copy); 
  thumbnailsNeedUpdate = true;
  pushSnapshot(); 
  renderCanvasSlides(); 
  renderThumbs(); 
  selectPage(idx+1)
}

function deletePage(idx){
  if(project.pages.length<=1) return alert('At least one page required')
  project.pages.splice(idx,1); 
  thumbnailsNeedUpdate = true;
  pushSnapshot(); 
  renderCanvasSlides(); 
  renderThumbs(); 
  selectPage(Math.max(0, idx-1))
}

function selectPage(idx){ 
  currentPageIndex = idx; 
  selectedElementId = null; 
  // Re-enable swiper when switching pages (no element selected)
  if(window.canvasSwiper) {
    window.canvasSwiper.allowTouchMove = true;
    window.canvasSwiper.allowSlideNext = true;
    window.canvasSwiper.allowSlidePrev = true;
  }
  render(); 
  highlightThumbs(); 
  renderPageIndicator();
  if(window.thumbSwiper) thumbSwiper.slideTo(currentPageIndex);
  if(window.canvasSwiper && canvasSwiper.activeIndex !== idx) canvasSwiper.slideTo(idx);
}

// Page indicator dots
function renderPageIndicator() {
  if(!pageIndicator) return;
  pageIndicator.innerHTML = '';
  project.pages.forEach((p, i) => {
    const dot = document.createElement('div');
    dot.className = 'page-dot' + (i === currentPageIndex ? ' active' : '');
    dot.addEventListener('click', () => selectPage(i));
    pageIndicator.appendChild(dot);
  });
}

// Elements
function addTextElement(text, opts={}){
  const el = {id:uid('el'), type:'text', text:text||'Text', x:540, y:150, width:900, height:100, rotation:0, style:{fontFamily:'Playfair Display', fontSize:36, color:'#111', align:'center', opacity:1, lineHeight:1.2}}
  Object.assign(el, opts)
  currentPage().elements.push(el); 
  pushSnapshot(); 
  render();
  updateThumbnail(currentPageIndex); // Update only current thumbnail
  selectElement(el.id)
}

function addImageElement(imgSrc, w=400, h=400){
  const el = {id:uid('el'), type:'image', src:imgSrc, x:540, y:900, width:w, height:h, rotation:0, opacity:1}
  currentPage().elements.push(el); 
  pushSnapshot(); 
  render(); 
  updateThumbnail(currentPageIndex); // Update only current thumbnail
  selectElement(el.id)
}

function currentPage(){ return project.pages[currentPageIndex] }

// Update single thumbnail
function updateThumbnail(pageIndex) {
  const slide = thumbList.children[pageIndex];
  if (!slide) return;
  
  const canvas = slide.querySelector('canvas');
  if (!canvas) return;
  
  const p = project.pages[pageIndex];
  const sctx = canvas.getContext('2d');
  
  // Clear and redraw thumbnail
  sctx.clearRect(0, 0, canvas.width, canvas.height);
  
  // render background
  if(p.background?.type === 'color') {
    sctx.fillStyle = p.background.value || '#fff';
    sctx.fillRect(0,0,canvas.width,canvas.height);
    drawThumbnailElements();
  } else if(p.background?.type === 'image') {
    const bgSrc = p.background.src;
    if(imageCache.has(bgSrc)) {
      const cachedImg = imageCache.get(bgSrc);
      sctx.drawImage(cachedImg, 0, 0, canvas.width, canvas.height);
      drawThumbnailElements();
    } else {
      const bgImg = new Image();
      bgImg.src = bgSrc;
      bgImg.onload = () => {
        imageCache.set(bgSrc, bgImg);
        sctx.drawImage(bgImg, 0, 0, canvas.width, canvas.height);
        drawThumbnailElements();
      };
    }
  } else {
    drawThumbnailElements();
  }
  
  function drawThumbnailElements() {
    p.elements.forEach(el=>{
      if(el.type==='text'){
        sctx.fillStyle = el.style.color||'#111';
        sctx.font = Math.max(12, el.style.fontSize*0.45) + 'px serif'; // Increased scale factor for bigger canvas
        sctx.textAlign='center'
        sctx.fillText(el.text, canvas.width/2, canvas.height*(el.y/project.height||0.2))
      } else if(el.type==='image'){
        const imgSrc = el.src;
        if(imageCache.has(imgSrc)) {
          const cachedImg = imageCache.get(imgSrc);
          sctx.drawImage(cachedImg, (canvas.width-180)/2, canvas.height*(el.y/project.height||0.5)-90, 180, 180); // Increased size for bigger canvas
        } else {
          const img = new Image();
          img.src = imgSrc;
          img.onload = () => {
            imageCache.set(imgSrc, img);
            sctx.drawImage(img, (canvas.width-180)/2, canvas.height*(el.y/project.height||0.5)-90, 180, 180);
          };
        }
      }
    });
  }
}

// Thumbnails
function renderThumbs(){
  if (!thumbnailsNeedUpdate) return;
  
  thumbList.innerHTML=''
  project.pages.forEach((p,i)=>{
    const slide = document.createElement('div'); slide.className='swiper-slide'
    const t = document.createElement('div'); t.className='thumb'; t.dataset.index=i
    if(i===currentPageIndex) t.classList.add('selected')
    const lab = document.createElement('div'); lab.className='label'; lab.innerText = i+1
    const mini = document.createElement('div'); mini.className='mini'
    // create small canvas preview - increased size for bigger thumbnails
    const small = document.createElement('canvas'); small.width=600; small.height=1067; small.style.width='100%'; small.style.height='100%'
    mini.appendChild(small)
    
    // Create page number below canvas
    const pageNumber = document.createElement('div'); pageNumber.className='page-number'; pageNumber.innerText = `Page ${i+1}`
    
    t.appendChild(lab); t.appendChild(mini); t.appendChild(pageNumber)
    slide.appendChild(t)
    thumbList.appendChild(slide)
    
    // render preview using cached images
    const sctx = small.getContext('2d');
    
    // render background
    if(p.background?.type === 'color') {
      sctx.fillStyle = p.background.value || '#fff';
      sctx.fillRect(0,0,small.width,small.height);
      drawElements();
    } else if(p.background?.type === 'image') {
      const bgSrc = p.background.src;
      if(imageCache.has(bgSrc)) {
        const cachedImg = imageCache.get(bgSrc);
        sctx.drawImage(cachedImg, 0, 0, small.width, small.height);
        drawElements();
      } else {
        const bgImg = new Image();
        bgImg.src = bgSrc;
        bgImg.onload = () => {
          imageCache.set(bgSrc, bgImg);
          sctx.drawImage(bgImg, 0, 0, small.width, small.height);
          drawElements();
        };
      }
    } else {
      // fallback to white background
      sctx.fillStyle = '#fff';
      sctx.fillRect(0,0,small.width,small.height);
      drawElements();
    }
    
    function drawElements() {
      // draw elements with proper scaling for bigger thumbnails
      p.elements.forEach(el=>{
        if(el.type==='text'){
          sctx.fillStyle = el.style.color||'#111'; 
          sctx.font = Math.max(12, el.style.fontSize*0.45) + 'px serif'; // Increased scale factor for bigger canvas
          sctx.textAlign='center'
          sctx.fillText(el.text, small.width/2, small.height*(el.y/project.height||0.2))
        } else if(el.type==='image'){
          const imgSrc = el.src;
          if(imageCache.has(imgSrc)) {
            const cachedImg = imageCache.get(imgSrc);
            sctx.drawImage(cachedImg, (small.width-180)/2, small.height*(el.y/project.height||0.5)-90, 180, 180); // Increased size for bigger canvas
          } else {
            const img = new Image();
            img.src = imgSrc;
            img.onload = () => {
              imageCache.set(imgSrc, img);
              sctx.drawImage(img, (small.width-180)/2, small.height*(el.y/project.height||0.5)-90, 180, 180);
            };
          }
        }
      });
    }
  })
  
  thumbnailsNeedUpdate = false; // Mark thumbnails as updated
  if(window.thumbSwiper) {
    window.thumbSwiper.update();
  }
}

function highlightThumbs(){ Array.from(thumbList.children).forEach((slide,i)=>{ slide.querySelector('.thumb').classList.toggle('selected', i===currentPageIndex) }) }

// Render main canvas
function render(){
  const canvas = document.getElementById(`stageCanvas-${currentPageIndex}`);
  if(!canvas) return;
  const ctx = canvas.getContext('2d');
  const overlay = document.querySelector(`#stage-${currentPageIndex} .overlay`);
  
  // clear
  ctx.clearRect(0,0,canvas.width,canvas.height)
  const p = currentPage()
  
  // background - draw immediately if cached, or load and cache
  if(p.background?.type==='color'){
    ctx.fillStyle = p.background.value; ctx.fillRect(0,0,canvas.width,canvas.height)
    drawForegroundElements();
  } else if(p.background?.type==='image'){
    const bgSrc = p.background.src;
    if(imageCache.has(bgSrc)) {
      // Use cached image - draw immediately
      const cachedImg = imageCache.get(bgSrc);
      ctx.drawImage(cachedImg, 0, 0, canvas.width, canvas.height);
      drawForegroundElements();
    } else {
      // Load and cache the image
      const bg = new Image();
      bg.onload = () => {
        imageCache.set(bgSrc, bg);
        ctx.clearRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(bg, 0, 0, canvas.width, canvas.height);
        drawForegroundElements();
      };
      bg.src = bgSrc;
    }
  } else {
    drawForegroundElements();
  }
  
  function drawForegroundElements() {
    // draw elements on top of background
    p.elements.forEach(el=>{
      ctx.save(); ctx.globalAlpha = el.opacity==null?1:el.opacity
      if(el.type==='text'){
        const fs = el.style.fontSize||36
        const lh = el.style.lineHeight||1.2
        ctx.font = `${fs}px ${el.style.fontFamily||'serif'}`
        ctx.fillStyle = el.style.color||'#111'
        ctx.textAlign = el.style.align || 'center'
        const x = el.x, y=el.y
        wrapText(ctx, el.text, x, y, el.width||900, fs*lh)
      } else if(el.type==='image'){
        const imgSrc = el.src;
        if(imageCache.has(imgSrc)) {
          const cachedImg = imageCache.get(imgSrc);
          ctx.drawImage(cachedImg, el.x - el.width/2, el.y - el.height/2, el.width, el.height);
        } else {
          const img = new Image();
          img.onload = () => {
            imageCache.set(imgSrc, img);
            ctx.save();
            ctx.globalAlpha = el.opacity==null?1:el.opacity;
            ctx.drawImage(img, el.x - el.width/2, el.y - el.height/2, el.width, el.height);
            ctx.restore();
          };
          img.src = imgSrc;
        }
      }
      ctx.restore()
    })
    renderOverlay(overlay)
    renderLayers()
    // Ensure canvas click handlers are attached after each render
    attachCanvasClickHandlers();
  }
}

function renderAllCanvases(){
  project.pages.forEach((page, idx) => {
    const canvas = document.getElementById(`stageCanvas-${idx}`);
    if(!canvas) return;
    const ctx = canvas.getContext('2d');
    
    // clear
    ctx.clearRect(0,0,canvas.width,canvas.height)
    
    // background - use cached images
    if(page.background?.type==='color'){
      ctx.fillStyle = page.background.value; ctx.fillRect(0,0,canvas.width,canvas.height)
      drawPageElements();
    } else if(page.background?.type==='image'){
      const bgSrc = page.background.src;
      if(imageCache.has(bgSrc)) {
        const cachedImg = imageCache.get(bgSrc);
        ctx.drawImage(cachedImg, 0, 0, canvas.width, canvas.height);
        drawPageElements();
      } else {
        const bg = new Image();
        bg.onload = () => {
          imageCache.set(bgSrc, bg);
          ctx.clearRect(0,0,canvas.width,canvas.height);
          ctx.drawImage(bg, 0, 0, canvas.width, canvas.height);
          drawPageElements();
        };
        bg.src = bgSrc;
      }
    } else {
      drawPageElements();
    }
    
    function drawPageElements() {
      // draw elements on top of background
      page.elements.forEach(el=>{
        ctx.save(); ctx.globalAlpha = el.opacity==null?1:el.opacity
        if(el.type==='text'){
          const fs = el.style.fontSize||36
          const lh = el.style.lineHeight||1.2
          ctx.font = `${fs}px ${el.style.fontFamily||'serif'}`
          ctx.fillStyle = el.style.color||'#111'
          ctx.textAlign = el.style.align || 'center'
          const x = el.x, y=el.y
          wrapText(ctx, el.text, x, y, el.width||900, fs*lh)
        } else if(el.type==='image'){
          const imgSrc = el.src;
          if(imageCache.has(imgSrc)) {
            const cachedImg = imageCache.get(imgSrc);
            ctx.drawImage(cachedImg, el.x - el.width/2, el.y - el.height/2, el.width, el.height);
          } else {
            const img = new Image();
            img.onload = () => {
              imageCache.set(imgSrc, img);
              ctx.save();
              ctx.globalAlpha = el.opacity==null?1:el.opacity;
              ctx.drawImage(img, el.x - el.width/2, el.y - el.height/2, el.width, el.height);
              ctx.restore();
            };
            img.src = imgSrc;
          }
        }
        ctx.restore()
      })
    }
  })
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight){
  const words = text.split(' '); let line = '', ty = y
  for(let n=0;n<words.length;n++){
    const testLine = line + words[n] + ' '
    const metrics = ctx.measureText(testLine); const testWidth = metrics.width
    if(testWidth > maxWidth && n>0){ ctx.fillText(line, x, ty); line = words[n] + ' '; ty += lineHeight } else { line = testLine }
  }
  ctx.fillText(line, x, ty)
}

// Layers panel
function renderLayers(){ layersList.innerHTML=''
  const els = currentPage().elements.slice().reverse()
  els.forEach(el=>{
    const item = document.createElement('div'); item.className='layer-item'
    const label = document.createElement('div'); 
    label.style.fontWeight = '500';
    label.style.fontSize = '13px';
    label.innerText = el.type === 'text' ? (el.text||'Text') : 'Image'
    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '6px';
    const btnSel = document.createElement('button'); 
    btnSel.innerText='Select'; 
    btnSel.style.cssText = 'padding:6px 12px;border-radius:6px;border:1px solid #e5e7eb;background:#fff;cursor:pointer;font-size:12px;font-weight:500;transition:all 0.2s ease';
    btnSel.onmouseover = () => btnSel.style.background = '#f3f4f6';
    btnSel.onmouseout = () => btnSel.style.background = '#fff';
    btnSel.onclick=()=>selectElement(el.id)
    const btnDel = document.createElement('button'); 
    btnDel.innerText='Delete'; 
    btnDel.style.cssText = 'padding:6px 12px;border-radius:6px;border:1px solid #fecaca;background:#fff;color:#ef4444;cursor:pointer;font-size:12px;font-weight:500;transition:all 0.2s ease';
    btnDel.onmouseover = () => btnDel.style.background = '#fef2f2';
    btnDel.onmouseout = () => btnDel.style.background = '#fff';
    btnDel.onclick=()=>{ 
      currentPage().elements = currentPage().elements.filter(x=>x.id!==el.id); 
      pushSnapshot(); 
      render(); 
      updateThumbnail(currentPageIndex); // Update thumbnail after deleting element
    }
    actions.appendChild(btnSel); actions.appendChild(btnDel)
    item.appendChild(label); item.appendChild(actions)
    layersList.appendChild(item)
  })
}

// Selection + overlay
function selectElement(id){ 
  selectedElementId = id; 
  const el = findElement(id); 
  selLabel.innerText = el ? (el.type==='text' ? (el.text.slice(0,20)||'Text') : 'Image') : '—'; 
  
  // Update UI controls
  if(el && el.type === 'text') {
    fontSizeInput.value = el.style.fontSize || 36;
    fontSizeValue.innerText = fontSizeInput.value;
    fontFamilyInput.value = el.style.fontFamily || 'Playfair Display';
    const color = el.style.color || '#111';
    textColorInput.value = color;
    textColorHex.value = color;
    const lh = el.style.lineHeight || 1.2;
    lineHeightInput.value = lh;
    lineHeightValue.innerText = lh;
    // Update alignment button states
    const align = el.style.align || 'center';
    alignLeftBtn.style.background = align === 'left' ? '#2563eb' : '#fff';
    alignLeftBtn.style.color = align === 'left' ? '#fff' : '#111';
    alignCenterBtn.style.background = align === 'center' ? '#2563eb' : '#fff';
    alignCenterBtn.style.color = align === 'center' ? '#fff' : '#111';
    alignRightBtn.style.background = align === 'right' ? '#2563eb' : '#fff';
    alignRightBtn.style.color = align === 'right' ? '#fff' : '#111';
  }
  if(el) {
    const opacity = el.opacity == null ? 1 : el.opacity;
    opacityInput.value = Math.round(opacity * 100);
    opacityValue.innerText = opacityInput.value;
  }
  
  const overlay = document.querySelector(`#stage-${currentPageIndex} .overlay`); 
  renderOverlay(overlay); 
}
function findElement(id){ return currentPage().elements.find(e=>e.id===id) }

function renderOverlay(overlayEl){ 
  if(!overlayEl) return;
  overlayEl.innerHTML=''
  if(!selectedElementId) return
  const el = findElement(selectedElementId); if(!el) return
  const stage = document.getElementById(`stage-${currentPageIndex}`);
  const canvas = document.getElementById(`stageCanvas-${currentPageIndex}`);
  if(!stage || !canvas) return;
  const stageRect = stage.getBoundingClientRect()
  // compute element box in stage coords (proportional)
  const sx = (el.x - el.width/2)/canvas.width * stage.clientWidth
  const sy = (el.y - el.height/2)/canvas.height * stage.clientHeight
  const sw = el.width/canvas.width * stage.clientWidth
  const sh = el.height/canvas.height * stage.clientHeight

  const box = document.createElement('div'); box.style.position='absolute'; box.style.left = sx+'px'; box.style.top=sy+'px'; box.style.width=sw+'px'; box.style.height=sh+'px'; box.style.border='2px dashed rgba(37,99,235,.9)'; box.style.pointerEvents='auto'
  // make draggable and resizable via pointer events
  box.addEventListener('pointerdown', startDragElement)
  
  // Add edit button for text elements
  if(el.type === 'text') {
    const editBtn = document.createElement('div');
    editBtn.innerHTML = '✏️ Edit';
    editBtn.style.position = 'absolute';
    editBtn.style.top = '-30px';
    editBtn.style.left = '0';
    editBtn.style.backgroundColor = '#2563eb';
    editBtn.style.color = 'white';
    editBtn.style.padding = '4px 8px';
    editBtn.style.borderRadius = '4px';
    editBtn.style.fontSize = '12px';
    editBtn.style.cursor = 'pointer';
    editBtn.style.whiteSpace = 'nowrap';
    editBtn.style.userSelect = 'none';
    editBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      editTextElement(el);
    });
    box.appendChild(editBtn);
  }
  
  overlayEl.appendChild(box)

  // handles
  const handle = document.createElement('div'); handle.className='handle'; handle.style.right='-6px'; handle.style.bottom='-6px'; handle.style.position='absolute'
  box.appendChild(handle)

  // handle resize
  handle.addEventListener('pointerdown', startResize)
}

// Drag & resize implementation (basic)
let dragState = null
function startDragElement(e){ e.preventDefault(); const el = findElement(selectedElementId); if(!el) return
  // Disable canvas swiper during drag
  if(window.canvasSwiper) {
    window.canvasSwiper.allowTouchMove = false;
    window.canvasSwiper.allowSlideNext = false;
    window.canvasSwiper.allowSlidePrev = false;
  }
  const stage = document.getElementById(`stage-${currentPageIndex}`);
  const rect = stage.getBoundingClientRect()
  const start = {sx: e.clientX, sy: e.clientY, elx: el.x, ely: el.y}
  dragState = {type:'move', start}
  window.addEventListener('pointermove', onPointerMove); window.addEventListener('pointerup', endPointer)
}
function startResize(e){ e.stopPropagation(); e.preventDefault(); const el = findElement(selectedElementId); if(!el) return
  // Disable canvas swiper during resize
  if(window.canvasSwiper) {
    window.canvasSwiper.allowTouchMove = false;
    window.canvasSwiper.allowSlideNext = false;
    window.canvasSwiper.allowSlidePrev = false;
  }
  const start = {sx: e.clientX, sy: e.clientY, w: el.width, h: el.height}
  dragState = {type:'resize', start}
  window.addEventListener('pointermove', onPointerMove); window.addEventListener('pointerup', endPointer)
}
function onPointerMove(e){ if(!dragState) return; const el = findElement(selectedElementId); if(!el) return
  const dx = e.clientX - dragState.start.sx; const dy = e.clientY - dragState.start.sy
  const stage = document.getElementById(`stage-${currentPageIndex}`);
  const canvas = document.getElementById(`stageCanvas-${currentPageIndex}`);
  if(!stage || !canvas) return;
  const stageRect = stage.getBoundingClientRect()
  const scaleX = canvas.width / stage.clientWidth; const scaleY = canvas.height / stage.clientHeight
  if(dragState.type==='move'){
    let nx = dragState.start.elx + dx*scaleX; let ny = dragState.start.ely + dy*scaleY
    if(snapToggle.checked){ nx = Math.round(nx/10)*10; ny = Math.round(ny/10)*10 }
    // Constrain to canvas boundaries
    const halfW = el.width/2;
    const halfH = el.height/2;
    nx = Math.max(halfW, Math.min(canvas.width - halfW, nx));
    ny = Math.max(halfH, Math.min(canvas.height - halfH, ny));
    el.x = nx; el.y = ny; render()
  } else if(dragState.type==='resize'){
    let nw = Math.max(20, dragState.start.w + dx*scaleX); let nh = Math.max(20, dragState.start.h + dy*scaleY)
    if(snapToggle.checked){ nw = Math.round(nw/10)*10; nh = Math.round(nh/10)*10 }
    el.width = nw; el.height = nh; render()
  }
}
function endPointer(e){ 
  if(dragState){ 
    // Re-enable canvas swiper after drag/resize
    if(window.canvasSwiper) {
      window.canvasSwiper.allowTouchMove = true;
      window.canvasSwiper.allowSlideNext = true;
      window.canvasSwiper.allowSlidePrev = true;
    }
    pushSnapshot(); 
    updateThumbnail(currentPageIndex); // Update thumbnail after dragging
    dragState=null; 
    window.removeEventListener('pointermove', onPointerMove); 
    window.removeEventListener('pointerup', endPointer) 
  } 
}

// Undo / redo (snapshots of project)
function pushSnapshot(){ undoStack.push(JSON.stringify(project)); redoStack.length=0; updateUndoUI(); }
function undo(){ if(!undoStack.length) return; const last = undoStack.pop(); redoStack.push(JSON.stringify(project)); Object.assign(project, JSON.parse(last)); render(); updateUndoUI(); }
function redo(){ if(!redoStack.length) return; const next = redoStack.pop(); undoStack.push(JSON.stringify(project)); Object.assign(project, JSON.parse(next)); render(); updateUndoUI(); }
function updateUndoUI(){ undoBtn.disabled = !undoStack.length; redoBtn.disabled = !redoStack.length }

// Simple snapshot seed
pushSnapshot()

// File/image handling
imageFile.addEventListener('change', async e=>{
  const f = e.target.files[0]; if(!f) return
  const dataUrl = await fileToDataUrl(f)
  addImageElement(dataUrl, 600, 600)
  imageFile.value=''
})

// drag & drop to stage
function attachDragDrop(){
  project.pages.forEach((p, i) => {
    const stage = document.getElementById(`stage-${i}`);
    if(stage && !stage.dataset.dragAttached) {
      stage.addEventListener('dragover', e=>{ e.preventDefault(); stage.classList.add('dragover') })
      stage.addEventListener('dragleave', e=>{ stage.classList.remove('dragover') })
      stage.addEventListener('drop', async e=>{ e.preventDefault(); stage.classList.remove('dragover'); const f = e.dataTransfer.files[0]; if(f && f.type.startsWith('image/')){ const d = await fileToDataUrl(f); addImageElement(d, 600,600) } })
      stage.dataset.dragAttached = 'true';
    }
  });
}

function fileToDataUrl(file){ return new Promise((res, rej)=>{ const r = new FileReader(); r.onload = ()=>res(r.result); r.onerror=rej; r.readAsDataURL(file) }) }

// add text
addTextBtn.addEventListener('click', ()=>{ const txt = textInput.value || 'New text'; addTextElement(txt, {style:{fontSize:36}}); textInput.value=''} )
addHeadingBtn.addEventListener('click', ()=>{ addTextElement('A Wedding Invitation', {style:{fontSize:72,fontFamily:'Playfair Display'}}) })

// download PNG (current visible page)
downloadBtn.addEventListener('click', ()=>{
  // ensure images are fully rendered by drawing to an offscreen canvas
  exportCurrentPageAsPNG()
})

async function exportCurrentPageAsPNG(){
  // create temp canvas same resolution
  const tmp = document.createElement('canvas'); tmp.width = project.width; tmp.height = project.height; const tctx = tmp.getContext('2d')
  const p = currentPage()
  
  // Handle background properly
  if(p.background?.type === 'color') {
    tctx.fillStyle = p.background.value || '#fff'; 
    tctx.fillRect(0,0,tmp.width,tmp.height);
  } else if(p.background?.type === 'image') {
    // Draw background image first
    const bgSrc = p.background.src;
    if(imageCache.has(bgSrc)) {
      // Use cached background image
      const cachedBg = imageCache.get(bgSrc);
      tctx.drawImage(cachedBg, 0, 0, tmp.width, tmp.height);
    } else {
      // Load background image if not cached
      await drawImageToCtx(tctx, bgSrc, 0, 0, tmp.width, tmp.height);
    }
  } else {
    // Default white background
    tctx.fillStyle = '#fff'; 
    tctx.fillRect(0,0,tmp.width,tmp.height);
  }
  
  // draw elements synchronously where possible
  for(const el of p.elements){ 
    if(el.type==='text'){ 
      tctx.save(); 
      tctx.globalAlpha = el.opacity == null ? 1 : el.opacity;
      const fs = el.style.fontSize||36; 
      const lh = el.style.lineHeight||1.2; 
      tctx.font = `${fs}px ${el.style.fontFamily||'serif'}`; 
      tctx.fillStyle = el.style.color||'#111'; 
      tctx.textAlign = el.style.align||'center'; 
      wrapText(tctx, el.text, el.x, el.y, el.width, fs*lh); 
      tctx.restore() 
    } else if(el.type==='image'){ 
      tctx.save();
      tctx.globalAlpha = el.opacity == null ? 1 : el.opacity;
      await drawImageToCtx(tctx, el.src, el.x-el.width/2, el.y-el.height/2, el.width, el.height);
      tctx.restore();
    } 
  }
  const data = tmp.toDataURL('image/png')
  const a = document.createElement('a'); a.href = data; a.download = (project.title||'invite') + '-page-' + (currentPageIndex+1) + '.png'; a.click()
}

function drawImageToCtx(ctx, src, x, y, w, h){ return new Promise(res=>{ const im = new Image(); im.onload = ()=>{ ctx.drawImage(im, x, y, w, h); res() }; im.onerror = ()=>res(); im.src = src }) }

// Share: placeholder (requires backend to store project JSON)
shareBtn.addEventListener('click', ()=>{ alert('Share requires a backend. This client-only demo does not implement sharing. You can export PNG or save project JSON locally.') })

// Layers props
fontSizeInput.addEventListener('input', ()=>{ 
  const el = findElement(selectedElementId); 
  if(!el || el.type!=='text') return; 
  el.style.fontSize = parseInt(fontSizeInput.value); 
  fontSizeValue.innerText = fontSizeInput.value;
  pushSnapshot(); 
  render();
  updateThumbnail(currentPageIndex);
})

fontFamilyInput.addEventListener('change', ()=>{ 
  const el = findElement(selectedElementId); 
  if(!el || el.type!=='text') return; 
  el.style.fontFamily = fontFamilyInput.value; 
  pushSnapshot(); 
  render();
  updateThumbnail(currentPageIndex);
})

opacityInput.addEventListener('input', ()=>{ 
  const el = findElement(selectedElementId); 
  if(!el) return; 
  el.opacity = parseInt(opacityInput.value)/100; 
  opacityValue.innerText = opacityInput.value;
  pushSnapshot(); 
  render();
  updateThumbnail(currentPageIndex);
})

// Text color controls
textColorInput.addEventListener('input', ()=>{ 
  const el = findElement(selectedElementId); 
  if(!el || el.type!=='text') return; 
  el.style.color = textColorInput.value; 
  textColorHex.value = textColorInput.value;
  pushSnapshot(); 
  render();
  updateThumbnail(currentPageIndex);
})

textColorHex.addEventListener('input', ()=>{ 
  const el = findElement(selectedElementId); 
  if(!el || el.type!=='text') return; 
  const color = textColorHex.value;
  if(/^#[0-9A-F]{6}$/i.test(color)) {
    el.style.color = color; 
    textColorInput.value = color;
    pushSnapshot(); 
    render();
    updateThumbnail(currentPageIndex);
  }
})

// Text alignment controls
alignLeftBtn.addEventListener('click', ()=>{ 
  const el = findElement(selectedElementId); 
  if(!el || el.type!=='text') return; 
  el.style.align = 'left'; 
  pushSnapshot(); 
  render();
  selectElement(el.id);
})

alignCenterBtn.addEventListener('click', ()=>{ 
  const el = findElement(selectedElementId); 
  if(!el || el.type!=='text') return; 
  el.style.align = 'center'; 
  pushSnapshot(); 
  render();
  selectElement(el.id);
})

alignRightBtn.addEventListener('click', ()=>{ 
  const el = findElement(selectedElementId); 
  if(!el || el.type!=='text') return; 
  el.style.align = 'right'; 
  pushSnapshot(); 
  render();
  selectElement(el.id);
})

// Line height control
lineHeightInput.addEventListener('input', ()=>{ 
  const el = findElement(selectedElementId); 
  if(!el || el.type!=='text') return; 
  el.style.lineHeight = parseFloat(lineHeightInput.value); 
  lineHeightValue.innerText = lineHeightInput.value;
  pushSnapshot(); 
  render();
  updateThumbnail(currentPageIndex);
})

// page controls
addPageBtn.addEventListener('click', ()=>{ 
  const newIndex = currentPageIndex + 1;
  addPage(currentPageIndex); 
  setTimeout(() => {
    selectPage(newIndex);
  }, 100);
})
duplicatePageBtn.addEventListener('click', ()=>duplicatePage(currentPageIndex))
deletePageBtn.addEventListener('click', ()=>deletePage(currentPageIndex))

undoBtn.addEventListener('click', ()=>undo()); redoBtn.addEventListener('click', ()=>redo())

// simple element selection by clicking canvas
function attachCanvasClickHandlers(){
  project.pages.forEach((p, i) => {
    const canvas = document.getElementById(`stageCanvas-${i}`);
    if(canvas && !canvas.dataset.clickAttached) {
      // Single click to select
      const pointerDownHandler = (e) => {
        if(currentPageIndex !== i) return; // Only handle clicks on current page
        // map pointer to canvas coordinates
        const rect = canvas.getBoundingClientRect(); const cx = (e.clientX - rect.left) * (canvas.width/rect.width); const cy = (e.clientY - rect.top) * (canvas.height/rect.height)
        // find topmost element under pointer (reverse order)
        const els = currentPage().elements.slice().reverse()
        let found = null
        for(const el of els){ if(el.type==='text'){
            // approximate bounding box
            if(cx > el.x - el.width/2 && cx < el.x + el.width/2 && cy > el.y - el.height/2 && cy < el.y + el.height/2){ found = el; break }
          } else if(el.type==='image'){
            if(cx > el.x - el.width/2 && cx < el.x + el.width/2 && cy > el.y - el.height/2 && cy < el.y + el.height/2){ found = el; break }
          }
        }
        const overlay = document.querySelector(`#stage-${currentPageIndex} .overlay`);
        if(found) {
          selectElement(found.id);
          // Disable swiper when element is selected to prevent accidental swiping
          if(window.canvasSwiper) {
            window.canvasSwiper.allowTouchMove = false;
            window.canvasSwiper.allowSlideNext = false;
            window.canvasSwiper.allowSlidePrev = false;
          }
          // Prevent swiper from intercepting when clicking on elements
          e.stopPropagation();
        } else { 
          selectedElementId=null; 
          selLabel.innerText='—'; 
          // Re-enable swiper when no element is selected
          if(window.canvasSwiper) {
            window.canvasSwiper.allowTouchMove = true;
            window.canvasSwiper.allowSlideNext = true;
            window.canvasSwiper.allowSlidePrev = true;
          }
          if(overlay) renderOverlay(overlay);
        }
      };
      canvas.addEventListener('pointerdown', pointerDownHandler);
      
      // Double-click to edit text
      const dblClickHandler = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if(currentPageIndex !== i) return;
        const rect = canvas.getBoundingClientRect(); 
        const cx = (e.clientX - rect.left) * (canvas.width/rect.width); 
        const cy = (e.clientY - rect.top) * (canvas.height/rect.height)
        const els = currentPage().elements.slice().reverse()
        let found = null
        for(const el of els){ 
          if(el.type==='text'){
            if(cx > el.x - el.width/2 && cx < el.x + el.width/2 && cy > el.y - el.height/2 && cy < el.y + el.height/2){ 
              found = el; 
              break 
            }
          }
        }
        if(found) {
          console.log('Double-click detected on text element:', found);
          selectElement(found.id);
          setTimeout(() => editTextElement(found), 10);
        }
      };
      canvas.addEventListener('dblclick', dblClickHandler);
      
      canvas.dataset.clickAttached = 'true';
    }
  });
}

function editTextElement(el) {
  const stage = document.getElementById(`stage-${currentPageIndex}`);
  const canvas = document.getElementById(`stageCanvas-${currentPageIndex}`);
  if(!stage || !canvas) return;
  
  // Create textarea overlay
  const textarea = document.createElement('textarea');
  const stageRect = stage.getBoundingClientRect();
  const sx = (el.x - el.width/2)/canvas.width * stage.clientWidth;
  const sy = (el.y - el.height/2)/canvas.height * stage.clientHeight;
  const sw = el.width/canvas.width * stage.clientWidth;
  const sh = el.height/canvas.height * stage.clientHeight;
  
  textarea.value = el.text;
  textarea.style.position = 'absolute';
  textarea.style.left = sx + 'px';
  textarea.style.top = sy + 'px';
  textarea.style.width = sw + 'px';
  textarea.style.height = sh + 'px';
  textarea.style.fontSize = (el.style.fontSize * stage.clientWidth / canvas.width) + 'px';
  textarea.style.fontFamily = el.style.fontFamily || 'serif';
  textarea.style.color = el.style.color || '#111';
  textarea.style.textAlign = el.style.align || 'center';
  textarea.style.backgroundColor = 'rgba(255,255,255,0.95)';
  textarea.style.border = '3px solid #2563eb';
  textarea.style.borderRadius = '4px';
  textarea.style.padding = '8px';
  textarea.style.resize = 'none';
  textarea.style.zIndex = '10000';
  textarea.style.boxShadow = '0 4px 12px rgba(0,0,0,0.3)';
  textarea.style.pointerEvents = 'auto';
  
  stage.appendChild(textarea);
  textarea.focus();
  textarea.select();
  
  const finishEdit = () => {
    el.text = textarea.value || 'Text';
    if(textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
    pushSnapshot();
    render();
  };
  
  textarea.addEventListener('blur', finishEdit);
  textarea.addEventListener('keydown', e => {
    if(e.key === 'Escape') {
      e.preventDefault();
      finishEdit();
    }
    // Allow Enter for new lines
    e.stopPropagation();
  });
}

// helpers
function renderOnce(){ render() }
function drawLoop(){ render(); requestAnimationFrame(drawLoop) }

// Save/load project JSON locally
window.addEventListener('keydown', e=>{ if(e.ctrlKey && e.key==='s'){ e.preventDefault(); downloadProject(); } if(e.ctrlKey && e.key==='o'){ e.preventDefault(); uploadProjectPrompt() } })
function downloadProject(){ const a=document.createElement('a'); a.href = 'data:application/json,'+encodeURIComponent(JSON.stringify(project)); a.download = (project.title||'project') + '.zappi.json'; a.click() }
function uploadProjectPrompt(){ const inp = document.createElement('input'); inp.type='file'; inp.accept='.json'; inp.onchange = async ()=>{ const f = inp.files[0]; const text = await f.text(); Object.assign(project, JSON.parse(text)); render(); renderThumbs(); }; inp.click() }

// small helpers
function drawImageFast(ctx, src, x,y,w,h){ const im = new Image(); im.src=src; im.onload = ()=>{ ctx.drawImage(im,x,y,w,h) } }

// init
init()