const assert=require('node:assert/strict'),fs=require('fs'),path=require('path');const browserTest=require('./browser-test.cjs');
require('./test-fire-model.cjs');
const repo=path.resolve(__dirname,'..'),root=process.env.CHURCHTREE_TEST_ROOT?path.resolve(repo,process.env.CHURCHTREE_TEST_ROOT):path.join(repo,'dist'),output=path.join(repo,'.tmp/browser-check');fs.mkdirSync(output,{recursive:true});
const {pages,countryHistories}=JSON.parse(fs.readFileSync(path.join(repo,'site.config.json'),'utf8')),pageCount=pages.length;
function files(folder) {return fs.readdirSync(folder).flatMap(name=>{const file=path.join(folder,name);return fs.statSync(file).isDirectory()?files(file):[file];});}
const publishedPages=files(root).filter(file=>file.endsWith('.html'));
for(const file of publishedPages){
 const html=fs.readFileSync(file,'utf8'),route=path.relative(root,file).split(path.sep).join('/');
 const siteName=route==='word-made-fire/index.html'?'Word Made Fire':'Main Branch';
 assert.equal((html.match(new RegExp(`<meta property="og:site_name" content="${siteName}">`,'g'))||[]).length,1,route+' has one site name');
 const canonical=route==='westminster/index.html'?'wcf/':route.endsWith('index.html')?route.slice(0,-10):route;
 assert.equal((html.match(/<link rel="canonical"/g)||[]).length,1,route+' has one canonical');
 assert(html.includes(`href="https://main-branch.com/${canonical}"`),route+' canonical matches its published route');
 const skip=[...html.matchAll(/<a class="skip-link" href="#([^"]+)">/g)];
 assert.equal(skip.length,1,route+' has one skip link');
 assert(html.includes(`id="${skip[0][1]}"`),route+' skip target exists');
 assert(!html.includes('class="skip"'),route+' does not use the legacy skip class');
 assert(!html.includes('{{')&&!html.includes('<!--HEADER-'),route+' contains no unresolved shell slots');
}
const sourceFiles=require('child_process').execFileSync('git',['ls-files','--cached','--others','--exclude-standard'],{cwd:repo,encoding:'utf8'}).trim().split('\n')
 .filter(file=>/\.(cjs|html)$/.test(file)&&fs.existsSync(path.join(repo,file)));
