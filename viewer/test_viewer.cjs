// End-to-end tests, using a fresh browser with network access disabled.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({channel:process.env.ATLAS_BROWSER||'chrome',chromiumSandbox:true});
  try{
    const page=await browser.newPage({viewport:{width:1380,height:890},offline:true});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
    page.setDefaultTimeout(15000);
    const shot=async label=>{if(process.env.ATLAS_SHOTS)await page.screenshot({path:path.join(process.env.ATLAS_SHOTS,label+'.png')})};
    const wait=async s=>page.waitForFunction(s);
    const click=async selector=>page.locator(selector).click();
    const drag=async points=>{
      const r=await page.locator('#canvas').boundingBox();
      for(const [i,[x,y]] of points.entries()){
        await page.mouse.move(r.x+r.width*x,r.y+r.height*y,{steps:i?15:1});
        if(!i)await page.mouse.down();
      }
      await page.mouse.up();
    };
    await page.goto(pathToFileURL(path.resolve(__dirname,'..','explore.html')).href,{timeout:60000});
    await wait('ready && !frame && ids.length === 221776');
    assert.equal(await page.locator('#keys button').count(),12);
    await shot('home');
    const camera=()=>page.evaluate(()=>[cx,cy,zoom]);
    const home=await camera();
    await click('#plus');await drag([[.3,.5],[.6,.4]]);
    assert.notDeepEqual(await camera(),home);
    await click('#minus');await wait('!frame && zoom===1');
    assert.deepEqual(await camera(),home);
    await drag([[.3,.5],[.6,.4]]);
    assert.deepEqual(await camera(),home);
    await page.mouse.wheel(0,-340);await wait('zoom>1');
    await page.mouse.wheel(0,1200);await wait('zoom===1 && !frame');
    assert.deepEqual(await camera(),home);
    assert(await page.isDisabled('#minus'));
    await click('#keys button:nth-child(3)');await click('#keys button:nth-child(5)');
    await click('#contour');await wait('overlayPaths.length===2');
    assert(await page.evaluate(()=>overlayPaths.every(o=>o[1].length===2)));
    await shot('contours');
    await page.fill('#sub','Analysis.Fourier');await page.press('#sub','Enter');
    await wait('overlayPaths.length===3 && extras.has("Mathlib.Analysis.Fourier")');
    await click('#circle');await drag([[.45,.52],[.65,.52]]);
    await wait('inside.length>0 && tab==="region"');
    const before=await page.evaluate(()=>inside.length);
    await click('#region input[type=checkbox]');
    await click('#plus');
    assert.equal(await page.evaluate(()=>inside.length),before);
    await wait('!frame && overlayPaths.length===3 && zoom>1');
    await shot('region');
    await page.keyboard.press('Escape');
    assert(await page.evaluate(()=>!region && inside.length===0 && selected.size===2 && zoom>1));
    await click('#circle');await drag([[.4,.4],[.6,.4]]);
    await page.locator('#region .entry').first().click();
    await click('#reset');
    assert(await page.evaluate(()=>!region && !inside.length && !regionOnly && pin===-1 && !contours &&
      !selected.size && !extras.size && !historyStack.length && tab==='fields' && active.length===ids.length));
    assert.deepEqual(await camera(),home);
    await click('#lasso');
    await drag([[.28,.32],[.55,.33],[.45,.74],[.21,.66],[.28,.32]]);
    await wait('inside.length>0 && region.length>10');
    assert(await page.evaluate(()=>inside.every(i=>px(i)>.20*W&&px(i)<.56*W&&py(i)>.31*H&&py(i)<.75*H)));
    await page.locator('#region .entry').first().click();
    await wait('pin>=0 && tab==="theorem" && document.querySelector(".links")');
    assert(await page.isVisible('#clearRegion'));
    await click('#clearRegion');
    assert(await page.evaluate(()=>!region && !inside.length && pin>=0 && tab==='theorem'));
    assert(await page.isHidden('#clearRegion'));
    await click('#reset');
    await page.fill('#query','jacobiTheta₂_functional_equation');
    await page.press('#query','Enter');
    await wait('document.querySelector("#theorem .links") && names[pin]==="jacobiTheta₂_functional_equation"');
    const links=page.locator('#theorem .links button');
    assert.deepEqual(await links.allTextContents(),['Premises · 134','Applications · 3']);
    assert((await page.locator('#theorem pre').textContent()).includes('jacobiTheta'));
    await links.nth(1).click();await shot('jacobi');
    await page.locator('#theorem .entry').first().click();await wait('names[pin]!=="jacobiTheta₂_functional_equation"');
    await page.getByText('‹ Back',{exact:true}).click();
    await wait('names[pin]==="jacobiTheta₂_functional_equation" && document.querySelector("#theorem .links")');
    await click('#theorem input[type=checkbox]');
    assert(await page.evaluate(()=>deep));
    await page.getByText('Expand',{exact:true}).click();
    assert((await page.locator('#fullType').textContent()).includes('jacobiTheta'));
    await click('#fold');
    assert.notEqual(await links.first().textContent(),'Premises · 134');
    await click('#help');await click('#elliptic');
    await wait('ready && graph===1 && active.length===3027 && !frame');
    assert.deepEqual(await page.evaluate(()=>groups.map(g=>g.list.length)),[2307,720]);
    await shot('elliptic');
    const dot=await page.evaluate(()=>{
      const i=groups[1].list[100];return [px(i),py(i)];
    });
    const bb=await page.locator('#canvas').boundingBox();
    await page.mouse.click(bb.x+dot[0],bb.y+dot[1]);
    await wait('pin>=0 && tab==="theorem" && document.querySelector("#theorem .links")');
    await click('#reset');
    for(let i=0;i<3;i++){
      await page.selectOption('#graph',{index:i});
      await wait('ready && graph==='+i);
      for(let j=0;j<4;j++){
        await page.selectOption('#view',{index:j});
        await wait('ready && !frame && view==='+j);
        assert.equal(await page.evaluate(()=>active.length),[221776,134036,182420][i]);
        assert(await page.evaluate(()=>X.every(Number.isFinite)&&Z.every(Number.isFinite)));
      }
    }
    await page.setViewportSize({width:390,height:844});await page.waitForTimeout(200);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await shot('mobile');
    assert.deepEqual(errors,[]);
    console.log('Offline atlas verified. All 12 views, overlays, contours, circle, lasso, zoom, theorem lookup and proof links.');
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
