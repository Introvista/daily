const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  
  // Desktop screenshot
  const desktopContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const desktopPage = await desktopContext.newPage();
  await desktopPage.goto('http://localhost:3000');
  await desktopPage.screenshot({ path: '/work/out/shots/desktop-1.png' });
  await desktopContext.close();
  
  // Mobile screenshot
  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mobilePage = await mobileContext.newPage();
  await mobilePage.goto('http://localhost:3000');
  await mobilePage.screenshot({ path: '/work/out/shots/mobile-1.png' });
  await mobileContext.close();
  
  await browser.close();
  console.log('Screenshots taken successfully!');
})();