assert.deepEqual(sourceFiles.filter(file=>/class=["']main-branch-brand["']/.test(fs.readFileSync(path.join(repo,file),'utf8'))),['scripts/page-shell.cjs'],'Only the page shell owns brand markup');
const css=files(root).filter(file=>file.endsWith('.css')).map(file=>fs.readFileSync(file,'utf8')).join('\n');
assert.equal((css.match(/\.skip-link\s*\{/g)||[]).length,1,'One shared base skip-link rule');
assert.equal((css.match(/\.skip-link:focus\s*\{/g)||[]).length,1,'One shared focus rule');
assert(!/\.skip(?:\s|:|\{)/.test(css),'No legacy skip style');
async function openAppearance(page) {
 const trigger = page.getByRole('button', {name:'Site menu', exact:true});
 assert.equal(await trigger.count(), 1);
 assert.equal(await page.getByRole('button', {name:'Appearance', exact:true}).count(), 0);
 await trigger.click();
 const dialog = page.getByRole('dialog', {name:'Site menu', exact:true});
 await dialog.getByRole('button', {name:'Settings', exact:true}).click();
 assert(await page.getByRole('dialog', {name:'Settings', exact:true}).getByRole('heading', {name:'Appearance'}).isVisible());
 return trigger;
}
async function checkSkipLink(page,size,route) {
 await page.keyboard.press('Tab');
 const skip=page.locator('.skip-link');
 assert(await skip.evaluate(element=>element===document.activeElement),route+' skip link is first in keyboard order');
 const bounds=await skip.boundingBox();
 assert(bounds.y>=0&&bounds.y+bounds.height<=size.height,route+' skip link is visible above the header');
 await page.keyboard.press('Enter');
 await page.waitForFunction(()=>document.activeElement.id===location.hash.slice(1));
 assert(await page.locator(new URL(page.url()).hash).isVisible(),route+' skip link reveals its content');
 return skip;
}
function luminance(rgb){return rgb.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);}
require('./test-fire-images.cjs')().then(()=>require('./test-fire-motion.cjs')()).then(()=>require('./test-fire-cache.cjs')()).then(()=>browserTest(root,async({browser,server})=>{
 const base=`http://127.0.0.1:${server.address().port}`;
 const fireContext=await browser.newContext();
 const firePage=await fireContext.newPage(),fireErrors=[];
 const fireLoads=new Set();
 firePage.on('request',request=>{if(request.url().startsWith(base+'/'))fireLoads.add(request.url());});
 for(const event of ['requestfinished','requestfailed'])firePage.on(event,request=>fireLoads.delete(request.url()));
 firePage.on('pageerror',error=>fireErrors.push(error.message));
 firePage.on('response',response=>{if(response.url().startsWith(base)&&response.status()>=400)fireErrors.push(response.url()+' '+response.status());});
 for(const size of [{width:1440,height:1000},{width:390,height:844},{width:320,height:568},{width:844,height:390}]){
  await firePage.setViewportSize(size);
  await firePage.goto(base+'/');
  await openAppearance(firePage);
  await firePage.locator('input[name="theme"][value="slate"]').check();
  // Native close restores menu focus asynchronously; finish it before focusing the song-page link.
  const menuClosed=await firePage.locator('#site-menu').evaluateHandle(dialog=>({
   done:new Promise(resolve=>dialog.addEventListener('close',()=>resolve(),{once:true}))
  }));
  await firePage.getByRole('button',{name:'Close',exact:true}).click();
  await menuClosed.evaluate(state=>state.done);
  await menuClosed.dispose();
  await firePage.locator('.tool-card[data-id="word-made-fire"]').focus();
  assert(await firePage.locator('.tool-card[data-id="word-made-fire"]').evaluate(link=>link===document.activeElement),'Keyboard journey starts on the actual song-page link');
  await firePage.keyboard.press('Enter');
  try{await firePage.waitForURL('**/word-made-fire/');}
  catch(error){
   console.error('Word Made Fire navigation failure',await firePage.evaluate(()=>({
    url:location.href,readyState:document.readyState,focused:document.activeElement?.outerHTML
   })),{outstandingLocalLoads:[...fireLoads]});
   await firePage.screenshot({path:path.join(output,'word-made-fire-navigation-failure.png'),fullPage:true});
   throw error;
  }
  assert.equal(await firePage.title(),'Word Made Fire');
  assert.equal(await firePage.locator('.main-branch-brand, #site-menu, iframe, audio, video').count(),0,'Independent chrome without unsolicited playback');
  await require('./test-fire-browser.cjs')(firePage,base,size,output);
  assert.equal(await firePage.locator('script[src$="theme.js"]').count(),0,'Main Branch appearance is not applied here');
  assert.equal(await firePage.getByRole('link',{name:/Open the playlist/}).getAttribute('href'),'https://suno.com/playlist/b184ad9d-0841-4a49-822f-9f94f06e2706');
  assert(await firePage.locator('img').evaluateAll(images=>images.every(image=>image.complete&&image.naturalWidth>0)));
  assert(await firePage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Word Made Fire fits '+size.width);
  for(const selector of ['.fire-lead','.fire-subline','.fire-fresh','.fire-note','#fire-filters-toggle','.fire-action']){
   const colors=await firePage.locator(selector).first().evaluate(element=>{
    let ancestor=element,background;
    do{background=getComputedStyle(ancestor).backgroundColor;ancestor=ancestor.parentElement;}while(ancestor&&background==='rgba(0, 0, 0, 0)');
    return {text:getComputedStyle(element).color,background};
   });
   const a=luminance(colors.text),b=luminance(colors.background);
   assert((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5,'Word Made Fire text contrast: '+selector);
  }
  await firePage.keyboard.press('Tab');
  for(const link of await firePage.locator('.fire-brand,.fire-action').all()){
   const bounds=await link.boundingBox();assert(bounds.height>=44&&bounds.width>=44,'Touch target is at least 44px');
   await link.focus();
   assert(await link.evaluate(element=>getComputedStyle(element).outlineStyle!=='none'),'Visible link focus');
  }
  await firePage.screenshot({path:path.join(output,`word-made-fire-${size.width}x${size.height}.png`),fullPage:true});
  await firePage.goto(base+'/word-made-fire/#about');
  await firePage.reload();
  assert.equal(new URL(firePage.url()).hash,'#about');
  assert(await firePage.getByRole('heading',{name:'Bible verses, made musical'}).isVisible());
  await firePage.goto(base+'/word-made-fire/');
  await checkSkipLink(firePage,size,'Word Made Fire');
  await firePage.getByRole('link',{name:'Explore Main Branch',exact:true}).click();
  await firePage.waitForURL(base+'/#explore');
  assert.equal(await firePage.locator('html').getAttribute('data-theme'),'slate','Subsite preserves the Main Branch appearance preference');
 }
 const fireTouchContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 try{
  const touchPage=await fireTouchContext.newPage();
  await touchPage.goto(base+'/word-made-fire/');
  await require('./test-fire-browser.cjs')(touchPage,base,{width:390,height:844},output);
  assert(await touchPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Touch sleeve has no horizontal overflow');
 }finally{await fireTouchContext.close();}
 await firePage.route(base+'/nested/**',async route=>{
  const url=new URL(route.request().url());
  const response=await route.fetch({url:base+url.pathname.slice('/nested'.length)+url.search});
  await route.fulfill({response});
 });
 await firePage.goto(base+'/nested/');
 await firePage.locator('.tool-card[data-id="word-made-fire"]').click();
 await firePage.waitForURL('**/nested/word-made-fire/');
 await firePage.reload();
 assert(await firePage.locator('.fire-mark').evaluate(image=>image.complete&&image.naturalWidth>0),'Nested-host deep link loads the relative mark');
 assert.equal(await firePage.locator('.fire-mark').evaluate(image=>new URL(image.src).pathname),'/nested/assets/word-made-fire/optimized/poster.png');
 await firePage.getByRole('link',{name:'Explore Main Branch',exact:true}).click();
 await firePage.waitForURL('**/nested/#explore');
 assert.deepEqual(fireErrors,[]);
 await fireContext.close();
 const noScript=await browser.newContext({javaScriptEnabled:false});
 const staticPage=await noScript.newPage();
 assert.equal((await staticPage.goto(base+'/word-made-fire/index.html#listen')).status(),200);
 assert(await staticPage.getByRole('link',{name:/Open the playlist/}).isVisible(),'Playlist link works without JavaScript');
 assert.equal(await staticPage.locator('.song-card a').count(),require('../word-made-fire/data.cjs').songs.length,'All direct song links work without JavaScript');
 assert.equal(await staticPage.getByRole('button',{name:/Load player/}).count(),0,'No inert player controls without JavaScript');
 await noScript.close();
 console.log('Word Made Fire home/deep-link/mobile/keyboard/contrast/nested-host/no-JS journeys: passed');
 const context=await browser.newContext();
 for(const size of [{width:1440,height:1000},{width:390,height:844},{width:320,height:568},{width:768,height:1024},{width:844,height:390},{width:568,height:320}]){
  const page=await context.newPage(),errors=[];await page.setViewportSize(size);page.on('pageerror',e=>errors.push(e.message));
  if(size.width!==1440){
   await page.goto(base+'/global-church/');
   const cards=page.locator('.country-card');
   assert.equal(await cards.count(),countryHistories.length);
   assert(await cards.evaluateAll(elements=>elements.every(card=>{
    const heading=card.querySelector('h3'),shape=card.querySelector('.country-outline path').getBBox();
    return heading.scrollWidth<=heading.clientWidth&&shape.width>50&&shape.height>100&&
     shape.x>=15&&shape.y>=15&&shape.x+shape.width<=305&&shape.y+shape.height<=225;
   })),'Country names and complete map shapes fit');
   await page.screenshot({path:path.join(output,`country-picker-layout-${size.width}x${size.height}.png`),fullPage:true});
   for(const route of ['/', '/church-history/',...countryHistories.map(country=>'/'+country.path),'/global-church/','/westminster-standards/','/wcf/','/wsc/','/wlc/','/us-denominations/']){
    assert.equal((await page.goto(base+route)).status(),200);
    await checkSkipLink(page,size,route);
    assert.equal(await page.getByRole('button',{name:'Site menu',exact:true}).count(),1);
    for(const theme of ['parchment','slate','ink']){
     await page.locator('html').evaluate((element,value)=>element.dataset.theme=value,theme);
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),route+' '+theme+' fits the viewport');
    }
   }
   await page.goto(base+'/');await openAppearance(page);
   assert(await page.locator('#site-menu').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   await page.screenshot({path:path.join(output,`settings-layout-${size.width}x${size.height}.png`)});
   assert.deepEqual(errors,[]);await page.close();console.log(`Landing, route/theme and picker layouts ${size.width}px: passed`);continue;
  }
  assert.equal((await page.goto(base+'/')).status(),200);assert.equal(await page.locator('.tool-card').count(),pageCount);
  const globalChurch=page.locator('.tool-card[data-id="global-church"]');
  assert.equal(await globalChurch.getAttribute('href'),'global-church/');
  assert.equal(await globalChurch.getByRole('heading').innerText(),'The global church');
  const countryCopy=await globalChurch.innerText();
  for(const country of countryHistories) assert(countryCopy.includes(country.title),country.title+' appears in the available-country copy');
  assert.match(await globalChurch.locator('.card-action').innerText(),/Choose a country/);
  assert.equal(await globalChurch.locator('.card-preview svg').count(),1);
  assert.match(await globalChurch.locator('.card-preview').textContent(),/COUNTRY HISTORIES.*SELECTED EPISODES/);
  assert.doesNotMatch(await globalChurch.innerText(),/Questions and answers|QUESTION & ANSWER/);
  assert.match(await page.locator('.card-preview.westminster').innerText(),/Confession & catechisms/);
  await globalChurch.screenshot({path:path.join(output,`global-church-${size.width}.png`)});
  await globalChurch.focus();await page.keyboard.press('Enter');
  await page.waitForURL('**/global-church/');
  const countryCards=page.locator('.country-card');
  assert.deepEqual(await countryCards.evaluateAll(cards=>cards.map(card=>card.dataset.id)),countryHistories.map(country=>country.id));
  assert.deepEqual(await countryCards.evaluateAll(cards=>cards.map(card=>card.getAttribute('href'))),countryHistories.map(country=>'../'+country.path));
  assert.equal(await countryCards.count(),countryHistories.length);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Country picker fits the viewport');
  const paths=await countryCards.locator('.country-outline path').evaluateAll(elements=>elements.map(element=>element.getAttribute('d')));
  assert.equal(new Set(paths).size,countryHistories.length,'Countries have distinct source outlines');
  assert(paths.every(d=>d.length>500&&!/NaN|Infinity/.test(d)),'Outlines contain detailed, finite geometry');
  for(const [index,country] of countryHistories.entries()){
   const card=countryCards.nth(index);
   assert.equal(await card.getAttribute('aria-labelledby'),country.id+'-name');
   assert.equal(await card.getByRole('heading').innerText(),country.title);
   assert.equal(await card.locator('.country-outline').getAttribute('aria-hidden'),'true');
   const shape=await card.locator('.country-outline path').evaluate(element=>{const b=element.getBBox();return {x:b.x,y:b.y,width:b.width,height:b.height};});
   assert(shape.width>50&&shape.height>100&&shape.x>=15&&shape.y>=15&&shape.x+shape.width<=305&&shape.y+shape.height<=225,'Entire country is legible inside its map');
  }
  for(const theme of ['parchment','slate','ink']){
   await page.locator('html').evaluate((element,value)=>element.dataset.theme=value,theme);
   for(const selector of ['.country-card h3','.country-card .card-copy>p','.country-card .card-action','.country-section-heading>p','.country-map-notes>p']){
    const colors=await page.locator(selector).first().evaluate(element=>{
     let ancestor=element,background;
     do{background=getComputedStyle(ancestor).backgroundColor;ancestor=ancestor.parentElement;}while(ancestor&&background==='rgba(0, 0, 0, 0)');
     return {text:getComputedStyle(element).color,background};
    });
    const a=luminance(colors.text),b=luminance(colors.background);
    assert((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5,theme+' country picker contrast: '+selector);
   }
   await page.screenshot({path:path.join(output,`country-picker-${theme}-${size.width}.png`),fullPage:true});
  }
  await page.locator('html').evaluate(element=>element.dataset.theme='parchment');
  await page.locator('.skip-link').focus();await page.keyboard.press('Enter');await page.keyboard.press('Tab');
  for(const country of countryHistories){
   const card=page.getByRole('link',{name:country.title,exact:true});
   assert(await card.evaluate(element=>element===document.activeElement),'Sequential keyboard navigation: '+country.title);
   assert(await card.evaluate(element=>getComputedStyle(element).outlineStyle!=='none'&&parseFloat(getComputedStyle(element).outlineWidth)>=3),'Visible focus: '+country.title);
   await page.keyboard.press('Tab');
  }
  const disclosure=page.getByText('About these maps',{exact:true});
  await disclosure.focus();await page.keyboard.press('Enter');
  assert(await page.getByText(/Shapes are individually fitted/).isVisible());
  assert(await page.getByRole('link',{name:'Reuse terms',exact:true}).isVisible());
  await page.keyboard.press('Enter');
  await page.emulateMedia({reducedMotion:'reduce'});
  await countryCards.first().hover();
  assert.equal(await countryCards.first().evaluate(element=>getComputedStyle(element).transform),'none');
  assert.equal(await countryCards.first().locator('.country-outline').evaluate(element=>getComputedStyle(element).transitionDuration),'0s');
  await page.emulateMedia({reducedMotion:'no-preference'});
  for(const country of countryHistories){
   await page.getByRole('link',{name:country.title,exact:true}).focus();await page.keyboard.press('Enter');
   await page.waitForURL(url=>url.pathname==='/'+country.path);
   assert.equal(await page.title(),`Church in ${country.title} history · Main Branch`);
   await page.goBack();await page.waitForURL('**/global-church/**');
  }
  await page.locator('.tool-card[data-id="china-history"]').click();
  await page.waitForURL(url=>url.pathname==='/china-history/');
  assert.equal(await page.title(),'Church in China history · Main Branch');
  await page.goto(base+'/');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  for(const theme of ['parchment','slate','ink']){
   await openAppearance(page);await page.locator(`input[name="theme"][value="${theme}"]`).check();
   assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
   assert(await page.locator('#site-menu').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   await page.getByRole('button',{name:'Close',exact:true}).click();
   const colors=await page.evaluate(()=>({text:getComputedStyle(document.body).color,background:getComputedStyle(document.documentElement).backgroundColor}));const a=luminance(colors.text),b=luminance(colors.background);assert((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5,'Main reading colors must have sufficient contrast');
  }
  await page.reload();assert.equal(await page.locator('html').getAttribute('data-theme'),'ink');
  await page.screenshot({path:path.join(output,`home-ink-${size.width}.png`),fullPage:true});
  await page.locator('.tool-card[data-id="church-history"]').click();await page.locator('#graph svg[aria-label^="Proportional timeline"]').waitFor();assert.match(page.url(),/\/church-history\/$/);assert.equal(await page.locator('html').getAttribute('data-theme'),'ink');
  await page.getByRole('link',{name:'Main Branch home',exact:true}).click();await page.waitForURL(base+'/');assert.equal(await page.locator('.tool-card').count(),pageCount);
  assert.equal(await page.locator('.tool-card[href="wcf/"], .tool-card[href="wsc/"], .tool-card[href="wlc/"]').count(),0);
  await page.locator('.tool-card[data-id="westminster"]').click();await page.waitForURL(/\/westminster-standards\/$/);
  assert.equal(await page.getByRole('heading',{name:'Westminster Standards',exact:true}).count(),1);
  assert.deepEqual(await page.locator('.tool-card').evaluateAll(cards=>cards.map(card=>card.getAttribute('href'))),['../wcf/','../wsc/','../wlc/']);
  assert.match(await page.locator('.card-preview.wcf').innerText(),/Of the Holy Scripture/);
  for(const id of ['wsc','wlc']) assert.match(await page.locator('.card-preview.'+id).innerText(),/Questions and answers/);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.keyboard.press('Tab');assert(await page.locator('.skip-link').evaluate(el=>el===document.activeElement));
  await page.keyboard.press('Enter');assert.equal(new URL(page.url()).hash,'#explore');
  for (const [id,selector] of [['wcf','.passage'],['wsc','#reading article'],['wlc','#reading article']]) {
   await page.locator(`.tool-card[data-id="${id}"]`).focus();await page.keyboard.press('Enter');await page.waitForURL(new RegExp('/'+id+'/$'));
   assert(await page.locator(selector).count());
   assert(await page.locator('#sources').count());
   assert.equal(await page.locator('html').getAttribute('data-theme'),'ink');
   await page.getByRole('link',{name:/Westminster Standards/}).click();await page.waitForURL(/\/westminster-standards\/$/);
  }
  await page.screenshot({path:path.join(output,`westminster-${size.width}.png`),fullPage:true});
  for (const route of ['/church-history/', ...countryHistories.map(country=>'/'+country.path), '/global-church/', '/westminster-standards/', '/wcf/', '/wsc/', '/wlc/', '/us-denominations/']) {
   assert.equal((await page.goto(base+route)).status(),200);
   const skip=await checkSkipLink(page,size,route);
   const country=countryHistories.find(country=>route==='/'+country.path);
   if(country){
    await page.locator(country.readingChapters?'#proportional-view':'#timeline-view').click();
    assert.equal(new URL(page.url()).hash,'',route+' view change clears the skip fragment');
    if(country.readingChapters){
     await page.goBack();await page.waitForFunction(()=>!document.getElementById('record-list').hidden);
     await page.goForward();await page.waitForFunction(()=>!document.getElementById('timeline-panel').hidden);
    }
    await page.reload();await page.waitForFunction(()=>!document.getElementById('timeline-panel').hidden);
    await skip.focus();await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.activeElement.id==='record-list'&&!document.getElementById('record-list').hidden);
   }
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),route+' fits the viewport');
   const trigger = await openAppearance(page);
   assert(await page.locator('input[name="theme"][value="ink"]').isChecked());
   if(route==='/church-history/'){
   await page.getByRole('button',{name:'Back to menu'}).click();
   const settings = page.getByRole('button',{name:'Settings',exact:true});
   assert(await settings.evaluate(el=>el===document.activeElement));
   await page.keyboard.press('Enter');
   await page.screenshot({path:path.join(output,'settings-'+route.split('/')[1]+'-'+size.width+'.png')});
   }
   await page.keyboard.press('Escape');
   assert(!await page.locator('#site-menu').isVisible());
   await page.waitForFunction(()=>document.activeElement.classList.contains('site-menu-trigger'));
   if(route==='/church-history/'){
   await trigger.press('Enter');
   await page.locator('#site-menu').getByRole('link',{name:'All explorations',exact:true}).click();
   await page.waitForURL('**/#explore');
   assert.equal(await page.locator('html').getAttribute('data-theme'),'ink');
   }
  }
  await page.goto(base+'/');
  await openAppearance(page);
  await page.locator('#theme-reset').click();
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.reload();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'parchment');
  await page.screenshot({path:path.join(output,`home-${size.width}.png`),fullPage:true});
  assert(await page.locator('.main-branch-symbol').evaluateAll(images=>images.length>0&&images.every(img=>img.complete&&img.naturalWidth>0)));assert.match(await page.locator('link[rel=icon]').getAttribute('href'),/main-branch\.svg$/);await page.locator('.tool-card[data-id="church-history"]').click();await page.locator('#graph svg[aria-label^="Proportional timeline"]').waitFor();assert.match(page.url(),/\/church-history\/$/);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);await page.close();console.log(`Landing, themes, links and logos ${size.width}px: passed`);
 }
 await context.close();
 const redirectPage=await browser.newPage();await redirectPage.goto(base+'/westminster/#section-23-3');await redirectPage.waitForURL('**/wcf/#section-23-3');assert(await redirectPage.locator('#section-23-3').isVisible());await redirectPage.close();
 assert(!fs.existsSync(path.join(root,'assets/brand/logos')),'Design studies are not published');
 assert.equal(fs.readFileSync(path.join(root,'assets/brand/main-branch.svg'),'utf8'),fs.readFileSync(path.join(repo,'assets/brand/logos/main-branch.svg'),'utf8'),'Selected Woodland mark stays unchanged');
})).catch(e=>{console.error(e);process.exitCode=1;});
